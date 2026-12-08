// Ice lances. Frost runs out over the paving from the foot of the standing stone, a cage of lances stabs up
// round it as her hand goes up, and when her hand cuts down the cage shatters.
import { SPELLS } from '../stage.js';
import { createSpikes } from '../fx/rock.js';
import { seg, rest, bell, span, light, hash } from './kit.js';

export function ice(S) {
  const B = SPELLS.ice, { THREE, TARGET, sat, ease } = S;
  const X = TARGET.x, Z = TARGET.z;
  const ICE = [0.5, 0.76, 1.0], SNOW = [0.8, 0.92, 1.0];
  const v = new THREE.Vector3();
  const dirOf = (x, y, z) => { v.set(x, y, z).normalize(); return [v.x, v.y, v.z]; };
  const list = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.2 + (hash(k, 3) - 0.5) * 0.25, rad = 1.1 + 0.15 * hash(k, 4);
    list.push({ x: X + Math.cos(a) * rad, z: Z + Math.sin(a) * rad, a, t: B.lances + 0.035 * k, h: 2.7 + 0.8 * hash(k, 5), r: 0.17 + 0.07 * hash(k, 6), dir: dirOf(-Math.cos(a) * 0.2, 1, -Math.sin(a) * 0.2), crumble: B.shatter + 0.03 * hash(k, 7), grow: 0.07, cage: true });
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + (hash(k, 13) - 0.5) * 0.4, rad = 1.7 + 0.75 * hash(k, 14);
    list.push({ x: X + Math.cos(a) * rad, z: Z + Math.sin(a) * rad, a, t: B.lances + 0.1 + 0.03 * k, h: 0.7 + 0.8 * hash(k, 15), r: 0.1 + 0.06 * hash(k, 16), dir: dirOf(Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45), crumble: B.shatter + 0.05 + 0.08 * hash(k, 17), grow: 0.07 });
  }
  for (let k = 0; k < 6; k++) {
    const a = hash(k, 23) * 6.283, rad = 2.7 + 1.1 * hash(k, 24);
    list.push({ x: X + Math.cos(a) * rad, z: Z + Math.sin(a) * rad, a, t: B.lances + 0.3 + 0.05 * k, h: 0.3 + 0.35 * hash(k, 25), r: 0.07 + 0.04 * hash(k, 26), dir: dirOf(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3), crumble: B.shatter + 0.1 + 0.1 * hash(k, 27), grow: 0.07 });
  }
  const lances = createSpikes(list, { noise3: S.noise3, kind: 'ice' });
  S.scene.add(...lances.meshes);

  return {
    id: 'ice', name: 'Ice Lances', element: 'Frost', hue: '#8fd6ff', dur: B.end,
    beats: [[0, 'She stands ready'], [B.frost, 'Frost runs over the paving'], [B.lances, 'The lances'], [B.cage, 'The stone rimes over'], [B.shatter, 'The cage shatters']],
    simFrom: null,
    track: [rest(0), seg('mage_soell_cast', 0.5, { speed: 0.7 }), seg('mage_soell_cast', 1.54, { from: 0.73, speed: 0.2, fade: 0 }), seg('mage_soell_cast', 2.89, { from: 1.0, speed: 0.8, fade: 0 }), rest(4.3)],
    enter() {
      S.dust.look({ pale: [0.46, 0.56, 0.7], deep: [0.24, 0.31, 0.42], warm: [0.3, 0.6, 1.0], moon: [0.3, 0.4, 0.6], ambient: [0.055, 0.075, 0.11] });
      const b = [
        { at: [X, 0.05, Z], t: B.frost, n: 130, jitter: 1.1, shell: 2.6, flat: 1, speed: [0.1, 0.5], life: [1.0, 2.0], color: ICE, dir: [0, 0, 0], grav: -0.6, drag: 2, size: 0.009, tail: 0.008, twinkle: 1 },
        { at: [X, 1.6, Z], t: B.shatter, n: 560, shell: 1.2, speed: [2, 10], life: [0.6, 1.8], color: SNOW, dir: [0, 0, 0], up: 0.2, grav: 6, drag: 1.4, size: 0.014, tail: 0.02, twinkle: 1 },
        { at: [X, 3.6, Z], t: B.shatter + 0.2, n: 200, jitter: 1.5, shell: 3.0, speed: [0.1, 0.5], life: [2.0, 3.2], color: SNOW, dir: [0, 0, 0], grav: 0.9, drag: 2.5, size: 0.008, tail: 0.006, twinkle: 1 },
      ];
      const d = [], sh = [];
      for (let i = 0; i < 10; i++) {
        const a = i * 0.7 + 0.3, r = 1.0 + 1.6 * hash(i, 41);
        d.push({ at: [X + Math.cos(a) * r, 0.25, Z + Math.sin(a) * r], t: B.frost + 0.2 + 0.1 * i, vel: [Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5], life: 4.2, size: [0.5, 1.3], dark: 0.3, rise: 0.04, dense: 0.3 });
      }
      list.forEach((s, i) => {
        if (!s.cage) { if (i % 2) sh.push({ at: [s.x, s.h * 0.5, s.z], vel: [Math.cos(s.a) * (1.5 + 3 * hash(i, 61)), 1 + 2.5 * hash(i, 62), Math.sin(s.a) * (1.5 + 3 * hash(i, 61))], t: s.crumble, size: 0.05 + 0.07 * hash(i, 63), spin: 9, heat: 1 }); return; }
        b.push({ at: [s.x, 0.1, s.z], t: s.t, n: 22, speed: [2, 7], life: [0.3, 0.9], color: SNOW, dir: [0, 1, 0], spread: 0.6, grav: 7, size: 0.012, tail: 0.02, twinkle: 0.6 });
        if (i % 2 === 0) d.push({ at: [s.x, 0.3, s.z], t: s.t, vel: [Math.cos(s.a) * 1.5, 0.5, Math.sin(s.a) * 1.5], life: 2.2, size: [0.3, 0.9], dark: 0.15, dense: 0.6, warm: 0.4 });
        d.push({ at: [s.x, 1.4, s.z], t: B.shatter + 0.02, vel: [Math.cos(s.a) * 2.7, 0.5, Math.sin(s.a) * 2.7], life: 2.6, size: [0.4, 1.25], dark: 0.3, dense: 0.38, warm: 0.4, rise: 0.1 });
        [0.5, 1.4, 2.4].forEach((y, j) => {
          const o = 2 + 4.5 * hash(i, 70 + j), sw = s.a + (hash(i, 73 + j) - 0.5) * 1.2;
          sh.push({ at: [s.x + s.dir[0] * y, y, s.z + s.dir[2] * y], vel: [Math.cos(sw) * o, 1 + 3.5 * hash(i, 76 + j), Math.sin(sw) * o], t: s.crumble, size: 0.07 + 0.13 * hash(i, 79 + j), spin: 9, heat: 1 });
        });
      });
      S.bursts.set(b); S.dust.set(d); S.shards.set(sh, B.end);
      S.rings.set([
        { at: [X, 0.05, Z], t: B.lances, life: 0.5, radius: 3.0, color: [0.5, 0.8, 1.2], width: 0.025 },
        { at: [X, 0.06, Z], t: B.shatter, life: 0.6, radius: 4.8, color: [0.7, 0.95, 1.3], width: 0.03, fill: 0.1 },
      ]);
    },
    leave() { lances.hide(); },
    update(t) {
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      const aL = t - B.lances, aS = t - B.shatter;
      lances.update(t, 0.14);
      const k = sat((t - B.frost) / 1.7);
      S.marks.U.frost.value.set(X, Z, 4.0 * (1 - (1 - k) * (1 - k)), 0.62 * out * (t > B.frost ? 1 : 0));
      S.marks.U.frostEdge.value = 1 - ease((t - B.frost - 1.3) / 0.7);
      S.target.U.frost.value = ease(aL / 0.9) * out;
      const caged = span(t, B.lances, B.shatter + 0.05, 0.12);
      const hold = span(t, B.frost - 0.2, B.shatter + 0.1, 0.3);
      light(S.lightA, X - 0.4, 1.9, Z + 1.3, ICE, 70 * caged + 190 * bell(aL, 0.03, 0.2) + 250 * bell(aS, 0.03, 0.35));
      light(S.lightC, X + 0.3, 0.5, Z - 1.2, ICE, 40 * caged);
      light(S.lightB, S.handR.x, S.handR.y, S.handR.z + 0.25, ICE, 26 * hold);
      S.glows.add(S.handR, 0.7, ICE, 1.1 * hold, { halo: 0.5, rays: 4, turn: t * 0.8 });
      S.glows.add(S.v0.set(X, 1.6, Z + 0.4), 8, SNOW, 1.5 * bell(aS, 0.02, 0.09), { rays: 6, turn: 0.3, halo: 0.6 });
      S.dim = 1 - 0.32 * span(t, B.frost, B.shatter + 1.2, 0.8);
      S.kick(aL, 0.55); S.kick(aS, 0.9); S.pop(aS, 0.18); S.pop(aL, 0.08);
    },
  };
}
