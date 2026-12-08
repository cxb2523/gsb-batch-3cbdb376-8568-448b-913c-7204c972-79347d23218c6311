// @vitest-environment node
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import { createProject, createScene, createShot } from "@/domain/factories";
import { putBlob } from "@/storage/blob-store";
import { resetDbForTests } from "@/storage/db";
import { reconcileThumbBlobs, referencedThumbKeys } from "./thumbnail-gc";

beforeEach(async () => {
  await resetDbForTests();
});

function pngBytes(text: string): Blob {
  return new Blob([text], { type: "image/png" });
}

describe("referencedThumbKeys", () => {
  it("collects every committed thumb key across all scenes", () => {
    const project = createProject("P");
    const sceneA = createScene("A");
    const shotA1 = createShot("A1");
    shotA1.thumb = { blobKey: "thumb:a1:h1", stateHash: "h1" };
    const shotA2 = createShot("A2");
    shotA2.thumb = { blobKey: "thumb:a2:h2", stateHash: "h2" };
    sceneA.shots.push(shotA1, shotA2);
    const sceneB = createScene("B");
    const shotB1 = createShot("B1");
    shotB1.thumb = { blobKey: "thumb:b1:h3", stateHash: "h3" };
    sceneB.shots.push(shotB1);
    project.scenes.push(sceneA, sceneB);

    expect([...referencedThumbKeys(project)].sort()).toEqual([
      "thumb:a1:h1",
      "thumb:a2:h2",
      "thumb:b1:h3",
    ]);
  });
});

describe("reconcileThumbBlobs", () => {
  it("deletes unreferenced thumb records but keeps referenced, non-thumb and other-project records", async () => {
    const project = createProject("proj_1");
    const scene = createScene("Kitchen");
    const keptShot = createShot("Keep");
    keptShot.thumb = { blobKey: "thumb:keep:current", stateHash: "current" };
    scene.shots.push(keptShot);
    project.scenes.push(scene);

    // Current referenced thumbnail.
    await putBlob({ key: "thumb:keep:current", projectId: "proj_1", kind: "thumb", blob: pngBytes("new") });
    // Superseded generation of the same shot (content changed twice).
    await putBlob({ key: "thumb:keep:old-hash-1", projectId: "proj_1", kind: "thumb", blob: pngBytes("old1") });
    await putBlob({ key: "thumb:keep:old-hash-2", projectId: "proj_1", kind: "thumb", blob: pngBytes("old2") });
    // A deleted shot's orphan (the delete+undo case is healed by re-render).
    await putBlob({ key: "thumb:deleted-shot:h9", projectId: "proj_1", kind: "thumb", blob: pngBytes("gone") });
    // A prop GLB must never be swept by the thumbnail GC.
    await putBlob({ key: "glb:prop-1", projectId: "proj_1", kind: "glb", blob: new Blob(["glb"], { type: "model/gltf-binary" }) });
    // Another project's thumb must be untouched.
    await putBlob({ key: "thumb:other:h0", projectId: "proj_2", kind: "thumb", blob: pngBytes("other") });

    const deleted = await reconcileThumbBlobs("proj_1", project);

    expect(deleted.sort()).toEqual([
      "thumb:deleted-shot:h9",
      "thumb:keep:old-hash-1",
      "thumb:keep:old-hash-2",
    ]);

    const { getBlob } = await import("@/storage/blob-store");
    await expect(getBlob("thumb:keep:current")).resolves.not.toBeNull();
    await expect(getBlob("thumb:keep:old-hash-1")).resolves.toBeNull();
    await expect(getBlob("thumb:keep:old-hash-2")).resolves.toBeNull();
    await expect(getBlob("thumb:deleted-shot:h9")).resolves.toBeNull();
    await expect(getBlob("glb:prop-1")).resolves.not.toBeNull();
    await expect(getBlob("thumb:other:h0")).resolves.not.toBeNull();
  });

  it("is a no-op when every thumb is referenced", async () => {
    const project = createProject("proj_1");
    const scene = createScene("Kitchen");
    const shot = createShot("One");
    shot.thumb = { blobKey: "thumb:one:h1", stateHash: "h1" };
    scene.shots.push(shot);
    project.scenes.push(scene);
    await putBlob({ key: "thumb:one:h1", projectId: "proj_1", kind: "thumb", blob: pngBytes("x") });

    const deleted = await reconcileThumbBlobs("proj_1", project);
    expect(deleted).toEqual([]);
    const { getBlob } = await import("@/storage/blob-store");
    await expect(getBlob("thumb:one:h1")).resolves.not.toBeNull();
  });
});
