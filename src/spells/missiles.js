// Arcane missiles. Six lights wake and circle her raised hand; when it cuts down they leave one after another
// on wide curving paths, each drawing a ribbon behind it, and strike the standing stone in a quick run.
import { SPELLS } from '../stage.js';
import { createStrips } from '../fx/strips.js';
import { seg, rest, bell, span, light } from './kit.js';

export function missiles(S) {
  const B = SPELLS.missiles, { THREE, AHEAD, SIDE, MAGE, TARGET, sat, ease } = S;
  const N = B.count, PTS = 18, STEP = 0.016;
  const strips = createStrips({ strips: N, pts: PTS, core: [0.95, 0.85, 1.0], halo: [0.5, 0.18, 1.0], coreGain: 10, haloGain: 3, mirror: S.mirror });
  S.scene.add(strips.group);
  const VIOLET = [0.62, 0.34, 1.0], PINK = [0.9, 0.7, 1.0];
  const C0 = new THREE.Vector3(MAGE.x, 1.25, MAGE.z);
  const C1 = new THREE.Vector3(MAGE.x + AHEAD.x * 0.04 - SIDE.x * 0.46, 2.2, MAGE.z + AHEAD.z * 0.04 - SIDE.z * 0.46);   // above her raised hand
  const c = new THREE.Vector3();
  const orbit = (i, t, out) => {
    c.lerpVectors(C0, C1, ease((t - 0.95) / 0.4));
    const th = i * Math.PI * 2 / N + 4.2 * t + 1.2 * t * t, r = 0.5 - 0.12 * ease((t - 1.0) / 0.5);
    return out.set(c.x + Math.cos(th) * r, c.y + Math.sin(th + i) * 0.1, c.z + Math.sin(th) * r);
  };
  // each one's curve from where it leaves the circle to where it lands
  const born = (i) => B.gather + 0.14 * i, leaves = (i) => B.launch + i * B.gap, lands = (i) => leaves(i) + B.flight;
  const curves = Array.from({ length: N }, (_, i) => {
    const p0 = orbit(i, leaves(i), new THREE.Vector3()), ahead = orbit(i, leaves(i) + 0.02, new THREE.Vector3());
    const tan = ahead.sub(p0).normalize();
    const p3 = new THREE.Vector3(TARGET.x - AHEAD.x * 0.45 + SIDE.x * ((i % 3) - 1) * 0.22, 0.7 + 0.3 * i, TARGET.z - AHEAD.z * 0.45 + SIDE.z * ((i % 3) - 1) * 0.22);
    const p1 = p0.clone().addScaledVector(tan, 1.7); p1.y += 0.8 + 0.35 * (i % 2);
    const sg = i % 2 ? 1 : -1, wide = 1.2 + 0.25 * i;
    const p2 = p3.clone().addScaledVector(AHEAD, -1.9).addScaledVector(SIDE, sg * wide); p2.y = Math.max(0.35, p3.y + 0.9 - 0.3 * i);
    return { p0, p1, p2, p3 };
  });
  const where = (i, t, out) => {
    if (t <= leaves(i)) return orbit(i, t, out);
    const k = Math.pow(sat((t - leaves(i)) / B.flight), 1.6), m = 1 - k, q = curves[i];
    return out.set(0, 0, 0).addScaledVector(q.p0, m * m * m).addScaledVector(q.p1, 3 * m * m * k).addScaledVector(q.p2, 3 * m * k * k).addScaledVector(q.p3, k * k * k);
  };
  const p = new THREE.Vector3(), q = new THREE.Vector3();
  const LAST = lands(N - 1);

  return {
    id: 'missiles', name: 'Arcane Missiles', element: 'Arcane', hue: '#b48cff', dur: B.end,
    beats: [[0, 'She stands ready'], [B.gather, 'Six lights wake and circle'], [B.launch, 'They leave one by one'], [lands(0), 'Six strikes'], [LAST + 0.3, 'The stone hums']],
    simFrom: null,
    track: [rest(0), seg('mage_soell_cast', 0.35, { speed: 0.8 }), seg('mage_soell_cast', 1.2625, { from: 0.73, speed: 0.3, fade: 0 }), seg('mage_soell_cast', 2.1625, { from: 1.0, fade: 0 }), rest(3.2, 0.6)],
    enter() {
      const b = [{ at: [MAGE.x, 0.05, MAGE.z], t: B.gather - 0.2, n: 100, jitter: 1.3, shell: 1.3, flat: 1, speed: [0.2, 0.8], life: [0.6, 1.2], color: VIOLET, dir: [0, 0, 0], grav: -2.4, drag: 1, size: 0.01, tail: 0.012, twinkle: 0.7 }];
      const rings = [{ at: [MAGE.x, 0.05, MAGE.z], t: B.gather - 0.1, life: 1.1, radius: 1.6, color: [0.6, 0.35, 1.2], width: 0.02, ease: 1.5 }];
      curves.forEach((cv, i) => {
        const h = cv.p3;
        b.push({ at: [h.x, h.y, h.z], t: lands(i), n: 115, speed: [2, 9], life: [0.3, 1.0], color: PINK, dir: [-AHEAD.x, 0.35, -AHEAD.z], spread: 0.95, grav: 6, drag: 1.8, size: 0.013, tail: 0.03, twinkle: 0.3 });
        rings.push({ at: [h.x - AHEAD.x * 0.15, h.y, h.z - AHEAD.z * 0.15], t: lands(i), life: 0.32, radius: 1.0, color: [0.75, 0.45, 1.3], normal: [-AHEAD.x, 0.05, -AHEAD.z], width: 0.035 });
      });
      b.push({ at: [TARGET.x, 1.5, TARGET.z], t: LAST, n: 120, jitter: 1.0, shell: 1.2, speed: [0.1, 0.6], life: [1.0, 2.0], color: VIOLET, dir: [0, 0, 0], grav: 0.5, drag: 2, size: 0.009, tail: 0.008, twinkle: 1 });
      S.bursts.set(b); S.rings.set(rings);
    },
    leave() { strips.clear(); },
    update(t) {
      const cam = S.CAM.pos;
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      let hits = 0, veins = 0, lean = 0, lastHit = -1, flying = null;
      for (let i = 0; i < N; i++) {
        const t0 = born(i), t1 = lands(i);
        strips.off(i);
        const a = t - t1;
        if (a > 0) {
          hits += bell(a, 0.02, 0.18); veins += bell(a, 0.02, 0.6); lean += Math.exp(-a * 5) * Math.sin(a * 22); lastHit = i;
          S.glows.add(curves[i].p3, 3.4, PINK, 1.6 * bell(a, 0.015, 0.07), { rays: 6, turn: i * 0.5, halo: 0.5 });
          S.kick(a, 0.22, 9); S.pop(a, 0.06, 14);
        }
        if (t < t0 || a > PTS * STEP) continue;
        const grown = sat((t - t0) / 0.2), away = t > leaves(i);
        for (let j = 0; j < PTS; j++) { where(i, Math.min(t1, Math.max(t0, t - j * STEP)), q); strips.path.set([q.x, q.y, q.z], j * 3); }
        const pw = grown * (away ? 1.5 : 0.7);
        strips.write(i, PTS, cam, (k) => (away ? 0.075 : 0.04) * (1 - k) + 0.006, (k) => pw * Math.pow(1 - k, 1.3));
        if (a < 0) {
          where(i, t, p);
          S.glows.add(p, (away ? 1.0 : 0.55) * grown, VIOLET, (away ? 1.5 : 1.0) * grown, { rays: 4, turn: t * 3 + i, halo: 0.4, core: 0.7 });
          if (away && !flying) flying = p.clone();
        }
      }
      strips.commit();
      const gathered = span(t, B.gather, leaves(N - 1) + 0.1, 0.4);
      c.lerpVectors(C0, C1, ease((t - 0.95) / 0.4));
      light(S.lightB, c.x, c.y, c.z + 0.2, VIOLET, 30 * gathered);
      if (flying) light(S.lightC, flying.x, flying.y, flying.z, VIOLET, 55);
      light(S.lightA, TARGET.x - AHEAD.x * 1.2, 1.5, TARGET.z - AHEAD.z * 1.2 + 0.5, PINK, 190 * Math.min(1.6, hits));

      const T = S.target;
      if (lastHit >= 0) T.U.hit.value.copy(curves[lastHit].p3);
      T.U.reach.value = 1.0;
      T.U.heatCol.value.setRGB(0.6, 0.3, 1.0); T.U.heat.value = 1.1 * Math.min(1.5, hits);
      T.U.veinCol.value.setRGB(0.7, 0.4, 1.0); T.U.veins.value = Math.min(1.5, 0.8 * veins) * out; T.U.veinRate.value = 14;
      T.rock(AHEAD.x, AHEAD.z, 0.022 * lean);
      S.dim = 1 - 0.3 * span(t, B.gather, LAST + 0.7, 0.6);
    },
  };
}
