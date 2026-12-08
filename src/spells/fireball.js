// Fireball. Fire gathers between her hands, she throws it, and it bursts on the standing stone. The fire is
// the fluid simulation all the way: a small emitter is the ball, and the trail is what it leaves in the air.
import { SPELLS } from '../stage.js';
import { fling } from '../fx/rock.js';
import { seg, rest, bell, span, light, flicker } from './kit.js';

export function fireball(S) {
  const B = SPELLS.fireball, { THREE, sim, AHEAD, MAGE, HIT, sat, ease } = S;
  const E = sim.emitters;
  const G = new THREE.Vector3(MAGE.x + AHEAD.x * 0.5, 1.22, MAGE.z + AHEAD.z * 0.5);        // where it gathers
  const L0 = new THREE.Vector3(MAGE.x + AHEAD.x * 1.0, 1.12, MAGE.z + AHEAD.z * 1.0);       // where it leaves her hands
  const FOOT = [HIT.x - AHEAD.x * 0.3, 0, HIT.z - AHEAD.z * 0.3];
  const FIRE = [1.0, 0.5, 0.14], PALE = [1.0, 0.74, 0.4];
  const back = Math.atan2(-AHEAD.z, -AHEAD.x);
  const p = new THREE.Vector3();
  // the middle of the ball at time t
  const where = (t, out) => {
    const c = t - B.release;
    if (c < 0) return out.lerpVectors(G, L0, ease((c + 0.16) / 0.16));
    const k = Math.pow(sat(c / (B.hit - B.release)), 1.12);
    out.lerpVectors(L0, HIT, k);
    out.y += Math.sin(Math.PI * k) * 0.1;
    return out;
  };
  const K = { window: 0.05, r0: 0.6, r1: 2.4, swell: 0.2 };
  const fuelBall = (e, a0, dx, dy, dz, rad) => {
    if (!(a0 >= 0 && a0 < K.window)) return;
    e.pos.value.set(HIT.x + dx, HIT.y + dy, HIT.z + dz); e.rad.value = rad; e.rough.value = 0.7;
    e.fuel.value = 1.0 / K.window; e.temp.value = 1.2 / K.window; e.dens.value = 0.1 / K.window;
  };

  return {
    id: 'fireball', name: 'Fireball', element: 'Fire', hue: '#ff8a3c', dur: B.end,
    beats: [[0, 'She stands ready'], [B.charge, 'Fire gathers in her hands'], [B.release, 'The throw'], [B.hit, 'The burst'], [B.hit + 0.9, 'The stone burns']],
    simFrom: B.charge - 0.05, simOrigin: new THREE.Vector3(0.9, 0, -0.25),
    track: [rest(0), seg('mage_soell_cast_3', 0.3, { speed: 0.62 }), seg('mage_soell_cast_3', 1.59, { from: 0.8, fade: 0 }), rest(4.0)],
    enter() {
      const flight = B.hit - B.release;
      const trail = Array.from({ length: 8 }, (_, i) => {
        const k = (i + 0.5) / 8;
        where(B.release + flight * Math.pow(k, 1 / 1.12), p);
        return { at: [p.x, p.y, p.z], t: B.release + flight * Math.pow(k, 1 / 1.12), n: 14, speed: [0.3, 1.8], life: [0.4, 0.95], color: FIRE, dir: [0, 0, 0], grav: 3.5, drag: 1.5, size: 0.012, tail: 0.03 };
      });
      S.bursts.set([
        { at: [G.x, G.y, G.z], t: B.charge, n: 110, jitter: B.release - B.charge - 0.3, shell: 1.3, life: [0.3, 0.55], color: FIRE, dir: [0, 0, 0], aim: [G.x, G.y, G.z], drag: -2.6, grav: 0, size: 0.011, tail: 0.035 },
        { at: [L0.x, L0.y, L0.z], t: B.release, n: 50, speed: [1.5, 7], life: [0.25, 0.6], color: PALE, dir: [AHEAD.x, 0.1, AHEAD.z], spread: 0.55, grav: 4, size: 0.012 },
        ...trail,
        { at: [HIT.x, HIT.y, HIT.z], t: B.hit, n: 340, speed: [3, 14], life: [0.5, 1.5], color: FIRE, dir: [-AHEAD.x * 0.6, 0.5, -AHEAD.z * 0.6], spread: 1, grav: 8, drag: 1.6, size: 0.017, tail: 0.035 },
        { at: [HIT.x, HIT.y, HIT.z], t: B.hit + 0.05, n: 130, jitter: 0.5, shell: 0.5, speed: [0.4, 2.2], life: [1.5, 3.0], color: [1.0, 0.42, 0.1], dir: [0, 0, 0], grav: -0.7, drag: 1.2, size: 0.011, tail: 0.02, twinkle: 0.7 },
      ]);
      S.rings.set([
        { at: [FOOT[0], 0.05, FOOT[2]], t: B.hit, life: 0.55, radius: 3.4, color: [1.2, 0.6, 0.2], width: 0.03, fill: 0.15 },
        { at: [HIT.x - AHEAD.x * 0.2, HIT.y, HIT.z - AHEAD.z * 0.2], t: B.hit, life: 0.34, radius: 1.9, color: [1.2, 0.8, 0.4], normal: [-AHEAD.x, 0.1, -AHEAD.z], width: 0.035 },
      ]);
      S.dust.set(Array.from({ length: 7 }, (_, i) => {
        const a = back - 1.5 + 3.0 * (i / 6);
        return { at: [FOOT[0] + Math.cos(a) * 0.5, 0.3, FOOT[2] + Math.sin(a) * 0.5], t: B.hit + 0.02 * i, vel: [Math.cos(a) * 2.6, 0.5, Math.sin(a) * 2.6], life: 2.6, size: [0.35, 1.25], warm: 0.9, dark: 0.55, rise: 0.3 };
      }));
      S.chunks.set(fling(FOOT, B.hit, 10, { out: [1.5, 5], up: [2.5, 6], size: [0.04, 0.11], arc: [back - 1.3, back + 1.3], seed: 3 }), B.end);
    },
    sim(t) {
      const a = t - B.hit, c = t - B.release, P = sim.P;
      const sooty = a > -0.05 && a < 1.2;
      P.soot.value = sooty ? 0.13 : 0.03; P.sootBurn.value = sooty ? 0.1 : 0.02;
      P.dissipation.value = 0.5 + 1.1 * ease((a - 1.6) / 1.5);
      if (t > B.charge && a < 0) {
        const e = E[0], g = sat((t - B.charge) / (B.release - B.charge));
        where(t, e.pos.value);
        if (c < 0) { e.rad.value = 0.13 + 0.15 * g; e.rough.value = 0.6; e.fuel.value = 3 + 6 * g; e.temp.value = 5 + 3 * g; e.dens.value = 0.01; }
        else { e.rad.value = 0.3; e.rough.value = 0.5; e.fuel.value = 34; e.temp.value = 24; e.dens.value = 0.05; }
      }
      fuelBall(E[0], a, -AHEAD.x * 0.3, -0.35, -AHEAD.z * 0.3, 1.0);
      fuelBall(E[2], a - 0.035, -AHEAD.x * 0.55, 0.35, -AHEAD.z * 0.55 + 0.35, 0.7);
      const u = a / K.swell, swelling = u >= 0 && u < 1;
      sim.blast.pos.value.set(HIT.x - AHEAD.x * 0.3, HIT.y - 0.35, HIT.z - AHEAD.z * 0.3);
      sim.blast.r.value = swelling ? K.r1 - (K.r1 - K.r0) * (1 - u) * (1 - u) : 1;
      sim.blast.v.value = swelling ? 2 * (K.r1 - K.r0) * (1 - u) / K.swell : 0;
      if (a >= 0 && a < 0.1) {
        const e = E[1];
        e.pos.value.set(FOOT[0], -0.55, FOOT[2]); e.rad.value = 1.5; e.rough.value = 0.9; e.dens.value = 0.5;
      } else if (a > 0.3 && a < 2.7) {
        // what is left of it burns on the face of the stone for a while
        const k = span(a, 0.3, 2.7, 0.5), puff = 0.7 + 0.3 * Math.sin(t * 7);
        const e = E[1];
        e.pos.value.set(HIT.x + AHEAD.x * 0.1, 0.45, HIT.z + AHEAD.z * 0.1); e.rad.value = 0.5; e.rough.value = 0.7;
        e.fuel.value = 3.0 * k * puff; e.temp.value = 4.2 * k; e.dens.value = 0.03 * k;
        const f = E[2];
        f.pos.value.set(HIT.x + AHEAD.x * 0.15, 1.55, HIT.z + AHEAD.z * 0.15); f.rad.value = 0.34; f.rough.value = 0.7;
        f.fuel.value = 2.2 * k * (1.3 - puff); f.temp.value = 3.6 * k; f.dens.value = 0.02 * k;
      }
    },
    update(t) {
      const a = t - B.hit, c = t - B.release;
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      const g = sat((t - B.charge) / (B.release - B.charge));
      where(t, p);
      const fl = 0.8 + 0.2 * flicker(t, 23);
      if (t > B.charge && a < 0) {
        const fly = c > 0;
        S.glows.add(p, fly ? 2.3 : 0.5 + 1.0 * g, fly ? PALE : FIRE, (fly ? 2.4 : 1.3 * g) * fl, { halo: 0.5 });
        light(S.lightA, p.x, p.y + 0.1, p.z, FIRE, (fly ? 130 : 8 + 60 * g * g) * fl);
      } else if (a >= 0) {
        const burn = span(a, 0.3, 2.9, 0.6) * out;
        light(S.lightA, HIT.x - AHEAD.x * 0.75, HIT.y + 0.15, HIT.z - AHEAD.z * 0.75 + 0.3, FIRE, 440 * bell(a, 0.03, 0.3) + 55 * burn * fl);
        light(S.lightB, HIT.x, 3.0, HIT.z + 1.6, PALE, 120 * bell(a, 0.03, 0.45));
        S.glows.add(HIT, 7.5, PALE, 2.2 * bell(a, 0.02, 0.08), { rays: 6, turn: 0.4, halo: 0.6 });
      }
      const T = S.target;
      T.U.hit.value.copy(HIT);
      T.U.heat.value = 1.7 * bell(a, 0.05, 1.5) * out;
      T.U.scorch.value = ease(a / 0.3) * out;
      if (a > 0) T.rock(AHEAD.x, AHEAD.z, 0.085 * Math.exp(-a * 2.4) * Math.sin(a * 10));
      S.marks.burn(0, FOOT[0], FOOT[2], 1.7, ease(a / 0.25) * out, bell(a, 0.05, 1.6));
      S.kick(a, 1.1); S.pop(a, 0.22);
    },
  };
}
