// Small things every spell uses.
export const seg = (clip, at, o = {}) => ({ clip, at, fade: 0.3, speed: 1, from: 0, loop: false, ...o });
// she stands at rest before a cast and goes back to it after
export const rest = (at = 0, fade = at ? 0.5 : 0) => ({ clip: 'Idle', at, fade, speed: 1, from: 0, loop: true });
// a quick rise and a slow fall: `a` seconds since it began
export const bell = (a, rise, decay) => (a <= 0 ? 0 : Math.min(1, a / rise) * Math.exp(-Math.max(0, a - rise) / decay));
// 1 between t0 and t1, with soft ends
export const span = (t, t0, t1, soft = 0.15) => Math.min(1, Math.max(0, (t - t0) / soft)) * Math.min(1, Math.max(0, (t1 - t) / soft));
export const light = (L, x, y, z, col, power) => { L.position.set(x, y, z); L.color.setRGB(col[0], col[1], col[2]); L.intensity = power; };
export const rnd = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
// a steady hash of a few whole numbers, 0..1
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// a flicker that never repeats within a spell: 0..1
export const flicker = (t, rate = 17) => 0.5 + 0.5 * Math.sin(t * rate) * Math.sin(t * rate * 0.31 + 1.3);
