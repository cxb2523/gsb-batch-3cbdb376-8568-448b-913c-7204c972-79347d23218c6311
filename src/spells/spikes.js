// Rock spike wave. Her fist comes down on the paving and a crack runs from it to the standing stone, basalt
// spikes bursting up along it and then in a crown under the stone, heaving it off the ground.
import { SPELLS } from '../stage.js';
import { createSpikes, fling } from '../fx/rock.js';
import { seg, rest, bell, light, hash } from './kit.js';

export function spikes(S) {
  const B = SPELLS.spikes, { THREE, AHEAD, SIDE, MAGE, TARGET, REACH, sat, ease } = S;
  const FIST = [MAGE.x + AHEAD.x * 0.34 - SIDE.x * 0.14, 0, MAGE.z + AHEAD.z * 0.34 - SIDE.z * 0.14];
  const LEN = REACH - 0.34 - 0.85;                                   // from her fist to the foot of the stone
  const SPEED = LEN / (B.reach - B.slam - 0.06);
  const FOOT = [FIST[0] + AHEAD.x * LEN, 0, FIST[2] + AHEAD.z * LEN];
  const AMBER = [1.0, 0.5, 0.14], HOT = [1.0, 0.62, 0.25];
  const up = new THREE.Vector3();
  const dirOf = (x, y, z) => { up.set(x, y, z).normalize(); return [up.x, up.y, up.z]; };

  const N = 13, list = [];
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), s = 0.7 + (LEN - 0.85) * k, off = (hash(i, 11) - 0.5) * 0.55 * (0.4 + 0.6 * k);
    list.push({
      x: FIST[0] + AHEAD.x * s + SIDE.x * off, z: FIST[2] + AHEAD.z * s + SIDE.z * off, t: B.slam + 0.06 + s / SPEED,
      h: 0.6 + 1.45 * Math.pow(k, 1.2) + 0.3 * hash(i, 12), r: 0.15 + 0.19 * k,
      dir: dirOf(AHEAD.x * 0.45 + SIDE.x * (hash(i, 13) - 0.5) * 0.5, 1, AHEAD.z * 0.45 + SIDE.z * (hash(i, 13) - 0.5) * 0.5),
      crumble: B.crumble + 0.05 * i, row: true,
    });
  }
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.35 + (hash(k, 21) - 0.5) * 0.3, rad = 0.85 + 0.3 * hash(k, 22);
    const near = 0.5 - 0.5 * (Math.cos(a) * AHEAD.x + Math.sin(a) * AHEAD.z);       // 1 on the side the wave comes from
    list.push({
      x: TARGET.x + Math.cos(a) * rad, z: TARGET.z + Math.sin(a) * rad, t: B.reach + 0.02 + 0.014 * k,
      h: 1.5 + 0.7 * near + 0.45 * hash(k, 23), r: 0.3 + 0.13 * hash(k, 24), dir: dirOf(Math.cos(a) * 0.42, 1, Math.sin(a) * 0.42),
      crumble: B.crumble + 0.7 + 0.3 * hash(k, 25), crown: true,
    });
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.1 + (hash(k, 31) - 0.5) * 0.4, rad = 1.6 + 0.45 * hash(k, 32);
    list.push({
      x: TARGET.x + Math.cos(a) * rad, z: TARGET.z + Math.sin(a) * rad, t: B.reach + 0.08 + 0.02 * k,
      h: 0.5 + 0.55 * hash(k, 33), r: 0.16 + 0.07 * hash(k, 34), dir: dirOf(Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6),
      crumble: B.crumble + 0.55 + 0.3 * hash(k, 35),
    });
  }
  const rock = createSpikes(list, { noise3: S.noise3, kind: 'basalt' });
  S.scene.add(...rock.meshes);

  return {
    id: 'spikes', name: 'Rock Spike Wave', element: 'Earth', hue: '#d9a05a', dur: B.end,
    beats: [[0, 'She stands ready'], [B.raise, 'Her fist goes up'], [B.slam, 'The blow'], [B.slam + 0.06, 'The wave runs to the stone'], [B.reach, 'The crown heaves it up'], [B.crumble, 'It crumbles']],
    simFrom: null,
    track: [rest(0), seg('Charged_Ground_Slam', 0.25, { from: 0.2, speed: 1.1 }), seg('Charged_Ground_Slam', 1.75, { from: 1.87, speed: 0.3, fade: 0 }), seg('Charged_Ground_Slam', 3.52, { from: 2.4, fade: 0 }), rest(3.95)],
    enter() {
      const b = [
        { at: [MAGE.x, 0.04, MAGE.z], t: B.raise, n: 90, jitter: 1.0, shell: 1.3, flat: 1, speed: [0.2, 0.8], life: [0.5, 1.0], color: [0.9, 0.6, 0.3], dir: [0, 0, 0], grav: -2.4, drag: 1, size: 0.009, tail: 0.012, twinkle: 0.4 },
        { at: [FIST[0], 0.1, FIST[2]], t: B.slam, n: 110, speed: [2, 8], life: [0.3, 0.9], color: HOT, dir: [0, 1, 0], spread: 0.9, grav: 9, size: 0.014, tail: 0.03 },
      ];
      const d = [0, 1, 2].map((i) => ({ at: [FIST[0] + Math.cos(i * 2.1) * 0.3, 0.25, FIST[2] + Math.sin(i * 2.1) * 0.3], t: B.slam, vel: [Math.cos(i * 2.1) * 1.6, 0.4, Math.sin(i * 2.1) * 1.6], life: 1.8, size: [0.25, 0.8], warm: 0.5 }));
      const c = fling(FIST, B.slam, 5, { out: [1, 4], up: [2, 5], size: [0.04, 0.1], seed: 5 });
      list.forEach((s, i) => {
        if (s.row) {
          b.push({ at: [s.x, 0.1, s.z], t: s.t, n: 16, speed: [2, 6], life: [0.3, 0.8], color: AMBER, dir: [AHEAD.x * 0.4, 1, AHEAD.z * 0.4], spread: 0.55, grav: 9, size: 0.013, tail: 0.03 });
          if (i % 2 === 0) d.push({ at: [s.x, 0.25, s.z], t: s.t + 0.03, vel: [AHEAD.x * 1.0, 0.7, AHEAD.z * 1.0], life: 2.0, size: [0.22, 0.75 + 0.5 * s.r], warm: 0.6, dark: 0.55 });
          if (i > 4) c.push(...fling([s.x, 0, s.z], s.t, 1, { out: [1, 3.5], up: [2.5, 5.5], size: [0.04, 0.1], seed: 40 + i }));
        } else if (s.crown) {
          b.push({ at: [s.x, 0.15, s.z], t: s.t, n: 36, speed: [3, 10], life: [0.4, 1.1], color: AMBER, dir: [s.dir[0], 1, s.dir[2]], spread: 0.6, grav: 9, size: 0.015, tail: 0.035 });
          d.push({ at: [s.x, 0.35, s.z], t: s.t + 0.02, vel: [s.dir[0] * 5.5, 0.6, s.dir[2] * 5.5], life: 2.6, size: [0.4, 1.3], warm: 0.7, dark: 0.55 });
        }
      });
      c.push(...fling([TARGET.x, 0.2, TARGET.z], B.reach + 0.03, 16, { out: [2, 7], up: [4, 9], size: [0.07, 0.23], seed: 9 }));
      c.push(...fling([TARGET.x, 0.5, TARGET.z], B.crumble + 0.8, 14, { out: [0.6, 2.6], up: [0.5, 2.5], size: [0.07, 0.2], seed: 12, heat: 0.2 }));
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63, r = 0.6 + 0.9 * hash(i, 51);
        d.push({ at: [TARGET.x + Math.cos(a) * r, 0.4, TARGET.z + Math.sin(a) * r], t: B.crumble + 0.7 + 0.04 * i, vel: [Math.cos(a) * 1.3, 0.3, Math.sin(a) * 1.3], life: 2.2, size: [0.4, 1.2], dark: 0.5 });
      }
      b.push({ at: [TARGET.x, 0.6, TARGET.z], t: B.crumble + 0.75, n: 70, jitter: 0.3, shell: 1.2, speed: [0.5, 3], life: [0.4, 1.0], color: [0.8, 0.45, 0.15], dir: [0, 0, 0], grav: 8, size: 0.012 });
      S.bursts.set(b); S.dust.set(d); S.chunks.set(c, B.end);
      S.rings.set([
        { at: [FIST[0], 0.05, FIST[2]], t: B.slam, life: 0.4, radius: 1.7, color: [1.0, 0.6, 0.25], width: 0.03 },
        { at: [TARGET.x, 0.05, TARGET.z], t: B.reach + 0.02, life: 0.6, radius: 4.4, color: [1.1, 0.6, 0.22], width: 0.03, fill: 0.12 },
      ]);
      const side = (sg) => [FOOT[0] + (AHEAD.x * 0.5 + SIDE.x * sg * 0.87) * 2.6, FOOT[2] + (AHEAD.z * 0.5 + SIDE.z * sg * 0.87) * 2.6];
      S.marks.set({
        craters: [{ x: FIST[0], z: FIST[2], t: B.slam, r: 0.5 }, { x: TARGET.x, z: TARGET.z, t: B.reach, r: 1.5 }],
        lines: [
          { a: [FIST[0], FIST[2]], b: [FOOT[0], FOOT[2]], t: B.slam + 0.03, speed: SPEED, w: 0.11, cool: 2.4 },
          { a: [FOOT[0], FOOT[2]], b: side(1), t: B.reach, speed: 9, w: 0.07, cool: 1.8 },
          { a: [FOOT[0], FOOT[2]], b: side(-1), t: B.reach, speed: 9, w: 0.07, cool: 1.8 },
        ],
      });
    },
    leave() { rock.hide(); },
    update(t) {
      const a1 = t - B.slam, a2 = t - B.reach;
      rock.update(t, 0.5);
      const g = sat((t - B.raise) / (B.slam - B.raise - 0.15)) * (a1 < 0 ? 1 : 0);
      if (g > 0) S.glows.add(S.handR, 0.4 + 0.7 * g, AMBER, 1.2 * g, { halo: 0.5 });
      light(S.lightC, S.handR.x, Math.max(0.5, S.handR.y), S.handR.z + 0.2, AMBER, 26 * g + 170 * bell(a1, 0.02, 0.2));
      const front = sat((a1 - 0.06) * SPEED / LEN);
      const running = a1 > 0.06 && a2 < 0.1 ? 1 : 0;
      light(S.lightB, FIST[0] + AHEAD.x * LEN * front, 0.6, FIST[2] + AHEAD.z * LEN * front + 0.3, AMBER, 110 * running);
      const glow = a2 > 0 ? Math.exp(-a2 / 1.3) : 0;
      light(S.lightA, TARGET.x - AHEAD.x * 1.7, 1.0, TARGET.z - AHEAD.z * 1.7 + 0.8, HOT, 170 * bell(a2, 0.03, 0.4) + 34 * glow);
      S.glows.add(S.v0.set(TARGET.x, 0.6, TARGET.z + 0.5), 4, HOT, 0.9 * bell(a2, 0.02, 0.1), { halo: 0.6, core: 0.4 });

      // the crown lifts the stone and tips it; it settles when the rock gives way
      const held = ease(a2 / 0.09) * (1 - ease((t - B.crumble - 0.75) / 0.45));
      const wob = a2 > 0 ? Math.exp(-a2 * 3) * Math.sin(a2 * 15) : 0;
      S.target.rock(AHEAD.x, AHEAD.z, 0.11 * held + 0.05 * wob, 0.42 * held + 0.05 * wob);
      S.kick(a1, 0.7); S.kick(a2, 1.25); S.kick(t - B.crumble - 0.8, 0.35); S.pop(a2, 0.14);
    },
  };
}
