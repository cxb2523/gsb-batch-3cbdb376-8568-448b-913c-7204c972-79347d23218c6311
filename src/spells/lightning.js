// Chain lightning. It leaps from her hands to the standing stone, and from the stone to the lamp posts one after
// another, with forks running out over the wet floor. Every bolt is a jagged ribbon redrawn 24 times a second;
// the puddles show them upside down.
import { SPELLS } from '../stage.js';
import { createStrips, rng } from '../fx/strips.js';
import { seg, rest, bell, light, hash } from './kit.js';

export function lightning(S) {
  const B = SPELLS.lightning, { THREE, AHEAD, SIDE, TARGET, sat, ease } = S;
  const PTS = 24;
  const strips = createStrips({ strips: 20, pts: PTS, mirror: S.mirror });
  S.scene.add(strips.group);
  const COLD = [0.55, 0.72, 1.0], WHITE = [0.8, 0.88, 1.0];
  const post = (i) => new THREE.Vector3(S.lamps.posts[i].p[0], 2.78, S.lamps.posts[i].p[2]);
  const top = new THREE.Vector3(TARGET.x, 2.55, TARGET.z);
  // the chain: stone to the two near posts, then on round the court
  const CHAIN = [[top, post(3), 3], [top, post(0), 0], [post(0), post(1), 1], [post(1), post(2), 2]];
  const BASE = new THREE.Vector3(TARGET.x - AHEAD.x * 0.45, 0, TARGET.z - AHEAD.z * 0.45);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), mid = new THREE.Vector3(), hit = new THREE.Vector3();
  const knots = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const hitAt = (F, out) => out.set(TARGET.x, 1.15 + 1.15 * hash(F, 7), TARGET.z).addScaledVector(AHEAD, -0.42).addScaledVector(SIDE, (hash(F, 8) - 0.5) * 0.5);
  const pulse = (t) => B.again.reduce((s, k) => s + bell(t - k, 0.012, 0.15), 0);

  return {
    id: 'lightning', name: 'Chain Lightning', element: 'Storm', hue: '#7fb2ff', dur: B.end,
    beats: [[0, 'She stands ready'], [B.charge, 'Sparks crawl over her hands'], [B.strike, 'The strike'], [B.strike + 0.1, 'It chains from post to post'], [B.last, 'It dies in the stone']],
    simFrom: null,
    track: [rest(0), seg('mage_soell_cast_3', 0.35, { speed: 0.75 }), seg('mage_soell_cast_3', 1.42, { from: 0.8, speed: 1.3, fade: 0 }), seg('mage_soell_cast_3', 1.6, { from: 1.034, fade: 0 }), rest(3.2, 0.6)],
    enter() {
      const list = [];
      B.again.forEach((s, i) => {
        hitAt(Math.floor(s * 24), hit);
        list.push({ at: [hit.x, hit.y, hit.z], t: s, n: 130, speed: [2, 10], life: [0.25, 0.8], color: WHITE, dir: [-AHEAD.x, 0.4, -AHEAD.z], spread: 1, grav: 9, drag: 1.6, size: 0.013, tail: 0.03 });
        if (i === 0) CHAIN.forEach(([, to], k) => list.push({ at: [to.x, to.y - 0.1, to.z], t: s + 0.07 * (k + 1), n: 50, speed: [1, 5], life: [0.4, 1.0], color: WHITE, dir: [0, 0, 0], grav: 9, drag: 1.2, size: 0.012, tail: 0.03 }));
      });
      list.push({ at: [TARGET.x, 1.4, TARGET.z], t: B.last, n: 110, jitter: 1.0, shell: 0.9, speed: [0.1, 0.7], life: [0.5, 1.3], color: COLD, dir: [0, 0, 0], grav: 0.6, drag: 2, size: 0.009, tail: 0.01, twinkle: 1 });
      S.bursts.set(list);
      S.rings.set([{ at: [BASE.x, 0.05, BASE.z], t: B.strike, life: 0.4, radius: 2.8, color: [0.5, 0.7, 1.3], width: 0.025 }]);
      S.dust.set(Array.from({ length: 5 }, (_, i) => ({
        at: [TARGET.x + (hash(i, 1) - 0.5) * 0.5, 1.6 + hash(i, 2) * 1.0, TARGET.z + (hash(i, 3) - 0.5) * 0.5], t: B.last - 0.1 + 0.2 * i, vel: [0.1, 0.6, 0], life: 2.4, size: [0.22, 0.8], dark: 0.8, rise: 0.7, dense: 0.6,
      })));
    },
    leave() { strips.clear(); },
    update(t) {
      const cam = S.CAM.pos;
      const F = Math.floor(t * 24);                        // a new shape 24 times a second
      const on = t >= B.strike && t < B.last ? 1 : 0;
      const g = sat((t - B.charge) / (B.strike - B.charge));
      const pl = pulse(t);
      const env = on * (0.34 + 0.22 * hash(F, 1) + 1.15 * pl);
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      const shiver = rng(hash(Math.floor(t * 60), 91));
      for (let i = 0; i < 20; i++) strips.off(i);

      // from her hands to the stone, with side forks that end in the air
      a.copy(S.hands).addScaledVector(AHEAD, 0.18);
      hitAt(F, hit);
      if (on) {
        strips.jag(PTS, a, hit, rng(hash(F, 2)), 0.085, 0.03, shiver, 0.05);
        strips.write(0, PTS, cam, 0.05 + 0.07 * Math.min(1, pl), env);
        [6, 11, 16].forEach((j, k) => knots[k].fromArray(strips.path, j * 3));
        knots.forEach((kn, k) => {
          if (hash(F, 30 + k) < 0.42) return;
          const len = 0.7 + 1.1 * hash(F, 33 + k);
          b.copy(kn).addScaledVector(AHEAD, len * 0.55).addScaledVector(SIDE, (hash(F, 36 + k) - 0.5) * 2 * len);
          b.y = Math.max(0.05, kn.y + (hash(F, 39 + k) - 0.6) * 1.6 * len);
          strips.jag(12, kn, b, rng(hash(F, 42 + k)), 0.16, 0.02, shiver, 0.04);
          strips.write(1 + k, 12, cam, 0.028, (s) => env * 0.55 * (1 - s));
        });
      }
      // the chain: each link is live a moment after the one before it, then flickers
      CHAIN.forEach(([from, to, lamp], k) => {
        const since = t - (B.strike + 0.07 * (k + 1));
        const live = on && since > 0 && (since < 0.12 || pl > 0.25 || hash(F, 50 + k) > 0.38);
        if (!live) return;
        strips.jag(PTS, from, to, rng(hash(F, 54 + k)), 0.06, 0.035, shiver, 0.05);
        strips.write(4 + k, PTS, cam, 0.034, env * 0.62);
        S.lamps.U.post.array[lamp] = 1.4 * env;
        S.glows.add(to, 1.7, COLD, 1.1 * env, { halo: 0.5 });
      });
      // forks over the floor from the foot of the stone
      for (let k = 0; k < 5; k++) {
        if (!on || hash(F, 60 + k) < 0.4) continue;
        const ang = k * 1.257 + 0.5 + (hash(F, 65 + k) - 0.5) * 0.9, len = 1.5 + 1.7 * hash(F, 70 + k);
        a.set(TARGET.x + Math.cos(ang) * 0.55, 0.05, TARGET.z + Math.sin(ang) * 0.55);
        b.set(TARGET.x + Math.cos(ang) * (0.55 + len), 0.04, TARGET.z + Math.sin(ang) * (0.55 + len));
        strips.jag(14, a, b, rng(hash(F, 75 + k)), 0.13, 0.02, shiver, 0.035);
        strips.write(8 + k, 14, cam, 0.024, (s) => env * 0.6 * (1 - 0.7 * s));
        S.glows.add(b, 0.55, COLD, 1.3 * env, { halo: 0.6 });
      }
      // small arcs between her hands while it gathers and while it runs
      const busy = Math.max(on, g * (t < B.strike ? 1 : 0));
      for (let k = 0; k < 3; k++) {
        if (busy <= 0 || hash(F, 80 + k) > 0.25 + 0.6 * busy) continue;
        a.copy(k === 1 ? S.handL : S.handR);
        if (k === 0) b.copy(S.handL); else b.copy(a).add(S.v0.set(hash(F, 83 + k) - 0.5, hash(F, 85 + k) - 0.75, hash(F, 87 + k) - 0.5).multiplyScalar(0.9));
        b.y = Math.max(0.04, b.y);
        strips.jag(10, a, b, rng(hash(F, 89 + k)), 0.2, 0.015, shiver, 0.03);
        strips.write(13 + k, 10, cam, 0.016, 0.5 * busy);
      }
      // what is left of it crawls over the stone
      const left = t > B.strike ? (on ? 0.5 : Math.exp(-(t - B.last) / 0.45)) : 0;
      for (let k = 0; k < 4; k++) {
        if (left < 0.05 || hash(F, 100 + k) > left) continue;
        const ph = hash(F, 104 + k) * 6.283, y0 = 0.3 + hash(F, 108 + k) * 1.9;
        a.set(TARGET.x + Math.cos(ph) * 0.52, y0, TARGET.z + Math.sin(ph) * 0.52);
        b.set(TARGET.x + Math.cos(ph + 1.1) * 0.5, y0 + 0.3 + hash(F, 112 + k) * 0.6, TARGET.z + Math.sin(ph + 1.1) * 0.5);
        strips.jag(9, a, b, rng(hash(F, 116 + k)), 0.22, 0.01, shiver, 0.03);
        strips.write(16 + k, 9, cam, 0.015, 0.55 * Math.min(1, left * 1.5));
      }
      strips.commit();

      mid.addVectors(S.hands, hit).multiplyScalar(0.5); mid.y += 0.5;
      light(S.lightA, mid.x, mid.y, mid.z + 0.4, COLD, 170 * pl * on + 60 * env);
      light(S.lightC, hit.x - AHEAD.x * 0.6, hit.y + 0.3, hit.z - AHEAD.z * 0.6 + 0.5, WHITE, 110 * env + 18 * left * (1 - on));
      light(S.lightB, S.hands.x, S.hands.y + 0.2, S.hands.z + 0.3, COLD, 14 * busy + 40 * env);
      S.glows.add(S.hands, 0.5 + 0.5 * busy, COLD, 0.8 * busy + 0.8 * env, { halo: 0.5 });
      if (on) S.glows.add(hit, 2.6, WHITE, 1.3 * env, { rays: 5, turn: F * 1.3, halo: 0.5 });

      const T = S.target;
      T.U.hit.value.copy(hit); T.U.reach.value = 1.6;
      T.U.heatCol.value.setRGB(0.4, 0.62, 1.0); T.U.heat.value = 1.1 * env;
      T.U.veins.value = (1.1 * env + (t > B.last ? 0.9 * Math.exp(-(t - B.last) / 0.7) : 0)) * out; T.U.veinRate.value = 27;
      T.U.scorch.value = 0.55 * ease((t - B.strike) / 1.0) * out;
      S.marks.burn(0, BASE.x, BASE.z, 1.2, 0.6 * ease((t - B.strike) / 0.8) * out, 0);
      S.dim = 1 - 0.55 * (on ? 1 : Math.max(0.35 * g * (t < B.strike ? 1 : 0), Math.exp(-(t - B.last) / 0.35) * (t > B.last ? 1 : 0)));
      S.lamps.U.gutter.value = on ? 0.85 : 0.3 * g * (t < B.strike ? 1 : 0);
      for (const s of B.again) { S.pop(t - s, 0.2, 13); S.kick(t - s, 0.4, 9); }
    },
  };
}
