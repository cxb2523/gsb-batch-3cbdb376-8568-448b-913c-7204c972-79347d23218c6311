import { useEffect, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";

import { useDocumentStore } from "@/state/document-store";
import { ThumbnailCoordinator } from "@/viewport/thumbnail-coordinator";
import { createThumbnailPass, THUMBNAIL_DEBOUNCE_MS } from "@/viewport/thumbnail-pass";
import type { Scene } from "@/domain/types";

/**
 * Mounted once inside the stage Canvas (see StageCanvas). It owns the single
 * coalescing thumbnail coordinator for this Canvas/renderer lifetime:
 *  - Every change to the mounted scene (the `scene` prop is a fresh Immer
 *    snapshot after each edit) requests a reconciliation; the coordinator
 *    debounces bursts and serializes passes so only one thumbnail renders at
 *    a time and late requests merge into one follow-up.
 *  - A read-only tab never schedules a pass (and the pass re-checks the flag
 *    before touching the renderer or IndexedDB), so it neither draws nor
 *    writes; the strip keeps showing the thumbnails already in storage.
 *
 * The component renders nothing itself; all work happens through the
 * coordinator and the shared R3F renderer/scene.
 */
export function ThumbnailWorker({ scene, sceneId }: { scene: Scene; sceneId: string }) {
  const { gl, scene: scene3d } = useThree();
  const readOnly = useDocumentStore((s) => s.readOnly);
  const sceneIdRef = useRef(sceneId);
  useEffect(() => {
    sceneIdRef.current = sceneId;
  }, [sceneId]);

  const [coordinator, setCoordinator] = useState<ThumbnailCoordinator | null>(null);

  useEffect(() => {
    const instance = new ThumbnailCoordinator({
      debounceMs: THUMBNAIL_DEBOUNCE_MS,
      runPass: createThumbnailPass({ gl, scene3d, getSceneId: () => sceneIdRef.current }),
    });
    setCoordinator(instance);
    return () => {
      instance.dispose();
      setCoordinator(null);
    };
  }, [gl, scene3d]);

  useEffect(() => {
    if (!coordinator || readOnly) return;
    coordinator.request();
  }, [coordinator, scene, readOnly]);

  return null;
}
