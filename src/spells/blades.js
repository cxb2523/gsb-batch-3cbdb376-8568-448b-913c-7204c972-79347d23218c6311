// Spirit blades. Nine swords of light wake in a fan above her, swing round to point at the standing stone, and
// go one after another: three into the stone, six into the paving round its foot. They stand there humming
// until her arms come down, then all of them go up in light at once.
import { attribute, vec3, vec4, float, positionGeometry, positionWorld, normalWorld, cameraPosition, normalize, dot, abs, pow, exp, smoothstep, texture3D } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPELLS } from '../stage.js';
import { createStrips } from '../fx/strips.js';
import { seg, rest, bell, span, light, hash } from './kit.js';

const LEN = 1.48;                                   // tip to pommel, before scaling
// a sword with its tip at the origin and its hilt down the -y axis: a four-sided blade, a guard, a grip, a pommel
function swordGeometry(THREE) {
  const w = 0.065, th = 0.017, tip = 0.24, blade = 1.12;
  const R = [[w, 0], [0, th], [-w, 0], [0, -th]], pos = [];
  for (let j = 0; j < 4; j++) {
    const [x0, z0] = R[j], [x1, z1] = R[(j + 1) % 4];
    pos.push(0, 0, 0, x1, -tip, z1, x0, -tip, z0);
    pos.push(x0, -tip, z0, x1, -tip, z1, x1 * 0.8, -blade, z1, x0, -tip, z0, x1 * 0.8, -blade, z1, x0 * 0.8, -blade, z0);
  }
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.computeVertexNormals();
  const part = (g, y) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); n.translate(0, y, 0); return n; };
  return mergeGeometries([
    b, part(new THREE.BoxGeometry(0.38, 0.045, 0.06), -blade - 0.02), part(new THREE.CylinderGeometry(0.02, 0.023, 0.26, 6), -blade - 0.17),
    part(new THREE.OctahedronGeometry(0.048), -blade - 0.33),
  ]);
}

export function blades(S) {
  const B = SPELLS.blades, { THREE, AHEAD, SIDE, MAGE, TARGET, sat, ease } = S;
  const N = B.count, SCALE = 1.3, HALF = LEN * SCALE * 0.5, FULL = LEN * SCALE;
  const JADE = [0.12, 1.0, 0.62], PALE = [0.5, 1.0, 0.82];
  const UP = new THREE.Vector3(0, 1, 0);

  // ---- the swords: light with no body, brightest along the spine and on the edges you look across
  const geo = swordGeometry(THREE);
  const K = new Float32Array(N * 4);
  const aK = new THREE.InstancedBufferAttribute(K, 4).setUsage(THREE.DynamicDrawUsage);   // glow, how much has appeared, how much has gone, seed
  geo.setAttribute('aK', aK);
  const mat = new THREE.NodeMaterial();
  mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending; mat.side = THREE.DoubleSide;
  {
    const k = attribute('aK', 'vec4'), pg = positionGeometry;
    const along = pg.y.negate().div(LEN);                                   // 0 at the tip, 1 at the pommel
    const view = normalize(cameraPosition.sub(positionWorld));
    const rim = pow(float(1).sub(abs(dot(normalWorld, view))), 1.6);
    const n = texture3D(S.noise3).sample(vec3(pg.x.mul(4), pg.y.mul(1.3).add(S.uWall.mul(0.5)), pg.z.mul(4)).add(k.w)).level(0);
    const spine = exp(pg.x.div(0.02).pow(2).negate()).mul(smoothstep(0.72, 0.76, along).oneMinus());
    // it draws itself from the hilt to the tip, and when it goes it breaks up through its own grain
    const from = float(1.06).sub(k.y.mul(1.2));
    const shown = smoothstep(from, from.add(0.07), along);
    const front = smoothstep(from, from.add(0.07), along).mul(smoothstep(from.add(0.07), from.add(0.16), along).oneMinus());
    const grain = n.r.mul(0.7).add(along.mul(0.3));
    const left = smoothstep(k.z.mul(1.25).sub(0.12), k.z.mul(1.25).sub(0.04), grain);
    const edge = smoothstep(k.z.mul(1.25).sub(0.12), k.z.mul(1.25).sub(0.04), grain).mul(smoothstep(k.z.mul(1.25).sub(0.04), k.z.mul(1.25).add(0.08), grain).oneMinus()).mul(k.z.greaterThan(0.001).select(float(1), float(0)));
    const body = vec3(...JADE).mul(float(0.3).add(rim.mul(1.3)).add(n.g.mul(0.45))).add(vec3(...PALE).mul(spine.mul(0.9)));
    mat.fragmentNode = vec4(body.mul(k.x).mul(shown).mul(left).add(vec3(...PALE).mul(front.mul(2.2).add(edge.mul(1.8)).mul(k.x.max(0.6)))), 1);
  }
  const swords = new THREE.InstancedMesh(geo, mat, N);
  swords.frustumCulled = false; swords.renderOrder = 7;
  const strips = createStrips({ strips: N, pts: 14, core: [0.45, 1.0, 0.78], halo: [0.06, 0.8, 0.5], coreGain: 4, haloGain: 1.7, mirror: S.mirror });
  S.scene.add(swords, strips.group);

  // ---- where each one hangs, where it lands, and when it goes (outside in, so the last is the middle one)
  const born = (i) => B.summon + 0.11 * i;
  const ORDER = [0, 8, 1, 7, 2, 6, 3, 5, 4];
  const leaves = (i) => B.launch + ORDER.indexOf(i) * B.gap, lands = (i) => leaves(i) + B.flight;
  const FLOOR = { 0: [-1.55, -0.3], 1: [-1.05, -1.0], 2: [-0.45, -1.5], 6: [0.5, -1.55], 7: [1.1, -0.95], 8: [1.6, -0.25] };   // right of the stone, ahead of it
  const STONE = { 3: 1.0, 4: 2.1, 5: 1.55 };
  const fan = new THREE.Vector3(MAGE.x - AHEAD.x * 0.4, 2.3, MAGE.z - AHEAD.z * 0.4);
  const each = Array.from({ length: N }, (_, i) => {
    const ph = (-72 + i * 124 / (N - 1)) * Math.PI / 180;
    const hang = fan.clone().addScaledVector(AHEAD, 2.5 * Math.sin(ph)).addScaledVector(SIDE, i % 2 ? 0.4 : -0.4); hang.y += 1.9 * Math.cos(ph);
    let face;                                                       // where it meets the surface
    if (i in FLOOR) face = new THREE.Vector3(TARGET.x + SIDE.x * FLOOR[i][0] + AHEAD.x * FLOOR[i][1], 0, TARGET.z + SIDE.z * FLOOR[i][0] + AHEAD.z * FLOOR[i][1]);
    else {
      const y = STONE[i], h = new THREE.Vector3(hang.x - TARGET.x, 0, hang.z - TARGET.z).normalize(), r = 0.47 - 0.08 * (y - 1);
      face = new THREE.Vector3(TARGET.x + h.x * r, y, TARGET.z + h.z * r);
    }
    const dir = face.clone().sub(hang).normalize();
    const tip0 = hang.clone().addScaledVector(dir, HALF - 0.22);    // drawn back a little, just before it goes
    const tip1 = face.clone().addScaledVector(dir, i in FLOOR ? 0.34 : 0.3);
    const shake = new THREE.Vector3().crossVectors(dir, UP).normalize();
    return { hang, face, dir, tip0, tip1, shake, aim: new THREE.Quaternion().setFromUnitVectors(UP, dir), floor: i in FLOOR };
  });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), mx = new THREE.Matrix4();
  const q = new THREE.Quaternion(), qw = new THREE.Quaternion(), still = new THREE.Quaternion();
  const tip = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3(), sc = new THREE.Vector3(SCALE, SCALE, SCALE);
  // the tip of sword i in flight at time t
  const flying = (i, t, out) => out.lerpVectors(each[i].tip0, each[i].tip1, Math.pow(sat((t - leaves(i)) / B.flight), 2));
  const LAST = lands(4);

  return {
    id: 'blades', name: 'Spirit Blades', element: 'Spirit', hue: '#4fe6b4', dur: B.end,
    beats: [[0, 'She stands ready'], [B.summon, 'Nine blades wake above her'], [B.aim, 'They turn on the stone'], [B.launch, 'They go, one by one'], [LAST + 0.1, 'They stand humming'], [B.burst, 'They go up in light']],
    simFrom: null,
    track: [
      rest(0), seg('Charged_Spell_Cast', 0.3, { from: 0.3 }), seg('Charged_Spell_Cast', 0.75, { from: 0.75, speed: 0.6, fade: 0 }),
      seg('Charged_Spell_Cast', 2.05, { from: 1.53, fade: 0 }), seg('Charged_Spell_Cast', 2.39, { from: 1.87, speed: 0.09, fade: 0 }),
      seg('Charged_Spell_Cast', 4.61, { from: 2.07, fade: 0 }), rest(5.1),
    ],
    enter() {
      S.marks.U.hot.value.setRGB(0.2, 1.0, 0.66);
      const b = [], rings = [], dust = [], craters = [];
      each.forEach((e, i) => {
        const f = e.face;
        b.push({ at: [e.hang.x, e.hang.y, e.hang.z], t: born(i), n: 18, shell: 0.5, speed: [0.2, 1.2], life: [0.4, 0.9], color: JADE, dir: [0, 0, 0], grav: 0.5, drag: 2, size: 0.01, tail: 0.01, twinkle: 1 });
        b.push({ at: [f.x, f.y + 0.05, f.z], t: lands(i), n: 70, speed: [2, 8], life: [0.3, 0.9], color: PALE, dir: [-e.dir.x * 0.5, 0.8, -e.dir.z * 0.5], spread: 0.8, grav: 8, drag: 1.6, size: 0.013, tail: 0.03, twinkle: 0.3 });
        b.push({ at: [f.x - e.dir.x * 0.6, f.y + 0.2 - e.dir.y * 0.6, f.z - e.dir.z * 0.6], t: B.burst, n: 60, jitter: 0.25, shell: 0.7, speed: [0.3, 2.2], life: [0.8, 2.0], color: JADE, dir: [0, 0, 0], up: 0.6, grav: -1.6, drag: 1.4, size: 0.011, tail: 0.015, twinkle: 1 });
        if (e.floor) {
          rings.push({ at: [f.x, 0.05, f.z], t: lands(i), life: 0.32, radius: 0.8, color: [0.3, 1.2, 0.8], width: 0.035 });
          dust.push({ at: [f.x, 0.2, f.z], t: lands(i), vel: [e.dir.x * 1.2, 0.5, e.dir.z * 1.2], life: 1.6, size: [0.18, 0.6], dark: 0.45, dense: 0.6 });
          craters.push({ x: f.x, z: f.z, t: lands(i), r: 0.26 });
        } else rings.push({ at: [f.x - e.dir.x * 0.1, f.y, f.z - e.dir.z * 0.1], t: lands(i), life: 0.3, radius: 0.8, color: [0.4, 1.2, 0.85], normal: [-e.dir.x, -e.dir.y, -e.dir.z], width: 0.035 });
      });
      rings.push({ at: [TARGET.x - AHEAD.x * 0.6, 0.05, TARGET.z - AHEAD.z * 0.6], t: B.burst, life: 0.6, radius: 4.6, color: [0.2, 1.0, 0.62], width: 0.03, fill: 0.05 });
      S.bursts.set(b); S.rings.set(rings); S.dust.set(dust); S.marks.set({ craters });
    },
    leave() { for (let i = 0; i < N; i++) swords.setMatrixAt(i, zero); swords.instanceMatrix.needsUpdate = true; strips.clear(); },
    update(t) {
      const cam = S.CAM.pos, bu = t - B.burst;
      const out = 1 - ease((t - (B.end - 0.6)) / 0.45);
      let hits = 0, lean = 0, lastStone = -1, rider = null;
      for (let i = 0; i < N; i++) {
        const e = each[i], tb = born(i), tl = leaves(i), th = lands(i), a = t - th;
        strips.off(i);
        if (t < tb || bu > 0.5) { swords.setMatrixAt(i, zero); K[i * 4] = 0; continue; }
        let glow = 1;
        if (t < tl) {
          // hanging: it wakes pointing up, swings round to its mark, and draws back just before it goes
          const turned = ease((t - (B.aim + 0.025 * i)) / 0.32);
          q.slerpQuaternions(still, e.aim, turned);
          d.copy(UP).applyQuaternion(q);
          c.copy(e.hang); c.y += 0.05 * Math.sin(t * 2.3 + i) * (1 - turned);
          c.addScaledVector(e.dir, -0.22 * ease((t - (tl - 0.16)) / 0.16));
          tip.copy(c).addScaledVector(d, HALF);
          glow = 0.9 + 0.15 * Math.sin(t * 9 + i * 2) + 1.2 * bell(t - tb, 0.03, 0.2) + 0.5 * ease((t - (tl - 0.16)) / 0.16);
        } else if (a < 0) {
          q.copy(e.aim); flying(i, t, tip); glow = 1.4; rider = tip.clone();
        } else {
          // home: it shivers, settles, and flares up before the end
          qw.setFromAxisAngle(e.shake, 0.09 * Math.exp(-a * 7) * Math.sin(a * 48));
          q.copy(e.aim).premultiply(qw); tip.copy(e.tip1);
          glow = 0.6 + 0.1 * Math.sin(t * 7 + i) + 0.9 * bell(a, 0.02, 0.2) + 0.8 * ease((t - (B.burst - 0.4)) / 0.4);
          hits += bell(a, 0.02, 0.2);
          if (!e.floor) { lean += Math.exp(-a * 5) * Math.sin(a * 22); lastStone = i; }
          S.glows.add(e.face, 1.3, JADE, 0.6 * bell(a, 0.015, 0.07), { rays: 4, turn: i, halo: 0.3, core: 0.5 });
          S.kick(a, 0.2, 9);
        }
        mx.compose(tip, q, sc); swords.setMatrixAt(i, mx);
        K[i * 4] = glow; K[i * 4 + 1] = sat((t - tb) / 0.32); K[i * 4 + 2] = sat(bu / 0.42); K[i * 4 + 3] = hash(i, 5) * 7;
        S.glows.add(e.hang, 1.1, JADE, 0.9 * bell(t - tb, 0.03, 0.14), { rays: 4, turn: i * 0.7, halo: 0.4, core: 0.6 });
        // a ribbon behind it in flight; a shaft of light straight up out of it at the end
        if (t > tl && a < 0.16) {
          for (let j = 0; j < 14; j++) { flying(i, Math.min(th, Math.max(tl, t - j * 0.011)), p).addScaledVector(e.dir, -FULL * 0.9); strips.path.set([p.x, p.y, p.z], j * 3); }
          strips.write(i, 14, cam, (k) => 0.045 * (1 - k) + 0.004, (k) => 0.8 * Math.pow(1 - k, 1.6));
        } else if (bu > 0) {
          const h = 3.6 * ease(bu / 0.14), base = Math.max(0.05, e.face.y);
          for (let j = 0; j < 14; j++) strips.path.set([e.face.x, base + h * j / 13, e.face.z], j * 3);
          strips.write(i, 14, cam, (k) => 0.08 * (1 - k) + 0.008, (k) => 0.9 * Math.exp(-bu / 0.2) * (1 - 0.7 * k));
          S.glows.add(e.face, 1.3, JADE, 0.4 * bell(bu, 0.02, 0.1), { halo: 0.4, core: 0.4 });
        }
      }
      swords.instanceMatrix.needsUpdate = true; aK.needsUpdate = true;
      strips.commit();

      const hung = span(t, B.summon, leaves(4) + 0.05, 0.4);
      light(S.lightB, fan.x, fan.y + 0.6, fan.z + 0.5, JADE, 22 * hung);
      if (rider) light(S.lightC, rider.x, rider.y, rider.z, JADE, 36);
      const stood = span(t, lands(0), B.burst + 0.05, 0.3);
      light(S.lightA, TARGET.x - AHEAD.x * 1.3, 1.3, TARGET.z - AHEAD.z * 1.3 + 0.6, JADE, 30 * Math.min(1.3, hits) + 14 * stood + 26 * ease((t - (B.burst - 0.4)) / 0.4) * (bu < 0 ? 1 : 0) + 80 * bell(bu, 0.03, 0.3));

      const T = S.target;
      if (lastStone >= 0) T.U.hit.value.copy(each[lastStone].face);
      T.U.reach.value = 1.1;
      T.U.heatCol.value.setRGB(0.2, 1.0, 0.66); T.U.heat.value = lastStone >= 0 ? 0.28 * Math.min(1.3, hits) + 0.1 * stood : 0;
      T.U.veinCol.value.setRGB(0.3, 1.0, 0.75); T.U.veins.value = (lastStone >= 0 ? 0.3 * stood : 0) + 0.6 * bell(bu, 0.03, 0.6) * out; T.U.veinRate.value = 11;
      T.rock(AHEAD.x, AHEAD.z, 0.028 * lean + (bu > 0 ? 0.07 * Math.exp(-bu * 2.6) * Math.sin(bu * 10) : 0));
      S.dim = 1 - 0.55 * span(t, B.summon, B.burst + 0.6, 0.6);
      S.kick(bu, 0.9); S.pop(bu, 0.04);
    },
  };
}
