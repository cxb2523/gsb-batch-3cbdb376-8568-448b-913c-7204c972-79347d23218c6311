import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { createDoll, createScene, createShot } from "@/domain/factories";
import { POSES, type Joint } from "@/domain/poses";
import type { StageObject } from "@/domain/types";
import { applyShotLayout } from "./thumbnail-layout";

const JOINT_NAMES: Joint[] = [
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

/** Builds the minimal scene graph DollMesh creates: a named root with one
 *  named group per joint plus an editor helper node. */
function buildDollGraph(dollId: string, options?: { rootYaw?: number; helperVisible?: boolean }) {
  const scene3d = new THREE.Scene();
  const root = new THREE.Group();
  root.name = `obj:${dollId}`;
  root.rotation.y = options?.rootYaw ?? 0;
  scene3d.add(root);

  const joints = new Map<Joint, THREE.Group>();
  for (const joint of JOINT_NAMES) {
    const node = new THREE.Group();
    node.name = `joint:${dollId}:${joint}`;
    root.add(node);
    joints.set(joint, node);
  }

  const helper = new THREE.Group();
  helper.name = "helper:gizmo";
  helper.visible = options?.helperVisible ?? true;
  scene3d.add(helper);

  const ring = new THREE.Mesh();
  ring.name = "helper:selection-ring";
  ring.visible = true;
  root.add(ring);

  return { scene3d, root, joints, helper, ring };
}

describe("applyShotLayout", () => {
  it("applies the shot-resolved transform, visibility and pose to the live graph", () => {
    const doll = createDoll();
    doll.pose = "stand";
    const graph = buildDollGraph(doll.id, { rootYaw: 0.25 });

    const shot = createShot("Shot 01");
    shot.overrides[doll.id] = {
      pose: "run",
      visible: false,
      transform: { position: [1.5, 0.25, -2], rotationY: 0.7, scale: 1.25 },
    };
    // Resolved shape the pass would hand the applier (resolveSceneAll output).
    const resolved: StageObject[] = [
      {
        ...doll,
        pose: shot.overrides[doll.id]!.pose!,
        visible: false,
        transform: shot.overrides[doll.id]!.transform!,
      },
    ];

    const restore = applyShotLayout(graph.scene3d, resolved);

    expect(graph.root.visible).toBe(false);
    expect(graph.root.position.x).toBeCloseTo(1.5);
    expect(graph.root.position.y).toBeCloseTo(0.25);
    expect(graph.root.position.z).toBeCloseTo(-2);
    expect(graph.root.rotation.y).toBeCloseTo(0.7);
    expect(graph.root.scale.x).toBeCloseTo(1.25);
    expect(graph.root.scale.y).toBeCloseTo(1.25);
    expect(graph.root.scale.z).toBeCloseTo(1.25);

    const runPose = POSES.run;
    for (const joint of JOINT_NAMES) {
      const node = graph.joints.get(joint)!;
      const [x, y, z] = runPose[joint];
      expect(node.rotation.x).toBeCloseTo(x);
      expect(node.rotation.y).toBeCloseTo(y);
      expect(node.rotation.z).toBeCloseTo(z);
    }

    // Editor-only nodes are hidden during the capture.
    expect(graph.helper.visible).toBe(false);
    expect(graph.ring.visible).toBe(false);

    restore();

    // Everything is back to the live screen's state, including the pre-existing
    // yaw and the helper visibility.
    expect(graph.root.visible).toBe(true);
    expect(graph.root.position.x).toBe(0);
    expect(graph.root.position.y).toBe(0);
    expect(graph.root.position.z).toBe(0);
    expect(graph.root.rotation.y).toBeCloseTo(0.25);
    expect(graph.root.scale.x).toBe(1);
    expect(graph.helper.visible).toBe(true);
    expect(graph.ring.visible).toBe(true);
    for (const joint of JOINT_NAMES) {
      const node = graph.joints.get(joint)!;
      expect(node.rotation.x).toBe(0);
      expect(node.rotation.y).toBe(0);
      expect(node.rotation.z).toBe(0);
    }
  });

  it("restores a joint that had a non-zero live rotation", () => {
    const doll = createDoll();
    const graph = buildDollGraph(doll.id);
    // The live on-screen doll is in "walk" (React had applied its pose).
    graph.joints.get("shoulderR")!.rotation.set(POSES.walk.shoulderR[0], 0, 0);

    const resolved: StageObject[] = [{ ...doll, pose: "sit" }];
    const restore = applyShotLayout(graph.scene3d, resolved);
    expect(graph.joints.get("hipL")!.rotation.x).toBeCloseTo(-Math.PI / 2);

    restore();
    expect(graph.joints.get("shoulderR")!.rotation.x).toBeCloseTo(POSES.walk.shoulderR[0]);
    expect(graph.joints.get("hipL")!.rotation.x).toBe(0);
  });

  it("leaves the graph untouched and does not throw when nodes are missing", () => {
    const scene = createScene("Kitchen");
    const doll = createDoll();
    scene.set.objects.push(doll);

    // Empty scene graph: the root and every joint are absent (e.g. a prop or
    // a graph whose nodes have not mounted yet).
    const scene3d = new THREE.Scene();
    expect(() => {
      const restore = applyShotLayout(scene3d, scene.set.objects);
      restore();
    }).not.toThrow();
  });

  it("only hides helper nodes that exist and restores their prior visibility", () => {
    const scene3d = new THREE.Scene();
    const gizmo = new THREE.Group();
    gizmo.name = "helper:gizmo";
    gizmo.visible = false; // already hidden by React (read-only / no target)
    scene3d.add(gizmo);

    const restore = applyShotLayout(scene3d, []);
    expect(gizmo.visible).toBe(false);
    restore();
    expect(gizmo.visible).toBe(false);
  });
});
