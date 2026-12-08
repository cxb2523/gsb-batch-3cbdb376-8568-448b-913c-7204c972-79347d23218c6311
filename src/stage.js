// The pack's fixed facts with no three.js in them: where things stand, where every lamp hangs, and the beats of
// each spell on its own clock. The picture (main.js, spells/) and the sound (sound.js, in a worker) both read
// them from here, so they cannot drift apart.

// metres; x right, y up, z toward the viewer
export const PLACE = {
  mage: [-2.7, 0, 0.9],            // her casting stone, the middle of the court's rings
  target: [2.4, 0, -0.9],          // the standing stone every spell is thrown at
  camera: [0.7, 6.4, 11.2],
  look: [0.35, 1.75, -0.3],
};

export const COURT = { steps: [8.26, 9.44, 10.62], rise: 0.18, arcade: 14.12, bays: 37, bayWidth: 2.395 };
export const TERRACE = COURT.rise * 3;
export const BRAZIER_DEG = 76.2;
const POSTS = [[7.3, 48], [7.3, 104], [7.4, 150], [7.3, -8]];

// Every lamp: a lantern in each bay of the arcade, four posts in the court, the brazier on the far axis.
export function lampLayout(centre = PLACE.mage) {
  const ring = (r, deg) => [centre[0] + r * Math.cos(deg * Math.PI / 180), 0, centre[2] - r * Math.sin(deg * Math.PI / 180)];
  const list = [], bays = [], posts = [];
  for (let i = 0; i < COURT.bays; i++) {
    const deg = BRAZIER_DEG + i * 360 / COURT.bays;
    const p = ring(COURT.arcade, deg);
    bays.push({ p, deg });
    list.push({ kind: 'bay', pos: [p[0], TERRACE + 2.53, p[2]], power: 1 });
  }
  for (const [r, deg] of POSTS) {
    const p = ring(r, deg);
    posts.push({ p, deg });
    list.push({ kind: 'post', pos: [p[0], 2.78, p[2]], power: 1.25 });
  }
  const b = ring(12.25, BRAZIER_DEG);
  list.push({ kind: 'brazier', pos: [b[0], TERRACE + 2.3, b[2]], power: 7 });
  list.forEach((l, i) => { l.seed = i; });
  return { list, bays, posts, brazier: [b[0], TERRACE, b[2]] };
}

// which way the mage faces, and the point on the standing stone her spells strike
const dx = PLACE.target[0] - PLACE.mage[0], dz = PLACE.target[2] - PLACE.mage[2], dl = Math.hypot(dx, dz);
export const AHEAD = [dx / dl, 0, dz / dl];
export const REACH = dl;                                             // metres from her to the stone
export const HIT = [PLACE.target[0] - AHEAD[0] * 0.5, 1.45, PLACE.target[2] - AHEAD[2] * 0.5];

// ---- the beats of each spell, seconds on that spell's own clock. `end` is the length of its loop.
export const SPELLS = {
  fireball: { charge: 0.9, release: 1.76, hit: 2.1, end: 6.4 },
  pillar: { seal: 0.8, heat: 1.9, erupt: 3.18, spent: 4.9, end: 8.2 },
  lightning: { charge: 0.6, strike: 1.55, again: [1.55, 1.93, 2.32], last: 2.75, end: 5.6 },
  spikes: { raise: 0.5, slam: 1.69, reach: 2.3, crumble: 4.9, end: 7.0 },
  ice: { frost: 0.9, lances: 1.5, cage: 1.9, shatter: 3.3, end: 7.2 },
  meteor: { rise: 0.5, call: 1.5, sight: 1.9, hit: 3.3, land: 4.6, end: 8.4 },
  missiles: { gather: 0.75, launch: 2.3, gap: 0.12, flight: 0.55, count: 6, end: 5.8 },
  blades: { summon: 0.85, aim: 1.95, launch: 2.3, gap: 0.085, flight: 0.3, count: 9, burst: 4.75, end: 7.4 },
};
export const ORDER = ['fireball', 'pillar', 'lightning', 'spikes', 'ice', 'meteor', 'missiles', 'blades'];
