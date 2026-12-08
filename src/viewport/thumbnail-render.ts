import * as THREE from "three";

import { resolveSceneAll, cameraAt } from "@/domain/resolve";
import type { Project, Scene, Shot } from "@/domain/types";
import { renderShotPixels, pixelsToPngBlob } from "@/viewport/thumbnails";
import { applyShotLayout } from "@/viewport/thumbnail-layout";
import { putBlob, deleteBlob } from "@/storage/blob-store";
import { setShotThumb } from "@/state/shot-actions";

/**
 * Renders one stale shot's thumbnail and stores it, catching any failure
 * from the render or from storage (for example WebKit's ephemeral
 * IndexedDB rejecting a stored value, or a shader compile failure) so a
 * single shot's failure never rejects unhandled and never stops the rest
 * of the batch: the shot simply keeps whatever thumbnail it already had,
 * or none, and the caller's loop moves on to the next stale shot.
 *
 * A read-only tab (a second tab on the same project) never renders or
 * writes: nothing it produces would ever be saved, so it returns before
 * touching the renderer or the blob store, leaving whatever thumbnail is
 * already on screen exactly as it is.
 *
 * The thumbnail is drawn from the SHOT's own resolved state - per-object
 * transform, visibility and doll pose override - applied to the shared live
 * scene graph only for the synchronous offscreen render and restored
 * afterwards by applyShotLayout's returned restore. The live canvas can
 * therefore never show another shot's layout, and the live scene is
 * byte-for-byte (in three.js property terms) back to its prior state.
 *
 * Kept in its own file, not ThumbnailWorker.tsx: a file mounted as a React
 * component may only export components, or Vite's fast refresh plugin
 * breaks (react-refresh/only-export-components), and this function needs
 * to be exported for its own test.
 */
export async function processStaleShot(params: {
  gl: THREE.WebGLRenderer;
  scene3d: THREE.Scene;
  scene: Scene;
  shot: Shot;
  hash: string;
  projectId: string;
  sceneId: string;
  readOnly?: boolean;
  /**
   * Optional suffix appended to the content-addressed blob key. Used by the
   * missing-blob recovery path: when Undo restores a shot whose GC-reclaimed
   * key is still the committed pointer, re-rendering under the SAME key would
   * not change `shot.thumb.blobKey`, so the image hook (which only refetches
   * when its key prop changes) would stay on its skeleton. A distinct recovery
   * key changes the pointer and triggers the refetch; the content hash in
   * stateHash still drives staleness.
   */
  keySuffix?: string;
  applyTransient: (recipe: (draft: Project) => void) => void;
}): Promise<void> {
  const {
    gl,
    scene3d,
    scene,
    shot,
    hash,
    projectId,
    sceneId,
    readOnly = false,
    keySuffix,
    applyTransient,
  } = params;
  if (readOnly) return;
  try {
    const blob = await renderShotForThumbnail(gl, scene3d, scene, shot);
    const key = `thumb:${shot.id}:${hash}${keySuffix ? `:${keySuffix}` : ""}`;
    const previousKey = shot.thumb?.blobKey;

    await putBlob({ key, projectId, kind: "thumb", blob });
    // Replace, never stack: the previous generation's key for this shot is
    // deleted as soon as the new blob is durably stored. The end-of-pass
    // reconciliation in thumbnail-gc is the safety net for a delete that
    // fails here or for keys orphaned by a crashed/interrupted pass.
    if (previousKey && previousKey !== key) {
      await deleteBlob(previousKey);
    }

    applyTransient((draft) => {
      setShotThumb(draft, sceneId, shot.id, { blobKey: key, stateHash: hash });
    });
  } catch (error) {
    console.error(`Thumbnail render failed for shot ${shot.id}`, error);
  }
}

/**
 * Renders one shot to a PNG blob. The scene-graph override and its restore
 * are fully synchronous around renderShotPixels (which is itself
 * synchronous), so no other task - in particular R3F's demand-driven live
 * render - can observe the overridden graph. PNG encoding (canvas.toBlob)
 * is the only asynchronous step and runs after the layout has been
 * restored.
 */
async function renderShotForThumbnail(
  gl: THREE.WebGLRenderer,
  scene3d: THREE.Scene,
  scene: Scene,
  shot: Shot
): Promise<Blob> {
  const resolved = resolveSceneAll(scene, shot, 0);
  const framing = cameraAt(shot.camera, 0);

  const restoreLayout = applyShotLayout(scene3d, resolved);
  let pixels: { pixels: Uint8Array; width: number; height: number };
  try {
    pixels = renderShotPixels(gl, scene3d, framing, shot.camera.lensMm);
  } finally {
    restoreLayout();
  }

  return pixelsToPngBlob(pixels.pixels, pixels.width, pixels.height);
}
