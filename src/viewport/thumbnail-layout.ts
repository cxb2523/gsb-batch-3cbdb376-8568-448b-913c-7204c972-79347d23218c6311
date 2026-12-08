import * as THREE from "three";

import { POSES, type Joint } from "@/domain/poses";
import type { StageObject } from "@/domain/types";

/**
 * Every articulated doll joint name DollMesh assigns, in the same order the
 * pose presets define them. The scene-graph node for a joint is named
 * `joint:<dollId>:<joint>` (see DollMesh.tsx); the root group is
 * `obj:<objectId>`.
 */
const JOINT_NAMES: readonly Joint[] = [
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

type TransformSnapshot = {
  visible: boolean;
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
};

/**
 * Temporarily reshapes the ONE live three.js scene graph into the layout of
 * a single shot: each set object's root gets the shot-resolved visibility,
 * position, yaw and uniform scale, and each doll's joint groups get the
 * shot-resolved pose rotations. Editor-only nodes (everything named with the
 * `helper:` prefix — the TransformControls gizmo wrapper and the selected
 * doll's gold ring, plus the debug grid) are hidden so they never reach a
 * thumbnail.
 *
 * The returned restore() puts every touched node back exactly as it was
 * (full position/Euler/scale/visible snapshots, not just the fields this
 * code writes), and restores helper visibility. The whole apply → render →
 * restore sequence is synchronous with no await in between, so the browser
 * can never paint the overridden layout on the live canvas and R3F's
 * demand-driven frame loop cannot interleave: the override exists only for
 * the duration of one synchronous gl.render() to an offscreen target.
 *
 * Nodes missing from the graph (a prop is not mounted yet, or a joint name
 * changed) are skipped rather than throwing: the thumbnail simply contains
 * whatever the live graph can represent, and restore still runs for all
 * nodes that were touched.
 */
export function applyShotLayout(
  scene3d: THREE.Scene,
  objects: readonly StageObject[]
): () => void {
  const restorers: Array<() => void> = [];

  for (const object of objects) {
    const root = scene3d.getObjectByName(`obj:${object.id}`);
    if (!root) continue;

    const rootSnapshot: TransformSnapshot = {
      visible: root.visible,
      position: root.position.clone(),
      rotation: root.rotation.clone(),
      scale: root.scale.clone(),
    };
    restorers.push(() => {
      root.visible = rootSnapshot.visible;
      root.position.copy(rootSnapshot.position);
      root.rotation.copy(rootSnapshot.rotation);
      root.scale.copy(rootSnapshot.scale);
    });

    root.visible = object.visible;
    root.position.set(
      object.transform.position[0],
      object.transform.position[1],
      object.transform.position[2]
    );
    // The document model only carries yaw; DollMesh/PrimitiveMesh bind only
    // rotation-y, so x/z stay at whatever the live node had (normally 0).
    root.rotation.y = object.transform.rotationY;
    root.scale.setScalar(object.transform.scale);

    if (object.kind !== "doll") continue;

    const pose = POSES[object.pose];
    for (const joint of JOINT_NAMES) {
      const jointNode = scene3d.getObjectByName(`joint:${object.id}:${joint}`);
      if (!jointNode) continue;

      const jointRotation = jointNode.rotation.clone();
      restorers.push(() => {
        jointNode.rotation.copy(jointRotation);
      });

      const [x, y, z] = pose[joint];
      jointNode.rotation.set(x, y, z);
    }
  }

  // Hide every editor/helper node for the capture. Collecting the snapshots
  // first and mutating afterwards keeps the snapshot true to the live state
  // even if a helper is nested inside a root we just reshaped.
  const helperSnapshots: Array<{ node: THREE.Object3D; visible: boolean }> = [];
  scene3d.traverse((node) => {
    if (node.name.startsWith("helper:")) {
      helperSnapshots.push({ node, visible: node.visible });
    }
  });
  for (const { node } of helperSnapshots) {
    node.visible = false;
  }
  restorers.push(() => {
    for (const { node, visible } of helperSnapshots) {
      node.visible = visible;
    }
  });

  return () => {
    // Reverse order is not strictly required because each snapshot is
    // independent, but it mirrors unwinding the nested overrides.
    for (let i = restorers.length - 1; i >= 0; i -= 1) {
      restorers[i]();
    }
  };
}
