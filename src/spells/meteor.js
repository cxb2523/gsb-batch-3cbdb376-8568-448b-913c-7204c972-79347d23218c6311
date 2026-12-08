// Meteor. She rises off the ground and calls a burning rock out of the night sky. Its light reaches the court
// before it does; it comes in over the arcade trailing real fire and buries itself in front of the standing stone.
import { texture3D, positionGeometry, uniform, vec3, smoothstep } from 'three/tsl';
import { SPELLS } from '../stage.js';
import { createStrips } from '../fx/strips.js';
import { fling } from '../fx/rock.js';
import { seg, rest, bell, span, light, flicker, hash } from './kit.js';

export function meteor(S) {
  const B = SPELLS.meteor, { THREE, sim, AHEAD, SIDE, MAGE, TARGET, sat, ease } = S;
  const E = sim.emitters;
  const I = new THREE.Vector3(TARGET.x - AHEAD.x * 1.25 + SIDE.x * 0.15, 0, TARGET.z - AHEAD.z * 1.25 + SIDE.z * 0.15);
  const FROM = new THREE.Vector3(I.x + 5.5, 16, I.z - 11), TO = new THREE.Vector3(I.x, 0.35, I.z);
  const FIRE = [1.0, 0.5, 0.14], PALE = [1.0, 0.78, 0.45];
  const FALL = B.hit - B.sight;
  const along = (t) => Math.pow(sat((t - B.sight) / FALL), 1.2);
  const where = (t, out) => out.lerpVectors(FROM, TO, along(t));
  const p = new THREE.Vector3(), q = new THREE.Vector3();

  // the rock: dark crust over a core that shows through the cracks
  const uHeat = uniform(1);
  const rockMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
  rockMat.flatShading = true;
  const n = texture3D(S.noise3).sample(positionGeometry.mul(0.9).add(vec3(0.3, 0.1, 0.7))).level(0);
  rockMat.colorNode = vec3(0.07, 0.06, 0.055);
  rockMat.emissiveNode = vec3(1.0, 0.4, 0.07).mul(smoothstep(0.55, 0.9, n.a).mul(6).add(n.g.mul(0.8)).add(0.25)).mul(uHeat);
  const geo = new THREE.IcosahedronGeometry(0.46, 1);
  { const g = geo.attributes.position; for (let i = 0; i < g.count; i++) { const s = 0.8 + 0.4 * hash(Math.round(g.getX(i) * 50), Math.round(g.getY(i) * 50), Math.round(g.getZ(i) * 50)); g.setXYZ(i, g.getX(i) * s, g.getY(i) * s * 0.85, g.getZ(i) * s); } geo.computeVertexNormals(); }
  const rock = new THREE.Mesh(geo, rockMat);
  rock.castShadow = true; rock.visible = false;
  const strips = createStrips({ strips: 2, pts: 30, core: [1.0, 0.9, 0.7], halo: [1.0, 0.35, 0.06], coreGain: 9, haloGain: 2.4, mirror: S.mirror });
  S.scene.add(rock, strips.group);

  const K = { window: 0.05, r0: 0.7, r1: 3.2, swell: 0.22 };
  const fuelBall = (e, a0, dx, dy, dz, rad) => {
    if (!(a0 >= 0 && a0 < K.window)) return;
    e.pos.value.set(I.x + dx, dy, I.z + dz); e.rad.value = rad; e.rough.value = 0.7;
    e.fuel.value = 1.0 / K.window; e.temp.value = 1.2 / K.window; e.dens.value = 0.1 / K.window;
  };
  const LIFT = 0.62;
  const lift = (t) => (LIFT * ease((t - B.rise) / 1.0) + 0.04 * Math.sin(t * 2.2) * ease((t - B.rise - 0.6) / 0.6)) * (1 - ease((t - B.land + 0.55) / 0.6));

  return {
    id: 'meteor', name: 'Meteor', element: 'Sky fire', hue: '#ff6b3a', dur: B.end,
    beats: [[0, 'She stands ready'], [B.rise, 'She rises'], [B.call, 'She calls it down'], [B.sight, 'Its light is on the court'], [B.hit, 'It lands'], [B.land, 'She comes down']],
    simFrom: 2.5, simOrigin: I.clone(),
    track: [rest(0), seg('Float', 0.4, { fade: 0.6, loop: true }), rest(B.land + 0.15, 0.6)],
    lift,
    enter() {
      const shed = Array.from({ length: 7 }, (_, i) => {
        const tt = B.sight + FALL * (0.45 + 0.075 * i);
        where(tt, p);
        return { at: [p.x, p.y, p.z], t: tt, n: 22, speed: [0.5, 3], life: [0.5, 1.2], color: FIRE, dir: [0, 0, 0], grav: 4, drag: 1.2, size: 0.014, tail: 0.03 };
      });
      S.bursts.set([
        { at: [MAGE.x, 0.05, MAGE.z], t: B.rise, n: 110, jitter: 1.6, shell: 1.3, flat: 1, speed: [0.2, 0.9], life: [0.6, 1.3], color: FIRE, dir: [0, 0, 0], grav: -2.6, drag: 1, size: 0.01, tail: 0.015, twinkle: 0.5 },
        ...shed,
        { at: [I.x, 0.3, I.z], t: B.hit, n: 620, speed: [4, 17], life: [0.6, 1.8], color: FIRE, dir: [0, 1, 0], spread: 1, up: 0.45, grav: 8.5, drag: 1.3, size: 0.018, tail: 0.04 },
        { at: [I.x, 0.8, I.z], t: B.hit + 0.05, n: 170, jitter: 0.6, shell: 1.0, speed: [0.5, 2.6], life: [1.6, 3.2], color: [1.0, 0.42, 0.1], dir: [0, 0, 0], grav: -0.8, drag: 1.2, size: 0.011, tail: 0.02, twinkle: 0.7 },
        { at: [I.x, 4.5, I.z], t: B.hit + 1.0, n: 130, jitter: 2.0, shell: 2.6, speed: [0.2, 1], life: [2, 3.2], color: [1.0, 0.45, 0.1], dir: [0, 0, 0], grav: 1.5, drag: 1.5, size: 0.011, tail: 0.02, twinkle: 0.8 },
      ]);
      S.rings.set([
        { at: [I.x, 0.05, I.z], t: B.hit, life: 0.7, radius: 6.2, color: [1.3, 0.65, 0.22], width: 0.03, fill: 0.2 },
        { at: [I.x, 0.06, I.z], t: B.hit + 0.1, life: 0.45, radius: 3.4, color: [1.1, 0.5, 0.15], width: 0.025 },
      ]);
      S.dust.set(Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 + 0.2;
        return { at: [I.x + Math.cos(a) * 0.8, 0.35, I.z + Math.sin(a) * 0.8], t: B.hit + 0.012 * i, vel: [Math.cos(a) * 4.2, 0.6, Math.sin(a) * 4.2], life: 3.0, size: [0.45, 1.6], warm: 1, dark: 0.55, rise: 0.25 };
      }));
      S.chunks.set([
        ...fling([I.x, 0, I.z], B.hit, 30, { out: [2, 8.5], up: [3.5, 10], size: [0.07, 0.28], seed: 21 }),
        ...fling([I.x, 0, I.z], B.hit + 0.02, 12, { out: [0.8, 3], up: [2, 5], size: [0.05, 0.13], seed: 22 }),
      ], B.end);
      const ray = (ang, len) => [I.x + Math.cos(ang) * len, I.z + Math.sin(ang) * len];
      S.marks.set({
        craters: [{ x: I.x, z: I.z, t: B.hit, r: 1.3 }],
        lines: [0.6, 2.9, 4.6].map((ang, i) => ({ a: [I.x + Math.cos(ang) * 0.6, I.z + Math.sin(ang) * 0.6], b: ray(ang, 2.8 + 0.5 * i), t: B.hit + 0.02, speed: 11, w: 0.08, cool: 2.2 })),
      });
    },
    leave() { rock.visible = false; strips.clear(); },
    sim(t) {
      const a = t - B.hit, P = sim.P;
      const sooty = a > -0.05 && a < 1.4;
      P.soot.value = sooty ? 0.16 : 0.03; P.sootBurn.value = sooty ? 0.12 : 0.02;
      P.dissipation.value = 0.5 + 1.2 * ease((a - 2.2) / 1.6);
      if (a < 0) {
        const e = E[0];
        where(t, e.pos.value);
        if (e.pos.value.y < 9.2) { e.rad.value = 0.5; e.rough.value = 0.55; e.fuel.value = 32; e.temp.value = 24; e.dens.value = 0.08; }
        return;
      }
      fuelBall(E[0], a, 0, 0.55, 0, 1.35);
      fuelBall(E[2], a - 0.035, 0.5, 1.1, -0.4, 0.9);
      const u = a / K.swell, swelling = u >= 0 && u < 1;
      sim.blast.pos.value.set(I.x, 0.5, I.z);
      sim.blast.r.value = swelling ? K.r1 - (K.r1 - K.r0) * (1 - u) * (1 - u) : 1;
      sim.blast.v.value = swelling ? 2 * (K.r1 - K.r0) * (1 - u) / K.swell : 0;
      if (a < 0.1) {
        const e = E[1];
        e.pos.value.set(I.x, -0.5, I.z); e.rad.value = 2.0; e.rough.value = 0.9; e.dens.value = 0.6;
      } else if (a > 0.3 && a < 3.4) {
        // the crater burns for a while
        const k = span(a, 0.3, 3.4, 0.6), puff = 0.7 + 0.3 * Math.sin(t * 6.3);
        const e = E[1];
        e.pos.value.set(I.x, 0.35, I.z); e.rad.value = 0.78; e.rough.value = 0.8; e.fuel.value = 4.2 * k * puff; e.temp.value = 5 * k; e.dens.value = 0.03 * k;
        const f = E[2];
        f.pos.value.set(I.x + 0.45, 0.3, I.z + 0.35); f.rad.value = 0.42; f.rough.value = 0.7; f.fuel.value = 2.6 * k * (1.3 - puff); f.temp.value = 4 * k; f.dens.value = 0.02 * k;
      }
    },
    update(t) {
      const a = t - B.hit, s = t - B.sight;
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      const cam = S.CAM.pos, fl = 0.85 + 0.15 * flicker(t, 21);
      const up = lift(t) / LIFT, call = ease((t - B.call) / 0.5) * (a < 0 ? 1 : Math.exp(-a * 3));
      // she hangs in the air with her hands burning
      S.glows.add(S.handL, 0.6, FIRE, 1.0 * call, { halo: 0.5 }); S.glows.add(S.handR, 0.6, FIRE, 1.0 * call, { halo: 0.5 });
      light(S.lightB, S.chest.x, S.chest.y + 0.3, S.chest.z + 0.4, FIRE, 22 * call + 8 * up);
      S.glows.add(S.v0.set(MAGE.x, 0.06, MAGE.z), 1.8, FIRE, 0.35 * up, { halo: 1, core: 0 });

      strips.off(0); strips.off(1);
      rock.visible = s > 0;
      if (s > 0 && a < 0) {
        where(t, p);
        rock.position.copy(p); rock.rotation.set(t * 5, t * 3.1, t * 2.3); rock.scale.setScalar(1); uHeat.value = 1.6;
        for (let j = 0; j < 30; j++) { where(Math.max(B.sight, t - j * 0.012), q); strips.path.set([q.x, q.y, q.z], j * 3); }
        strips.write(0, 30, cam, (k) => 0.26 * (1 - k) + 0.02, (k) => 2.0 * Math.pow(1 - k, 1.5));
        strips.write(1, 30, cam, (k) => 0.7 * (1 - k) + 0.05, (k) => 0.3 * (1 - k));
        S.glows.add(p, 2.4, PALE, 1.8 * fl, { halo: 0.6 });
        // its light arrives before it does, and the shadows swing as it comes
        light(S.lightA, p.x, p.y, p.z, FIRE, Math.min(1700, 280 + 6 * p.y * p.y) * ease(s / 0.5) * fl);
      } else if (a >= 0) {
        rock.position.set(I.x, 0.1, I.z); rock.rotation.set(0.4, 1.1, 0.2); rock.scale.setScalar(0.85 * out);
        uHeat.value = (0.12 + 1.5 * Math.exp(-a / 1.6)) * out;
        const burn = span(a, 0.3, 3.6, 0.7) * out;
        light(S.lightA, I.x - AHEAD.x * 0.6, 1.15, I.z - AHEAD.z * 0.6 + 0.5, FIRE, 560 * bell(a, 0.03, 0.4) + 70 * burn * fl);
        light(S.lightC, I.x, 3.4, I.z + 1.5, PALE, 150 * bell(a, 0.03, 0.5));
        S.glows.add(S.v0.set(I.x, 0.8, I.z), 9, PALE, 2.6 * bell(a, 0.02, 0.09), { rays: 6, turn: 0.2, halo: 0.6 });
      }
      strips.commit();

      const T = S.target;
      T.U.hit.value.set(TARGET.x - AHEAD.x * 0.45, 0.9, TARGET.z - AHEAD.z * 0.45); T.U.reach.value = 1.7;
      T.U.heat.value = 1.5 * bell(a, 0.05, 1.6) * out;
      T.U.scorch.value = ease(a / 0.3) * out;
      if (a > 0) T.rock(AHEAD.x, AHEAD.z, 0.13 * Math.exp(-a * 2.2) * Math.sin(a * 9));
      S.marks.burn(0, I.x, I.z, 2.7, ease(a / 0.3) * out, bell(a, 0.05, 1.8));
      S.dim = 1 - 0.35 * ease((t - B.call) / 0.8) * (1 - ease(a / 1.5));
      S.lamps.U.gutter.value = bell(a, 0.05, 0.6);
      S.kick(a, 1.9, 5.5); S.pop(a, 0.28);
    },
  };
}
