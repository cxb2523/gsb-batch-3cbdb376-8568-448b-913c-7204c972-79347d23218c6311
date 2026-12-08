import type * as THREE from "three";

import { hashShotState } from "@/domain/hash";
import { findScene } from "@/domain/lookup";
import { getBlob } from "@/storage/blob-store";
import { useDocumentStore } from "@/state/document-store";
import { shotsNeedingThumbs } from "@/viewport/thumbnail-queue";
import { processStaleShot } from "@/viewport/thumbnail-render";
import { reconcileThumbBlobs } from "@/viewport/thumbnail-gc";

/**
 * Quiet window after the last document change before a reconciliation pass
 * starts. Long enough to merge a typical burst of Inspector keystrokes /
 * chip clicks into one pass, short enough that thumbnails feel live. The
 * coordinator additionally coalesces requests that land while a pass runs.
 */
export const THUMBNAIL_DEBOUNCE_MS = 300;

export type ThumbnailPassDeps = {
  gl: THREE.WebGLRenderer;
  scene3d: THREE.Scene;
  /** Reads the CURRENT scene id: the worker's Canvas outlives route changes
   *  between scenes, so the id must not be captured once at construction. */
  getSceneId: () => string;
};

/**
 * Builds the single reconciliation pass the ThumbnailWorker schedules through
 * the coalescing coordinator. One pass:
 *  1. Reads the latest document and bails immediately in a read-only tab or
 *     when no project/scene is loaded (read-only tabs never render or write,
 *     including the GC sweep).
 *  2. Hashes every shot's render-relevant state and collects hash-stale
 *     shots.
 *  3. Also includes shots whose hash is fresh but whose committed blob record
 *     is missing: this is the Undo-of-a-deleted-shot recovery path after the
 *     GC reclaimed the deleted shot's key, and it also repairs any blob lost
 *     to storage eviction.
 *  4. Renders stale shots strictly one at a time against the shared renderer
 *     (processStaleShot contains its own per-shot failure containment).
 *  5. Reconciles thumbnail blobs against the LATEST document, sweeping
 *     superseded/deleted-shot orphans for the whole project.
 *
 * The pass never throws: a failure is logged and the next request retries,
 * so the coordinator's single-flight loop and the live page stay healthy.
 */
export function createThumbnailPass(deps: ThumbnailPassDeps): () => Promise<void> {
  const { gl, scene3d, getSceneId } = deps;

  return async function runThumbnailPass(): Promise<void> {
    try {
      const store = useDocumentStore.getState();
      if (store.readOnly || !store.project) return;
      const project = store.project;

      const sceneId = getSceneId();
      const scene = findScene(project, sceneId);
      if (!scene) return;

      const hashes: Record<string, string> = {};
      for (const shot of scene.shots) {
        hashes[shot.id] = await hashShotState(scene, shot, project.props);
      }

      const staleIds = new Set<string>(shotsNeedingThumbs(scene, hashes));
      // Shots whose hash is fresh but whose committed blob record is missing
      // need a recovery render (Undo of a deleted shot after the GC reclaimed
      // its key, or blob eviction). Track them separately so the commit uses
      // a distinct key: the restored card already fetched the old key and
      // will only refetch when blobKey changes.
      const recoveryIds = new Set<string>();

      for (const shot of scene.shots) {
        const thumb = shot.thumb;
        if (!thumb || staleIds.has(shot.id)) continue;
        if (hashes[shot.id] !== thumb.stateHash) continue;
        const existing = await getBlob(thumb.blobKey);
        if (!existing) {
          staleIds.add(shot.id);
          recoveryIds.add(shot.id);
        }
      }

      for (const shotId of staleIds) {
        const shot = scene.shots.find((candidate) => candidate.id === shotId);
        if (!shot) continue;
        await processStaleShot({
          gl,
          scene3d,
          scene,
          shot,
          hash: hashes[shotId] ?? shot.thumb?.stateHash ?? "unknown",
          projectId: project.id,
          sceneId,
          readOnly: false,
          keySuffix: recoveryIds.has(shotId) ? "recovery" : undefined,
          applyTransient: (recipe) => {
            useDocumentStore.getState().applyTransient(recipe);
          },
        });
      }

      // applyTransient replaced the store project synchronously after each
      // committed thumb; reconcile against that newest reference set so the
      // keys just written are never treated as orphans.
      const latest = useDocumentStore.getState().project;
      if (latest && latest.id === project.id && !useDocumentStore.getState().readOnly) {
        await reconcileThumbBlobs(project.id, latest);
      }
    } catch (error) {
      console.error("Thumbnail reconciliation pass failed", error);
    }
  };
}
