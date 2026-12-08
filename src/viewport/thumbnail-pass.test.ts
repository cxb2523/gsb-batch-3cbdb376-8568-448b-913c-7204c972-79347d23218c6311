import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

import { createProject, createScene, createShot } from "@/domain/factories";
import { useDocumentStore } from "@/state/document-store";
import { setShotThumb } from "@/state/shot-actions";
import { hashShotState } from "@/domain/hash";
import { getBlob } from "@/storage/blob-store";
import { processStaleShot } from "./thumbnail-render";
import { reconcileThumbBlobs } from "./thumbnail-gc";
import { createThumbnailPass } from "./thumbnail-pass";

vi.mock("@/domain/hash", () => ({
  hashShotState: vi.fn(async (_scene: unknown, shot: { id: string }) => `hash-${shot.id}`),
}));

vi.mock("@/storage/blob-store", () => ({
  getBlob: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
}));

vi.mock("@/viewport/thumbnail-render", () => ({
  processStaleShot: vi.fn(async () => {}),
}));

vi.mock("@/viewport/thumbnail-gc", () => ({
  reconcileThumbBlobs: vi.fn(async () => [] as string[]),
}));

describe("createThumbnailPass", () => {
  const gl = {} as THREE.WebGLRenderer;
  const scene3d = new THREE.Scene();
  let sceneId = "";
  const runPass = createThumbnailPass({ gl, scene3d, getSceneId: () => sceneId });

  beforeEach(() => {
    vi.clearAllMocks();
    useDocumentStore.getState().close();
  });

  afterEach(() => {
    useDocumentStore.getState().close();
  });

  it("renders every hash-stale shot sequentially and reconciles against the current project", async () => {
    const project = createProject("P");
    const scene = createScene("Kitchen");
    const shot1 = createShot("Shot 01");
    const shot2 = createShot("Shot 02");
    scene.shots.push(shot1, shot2);
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project);

    await runPass();

    expect(hashShotState).toHaveBeenCalledTimes(2);
    expect(processStaleShot).toHaveBeenCalledTimes(2);
    const renderedIds = vi
      .mocked(processStaleShot)
      .mock.calls.map((call) => call[0].shot.id)
      .sort();
    expect(renderedIds).toEqual([shot1.id, shot2.id].sort());
    expect(vi.mocked(processStaleShot).mock.calls[0][0].hash).toBe(`hash-${shot1.id}`);
    expect(reconcileThumbBlobs).toHaveBeenCalledWith(project.id, project);
  });

  it("re-renders a fresh-hash shot whose blob record was reclaimed (undo of a deleted shot)", async () => {
    vi.mocked(getBlob).mockResolvedValueOnce(null);
    const project = createProject("P");
    const scene = createScene("Kitchen");
    const shot = createShot("Shot 01");
    shot.thumb = { blobKey: "thumb:restored:old-key", stateHash: `hash-${shot.id}` };
    scene.shots.push(shot);
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project);

    await runPass();

    expect(getBlob).toHaveBeenCalledWith("thumb:restored:old-key");
    expect(processStaleShot).toHaveBeenCalledTimes(1);
    expect(vi.mocked(processStaleShot).mock.calls[0][0].hash).toBe(`hash-${shot.id}`);
    // Recovery commits under a distinct key so the mounted image hook refetches.
    expect(vi.mocked(processStaleShot).mock.calls[0][0].keySuffix).toBe("recovery");
  });

  it("skips shots whose hash is fresh and blob exists, but still runs the GC sweep", async () => {
    const project = createProject("P");
    const scene = createScene("Kitchen");
    const shot = createShot("Shot 01");
    shot.thumb = { blobKey: "thumb:fresh:key", stateHash: `hash-${shot.id}` };
    scene.shots.push(shot);
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project);

    await runPass();

    expect(processStaleShot).not.toHaveBeenCalled();
    expect(reconcileThumbBlobs).toHaveBeenCalledTimes(1);
  });

  it("commits a rendered thumb through applyTransient and GCs against the newest document", async () => {
    vi.mocked(processStaleShot).mockImplementationOnce(async (params) => {
      params.applyTransient((draft) => {
        setShotThumb(draft, params.sceneId, params.shot.id, {
          blobKey: `thumb:${params.shot.id}:${params.hash}`,
          stateHash: params.hash,
        });
      });
    });

    const project = createProject("P");
    const scene = createScene("Kitchen");
    const shot = createShot("Shot 01");
    scene.shots.push(shot);
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project);

    await runPass();

    const latest = useDocumentStore.getState().project!;
    expect(latest.scenes[0].shots[0].thumb).toEqual({
      blobKey: `thumb:${shot.id}:hash-${shot.id}`,
      stateHash: `hash-${shot.id}`,
    });
    expect(reconcileThumbBlobs).toHaveBeenCalledWith(project.id, latest);
  });

  it("never hashes, renders or sweeps in a read-only store", async () => {
    const project = createProject("P");
    const scene = createScene("Kitchen");
    scene.shots.push(createShot("Shot 01"));
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project, { readOnly: true });

    await runPass();

    expect(hashShotState).not.toHaveBeenCalled();
    expect(processStaleShot).not.toHaveBeenCalled();
    expect(reconcileThumbBlobs).not.toHaveBeenCalled();
  });

  it("returns quietly when no project is loaded or the scene id is unknown", async () => {
    sceneId = "missing-scene";
    await runPass();
    expect(processStaleShot).not.toHaveBeenCalled();
    expect(reconcileThumbBlobs).not.toHaveBeenCalled();

    const project = createProject("P");
    const scene = createScene("Kitchen");
    project.scenes.push(scene);
    sceneId = scene.id;
    useDocumentStore.getState().load(project);
    useDocumentStore.getState().close();

    await runPass();
    expect(processStaleShot).not.toHaveBeenCalled();
  });
});
