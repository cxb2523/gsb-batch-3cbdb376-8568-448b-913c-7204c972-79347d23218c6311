// Things made of stone and ice: spikes that burst up through the floor one after another, and the chunks they
// throw. Spikes are a fixed list a spell writes once. Chunks are a pool a spell refills: each one's flight
// (gravity, bounces, coming to rest) is worked out when the spell starts, then looked up by the clock.
import * as THREE from 'three/webgpu';
import { attribute, vec3, float, positionGeometry, positionWorld, normalWorld, texture3D, smoothstep, mix, cameraPosition, normalize, dot, abs, pow, max } from 'three/tsl';

const rngOf = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

// a spike: a broken shard, base at y = 0, tip at y = 1, about radius 1 at the base. Six uneven faces, stepped
// where it narrows, a little bent; flat-shaded, so every facet catches the light on its own.
function spikeGeometry(seed, slim = false) {
  const r = rngOf(seed);
  const rings = slim ? [1, 0.86 + 0.06 * r(), 0.7 + 0.08 * r(), 0.5 + 0.08 * r(), 0.26 + 0.06 * r(), 0.0] : [1, 0.8 + 0.1 * r(), 0.6 + 0.12 * r(), 0.4 + 0.1 * r(), 0.2 + 0.08 * r(), 0.0];
  const hts = [0, 0.18 + 0.05 * r(), 0.38 + 0.06 * r(), 0.58 + 0.06 * r(), 0.8 + 0.05 * r(), 1];
  const sides = 6;
  const ph = r() * 6.28, bend = (r() - 0.5) * (slim ? 0.05 : 0.12);
  const sq = Array.from({ length: sides }, () => 0.75 + 0.45 * r());
  const pos = [];
  const ring = (k) => Array.from({ length: sides }, (_, j) => {
    const a = ph + (j / sides) * Math.PI * 2 + (r() - 0.5) * 0.25;
    const rr = rings[k] * sq[j] * (0.92 + 0.16 * r());
    return [Math.cos(a) * rr + bend * hts[k] * hts[k], hts[k] + (k > 0 && k < 5 ? (r() - 0.5) * 0.04 : 0), Math.sin(a) * rr];
  });
  const R = rings.map((_, k) => ring(k));
  for (let k = 0; k < 5; k++) for (let j = 0; j < sides; j++) {
    const a = R[k][j], b = R[k][(j + 1) % sides], c = R[k + 1][j], d = R[k + 1][(j + 1) % sides];
    if (k < 4) pos.push(...a, ...c, ...b, ...b, ...c, ...d); else pos.push(...a, ...c, ...b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function chunkGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const r = rngOf(seed);
  const p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 0.72 + 0.4 * r());
    const s = seen.get(key);
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.8, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

// dark basalt with magma in its veins, hot where it broke out of the floor, cooling with age (aHeat per instance)
function basalt(noise3, spike) {
  const noise = texture3D(noise3);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.72, metalness: 0.02 });
  mat.flatShading = true;
  const heat = attribute('aHeat', 'float');
  const pg = positionGeometry;
  const vein = noise.sample(pg.mul(vec3(0.9, 0.42, 0.9)).add(vec3(0.13, 0.27, 0.41))).level(0).a;
  const vein2 = noise.sample(pg.mul(vec3(2.1, 1.1, 2.1)).add(vec3(0.71, 0.33, 0.17))).level(0).a;
  const grain = noise.sample(pg.mul(vec3(2.4, 0.7, 2.4))).level(0).g;
  const strata = noise.sample(vec3(pg.x.mul(0.3), pg.y.mul(5.0), pg.z.mul(0.3))).level(0).g;
  const lines = smoothstep(0.84, 0.97, vein).add(smoothstep(0.88, 0.98, vein2).mul(0.6));
  mat.colorNode = mix(vec3(0.05, 0.045, 0.042), vec3(0.2, 0.18, 0.16), grain.mul(0.6).add(strata.mul(0.4))).mul(float(1).sub(lines.mul(0.7)));
  mat.roughnessNode = mix(float(0.55), float(0.9), grain);
  const base = spike ? smoothstep(0.0, 0.28, pg.y).oneMinus() : float(0.15);
  mat.emissiveNode = vec3(1.0, 0.32, 0.05).mul(lines.mul(heat).mul(6)).add(vec3(1.0, 0.42, 0.08).mul(base.mul(heat).mul(2.2)));
  return mat;
}

// ice: it has no light of its own, so it is faked: pale at the edges you look across, a cold glow inside that
// is strongest when it has just formed, and white seams where it cracked
function ice(noise3) {
  const noise = texture3D(noise3);
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.1, metalness: 0.0 });
  mat.flatShading = true;
  const glow = attribute('aHeat', 'float');
  const pg = positionGeometry;
  const seam = smoothstep(0.82, 0.97, noise.sample(pg.mul(vec3(1.3, 0.5, 1.3)).add(vec3(0.4, 0.1, 0.7))).level(0).a);
  const cloud = noise.sample(pg.mul(vec3(1.1, 0.4, 1.1))).level(0).g;
  const view = normalize(cameraPosition.sub(positionWorld));
  const across = pow(float(1).sub(abs(dot(normalWorld, view))), 2.2);
  mat.colorNode = mix(vec3(0.16, 0.32, 0.5), vec3(0.72, 0.86, 1.0), across.mul(0.7).add(seam.mul(0.5)).add(cloud.mul(0.25)).min(1));
  mat.roughnessNode = mix(float(0.06), float(0.35), cloud);
  mat.emissiveNode = vec3(0.3, 0.62, 1.0).mul(across.mul(0.55).add(cloud.mul(0.3)).add(0.12)).mul(glow.mul(1.6).add(0.38))
    .add(vec3(0.8, 0.93, 1.0).mul(seam).mul(glow.mul(1.5).add(0.25)))
    .add(vec3(0.5, 0.8, 1.0).mul(max(float(1).sub(pg.y.mul(1.4)), 0)).mul(glow).mul(0.5));
  return mat;
}

// list of { x, z, t, h, r, dir: [x,y,z] (unit, the way it grows), crumble (when it breaks up), geo, grow }
export function createSpikes(list, { noise3, kind = 'basalt', castShadow = true }) {
  const n = list.length;
  const slim = kind === 'ice';
  const groups = [spikeGeometry(3, slim), spikeGeometry(17, slim), spikeGeometry(41, slim)];
  const mat = slim ? ice(noise3) : basalt(noise3, true);
  const meshes = groups.map((g) => {
    g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, mat, n);
    m.castShadow = castShadow; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const outBack = (x) => { const c1 = 1.9, c3 = c1 + 1; const t = Math.min(1, Math.max(0, x)); return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
  const spin = list.map((s, i) => new THREE.Quaternion().setFromAxisAngle(up, i * 2.399));
  function tipAt(s, t, out = new THREE.Vector3()) {
    const pop = outBack((t - s.t) / (s.grow ?? 0.085));
    return out.set(s.x, -0.04, s.z).addScaledVector(d.set(...s.dir), s.h * (0.15 + 0.85 * pop));
  }
  // `fall`: how long it takes to break up once its time comes
  function update(t, fall = 0.5) {
    list.forEach((s, i) => {
      const gi = s.geo ?? i % 3, m = meshes[gi];
      for (let g = 0; g < 3; g++) if (g !== gi) meshes[g].setMatrixAt(i, zero);
      const grow = s.grow ?? 0.085;
      const age = t - s.t, ca = t - s.crumble;
      if (age < 0 || ca > fall) { m.setMatrixAt(i, zero); m.geometry.attributes.aHeat.array[i] = 0; return; }
      const pop = outBack(age / grow);
      const sink = ca > 0 ? Math.min(1, ca / fall) ** 1.4 : 0;
      const h = s.h * (0.15 + 0.85 * pop) * (1 - 0.5 * sink);
      const r = s.r * (0.6 + 0.4 * Math.min(1, age / grow)) * (1 - 0.6 * sink);
      d.set(...s.dir);
      pos.set(s.x, -0.04, s.z).addScaledVector(d, -sink * h * 0.6);
      q.setFromUnitVectors(up, d).multiply(spin[i]);
      mx.compose(pos, q, sc.set(r, h, r));
      m.setMatrixAt(i, mx);
      m.geometry.attributes.aHeat.array[i] = (Math.exp(-Math.max(0, age) / 0.8) * 0.85 + 0.15) * (1 - sink) + (ca > 0 ? 1.5 * Math.exp(-ca * 6) : 0);
    });
    for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aHeat.needsUpdate = true; }
  }
  function hide() {
    for (const m of meshes) { for (let i = 0; i < n; i++) m.setMatrixAt(i, zero); m.instanceMatrix.needsUpdate = true; }
  }
  hide();
  return { meshes, update, hide, tipAt, list };
}

// chunk: { at: [x,y,z], vel: [x,y,z], t, size, spin, rest }
export function createChunks({ noise3, kind = 'basalt', capacity = 44, heatFade = 2.2 }) {
  const HZ = 120;
  const groups = [chunkGeometry(11), chunkGeometry(29), chunkGeometry(47)];
  const mat = kind === 'ice' ? ice(noise3) : basalt(noise3, false);
  const meshes = groups.map((g) => {
    g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(g, mat, capacity);
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    return m;
  });
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  let paths = [];
  function set(list = [], endTime = 10) {
    paths = list.slice(0, capacity).map((c, i) => {
      const r = rngOf(1000 + i * 17);
      const steps = Math.max(3, Math.ceil((endTime - c.t) * HZ) + 2);
      const P = new Float32Array(steps * 3), R = new Float32Array(steps * 3);
      const p = new THREE.Vector3(...c.at), v = new THREE.Vector3(...c.vel);
      const w = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(c.spin ?? 6);
      const rot = new THREE.Vector3(r() * 6, r() * 6, r() * 6);
      const dt = 1 / HZ;
      for (let s = 0; s < steps; s++) {
        P.set([p.x, p.y, p.z], s * 3); R.set([rot.x, rot.y, rot.z], s * 3);
        v.y -= 9.8 * dt;
        v.multiplyScalar(Math.exp(-0.15 * dt));
        p.addScaledVector(v, dt);
        rot.addScaledVector(w, dt);
        const fy = c.size * (c.rest ?? 0.55);
        if (p.y < fy) {
          p.y = fy;
          if (v.y < 0) { v.y = -v.y * 0.32; v.x *= 0.6; v.z *= 0.6; w.multiplyScalar(0.55); }
          if (Math.abs(v.y) < 0.25) {
            v.y = 0; v.x *= 0.9; v.z *= 0.9; w.multiplyScalar(0.8);
            rot.x += (Math.round(rot.x / Math.PI) * Math.PI - rot.x) * 0.2;       // it comes to rest lying flat
            rot.z += (Math.round(rot.z / Math.PI) * Math.PI - rot.z) * 0.2;
          }
        }
      }
      return { P, R, steps, def: c };
    });
  }
  // `gone`: after this time the chunks shrink away (the loop is about to start again)
  function update(t, gone = 1e9) {
    for (let i = 0; i < capacity; i++) {
      const path = paths[i], gi = i % 3, m = meshes[gi];
      for (let g = 0; g < 3; g++) if (g !== gi) meshes[g].setMatrixAt(i, zero);
      const a = path ? (t - path.def.t) * HZ : -1;
      if (a < 0) { m.setMatrixAt(i, zero); continue; }
      const s = Math.min(path.steps - 2, Math.floor(a)), f = Math.min(1, a - s);
      pos.set(path.P[s * 3] + (path.P[s * 3 + 3] - path.P[s * 3]) * f, path.P[s * 3 + 1] + (path.P[s * 3 + 4] - path.P[s * 3 + 1]) * f, path.P[s * 3 + 2] + (path.P[s * 3 + 5] - path.P[s * 3 + 2]) * f);
      e.set(path.R[s * 3], path.R[s * 3 + 1], path.R[s * 3 + 2]);
      q.setFromEuler(e);
      const shrink = Math.max(0, Math.min(1, 1 - (t - gone) / 0.4));
      mx.compose(pos, q, sc.setScalar(path.def.size * shrink));
      m.setMatrixAt(i, mx);
      m.geometry.attributes.aHeat.array[i] = Math.max(0, 1 - (t - path.def.t) / heatFade) ** 1.5 * (path.def.heat ?? 1);
    }
    for (const m of meshes) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aHeat.needsUpdate = true; }
  }
  update(0);
  return { meshes, set, update };
}

// a ring of chunks thrown out from a point: n of them, flung between `out[0]` and `out[1]` m/s sideways and
// `up[0]`..`up[1]` m/s upward, sizes between the two given
export function fling(at, t, n, { out = [2, 6], up = [3, 7], size = [0.08, 0.22], seed = 1, arc = [0, Math.PI * 2], heat = 1 } = {}) {
  const r = rngOf(seed * 7919 + 13);
  return Array.from({ length: n }, () => {
    const a = arc[0] + (arc[1] - arc[0]) * r(), o = out[0] + (out[1] - out[0]) * r();
    return {
      at: [at[0] + Math.cos(a) * 0.3 * r(), at[1] + 0.1 + 0.3 * r(), at[2] + Math.sin(a) * 0.3 * r()],
      vel: [Math.cos(a) * o, up[0] + (up[1] - up[0]) * r(), Math.sin(a) * o],
      t: t + 0.02 * r(), size: size[0] + (size[1] - size[0]) * r() * r(), spin: 4 + 8 * r(), heat,
    };
  });
}
