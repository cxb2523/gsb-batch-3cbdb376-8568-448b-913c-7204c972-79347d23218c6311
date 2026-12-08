// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { createInteractionField } from '../src/three/interactionField';

function textureData(texture: { image: { data: unknown } }): Float32Array {
  return texture.image.data as Float32Array;
}

function deformationData(texture: { image: { data: unknown } }): Uint8Array {
  return texture.image.data as Uint8Array;
}

function cellBase(
  field: ReturnType<typeof createInteractionField>,
  x: number,
  z: number,
): number {
  const column = Math.max(0, Math.min(
    field.gridColumns - 1,
    Math.floor((x - field.config.minX) / field.config.cellSize),
  ));
  const row = Math.max(0, Math.min(
    field.gridRows - 1,
    Math.floor((z - field.config.minZ) / field.config.cellSize),
  ));
  return (row * field.gridColumns + column) * 4;
}

describe('interaction field', () => {
  it('accumulates live bodies and a bounded wake into one deformation field', () => {
    const field = createInteractionField({
      minX: -10,
      maxX: 10,
      minZ: -10,
      maxZ: 10,
      maxBodies: 2,
      ghostsPerBody: 3,
      ghostBirthDuration: 0.1,
    });
    field.update(0.11, [{ slot: 0, x: -2, z: 0, heading: 0 }]);
    field.update(0.11, [{ slot: 0, x: 2, z: 0, heading: 0 }]);
    const records = textureData(field.interactors);
    const deformation = deformationData(field.deformation);
    expect(records[0]).toBe(2);
    // Ring semantics: the oldest slot is overwritten at the exact crossing, so
    // the wake begins minGhostDistance behind the body rather than at the
    // first-frame anchor, and the trail never duplicates or skips a sample.
    const wakeX: number[] = [];
    for (let index = 1; index < field.activeInteractorCount; index++) {
      wakeX.push(records[index * 4]!);
    }
    expect(wakeX.length).toBeGreaterThan(0);
    expect(Math.min(...wakeX)).toBeGreaterThan(-2);
    for (const x of wakeX) {
      expect(x).toBeGreaterThanOrEqual(-2 - 0.58);
      expect(x).toBeLessThan(2);
    }
    expect([...deformation].some((value, index) => index % 4 === 3 && value > 0)).toBe(true);
    expect(records.length).toBe(2 * 4 * 4);
    field.dispose();
  });

  it('clears the grid and trails on reset', () => {
    const field = createInteractionField({
      minX: -4,
      maxX: 4,
      minZ: -4,
      maxZ: 4,
      maxBodies: 1,
      ghostsPerBody: 1,
    });
    field.update(0.2, [{ slot: 0, x: 1, z: 1, heading: 0 }]);
    field.reset();
    expect([...textureData(field.interactors)].every((value) => value === 0)).toBe(true);
    const deformation = deformationData(field.deformation);
    for (let base = 0; base < deformation.length; base += 4) {
      expect([...deformation.slice(base, base + 4)]).toEqual([128, 128, 128, 0]);
    }
    field.dispose();
  });

  it('never accumulates ghosts under a stationary body', () => {
    const field = createInteractionField({
      minX: -4,
      maxX: 4,
      minZ: -4,
      maxZ: 4,
      maxBodies: 1,
      ghostsPerBody: 6,
      ghostBirthDuration: 0.1,
      minGhostDistance: 0.5,
      maxAge: 0.4,
    });
    field.update(0.11, [{ slot: 0, x: 2, z: -1, heading: 0.4 }]);
    const initialDeformation = deformationData(field.deformation).slice();
    expect(field.activeInteractorCount).toBe(1);
    for (let sample = 0; sample < 20; sample++) {
      field.update(0.11, [{ slot: 0, x: 2, z: -1, heading: 0.4 }]);
      expect(field.activeInteractorCount).toBe(1);
      expect(deformationData(field.deformation)).toEqual(initialDeformation);
    }
    field.dispose();
  });

  it('drops an old wake from the active grid after maxAge', () => {
    const field = createInteractionField({
      minX: -10,
      maxX: 10,
      minZ: -10,
      maxZ: 10,
      maxBodies: 1,
      ghostsPerBody: 3,
      ghostBirthDuration: 0.1,
      maxAge: 0.3,
    });
    field.update(0.11, [{ slot: 0, x: -3, z: 0, heading: 0 }]);
    field.update(0.11, [{ slot: 0, x: 3, z: 0, heading: 0 }]);
    field.update(0.31, [{ slot: 0, x: 3, z: 0, heading: 0 }]);
    const oldBase = cellBase(field, -3, 0);
    const liveBase = cellBase(field, 3, 0);
    const deformation = deformationData(field.deformation);
    expect(deformation[oldBase + 3]).toBe(0);
    expect(deformation[liveBase + 3]).toBeGreaterThan(0);
    field.dispose();
  });

  it('keeps longitudinal push direction stable as a body crosses a blade', () => {
    const field = createInteractionField({
      minX: -2,
      maxX: 2,
      minZ: -2,
      maxZ: 2,
      cellSize: 0.5,
      maxBodies: 1,
      ghostsPerBody: 0,
    });
    const target = cellBase(field, 0.25, 0.25);
    field.update(1 / 60, [{ slot: 0, x: -0.5, z: 0, heading: 0 }]);
    const beforeCrossing = deformationData(field.deformation)[target]!;
    field.update(1 / 60, [{ slot: 0, x: 0.5, z: 0, heading: 0 }]);
    const afterCrossing = deformationData(field.deformation)[target]!;
    expect(beforeCrossing).toBeGreaterThan(128);
    expect(afterCrossing).toBeGreaterThan(128);
    field.dispose();
  });

  it('never reactivates a settled cell after recovery begins', () => {
    const field = createInteractionField({
      minX: -5,
      maxX: 5,
      minZ: -3,
      maxZ: 3,
      cellSize: 0.25,
      maxBodies: 1,
      ghostsPerBody: 32,
      minGhostDistance: 0.2,
      ghostBirthDuration: 0.08,
      maxAge: 1,
    });
    field.update(0, [{ slot: 0, x: -2, z: 0, heading: 0 }]);
    for (let frame = 1; frame <= 60; frame++) {
      field.update(1 / 60, [{ slot: 0, x: -2 + frame / 15, z: 0, heading: 0 }]);
    }

    const target = cellBase(field, 0, 0);
    const recovery: number[] = [];
    for (let frame = 0; frame < 75; frame++) {
      field.update(1 / 60, [{ slot: 0, x: 2, z: 0, heading: 0 }]);
      recovery.push(deformationData(field.deformation)[target + 3]!);
    }
    expect(recovery[0]).toBeGreaterThan(0);
    for (let index = 1; index < recovery.length; index++) {
      expect(recovery[index]).toBeLessThanOrEqual(recovery[index - 1]!);
    }
    const settledAt = recovery.indexOf(0);
    expect(settledAt).toBeGreaterThan(0);
    expect(recovery.slice(settledAt).every((value) => value === 0)).toBe(true);
    field.dispose();
  });

  it('deposits the same evenly spaced wake at 30, 60, and 120 Hz', () => {
    const run = (hz: number): number[] => {
      const field = createInteractionField({
        minX: -4,
        maxX: 4,
        minZ: -4,
        maxZ: 4,
        maxBodies: 1,
        ghostsPerBody: 12,
        minGhostDistance: 0.25,
        ghostBirthDuration: 0.08,
        maxAge: 3,
      });
      field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0 }]);
      const dt = 1 / hz;
      for (let frame = 1; frame <= hz; frame++) {
        field.update(dt, [{ slot: 0, x: frame * dt * 2, z: 0, heading: 0 }]);
      }
      const records = textureData(field.interactors);
      const wake: number[] = [];
      for (let index = 1; index < field.activeInteractorCount; index++) {
        // A sample on this exact frame is still at zero birth weight. Compare
        // the visible wake after the shared birth interval instead.
        if (records[index * 4 + 3]! >= 0.08) {
          wake.push(Number(records[index * 4]!.toFixed(4)));
        }
      }
      field.dispose();
      return wake.sort((a, b) => a - b);
    };

    const at30 = run(30);
    const at60 = run(60);
    const at120 = run(120);
    expect(at30).toEqual(at60);
    expect(at60).toEqual(at120);
    expect(at60.length).toBeGreaterThanOrEqual(7);
    for (let index = 1; index < at60.length; index++) {
      expect(at60[index]! - at60[index - 1]!).toBeCloseTo(0.25, 3);
    }
  });

  it('lets a departed body wake recover on its own until it reaches exact zero', () => {
    const field = createInteractionField({
      minX: -5,
      maxX: 5,
      minZ: -3,
      maxZ: 3,
      cellSize: 0.25,
      maxBodies: 1,
      ghostsPerBody: 32,
      minGhostDistance: 0.2,
      ghostBirthDuration: 0.08,
      maxAge: 1,
    });
    field.update(0, [{ slot: 0, x: -2, z: 0, heading: 0 }]);
    for (let frame = 1; frame <= 60; frame++) {
      field.update(1 / 60, [{ slot: 0, x: -2 + frame / 15, z: 0, heading: 0 }]);
    }

    // One cell owned by a single deposited sample, so its alpha traces that
    // sample's recovery curve directly rather than a max of overlapping ones.
    const target = cellBase(field, 0, 0);
    field.update(1 / 60, [{ slot: 0, x: 2.1, z: 0, heading: 0 }]);
    const influenceAtDeparture = deformationData(field.deformation)[target + 3]!;
    expect(influenceAtDeparture).toBeGreaterThan(0);

    // The slot is absent from every subsequent snapshot. The wake must keep
    // rendering (no instant clear) and follow the monotonic recovery curve.
    const recovery: number[] = [];
    for (let frame = 0; frame < 75; frame++) {
      field.update(1 / 60, []);
      recovery.push(deformationData(field.deformation)[target + 3]!);
    }
    expect(recovery[0]).toBeGreaterThan(0);
    for (let index = 1; index < recovery.length; index++) {
      expect(recovery[index]).toBeLessThanOrEqual(recovery[index - 1]!);
    }
    const settledAt = recovery.indexOf(0);
    expect(settledAt).toBeGreaterThan(0);
    expect(recovery.slice(settledAt).every((value) => value === 0)).toBe(true);
    field.dispose();
  });

  it('purges the previous occupant wake when a slot is reused after an absence', () => {
    const field = createInteractionField({
      minX: -6,
      maxX: 6,
      minZ: -4,
      maxZ: 4,
      cellSize: 0.25,
      maxBodies: 1,
      ghostsPerBody: 8,
      minGhostDistance: 0.3,
      ghostBirthDuration: 0.05,
      maxAge: 2,
    });
    field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0 }]);
    for (let frame = 1; frame <= 24; frame++) {
      field.update(1 / 60, [{ slot: 0, x: -2 + frame / 10, z: 0, heading: 0 }]);
    }
    const leftBehind = cellBase(field, -1, 0);
    expect(deformationData(field.deformation)[leftBehind + 3]).toBeGreaterThan(0);

    // One frame without the body, then a new occupant appears at a distant spot
    // before the old wake could have aged out (maxAge is 2 s).
    field.update(1 / 60, []);
    field.update(1 / 60, [{ slot: 0, x: 3, z: 0, heading: Math.PI }]);
    expect(deformationData(field.deformation)[leftBehind + 3]).toBe(0);

    const records = textureData(field.interactors);
    for (let index = 0; index < field.activeInteractorCount; index++) {
      expect(records[index * 4]!).toBeGreaterThan(2);
    }
    field.dispose();
  });

  it('purges immediately when the caller reports a new epoch on an occupied slot', () => {
    const field = createInteractionField({
      minX: -8,
      maxX: 8,
      minZ: -6,
      maxZ: 6,
      cellSize: 0.25,
      maxBodies: 1,
      ghostsPerBody: 8,
      minGhostDistance: 0.3,
      ghostBirthDuration: 0.05,
      maxAge: 4,
    });
    field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0, epoch: 100 }]);
    for (let frame = 1; frame <= 24; frame++) {
      field.update(1 / 60, [
        { slot: 0, x: frame / 10, z: 0, heading: 0, epoch: 100 },
      ]);
    }
    const oldLane = cellBase(field, 1, 0);
    expect(deformationData(field.deformation)[oldLane + 3]).toBeGreaterThan(0);

    // Back-to-back occupant swap: the slot never goes absent. The new body
    // starts far enough away that its live footprint cannot reach the old lane
    // (default footprint influence is about 2.28 m).
    field.update(1 / 60, [{ slot: 0, x: 5.5, z: 0, heading: Math.PI, epoch: 200 }]);
    expect(deformationData(field.deformation)[oldLane + 3]).toBe(0);
    const records = textureData(field.interactors);
    for (let index = 0; index < field.activeInteractorCount; index++) {
      expect(records[index * 4]!).toBeGreaterThan(3);
    }

    // Continued movement under the new epoch cannot resurrect the old lane.
    for (let frame = 0; frame < 30; frame++) {
      field.update(1 / 60, [
        { slot: 0, x: 5.6 + frame / 30, z: 0, heading: Math.PI, epoch: 200 },
      ]);
      expect(deformationData(field.deformation)[oldLane + 3]).toBe(0);
    }
    field.dispose();
  });

  it('keeps two bodies on different slots from inheriting each other wake', () => {
    const field = createInteractionField({
      minX: -8,
      maxX: 8,
      minZ: -8,
      maxZ: 8,
      cellSize: 0.25,
      maxBodies: 2,
      ghostsPerBody: 6,
      minGhostDistance: 0.3,
      ghostBirthDuration: 0.05,
      maxAge: 2,
    });
    field.update(0, [
      { slot: 0, x: -4, z: 4, heading: 0 },
      { slot: 1, x: -4, z: -4, heading: 0 },
    ]);
    for (let frame = 1; frame <= 30; frame++) {
      field.update(1 / 60, [
        { slot: 0, x: -4 + frame / 10, z: 4, heading: 0 },
        { slot: 1, x: -4 + frame / 10, z: -4, heading: 0 },
      ]);
    }
    // Body A leaves. Body B keeps moving in its own lane. A's lane must still
    // decay on its own and B (8 m away, well past footprint influence) can
    // never take A's wake over.
    const laneA = cellBase(field, -2, 4);
    field.update(1 / 60, [{ slot: 1, x: -0.5, z: -4, heading: 0 }]);
    const influenceA = deformationData(field.deformation)[laneA + 3]!;
    expect(influenceA).toBeGreaterThan(0);
    for (let frame = 0; frame < 150; frame++) {
      field.update(1 / 60, [{ slot: 1, x: -0.4 + frame / 30, z: -4, heading: 0 }]);
    }
    // A's wake aged past maxAge while B stayed active; B never took it over.
    expect(deformationData(field.deformation)[laneA + 3]).toBe(0);
    field.dispose();
  });

  it('produces identical wake positions and bend directions through ring wrap at any frame rate', () => {
    const run = (hz: number) => {
      const field = createInteractionField({
        minX: -4,
        maxX: 14,
        minZ: -4,
        maxZ: 4,
        maxBodies: 1,
        ghostsPerBody: 4,
        minGhostDistance: 0.4,
        ghostBirthDuration: 0.05,
        maxAge: 3,
      });
      field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0 }]);
      const dt = 1 / hz;
      for (let frame = 1; frame <= hz; frame++) {
        field.update(dt, [{ slot: 0, x: frame * dt * 4, z: 0, heading: 0 }]);
      }
      const records = textureData(field.interactors);
      const wake: Array<{ x: number; bend: number }> = [];
      for (let index = 0; index < field.activeInteractorCount; index++) {
        // Record 0 is the live body (age 0); every age-bearing record is a
        // ring sample owned by this frame.
        if (records[index * 4 + 3]! > 0) {
          wake.push({
            x: Number(records[index * 4]!.toFixed(4)),
            bend: Number(records[index * 4 + 2]!.toFixed(4)),
          });
        }
      }
      field.dispose();
      return wake.sort((a, b) => a.x - b.x);
    };

    const at30 = run(30);
    const at60 = run(60);
    const at120 = run(120);
    expect(at30).toEqual(at60);
    expect(at60).toEqual(at120);
    // The body travels 4 m through a 4-sample ring (1.6 m of trail), so the
    // ring wraps many times; every frame rate must still show all four slots.
    expect(at60.length).toBe(4);
    for (let index = 1; index < at60.length; index++) {
      expect(at60[index]!.x - at60[index - 1]!.x).toBeCloseTo(0.4, 3);
    }
    // Heading 0 bends along +x, so the encoded horizontal component must stay
    // positive for every sample regardless of how the ring was traversed.
    for (const sample of at60) {
      expect(Math.cos(sample.bend)).toBeGreaterThan(0);
    }
  });

  it('bounds live record counts and clears deformation after minutes of churn', () => {
    const field = createInteractionField({
      minX: -8,
      maxX: 8,
      minZ: -8,
      maxZ: 8,
      cellSize: 0.5,
      maxBodies: 4,
      ghostsPerBody: 8,
      minGhostDistance: 0.4,
      ghostBirthDuration: 0.08,
      maxAge: 0.6,
    });
    const hardCap = 4 * 9;
    let observedMax = 0;
    // 8 simulated minutes at 60 Hz, with bodies repeatedly arriving, moving,
    // and leaving so trails and slots are constantly retired and reused.
    for (let frame = 0; frame < 60 * 480; frame++) {
      const t = frame / 60;
      const bodies = [];
      for (let slot = 0; slot < 4; slot++) {
        // Each slot drops out for one second out of every four.
        if (((t + slot) % 4) < 3) {
          const phase = t * 1.5 + slot * 2.1;
          bodies.push({
            slot,
            x: Math.sin(phase) * 5,
            z: Math.cos(phase * 0.8) * 5,
            heading: phase,
          });
        }
      }
      field.update(1 / 60, bodies);
      observedMax = Math.max(observedMax, field.activeInteractorCount);
      expect(field.activeInteractorCount).toBeLessThanOrEqual(hardCap);
    }
    expect(observedMax).toBeGreaterThan(0);

    // Settle past the longest possible wake lifetime with nobody present.
    for (let frame = 0; frame < 60; frame++) field.update(1 / 60, []);
    expect(field.activeInteractorCount).toBe(0);
    const deformation = deformationData(field.deformation);
    for (let base = 0; base < deformation.length; base += 4) {
      expect([...deformation.slice(base, base + 4)]).toEqual([128, 128, 128, 0]);
    }
    field.dispose();
  });
});
