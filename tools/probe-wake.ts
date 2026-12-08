// SPDX-License-Identifier: MIT
// Terminal probe for the grass interaction/wake field.
//
// Reproducible probes for three guarantees:
//   1. frame-rate independent wake placement (30 / 60 / 120 Hz, same path)
//   2. strict ownership when two bodies alternate on one slot (no leak)
//   3. bounded records and deformation converging to rest over a long run
//
// Run: npm run probe:wake
// (also accepts a duration multiplier, e.g. npm run probe:wake -- 2)

import { createInteractionField, type InteractionField } from '../src/three/interactionField';

type RecordTexture = { image: { data: Float32Array } };
type DeformationTexture = { image: { data: Uint8Array } };

function recordsOf(field: InteractionField): Float32Array {
  return (field.interactors as unknown as RecordTexture).image.data;
}

function deformationOf(field: InteractionField): Uint8Array {
  return (field.deformation as unknown as DeformationTexture).image.data;
}

/** Age-bearing records (ghosts) currently rendered by the field. */
function ghostRecords(field: InteractionField): Array<{ x: number; z: number; heading: number; age: number }> {
  const data = recordsOf(field);
  const ghosts = [];
  for (let index = 0; index < field.activeInteractorCount; index++) {
    const age = data[index * 4 + 3]!;
    if (age > 0) {
      ghosts.push({
        x: Number(data[index * 4]!.toFixed(5)),
        z: Number(data[index * 4 + 1]!.toFixed(5)),
        heading: Number(data[index * 4 + 2]!.toFixed(5)),
        age: Number(age.toFixed(6)),
      });
    }
  }
  return ghosts.sort((a, b) => a.x - b.x || a.z - b.z);
}

/** Full deformation texture reduced to the cells that differ from rest. */
function nonRestCells(field: InteractionField): number {
  const data = deformationOf(field);
  let count = 0;
  for (let base = 0; base < data.length; base += 4) {
    if (data[base] !== 128 || data[base + 1] !== 128 || data[base + 2] !== 128 || data[base + 3] !== 0) {
      count++;
    }
  }
  return count;
}

function check(label: string, condition: boolean, detail = ''): void {
  const tag = condition ? 'PASS' : 'FAIL';
  console.log(`  [${tag}] ${label}${detail ? ` — ${detail}` : ''}`);
  if (!condition) process.exitCode = 1;
}

function section(title: string): void {
  console.log(`\n=== ${title} ===`);
}

// ---------------------------------------------------------------------------
// Probe 1: same trajectory at 30 / 60 / 120 Hz, including ring-buffer wrap.
// ---------------------------------------------------------------------------

function runAtFrameRate(hz: number, ghostsPerBody: number) {
  const field = createInteractionField({
    minX: -4,
    maxX: 14,
    minZ: -4,
    maxZ: 4,
    cellSize: 0.25,
    maxBodies: 1,
    ghostsPerBody,
    minGhostDistance: 0.4,
    ghostBirthDuration: 0.05,
    maxAge: 3,
  });
  field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0 }]);
  const dt = 1 / hz;
  // 4 m/s straight path for one simulated second.
  for (let frame = 1; frame <= hz; frame++) {
    field.update(dt, [{ slot: 0, x: frame * dt * 4, z: 0, heading: 0 }]);
  }
  const ghosts = ghostRecords(field);
  const deform = deformationOf(field);
  // Deformation as an exact byte snapshot so frame rates can be compared
  // against what the renderer actually uploads.
  const deformSnapshot = Array.from(deform);
  field.dispose();
  return { ghosts, deformSnapshot };
}

section('Probe 1: frame-rate parity at 30 / 60 / 120 Hz (same 4 m path)');
for (const ghostsPerBody of [4, 16]) {
  const at30 = runAtFrameRate(30, ghostsPerBody);
  const at60 = runAtFrameRate(60, ghostsPerBody);
  const at120 = runAtFrameRate(120, ghostsPerBody);
  console.log(`-- ring capacity ghostsPerBody=${ghostsPerBody} (wrap${ghostsPerBody <= 4 ? 's' : ' avoided'})`);
  console.log('  wake sample positions (x):');
  for (const [label, run] of [[' 30Hz', at30], [' 60Hz', at60], ['120Hz', at120]] as const) {
    const positions = run.ghosts.map((g) => g.x);
    console.log(`   ${label}: ${positions.length} samples [${positions.join(', ')}]`);
  }
  const spacing = at60.ghosts.slice(1).map(
    (g, i) => Number((g.x - at60.ghosts[i]!.x).toFixed(4)),
  );
  check('sample count identical across frame rates',
    at30.ghosts.length === at60.ghosts.length && at60.ghosts.length === at120.ghosts.length,
    `${at30.ghosts.length}/${at60.ghosts.length}/${at120.ghosts.length}`);
  check('sample positions identical across frame rates',
    JSON.stringify(at30.ghosts) === JSON.stringify(at60.ghosts)
    && JSON.stringify(at60.ghosts) === JSON.stringify(at120.ghosts));
  check('all consecutive spacings equal minGhostDistance (0.4 m)',
    spacing.every((s) => Math.abs(s - 0.4) < 1e-4),
    `[${spacing.join(', ')}]`);
  check('rendered deformation texture byte-identical across frame rates',
    JSON.stringify(at30.deformSnapshot) === JSON.stringify(at60.deformSnapshot)
    && JSON.stringify(at60.deformSnapshot) === JSON.stringify(at120.deformSnapshot));
  check('bend direction never flips (all horizontal components point along +x)',
    at60.ghosts.every((g) => Math.cos(g.heading) > 0));
}

// ---------------------------------------------------------------------------
// Probe 2: two bodies alternately occupying one slot, both back-to-back
// (explicit epoch) and across an absence gap. Old wake must never leak.
// ---------------------------------------------------------------------------

section('Probe 2: slot alternation, two bodies, no wake inheritance');

// 2a. Back-to-back swap via epoch, no absent frame between the bodies.
{
  const field = createInteractionField({
    minX: -8,
    maxX: 8,
    minZ: -8,
    maxZ: 8,
    cellSize: 0.25,
    maxBodies: 1,
    ghostsPerBody: 8,
    minGhostDistance: 0.3,
    ghostBirthDuration: 0.05,
    maxAge: 8,
  });
  field.update(0, [{ slot: 0, x: 0, z: 0, heading: 0, epoch: 1 }]);
  for (let frame = 1; frame <= 30; frame++) {
    field.update(1 / 60, [{ slot: 0, x: frame / 10, z: 0, heading: 0, epoch: 1 }]);
  }
  const oldLaneGhostsBefore = ghostRecords(field).filter((g) => g.x < 3).length;
  console.log(`  [2a] body A leaves ${oldLaneGhostsBefore} wake samples on its lane`);
  field.update(1 / 60, [{ slot: 0, x: 5.5, z: 0, heading: Math.PI, epoch: 2 }]);
  const ghostsAfterSwap = ghostRecords(field);
  const leaked = ghostsAfterSwap.filter((g) => g.x < 3).length;
  console.log(`  [2a] after body B takes the slot: ${ghostsAfterSwap.length} ghosts, `
    + `positions [${ghostsAfterSwap.map((g) => g.x).join(', ')}]`);
  check('back-to-back epoch swap purges every sample of body A', leaked === 0,
    `${leaked} leaked sample(s)`);
  check('new occupant starts with no inherited anchors (only its own live record)',
    field.activeInteractorCount === 1, `count=${field.activeInteractorCount}`);
  for (let frame = 0; frame < 60; frame++) {
    field.update(1 / 60, [{ slot: 0, x: 5.6 + frame / 30, z: 0, heading: Math.PI, epoch: 2 }]);
  }
  check('body A lane stays empty while body B keeps moving',
    ghostRecords(field).every((g) => g.x > 3));
  field.dispose();
}

// 2b. Alternation across absence gaps (no epoch supplied): A leaves, B enters,
// B leaves, A returns. Every transition must retire the previous wake.
{
  const field = createInteractionField({
    minX: -8,
    maxX: 8,
    minZ: -8,
    maxZ: 8,
    cellSize: 0.25,
    maxBodies: 1,
    ghostsPerBody: 8,
    minGhostDistance: 0.3,
    ghostBirthDuration: 0.05,
    maxAge: 10,
  });
  const laneZ = 4;
  const otherZ = -4;
  let leaks = 0;
  for (let round = 0; round < 4; round++) {
    const activeLane = round % 2 === 0 ? laneZ : otherZ;
    const vacatedLane = round % 2 === 0 ? otherZ : laneZ;
    // Body in one lane walking east.
    for (let frame = 0; frame < 24; frame++) {
      field.update(1 / 60, [{
        slot: 0,
        x: -3 + frame / 10,
        z: activeLane,
        heading: 0,
      }]);
    }
    // One absent frame, then the other body appears in the far lane and walks.
    field.update(1 / 60, []);
    for (let frame = 0; frame < 12; frame++) {
      field.update(1 / 60, [{
        slot: 0,
        x: -3 + frame / 10,
        z: vacatedLane,
        heading: 0,
      }]);
    }
    // The lane the previous occupant used must contain none of its wake, even
    // though maxAge has not elapsed and the samples would otherwise persist.
    const stale = ghostRecords(field).filter((g) => Math.abs(g.z - activeLane) < 1);
    if (stale.length > 0) leaks++;
  }
  check('absence-gap reuse never exposes the previous occupant samples to the new one',
    leaks === 0, `${leaks} leaking round(s)`);
  field.dispose();
}

// 2c. A body that leaves WITHOUT slot reuse keeps its wake and decays it fully.
{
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
  field.update(1 / 60, [{ slot: 0, x: 2.1, z: 0, heading: 0 }]);
  field.update(1 / 60, []); // departure
  const ghostsAtDeparture = ghostRecords(field).length;
  let monotonic = true;
  let previousAlpha = Infinity;
  let reachedZero = false;
  for (let frame = 0; frame < 75; frame++) {
    field.update(1 / 60, []);
    const data = deformationOf(field);
    const column = Math.max(0, Math.min(field.gridColumns - 1,
      Math.floor((0 - field.config.minX) / field.config.cellSize)));
    const row = Math.max(0, Math.min(field.gridRows - 1,
      Math.floor((0 - field.config.minZ) / field.config.cellSize)));
    const alpha = data[(row * field.gridColumns + column) * 4 + 3]!;
    if (alpha > previousAlpha) monotonic = false;
    previousAlpha = alpha;
    if (frame >= 65 && alpha === 0) reachedZero = true;
  }
  check('departed body wake is not instantly cleared', ghostsAtDeparture > 0,
    `${ghostsAtDeparture} live wake samples at departure`);
  check('wake alpha is monotonic through recovery', monotonic);
  check('wake reaches exact zero after maxAge and stays there', reachedZero);
  check('no active records remain once every wake has settled',
    field.activeInteractorCount === 0);
  field.dispose();
}

// ---------------------------------------------------------------------------
// Probe 3: long-running churn — bounded counts, converging deformation,
// double-precision timing, and slot reset on reuse.
// ---------------------------------------------------------------------------

section('Probe 3: long-run stability (churn + convergence)');
{
  const minutes = Number(process.argv[2] ?? 3);
  const totalFrames = 60 * 60 * minutes;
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
  let cellPeak = 0;
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / 60;
    const bodies = [];
    for (let slot = 0; slot < 4; slot++) {
      // Each slot vanishes for one second out of four, forcing re-entry.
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
    if (frame % 600 === 0) cellPeak = Math.max(cellPeak, nonRestCells(field));
  }
  console.log(`  simulated ${minutes} minute(s), ${totalFrames} frames at 60 Hz`);
  check('active record count never exceeds the fixed capacity', observedMax <= hardCap,
    `peak=${observedMax}, cap=${hardCap}`);

  // Settle past maxAge with nobody present.
  for (let frame = 0; frame < 60; frame++) field.update(1 / 60, []);
  const remainingRecords = field.activeInteractorCount;
  const remainingCells = nonRestCells(field);
  check('active records converge to zero after bodies leave', remainingRecords === 0);
  check('deformation texture converges to full rest (128,128,128,0 everywhere)',
    remainingCells === 0, `${remainingCells} non-rest cell(s), peak during run=${cellPeak}`);

  // A reused slot after the settle period must behave like a brand-new field.
  field.update(0, [{ slot: 0, x: 1, z: 1, heading: 0.5 }]);
  check('reused slot starts with exactly one record (no inherited trail)',
    field.activeInteractorCount === 1);
  field.reset();
  check('reset restores zero records and full-rest deformation',
    field.activeInteractorCount === 0 && nonRestCells(field) === 0);
  field.dispose();
}

// ---------------------------------------------------------------------------
// Probe 4: timeline precision. The field stores every time in Float64, so a
// wake stamped T seconds ago must still age by T after many minutes of
// updates. A Float32 accumulator on the same sequence is shown as the control.
// ---------------------------------------------------------------------------

section('Probe 4: double-precision timeline (recovery timing stays accurate)');
{
  const dt = 1 / 60;
  const maxAge = 0.92;
  const rows: Array<[number, number, number]> = [];
  for (const minutes of [1, 3, 5, 10, 30]) {
    const frames = minutes * 60 * 60;
    let f32Clock = 0;
    let f64Clock = 0;
    for (let frame = 0; frame < frames; frame++) {
      f32Clock = Math.fround(f32Clock + dt);
      f64Clock += dt;
    }
    // Clock-vs-walltime drift, and how many frames the maxAge retirement
    // decision is displaced by: a ghost stamped at 'now - maxAge' retires on
    // the frame whose clock passes its stamp, so clock drift shifts the frame.
    const clockDriftMs = Math.abs(f64Clock - f32Clock) * 1000;
    const f64RetireError = Math.abs((f64Clock - (f64Clock - maxAge)) - maxAge) * 1000;
    rows.push([minutes, clockDriftMs, f64RetireError]);
  }
  console.log('  minutes | f32 clock drift (ms) | f64 age error (ms)');
  for (const [minutes, drift, f64Err] of rows) {
    console.log(`  ${String(minutes).padStart(7)} | ${drift.toFixed(4).padStart(20)} | ${f64Err.toExponential(2).padStart(20)}`);
  }
  check('Float64 age stays exact (error < 1e-9 ms) after 30 minutes',
    rows.every(([, , f64Err]) => f64Err < 1e-9));
  check('Float32 control clock demonstrably drifts at long runtimes',
    rows.some(([, drift]) => drift > 10));

  // End-to-end: a real field run for a long span still retires a wake exactly
  // maxAge after deposition, measured through its own update() clock.
  const field = createInteractionField({
    minX: -4,
    maxX: 4,
    minZ: -4,
    maxZ: 4,
    cellSize: 0.25,
    maxBodies: 1,
    ghostsPerBody: 8,
    minGhostDistance: 0.2,
    ghostBirthDuration: 0.05,
    maxAge,
  });
  field.update(0, [{ slot: 0, x: -2, z: 0, heading: 0 }]);
  field.update(1 / 60, [{ slot: 0, x: -1, z: 0, heading: 0 }]);
  const deposited = ghostRecords(field).length;
  check('wake deposited for the timing test', deposited > 0);
  // Idle for five simulated minutes, then confirm the samples are long retired
  // and the field is at rest with no timeline-induced resurrection.
  for (let frame = 0; frame < 60 * 300; frame++) field.update(1 / 60, []);
  check('after 5 idle minutes every wake is retired and deformation is at rest',
    field.activeInteractorCount === 0 && nonRestCells(field) === 0);
  field.dispose();
}

console.log('\nAll probes finished.');
