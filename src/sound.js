// The sound of each spell, made in code: one stereo track per spell, exactly as long as its loop. Every sound
// belongs to something on screen (a fist on stone, a bolt landing, a lance of ice breaking); there is no music
// and no bed of noise under it. Plain arrays and maths only, so a worker can render them while the page loads.
import { PLACE, SPELLS, ORDER, AHEAD, REACH, lampLayout } from './stage.js';

export const SR = 44100;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const rng = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

// ---- where a thing is heard from the camera: left/right, and how near
const CAM = PLACE.camera;
const FWD = (() => { const v = PLACE.look.map((c, i) => c - CAM[i]), l = Math.hypot(...v); return v.map((c) => c / l); })();
const RIGHT = (() => { const v = [-FWD[2], 0, FWD[0]], l = Math.hypot(...v); return v.map((c) => c / l); })();
function hear(p) {
  const v = [p[0] - CAM[0], p[1] - CAM[1], p[2] - CAM[2]];
  const d = Math.hypot(...v), xs = v[0] * RIGHT[0] + v[2] * RIGHT[2], zs = v[0] * FWD[0] + v[1] * FWD[1] + v[2] * FWD[2];
  return { pan: clamp(xs / (Math.max(zs, 1) * 0.56) * 0.75, -0.85, 0.85), near: clamp(12 / d, 0.35, 1.4) };
}

// ---- a filter whose pitch can move (state-variable; set() every few samples, run() every sample)
class Filter {
  constructor(fc = 1000, q = 0.707) { this.a = 0; this.b = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.set(fc, q); }
  set(fc, q) {
    const g = Math.tan(Math.PI * clamp(fc, 12, SR * 0.45) / SR);
    this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
  }
  run(x) {
    const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.bp = v1; this.lp = v2; this.hp = x - this.k * v1 - v2;
  }
}

const peak = (x) => { let m = 1e-9; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; };
const norm = (x, to = 1) => { const g = to / peak(x); for (let i = 0; i < x.length; i++) x[i] *= g; return x; };
// layers: [samples, gain, seconds late]
function stack(...layers) {
  let n = 0;
  for (const [x, , late = 0] of layers) n = Math.max(n, x.length + Math.round(late * SR));
  const o = new Float32Array(n);
  for (const [x, g = 1, late = 0] of layers) { const k = Math.round(late * SR); for (let i = 0; i < x.length; i++) o[i + k] += x[i] * g; }
  return o;
}

// ---- the few kinds of sound everything here is built from
// a low knock whose pitch drops: fists, feet, the punch of the blast
function thud({ f0, f1, sweep = 0.04, decay = 0.2, len = decay * 6, drive = 0, attack = 0.002 }) {
  const n = Math.ceil(len * SR), x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += TAU * (f1 + (f0 - f1) * Math.exp(-t / sweep)) / SR;
    let v = Math.sin(ph) * Math.exp(-t / decay) * Math.min(1, t / attack);
    if (drive) v = Math.tanh(v * drive) / Math.tanh(drive);
    x[i] = v;
  }
  return x;
}
// a band of noise. f: Hz, or a function of 0..1 through the sound. shape(u): loudness through the sound;
// without it, a quick attack and a fading tail.
function noise(len, rnd, { type = 'bp', f = 1000, q = 1, attack = 0.003, decay = 0.05, shape = null, top = 0 }) {
  const n = Math.ceil(len * SR), x = new Float32Array(n), flt = new Filter(), cap = top ? new Filter(top, 0.7) : null;
  const moving = typeof f === 'function';
  if (!moving) flt.set(f, q);
  for (let i = 0; i < n; i++) {
    if (moving && (i & 15) === 0) flt.set(f(i / n), q);
    flt.run(rnd() * 2 - 1);
    const t = i / SR;
    let v = flt[type];
    if (cap) { cap.run(v); v = cap.lp; }                            // top: nothing above this, so a long rush carries no hiss
    x[i] = v * (shape ? shape(i / n) : Math.min(1, t / attack) * Math.exp(-t / decay));
  }
  return norm(x);
}
const bell = (u, sharp = 1) => Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 2 * sharp);
// one snap of a burning log, a spark, a grain of grit
function pop(rnd, f, dur, q) {
  const n = Math.ceil(dur * 6 * SR), x = new Float32Array(n), flt = new Filter(f, q), k = dur * SR;
  for (let i = 0; i < n; i++) { flt.run((rnd() * 2 - 1) * Math.exp(-i / k)); x[i] = flt.bp; }
  return norm(x);
}
// the low flap of a big flame: slow, gusty, never steady
function flame(len, rnd, { lp = 220, flutter = 9, drive = 2.4, top = 700, gusty = 1, base = 0.5, level = null }) {
  const n = Math.ceil(len * SR), x = new Float32Array(n);
  const body = new Filter(lp, 0.6), flut = new Filter(flutter, 0.6), gust = new Filter(1.3, 0.6), cap = new Filter(top, 0.7);
  const fk = Math.sqrt(SR / (2 * flutter)) * 1.1, gk = Math.sqrt(SR / 2.6) * 1.1, bk = Math.sqrt(SR / (2 * lp)) * 1.5;
  for (let i = 0; i < n; i++) {
    body.run(rnd() * 2 - 1); flut.run(rnd() * 2 - 1); gust.run(rnd() * 2 - 1);
    const e = clamp(base + (0.8 * flut.lp * fk + 0.5 * gust.lp * gk) * gusty, 0, 2.2);
    cap.run(Math.tanh(body.lp * bk * e * e * drive));
    x[i] = cap.lp * (level ? level(i / n) : 1);
  }
  return norm(x);
}
// a snap of electricity: bright noise chopped into a hard buzz, gone in a few hundredths of a second
function zap(len, rnd, { f = 3000, buzz = 110 }) {
  const n = Math.ceil(len * SR), x = new Float32Array(n), band = new Filter(f, 1.3), ph = rnd() * Math.PI;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    band.run(rnd() * 2 - 1);
    const chop = Math.pow(Math.abs(Math.sin(Math.PI * buzz * t + ph)), 6);
    x[i] = band.bp * (0.2 + 0.8 * chop) * Math.min(1, t / 0.0008) * Math.exp(-t / (len * 0.4));
  }
  return norm(x);
}
// struck metal or glass: a few partials that do not line up, each dying at its own rate. partials: [Hz, loudness, seconds]
function struck(len, partials, attack = 0.003) {
  const n = Math.ceil(len * SR), x = new Float32Array(n);
  for (const [f, g, d] of partials) for (let i = 0; i < n; i++) { const t = i / SR; x[i] += Math.sin(TAU * f * t) * g * Math.exp(-t / d) * Math.min(1, t / attack); }
  return norm(x);
}

// ---- the mixer: left, right, and what is sent to the court's stone to come back as echo
function mixer(seconds) {
  const n = Math.ceil(seconds * SR);
  const L = new Float32Array(n), R = new Float32Array(n), W = new Float32Array(n);
  const cues = [];
  // pan: -1 left .. 1 right; a number, or a function of 0..1 through the sound for something that moves
  const put = (t, x, { gain = 1, pan = 0, send = 0.15, name = null } = {}) => {
    if (name) cues.push([+t.toFixed(2), name]);
    const i0 = Math.round(t * SR), fixed = typeof pan === 'number';
    let gl = 0, gr = 0;
    if (fixed) { const a = (clamp(pan, -1, 1) + 1) * Math.PI / 4; gl = Math.cos(a) * gain; gr = Math.sin(a) * gain; }
    for (let i = 0; i < x.length; i++) {
      const j = i0 + i;
      if (j < 0 || j >= n) continue;
      if (!fixed && (i & 31) === 0) { const a = (clamp(pan(i / x.length), -1, 1) + 1) * Math.PI / 4; gl = Math.cos(a) * gain; gr = Math.sin(a) * gain; }
      L[j] += x[i] * gl; R[j] += x[i] * gr; W[j] += x[i] * gain * send;
    }
  };
  // many small snaps between t0 and t1; rate(t) per second (never above `most`)
  const crackle = (name, t0, t1, rnd, { rate, most, gain = 0.1, fLo = 1500, fHi = 6000, pan = 0, spread = 0.2, send = 0.08, snap = 0.012 }) => {
    let t = t0, count = 0;
    for (;;) {
      t += -Math.log(1 - rnd()) / most;
      if (t >= t1) break;
      if (rnd() > rate(t) / most) continue;
      const a = Math.pow(rnd(), 2.6);                            // most are small, a few snap
      const x = pop(rnd, fLo * Math.pow(fHi / fLo, rnd()), 0.0015 + snap * rnd() * (0.3 + a), 1.5 + 4 * rnd());
      put(t, x, { gain: gain * (0.15 + 0.85 * a), pan: pan + (rnd() * 2 - 1) * spread, send });
      count++;
    }
    cues.push([+t0.toFixed(2), `${name} (${count} snaps to ${t1.toFixed(1)} s)`]);
  };
  return { n, L, R, W, cues, put, crackle };
}

// the stone ring answers: a few slaps back off the arcade, then a short tail. Stone eats the top.
function court(m, wet = 1) {
  const { n, L, R, W } = m;
  const dull = new Filter(2600, 0.6), w = new Float32Array(n);
  for (let i = 0; i < n; i++) { dull.run(W[i]); w[i] = dull.lp; }
  const taps = [[0.043, 0.40, -0.6], [0.069, 0.34, 0.55], [0.097, 0.28, -0.3], [0.131, 0.23, 0.7], [0.173, 0.18, -0.75], [0.229, 0.13, 0.4], [0.293, 0.09, -0.1]];
  for (const [d, g, pan] of taps) {
    const k = Math.round(d * SR), a = (pan + 1) * Math.PI / 4, gl = Math.cos(a) * g * wet, gr = Math.sin(a) * g * wet;
    for (let i = 0; i + k < n; i++) { L[i + k] += w[i] * gl; R[i + k] += w[i] * gr; }
  }
  // tail: four combs (about 0.7 s to die away), smeared by two all-pass stages; a little different on each side
  const tail = new Float32Array(n);
  for (const d of [0.0297, 0.0371, 0.0411, 0.0437]) {
    const k = Math.round(d * SR), fb = Math.pow(10, -3 * d / 0.7), buf = new Float32Array(k);
    let p = 0, damp = 0;
    for (let i = 0; i < n; i++) { const y = buf[p]; damp += (y - damp) * 0.45; buf[p] = w[i] + damp * fb; p = (p + 1) % k; tail[i] += y; }
  }
  const smear = (x, d, g) => { const k = Math.round(d * SR), buf = new Float32Array(k); let p = 0; for (let i = 0; i < x.length; i++) { const b = buf[p], y = b - g * x[i]; buf[p] = x[i] + g * y; p = (p + 1) % k; x[i] = y; } return x; };
  smear(smear(tail, 0.005, 0.7), 0.0017, 0.7);
  const right = smear(Float32Array.from(tail), 0.0031, 0.6);
  const tg = 0.045 * wet, late = Math.round(0.05 * SR);
  for (let i = 0; i + late < n; i++) { L[i + late] += tail[i] * tg; R[i + late] += right[i] * tg; }
}

// ---- shared pieces of the scores
const MAGE = hear([PLACE.mage[0], 1.2, PLACE.mage[2]]), STONE = hear([PLACE.target[0], 1.4, PLACE.target[2]]);
const between = (u) => MAGE.pan + (STONE.pan - MAGE.pan) * u;
// something big going off: a crack, a punch that drops in pitch, a low body, a roll of noise dying away
const boom = (r, { size = 1, roll = 1.5 } = {}) => stack(
  [noise(0.05, r, { type: 'hp', f: 900, q: 0.7, attack: 0.0003, decay: 0.006 }), 0.85],
  [thud({ f0: 128 / Math.sqrt(size), f1: 38 / Math.sqrt(size), sweep: 0.075 * size, decay: 0.42 * size, drive: 2.6 }), 1.0],
  [thud({ f0: 44, f1: 30, sweep: 0.3, decay: 0.75 * size }), 0.5, 0.01],
  [noise(roll, r, { type: 'lp', f: (u) => 1100 * Math.pow(0.12, u), q: 0.7, attack: 0.002, decay: 0.34 * size }), 0.9],
  [noise(0.7, r, { f: (u) => 760 * Math.pow(0.4, u), q: 0.8, attack: 0.001, decay: 0.13 }), 0.7],
);
// air moving: a band of noise whose pitch slides from f0 to f1
const rush = (len, r, f0, f1, { q = 1.3, top = 5000, sharp = 1, late = false } = {}) => noise(len, r, {
  f: (u) => f0 * Math.pow(f1 / f0, u), q, top, shape: late ? (u) => Math.pow(u, 2.2) * (1 - ease((u - 0.97) / 0.03)) : (u) => bell(u, sharp),
});
const knock = (r, f0 = 96, g = 1) => stack(
  [thud({ f0, f1: f0 * 0.46, sweep: 0.035, decay: 0.16, drive: 1.6 }), 0.9 * g],
  [noise(0.12, r, { f: 950, q: 2.5, attack: 0.0008, decay: 0.022 }), 0.55],
  [noise(0.06, r, { f: 2600, q: 2, attack: 0.0005, decay: 0.008 }), 0.4],
);
// she rises off the ground: a low swell that climbs
const swell = (r) => stack(
  [thud({ f0: 48, f1: 118, sweep: 0.4, decay: 0.55, attack: 0.16, len: 1.6 }), 0.9],
  [noise(1.0, r, { type: 'lp', f: (u) => 220 + 480 * u, q: 0.8, top: 2400, shape: (u) => bell(Math.pow(u, 0.6), 1) }), 0.55],
);
// a long low note that sits under something: partials [Hz, loudness], faded in and out
function drone(len, partials, { fadeIn = 0.5, fadeOut = 0.4, beat = 0.6 } = {}) {
  const n = Math.ceil(len * SR), x = new Float32Array(n);
  for (const [f, g] of partials) for (let i = 0; i < n; i++) { const t = i / SR; x[i] += Math.sin(TAU * f * t) * g * (1 + 0.25 * Math.sin(TAU * beat * t + f)); }
  for (let i = 0; i < n; i++) { const t = i / SR; x[i] *= ease(t / fadeIn) * (1 - ease((t - (len - fadeOut)) / fadeOut)); }
  return norm(x);
}

const SCORES = {
  fireball(m, r, B) {
    const { put, crackle } = m;
    crackle('fire gathers in her hands', B.charge, B.release, r, { rate: (t) => 6 + 16 * (t - B.charge) / (B.release - B.charge), most: 22, gain: 0.07, fLo: 1800, fHi: 6000, pan: MAGE.pan, spread: 0.06, send: 0.06, snap: 0.006 });
    put(B.charge, flame(B.release - B.charge, r, { lp: 240, flutter: 10, level: (u) => 0.25 + 0.75 * u }), { gain: 0.12, pan: MAGE.pan, send: 0.06, name: 'a flame grows between her hands' });
    put(B.release - 0.55, rush(0.55, r, 240, 1500, { late: true, top: 4200 }), { gain: 0.24, pan: MAGE.pan, send: 0.2, name: 'it is drawn tight' });
    put(B.release, thud({ f0: 150, f1: 62, sweep: 0.03, decay: 0.07, drive: 1.5 }), { gain: 0.42, pan: MAGE.pan, send: 0.3, name: 'the throw' });
    put(B.release, noise(B.hit - B.release + 0.05, r, { f: (u) => 650 + 2200 * u, q: 1.5, top: 5200, shape: (u) => bell(u * 0.93 + 0.07, 0.7) * (0.5 + 0.5 * u) }), { gain: 0.42, pan: between, send: 0.2, name: 'it crosses the court' });
    put(B.hit, boom(r), { gain: 0.95, pan: STONE.pan * 0.6, send: 0.5, name: 'the burst' });
    put(B.hit + 0.08, flame(1.9, r, { lp: 300, flutter: 12, top: 900, level: (u) => Math.pow(1 - u, 1.6) * ease(u / 0.06) }), { gain: 0.42, pan: STONE.pan, send: 0.3, name: 'the fireball rolls up' });
    crackle('sparks', B.hit + 0.02, B.hit + 1.9, r, { rate: (t) => 46 * Math.exp(-(t - B.hit) / 0.6) + 4, most: 50, gain: 0.13, fLo: 1800, fHi: 7000, pan: STONE.pan, spread: 0.4, send: 0.12, snap: 0.008 });
    put(B.hit + 0.5, flame(2.3, r, { lp: 230, flutter: 9, gusty: 1.4, base: 0.4, level: (u) => ease(u / 0.2) * (1 - ease((u - 0.6) / 0.4)) }), { gain: 0.09, pan: STONE.pan, send: 0.05, name: 'the stone burns' });
    crackle('the stone burns', B.hit + 0.5, B.hit + 2.8, r, { rate: () => 9, most: 9, gain: 0.07, fLo: 1400, fHi: 5200, pan: STONE.pan, spread: 0.1, send: 0.05 });
  },

  pillar(m, r, B) {
    const { put, crackle } = m, burn = B.spent - B.erupt;
    {
      // the seal writes itself: dry grains that follow the line, in runs
      const t0 = B.seal, t1 = B.seal + 1.15, uneven = new Filter(5, 0.6), k = Math.sqrt(SR / 10) * 1.2;
      for (let t = t0; t < t1;) {
        t += 0.006 + 0.012 * r();
        for (let i = 0; i < 400; i++) uneven.run(r() * 2 - 1);
        const stroke = clamp(0.55 + uneven.lp * k * 3.2, 0, 1);
        if (stroke < 0.15) continue;
        put(t, pop(r, 2600 + 2600 * r(), 0.002 + 0.004 * r(), 2.5), { gain: 0.26 * stroke * (0.4 + 0.6 * r()) * ease((t - t0) / 0.15), pan: STONE.pan + (r() * 2 - 1) * 0.14, send: 0.1 });
      }
      m.cues.push([t0, 'the seal is scratched into the stone']);
    }
    put(B.seal + 1.12, struck(1.6, [[466, 1, 0.8], [1081, 0.5, 0.5], [1980, 0.3, 0.3], [3090, 0.16, 0.18]]), { gain: 0.05, pan: STONE.pan, send: 0.35, name: 'the seal closes: one ring' });
    put(B.heat, stack(
      [flame(0.95, r, { lp: 260, flutter: 11, level: (u) => bell(u * 0.92, 0.8) }), 1],
      [noise(0.95, r, { f: (u) => 420 + 900 * u, q: 0.9, top: 3600, shape: (u) => bell(u * 0.9, 1.4) }), 0.45],
    ), { gain: 0.16, pan: STONE.pan, send: 0.2, name: 'the seal catches' });
    crackle('the seal burns', B.heat + 0.1, B.erupt, r, { rate: (t) => 4 + 16 * ease((t - B.heat) / 0.9), most: 20, gain: 0.085, fLo: 1400, fHi: 5600, pan: STONE.pan, spread: 0.2, send: 0.05 });
    put(B.heat + 0.5, flame(B.erupt - B.heat - 0.5, r, { lp: 230, flutter: 10, gusty: 1.3, base: 0.4, level: (u) => 0.5 + 0.5 * u }), { gain: 0.09, pan: STONE.pan, send: 0.04, name: 'flames run round it' });
    put(B.erupt - 0.5, rush(0.5, r, 200, 1300, { late: true, top: 3800 }), { gain: 0.26, pan: STONE.pan, send: 0.2, name: 'the air is pulled in' });
    put(B.erupt, boom(r, { roll: 1.2 }), { gain: 0.85, pan: STONE.pan * 0.6, send: 0.5, name: 'the pillar' });
    put(B.erupt + 0.03, stack(
      [flame(burn + 0.5, r, { lp: 320, flutter: 14, drive: 3.2, top: 1100, gusty: 0.7, base: 0.75, level: (u) => ease(u / 0.05) * (1 - ease((u - 0.74) / 0.26)) }), 1],
      [noise(burn + 0.5, r, { type: 'lp', f: 130, q: 0.8, shape: (u) => ease(u / 0.08) * (1 - ease((u - 0.74) / 0.26)) }), 0.6],
      [noise(burn + 0.3, r, { f: (u) => 520 + 260 * Math.sin(u * 40), q: 1.2, top: 2600, shape: (u) => ease(u / 0.06) * (1 - ease((u - 0.7) / 0.3)) }), 0.35],
    ), { gain: 0.6, pan: STONE.pan, send: 0.25, name: 'it roars' });
    crackle('sparks stream up', B.erupt, B.spent + 0.4, r, { rate: () => 44, most: 44, gain: 0.1, fLo: 1800, fHi: 7000, pan: STONE.pan, spread: 0.3, send: 0.1, snap: 0.008 });
    crackle('embers come down', B.spent, B.spent + 2.6, r, { rate: (t) => 9 * (1 - (t - B.spent) / 2.6) + 1, most: 10, gain: 0.05, fLo: 2400, fHi: 6200, pan: STONE.pan, spread: 0.35, send: 0.12, snap: 0.004 });
  },

  lightning(m, r, B) {
    const { put } = m;
    const posts = lampLayout().posts.map((p) => hear([p.p[0], 2.8, p.p[2]]));
    for (let t = B.charge; t < B.strike - 0.05;) {
      const g = (t - B.charge) / (B.strike - B.charge);
      t += -Math.log(1 - r()) / (5 + 22 * g);
      put(t, zap(0.02 + 0.05 * r(), r, { f: 2200 + 3000 * r(), buzz: 80 + 70 * r() }), { gain: 0.05 + 0.08 * g * r(), pan: MAGE.pan + (r() - 0.5) * 0.1, send: 0.12 });
    }
    m.cues.push([B.charge, 'sparks crawl over her hands']);
    B.again.forEach((s, i) => {
      put(s, stack(
        [noise(0.04, r, { type: 'hp', f: 1800, q: 0.7, attack: 0.0002, decay: 0.005 }), 1],
        [zap(0.3, r, { f: 2600, buzz: 92 }), 0.8],
        [thud({ f0: 190, f1: 48, sweep: 0.04, decay: 0.13, drive: 2.2 }), 0.8],
        [noise(1.3, r, { type: 'lp', f: (u) => 900 * Math.pow(0.1, u), q: 0.7, attack: 0.004, decay: 0.3 }), 0.8, 0.03],
      ), { gain: i ? 0.62 : 0.9, pan: between(0.7), send: 0.55, name: i ? 'it strikes again' : 'the strike' });
    });
    for (let t = B.strike + 0.03; t < B.last;) {
      t += -Math.log(1 - r()) / 26;
      const big = Math.pow(r(), 2);
      put(t, zap(0.03 + 0.09 * big, r, { f: 1800 + 3600 * r(), buzz: 80 + 80 * r() }), { gain: 0.1 + 0.16 * big, pan: between(r()), send: 0.16 });
    }
    put(B.strike, noise(B.last - B.strike, r, { f: 190, q: 5, top: 900, shape: (u) => ease(u / 0.03) * (1 - ease((u - 0.92) / 0.08)) * (0.7 + 0.3 * Math.sin(u * 190)) }), { gain: 0.16, pan: between(0.5), send: 0.1, name: 'it hums while it holds' });
    [3, 0, 1, 2].forEach((p, k) => {
      const t = B.strike + 0.07 * (k + 1);
      put(t, stack([zap(0.12, r, { f: 3200, buzz: 120 }), 1], [struck(0.5, [[2100 + 300 * k, 1, 0.12], [3300 + 200 * k, 0.5, 0.08]], 0.0005), 0.5]), { gain: 0.3 * posts[p].near, pan: posts[p].pan, send: 0.4, name: `it jumps to lamp post ${k + 1}` });
    });
    for (let t = B.last; t < B.last + 1.0;) {
      t += -Math.log(1 - r()) / 14;
      const k = Math.exp(-(t - B.last) / 0.4);
      put(t, zap(0.02 + 0.04 * r(), r, { f: 2400 + 3000 * r(), buzz: 90 + 60 * r() }), { gain: 0.09 * k, pan: STONE.pan + (r() - 0.5) * 0.08, send: 0.15 });
    }
    m.cues.push([B.last, 'what is left crawls over the stone']);
  },

  spikes(m, r, B) {
    const { put, crackle } = m;
    put(B.raise, swell(r), { gain: 0.13, pan: MAGE.pan, send: 0.3, name: 'the ground answers her fist' });
    crackle('grit lifts off the paving', B.raise + 0.1, B.slam - 0.1, r, { rate: () => 16, most: 16, gain: 0.04, fLo: 1200, fHi: 4200, pan: MAGE.pan, spread: 0.1, send: 0.15, snap: 0.004 });
    put(B.slam - 0.3, rush(0.3, r, 380, 1080, { q: 1.1, top: 3200, sharp: 1.2 }), { gain: 0.08, pan: MAGE.pan, send: 0.1, name: 'her arm comes down' });
    put(B.slam, knock(r, 92, 1.1), { gain: 0.72, pan: MAGE.pan, send: 0.45, name: 'fist on the stone' });
    const wave = B.reach - B.slam - 0.06, N = 13;
    put(B.slam + 0.04, noise(wave + 0.25, r, { type: 'lp', f: (u) => 80 + 60 * u, q: 0.9, shape: (u) => ease(u / 0.15) * (1 - ease((u - 0.8) / 0.2)) }), { gain: 0.4, pan: between, send: 0.3, name: 'the ground splits toward the stone' });
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1);
      put(B.slam + 0.06 + wave * (0.16 + 0.84 * k), stack(
        [thud({ f0: 120 - 40 * k, f1: 46, sweep: 0.03, decay: 0.07 + 0.05 * k, drive: 1.6 }), 1],
        [noise(0.1, r, { f: 1500 - 700 * k, q: 2, attack: 0.0006, decay: 0.02 + 0.015 * k }), 0.6],
      ), { gain: 0.2 + 0.24 * k, pan: between(0.1 + 0.8 * k), send: 0.3 });
    }
    m.cues.push([+(B.slam + 0.1).toFixed(2), 'thirteen spikes break the paving, one after another']);
    put(B.reach, boom(r, { size: 1.1, roll: 1.2 }), { gain: 0.9, pan: STONE.pan * 0.6, send: 0.5, name: 'the crown bursts up under the stone' });
    crackle('rock splits', B.reach, B.reach + 0.5, r, { rate: (t) => 80 * (1 - (t - B.reach) / 0.5), most: 80, gain: 0.14, fLo: 700, fHi: 3200, pan: STONE.pan, spread: 0.2, send: 0.2, snap: 0.01 });
    for (let i = 0; i < 9; i++) {
      const t = B.reach + 0.55 + 0.9 * r();
      put(t, stack([thud({ f0: 110 + 60 * r(), f1: 55, sweep: 0.02, decay: 0.05, drive: 1.2 }), 1], [noise(0.08, r, { f: 900 + 900 * r(), q: 1.6, attack: 0.001, decay: 0.02 }), 0.6]), { gain: 0.1 + 0.12 * r(), pan: STONE.pan + (r() - 0.5) * 0.7, send: 0.3 });
    }
    m.cues.push([+(B.reach + 0.6).toFixed(2), 'thrown stone comes down']);
    crackle('pebbles settle', B.reach + 0.5, B.reach + 2.0, r, { rate: (t) => 22 * (1 - (t - B.reach - 0.5) / 1.5), most: 22, gain: 0.05, fLo: 900, fHi: 3600, pan: STONE.pan, spread: 0.45, send: 0.2, snap: 0.005 });
    put(B.crumble, noise(1.5, r, { type: 'lp', f: (u) => 260 - 120 * u, q: 0.8, shape: (u) => bell(Math.pow(u, 0.7), 0.8) }), { gain: 0.3, pan: between, send: 0.3, name: 'the spikes crumble' });
    crackle('rock breaking up', B.crumble, B.crumble + 1.5, r, { rate: () => 55, most: 55, gain: 0.1, fLo: 600, fHi: 2800, pan: between(0.6), spread: 0.45, send: 0.2, snap: 0.01 });
    put(B.crumble + 1.15, knock(r, 70, 1.2), { gain: 0.4, pan: STONE.pan, send: 0.45, name: 'the stone drops back' });
  },

  ice(m, r, B) {
    const { put, crackle } = m;
    put(B.frost - 0.1, noise(1.6, r, { f: (u) => 2400 + 3200 * u, q: 1.4, top: 9000, shape: (u) => bell(Math.pow(u, 0.7), 0.9) }), { gain: 0.05, pan: STONE.pan, send: 0.2, name: 'frost runs over the paving' });
    crackle('frost creeping', B.frost, B.lances, r, { rate: (t) => 14 + 40 * (t - B.frost) / (B.lances - B.frost), most: 54, gain: 0.05, fLo: 3500, fHi: 9000, pan: STONE.pan, spread: 0.3, send: 0.15, snap: 0.002 });
    put(B.lances - 0.12, rush(0.3, r, 1300, 6000, { q: 1.6, top: 9000, sharp: 1.3 }), { gain: 0.12, pan: STONE.pan, send: 0.25, name: 'her hand goes up' });
    for (let k = 0; k < 10; k++) {
      const f = 1700 + 1500 * r();
      put(B.lances + 0.035 * k, stack(
        [struck(0.6, [[f, 1, 0.13], [f * 2.31, 0.5, 0.07], [f * 3.87, 0.3, 0.04]], 0.0005), 1],
        [noise(0.04, r, { type: 'hp', f: 3000, q: 0.7, attack: 0.0003, decay: 0.006 }), 0.6],
        [thud({ f0: 150, f1: 70, sweep: 0.02, decay: 0.06, drive: 1.3 }), 0.7],
      ), { gain: 0.3, pan: STONE.pan + 0.25 * Math.cos(k * 0.63), send: 0.4 });
    }
    m.cues.push([B.lances, 'ten lances stab up round the stone']);
    put(B.cage, struck(1.6, [[311, 1, 0.5], [467, 0.6, 0.4], [743, 0.3, 0.3]], 0.2), { gain: 0.035, pan: STONE.pan, send: 0.4, name: 'the ice takes the strain' });
    crackle('the ice ticks', B.cage, B.shatter - 0.1, r, { rate: () => 5, most: 5, gain: 0.05, fLo: 3200, fHi: 8000, pan: STONE.pan, spread: 0.15, send: 0.2, snap: 0.002 });
    put(B.shatter - 0.25, rush(0.25, r, 500, 1800, { q: 1.2, top: 4200, sharp: 1.2 }), { gain: 0.08, pan: MAGE.pan, send: 0.1, name: 'her hand cuts down' });
    put(B.shatter, stack(
      [noise(0.35, r, { type: 'hp', f: 2400, q: 0.7, attack: 0.0003, decay: 0.07 }), 1],
      [struck(1.4, [[2100, 1, 0.3], [3350, 0.8, 0.22], [4870, 0.6, 0.16], [6400, 0.4, 0.1], [8300, 0.3, 0.07]], 0.0005), 0.6],
      [thud({ f0: 130, f1: 44, sweep: 0.05, decay: 0.28, drive: 2 }), 0.8],
      [noise(0.9, r, { type: 'lp', f: (u) => 800 * Math.pow(0.15, u), q: 0.7, attack: 0.002, decay: 0.2 }), 0.5],
    ), { gain: 0.85, pan: STONE.pan * 0.7, send: 0.5, name: 'the cage shatters' });
    crackle('shards on stone', B.shatter + 0.05, B.shatter + 1.8, r, { rate: (t) => 95 * Math.exp(-(t - B.shatter) / 0.5) + 3, most: 98, gain: 0.14, fLo: 2500, fHi: 9000, pan: STONE.pan, spread: 0.5, send: 0.2, snap: 0.003 });
    for (let i = 0; i < 14; i++) {
      const f = 2600 + 4200 * r();
      put(B.shatter + 0.3 + 1.5 * r(), struck(0.5, [[f, 1, 0.09], [f * 1.51, 0.4, 0.05]], 0.0005), { gain: 0.04 + 0.05 * r(), pan: STONE.pan + (r() - 0.5) * 0.8, send: 0.35 });
    }
    m.cues.push([+(B.shatter + 0.3).toFixed(2), 'splinters ring as they land']);
  },

  meteor(m, r, B) {
    const { put, crackle } = m, fall = B.hit - B.sight;
    put(B.rise - 0.05, swell(r), { gain: 0.18, pan: MAGE.pan, send: 0.3, name: 'she rises off the stone' });
    crackle('embers in her hands', B.call - 0.2, B.hit, r, { rate: () => 12, most: 12, gain: 0.06, fLo: 2000, fHi: 6000, pan: MAGE.pan, spread: 0.08, send: 0.08, snap: 0.006 });
    const from = (u) => 0.7 + (STONE.pan - 0.7) * u;
    put(B.sight, stack(
      [noise(fall, r, { f: (u) => 170 * Math.pow(5.5, u), q: 1.1, top: 4200, shape: (u) => Math.pow(u, 2.4) }), 1],
      [flame(fall, r, { lp: 300, flutter: 14, drive: 3, top: 1000, level: (u) => Math.pow(u, 2) }), 0.8],
      [noise(fall, r, { type: 'lp', f: 110, q: 0.8, shape: (u) => Math.pow(u, 1.6) }), 0.7],
    ), { gain: 0.62, pan: from, send: 0.3, name: 'it comes down out of the sky' });
    put(B.hit, boom(r, { size: 1.5, roll: 2.2 }), { gain: 1.1, pan: STONE.pan * 0.5, send: 0.6, name: 'it lands' });
    put(B.hit + 0.08, flame(2.4, r, { lp: 300, flutter: 12, top: 900, level: (u) => Math.pow(1 - u, 1.5) * ease(u / 0.05) }), { gain: 0.5, pan: STONE.pan, send: 0.3, name: 'the fireball rolls up' });
    crackle('sparks', B.hit + 0.02, B.hit + 2.2, r, { rate: (t) => 60 * Math.exp(-(t - B.hit) / 0.6) + 4, most: 64, gain: 0.13, fLo: 1800, fHi: 7000, pan: STONE.pan, spread: 0.5, send: 0.12, snap: 0.008 });
    for (let i = 0; i < 12; i++) {
      const t = B.hit + 0.6 + 1.1 * r();
      put(t, stack([thud({ f0: 100 + 70 * r(), f1: 50, sweep: 0.02, decay: 0.06, drive: 1.3 }), 1], [noise(0.08, r, { f: 800 + 1000 * r(), q: 1.6, attack: 0.001, decay: 0.02 }), 0.6]), { gain: 0.1 + 0.14 * r(), pan: STONE.pan + (r() - 0.5) * 0.9, send: 0.3 });
    }
    m.cues.push([+(B.hit + 0.6).toFixed(2), 'thrown paving comes down all over the court']);
    put(B.hit + 0.5, flame(3.0, r, { lp: 230, flutter: 8, gusty: 1.5, base: 0.4, level: (u) => ease(u / 0.15) * (1 - ease((u - 0.6) / 0.4)) }), { gain: 0.11, pan: STONE.pan, send: 0.05, name: 'the crater burns' });
    crackle('the crater burns', B.hit + 0.5, B.hit + 3.6, r, { rate: () => 9, most: 9, gain: 0.07, fLo: 1300, fHi: 5200, pan: STONE.pan, spread: 0.12, send: 0.05 });
    for (const [t, g] of [[B.land + 0.02, 0.15], [B.land + 0.09, 0.1]]) {
      put(t, stack([thud({ f0: 96, f1: 52, sweep: 0.03, decay: 0.07, drive: 1.2 }), 1], [noise(0.1, r, { f: 1000, q: 1.2, attack: 0.002, decay: 0.025 }), 0.5]), { gain: g, pan: MAGE.pan, send: 0.3, name: 'she lands' });
    }
  },

  missiles(m, r, B) {
    const { put, crackle } = m;
    const NOTES = [523.3, 587.3, 659.3, 784.0, 880.0, 1046.5];
    const leaves = (i) => B.launch + i * B.gap, lands = (i) => leaves(i) + B.flight, last = lands(B.count - 1);
    put(B.gather - 0.1, drone(leaves(B.count - 1) - B.gather + 0.3, [[110, 1], [165.4, 0.5], [220.6, 0.3]], { fadeIn: 0.8, fadeOut: 0.3, beat: 0.9 }), { gain: 0.07, pan: MAGE.pan, send: 0.3, name: 'the air round her hums' });
    for (let i = 0; i < B.count; i++) {
      const f = NOTES[i];
      put(B.gather + 0.14 * i, struck(1.1, [[f, 1, 0.5], [f * 2.01, 0.4, 0.3], [f * 3.03, 0.2, 0.15]], 0.004), { gain: 0.075, pan: MAGE.pan + 0.1 * Math.cos(i), send: 0.4, name: `light ${i + 1} wakes` });
      put(leaves(i), stack(
        [noise(B.flight, r, { f: (u) => 900 + 2800 * u, q: 2.2, top: 6500, shape: (u) => bell(u * 0.9 + 0.1, 0.7) * (0.4 + 0.6 * u) }), 1],
        [zap(0.05, r, { f: 3400, buzz: 140 }), 0.35],
      ), { gain: 0.22, pan: between, send: 0.2, name: `missile ${i + 1} leaves` });
      put(lands(i), stack(
        [thud({ f0: 210, f1: 90, sweep: 0.03, decay: 0.07, drive: 1.5 }), 1],
        [noise(0.1, r, { f: 1900, q: 2, attack: 0.0005, decay: 0.03 }), 0.7],
        [struck(0.7, [[f * 2, 1, 0.2], [f * 3.02, 0.5, 0.12], [f * 4.07, 0.25, 0.08]], 0.0005), 0.5],
      ), { gain: 0.5, pan: STONE.pan, send: 0.45, name: `strike ${i + 1}` });
    }
    // they circle faster and faster: a swish each time round
    for (let k = 1; ; k++) {
      const need = TAU * k, t = (-4.2 + Math.sqrt(4.2 * 4.2 + 4.8 * need)) / 2.4;       // when 4.2 t + 1.2 t^2 passes a whole turn
      if (t > B.launch + 0.2) break;
      if (t < B.gather + 0.3) continue;
      const w = 4.2 + 2.4 * t, dur = clamp(2.2 / w, 0.12, 0.4);
      put(t - dur / 2, rush(dur, r, 700 + 60 * w, 1100 + 90 * w, { q: 1.5, top: 5000, sharp: 1.1 }), { gain: 0.07, pan: (u) => MAGE.pan + (u - 0.5) * 0.3, send: 0.2 });
    }
    m.cues.push([+(B.gather + 0.4).toFixed(2), 'the six circle her hand, faster each turn']);
    put(last + 0.05, struck(1.8, [[220, 1, 0.9], [331, 0.5, 0.7], [662, 0.2, 0.4]], 0.02), { gain: 0.05, pan: STONE.pan, send: 0.4, name: 'the stone hums' });
    crackle('motes fizz out', last, last + 1.2, r, { rate: (t) => 26 * (1 - (t - last) / 1.2), most: 26, gain: 0.04, fLo: 3500, fHi: 9000, pan: STONE.pan, spread: 0.3, send: 0.2, snap: 0.002 });
  },

  blades(m, r, B) {
    const { put, crackle } = m;
    const order = [0, 8, 1, 7, 2, 6, 3, 5, 4];
    const leaves = (i) => B.launch + order.indexOf(i) * B.gap, lands = (i) => leaves(i) + B.flight;
    const ring = (f, len, d) => struck(len, [[f, 1, d], [f * 2.76, 0.5, d * 0.6], [f * 5.4, 0.25, d * 0.35], [f * 8.93, 0.12, d * 0.2]], 0.0006);
    put(B.summon - 0.1, drone(B.launch - B.summon + 0.5, [[196, 1], [294.3, 0.5], [392.6, 0.3]], { fadeIn: 0.7, fadeOut: 0.4, beat: 1.1 }), { gain: 0.06, pan: MAGE.pan, send: 0.3, name: 'the air above her hums' });
    for (let i = 0; i < B.count; i++) {
      put(B.summon + 0.11 * i, stack([ring(1250 + 90 * i, 0.9, 0.3), 1], [rush(0.18, r, 2600, 6500, { q: 1.6, top: 9000, sharp: 1.2 }), 0.5]), { gain: 0.06, pan: MAGE.pan + 0.22 * (i / 4 - 1), send: 0.4, name: `blade ${i + 1} wakes` });
      const stone = i >= 3 && i <= 5, f = 880 + 70 * i;
      put(leaves(i), rush(B.flight + 0.03, r, 1300, 4200, { q: 2, top: 7000, sharp: 0.8 }), { gain: 0.2, pan: between, send: 0.2, name: `blade ${i + 1} goes` });
      put(lands(i), stack(
        [thud({ f0: stone ? 230 : 150, f1: stone ? 110 : 60, sweep: 0.025, decay: stone ? 0.05 : 0.09, drive: 1.6 }), 1],
        [noise(0.08, r, { f: stone ? 2600 : 1300, q: 2, attack: 0.0004, decay: 0.02 }), 0.7],
        [ring(f, 1.0, stone ? 0.22 : 0.3), 0.55],
      ), { gain: stone ? 0.5 : 0.42, pan: STONE.pan + 0.12 * (i / 4 - 1), send: 0.45, name: stone ? `blade ${i + 1} bites the stone` : `blade ${i + 1} stands in the paving` });
    }
    put(B.aim, stack([rush(0.32, r, 1800, 5600, { q: 1.5, top: 9000, sharp: 1.1 }), 1], [ring(1560, 0.8, 0.25), 0.4]), { gain: 0.1, pan: MAGE.pan, send: 0.35, name: 'they turn on the stone' });
    const last = lands(4);
    put(last, drone(B.burst - last, [[220, 1], [331, 0.6], [441.5, 0.4], [663, 0.2]], { fadeIn: 0.4, fadeOut: 0.08, beat: 1.6 }), { gain: 0.07, pan: STONE.pan, send: 0.3, name: 'they stand humming' });
    put(B.burst - 0.45, rush(0.45, r, 500, 5200, { q: 1.4, top: 8000, late: true }), { gain: 0.22, pan: STONE.pan, send: 0.2, name: 'they brighten' });
    put(B.burst, stack(
      [noise(0.3, r, { type: 'hp', f: 2200, q: 0.7, attack: 0.0004, decay: 0.06 }), 0.8],
      [thud({ f0: 140, f1: 46, sweep: 0.06, decay: 0.32, drive: 2.2 }), 1],
      [noise(1.1, r, { type: 'lp', f: (u) => 900 * Math.pow(0.14, u), q: 0.7, attack: 0.002, decay: 0.26 }), 0.6],
      [struck(1.6, [[1320, 1, 0.5], [1985, 0.8, 0.4], [2640, 0.6, 0.3], [3972, 0.4, 0.2], [5290, 0.25, 0.14]], 0.001), 0.5],
    ), { gain: 0.9, pan: STONE.pan * 0.7, send: 0.55, name: 'they go up in light' });
    crackle('motes rise', B.burst + 0.05, B.burst + 1.6, r, { rate: (t) => 40 * Math.exp(-(t - B.burst) / 0.6) + 3, most: 43, gain: 0.06, fLo: 3200, fHi: 9000, pan: STONE.pan, spread: 0.4, send: 0.2, snap: 0.002 });
  },
};

// how loud each spell's loudest moment is, against the others
const LEVEL = { fireball: 0.82, pillar: 0.85, lightning: 0.84, spikes: 0.84, ice: 0.74, meteor: 0.92, missiles: 0.6, blades: 0.78 };
export const TRACKS = ORDER;

export function renderTrack(id) {
  const B = SPELLS[id], m = mixer(B.end);
  SCORES[id](m, rng(20261207 + ORDER.indexOf(id) * 977), B);
  court(m);
  // the whole track: no rumble below hearing, in and out with the picture, peaks rounded off
  const { L, R, n } = m, hpL = new Filter(28, 0.7), hpR = new Filter(28, 0.7);
  let top = 1e-9;
  for (let i = 0; i < n; i++) {
    const t = i / SR, fade = ease(t / 0.25) * (1 - ease((t - (B.end - 0.55)) / 0.5));
    hpL.run(L[i]); hpR.run(R[i]);
    L[i] = Math.tanh(hpL.hp * fade * 1.15); R[i] = Math.tanh(hpR.hp * fade * 1.15);
    top = Math.max(top, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = LEVEL[id] / top;
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  m.cues.sort((p, q) => p[0] - q[0]);
  return { sr: SR, seconds: B.end, L, R, cues: m.cues.filter((c) => c[1]) };
}
