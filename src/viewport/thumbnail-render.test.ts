import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

import { createDoll, createScene, createShot } from "@/domain/factories";
import { POSES, type Joint } from "@/domain/poses";
import { processStaleShot } from "./thumbnail-render";
import { renderShotPixels } from "@/viewport/thumbnails";
import { putBlob, deleteBlob } from "@/storage/blob-store";

// processStaleShot's own render/store failure handling is the thing under
// test here, not rendering itself, so thumbnails.ts (which needs a real
// WebGL context) and blob-store.ts (which needs a real IndexedDB write) are
// both replaced with fakes: renderShotPixels/pixelsToPngBlob succeed
// trivially by default, and individual tests override putBlob to reject
// the way WebKit's ephemeral IndexedDB does for a stored Blob value.
vi.mock("@/viewport/thumbnails", () => ({
  renderShotPixels: vi.fn(() => ({ pixels: new Uint8Array(4), width: 1, height: 1 })),
  pixelsToPngBlob: vi.fn(async () => new Blob(["thumb"], { type: "image/png" })),
}));

vi.mock("@/storage/blob-store", () => ({
  putBlob: vi.fn(async () => {}),
  deleteBlob: vi.fn(async () => {}),
}));

afterEach(() => {
  vi.clearAllMocks();
});

describe("processStaleShot", () => {
  it("does not reject when putBlob fails, and leaves the shot without committing a new thumbnail", async () => {
    vi.mocked(putBlob).mockRejectedValueOnce(
      new Error("UnknownError: Error preparing Blob/File data to be stored in object store.")
    );
    const scene = createScene("Kitchen");
    const shot = createShot("Shot 01");
    scene.shots.push(shot);
    const applyTransient = vi.fn();

    await expect(
      processStaleShot({
        gl: {} as THREE.WebGLRenderer,
        scene3d: new THREE.Scene(),
        scene,
        shot,
        hash: "abc",
        projectId: "proj_1",
        sceneId: scene.id,
        applyTransient,
      })
    ).resolves.toBeUndefined();

    expect(applyTransient).not.toHaveBeenCalled();
  });

  it("does not render or write to storage when the project is read-only", async () => {
    const scene = createScene("Kitchen");
    const shot = createShot("Shot 01");
    scene.shots.push(shot);
    const applyTransient = vi.fn();

    await processStaleShot({
      gl: {} as THREE.WebGLRenderer,
      scene3d: new THREE.Scene(),
      scene,
      shot,
      hash: "abc",
      projectId: "proj_1",
      sceneId: scene.id,
      readOnly: true,
      applyTransient,
    });

    expect(renderShotPixels).not.toHaveBeenCalled();
    expect(putBlob).not.toHaveBeenCalled();
    expect(deleteBlob).not.toHaveBeenCalled();
    expect(applyTransient).not.toHaveBeenCalled();
  });

  it("draws the shot's own doll pose/transform and restores the live graph afterwards", async () => {
    const scene = createScene("Kitchen");
    const doll = createDoll(); // default stand at the origin
    scene.set.objects.push(doll);
    const shot = createShot("Shot 01");
    shot.overrides[doll.id] = {
      pose: "run",
      visible: true,
      transform: { position: [1, 0, -1], rotationY: Math.PI / 4, scale: 1.1 },
    };
    scene.shots.push(shot);

    // Mimic DollMesh's named graph: root `obj:<id>` plus one named group per
    // joint and an editor helper node.
    const scene3d = new THREE.Scene();
    const root = new THREE.Group();
    root.name = `obj:${doll.id}`;
    root.rotation.y = 0.2; // the live screen's current yaw must survive
    scene3d.add(root);
    const jointNodes = new Map<Joint, THREE.Group>();
    const joints: Joint[] = [
      "neck",
      "shoulderL",
      "shoulderR",
      "elbowL",
      "elbowR",
      "hipL",
      "hipR",
      "kneeL",
      "kneeR",
    ];
    for (const joint of joints) {
      const node = new THREE.Group();
      node.name = `joint:${doll.id}:${joint}`;
      root.add(node);
      jointNodes.set(joint, node);
    }
    const gizmo = new THREE.Group();
    gizmo.name = "helper:gizmo";
    scene3d.add(gizmo);

    // Capture the graph state AT the synchronous render call, while the
    // shot's layout is applied (the restore runs only after it returns).
    let during: {
      rootX: number;
      rootYaw: number;
      rootScale: number;
      shoulderRx: number;
      kneeRx: number;
      gizmoVisible: boolean;
    } | null = null;
    vi.mocked(renderShotPixels).mockImplementationOnce((_gl, capturedScene) => {
      expect(capturedScene).toBe(scene3d);
      during = {
        rootX: root.position.x,
        rootYaw: root.rotation.y,
        rootScale: root.scale.x,
        shoulderRx: jointNodes.get("shoulderR")!.rotation.x,
        kneeRx: jointNodes.get("kneeR")!.rotation.x,
        gizmoVisible: gizmo.visible,
      };
      return { pixels: new Uint8Array(4), width: 1, height: 1 };
    });

    const applyTransient = vi.fn();
    await processStaleShot({
      gl: {} as THREE.WebGLRenderer,
      scene3d,
      scene,
      shot,
      hash: "run-hash",
      projectId: "proj_1",
      sceneId: scene.id,
      applyTransient,
    });

    expect(during).not.toBeNull();
    expect(during!.rootX).toBeCloseTo(1);
    expect(during!.rootYaw).toBeCloseTo(Math.PI / 4);
    expect(during!.rootScale).toBeCloseTo(1.1);
    expect(during!.shoulderRx).toBeCloseTo(POSES.run.shoulderR[0]);
    expect(during!.kneeRx).toBeCloseTo(POSES.run.kneeR[0]);
    expect(during!.gizmoVisible).toBe(false);

    // After the pass the shared live graph is exactly as before the draw.
    expect(root.position.x).toBe(0);
    expect(root.rotation.y).toBeCloseTo(0.2);
    expect(root.scale.x).toBe(1);
    expect(jointNodes.get("shoulderR")!.rotation.x).toBe(0);
    expect(jointNodes.get("kneeR")!.rotation.x).toBe(0);
    expect(gizmo.visible).toBe(true);

    expect(applyTransient).toHaveBeenCalledTimes(1);
    expect(putBlob).toHaveBeenCalledWith(
      expect.objectContaining({ key: `thumb:${shot.id}:run-hash`, projectId: "proj_1", kind: "thumb" })
    );
  });
});
