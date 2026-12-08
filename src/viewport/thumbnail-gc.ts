import type { Project } from "@/domain/types";
import { deleteBlobs, getProjectBlobRecords } from "@/storage/blob-store";

/**
 * The set of thumbnail blob keys the current document still points at: one
 * per shot that has a committed thumb. This is the ONLY reference set the
 * sweep uses. Thumbnail keys are content-addressed
 * (`thumb:<shotId>:<stateHash>`), so a shot restored by Undo carries its old
 * key back; if the sweep reclaimed that blob while the shot was deleted,
 * the render pass notices the missing record and re-renders the same key
 * from the restored shot (see thumbnail-pass.ts). Delete + Undo therefore
 * never leaves a broken image, while deletion itself reclaims the orphan
 * immediately instead of waiting for history to age out.
 *
 * Non-thumb blobs (imported GLB props, clips) are never touched by this
 * sweep even though they share the project index.
 */
export function referencedThumbKeys(project: Project): Set<string> {
  const keys = new Set<string>();
  for (const scene of project.scenes) {
    for (const shot of scene.shots) {
      if (shot.thumb?.blobKey) {
        keys.add(shot.thumb.blobKey);
      }
    }
  }
  return keys;
}

/**
 * Lists every `kind: "thumb"` record stored for projectId and deletes those
 * whose key no longer appears in the current document. Returns the deleted
 * keys (mostly useful for tests and diagnostics). Safe to run after every
 * thumbnail pass: it is the replacement safety net for a superseded key
 * whose explicit delete failed, for keys orphaned by a crashed pass, and for
 * shots that were deleted (or had their thumb replaced) in earlier sessions.
 *
 * The caller must only invoke this in a writable tab; a read-only tab's
 * worker never reaches it.
 */
export async function reconcileThumbBlobs(
  projectId: string,
  project: Project
): Promise<string[]> {
  const records = await getProjectBlobRecords(projectId);
  const referenced = referencedThumbKeys(project);
  const orphanKeys = records
    .filter((record) => record.kind === "thumb" && !referenced.has(record.key))
    .map((record) => record.key);
  await deleteBlobs(orphanKeys);
  return orphanKeys;
}
