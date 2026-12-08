// Dust, smoke and mist as volumes: each puff is a sphere of billowing noise, marched along the line of sight in
// its own little box (a sprite that faces the camera), lit by the moon from its side, shadowed by itself, and by
// whatever light the spell is throwing. Every puff is a function of the clock; a spell refills the pool.
// puff: { at, t, vel, life, size: [r0, r1], warm, dark, rise, drag, dense }
import * as THREE from 'three/webgpu';
import {
  Fn, Loop, attribute, vec2, vec3, vec4, float, uniform, uv, texture3D, cameraPosition, positionWorld, normalize, cross,
  exp, max, mix, smoothstep, clamp, length, dot, sqrt, pow, varying, fract, screenCoordinate,
} from 'three/tsl';

export function createDust({ time, noiseTex, moonDir, capacity = 56, steps = 6 }) {
  const n = capacity;
  const A = new Float32Array(n * 4), V = new Float32Array(n * 4), Z = new Float32Array(n * 4), X = new Float32Array(n * 4);
  const geo = new THREE.PlaneGeometry(1, 1);
  const attr = (name, arr) => { const a = new THREE.InstancedBufferAttribute(arr, 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const attrs = [attr('aA', A), attr('aV', V), attr('aZ', Z), attr('aX', X)];
  const a = attribute('aA', 'vec4'), v = attribute('aV', 'vec4'), z = attribute('aZ', 'vec4'), x = attribute('aX', 'vec4');
  const U = {
    power: uniform(1),
    moon: uniform(new THREE.Color(0.3, 0.36, 0.52)), ambient: uniform(new THREE.Color(0.05, 0.055, 0.075)),
    pale: uniform(new THREE.Color(0.34, 0.31, 0.28)), deep: uniform(new THREE.Color(0.12, 0.11, 0.1)),   // the dust's own colour, light and dark
    warm: uniform(new THREE.Color(1.0, 0.42, 0.12)),                                                    // the glow under a fresh puff
    lamp: uniform(new THREE.Vector3(0, 2, 0)), lampCol: uniform(new THREE.Color(0, 0, 0)),              // the spell's own light
  };
  const L = vec3(moonDir.x, moonDir.y, moonDir.z);
  const noise = texture3D(noiseTex);

  const age = time.sub(a.w);
  const life = v.w;
  const k = clamp(age.div(life), 0, 1);
  const tt = max(age, 0);
  const drag = x.z;
  const fly = float(1).sub(exp(tt.mul(drag).negate())).div(drag);
  const centre = a.xyz.add(v.xyz.mul(fly)).add(vec3(0, x.y, 0).mul(tt));
  const R = mix(z.x, z.y, float(1).sub(pow(float(1).sub(k), 2.5)));
  const showing = age.greaterThan(0).and(age.lessThan(life)).select(float(1), float(0));
  const toCam = normalize(cameraPosition.sub(centre));
  const right = normalize(cross(vec3(0, 1, 0), toCam));
  const upv = cross(toCam, right);
  const c = uv().sub(0.5);
  const mat = new THREE.NodeMaterial();
  mat.transparent = true;
  mat.depthWrite = false;
  mat.premultipliedAlpha = true;
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  // the sprite sits a radius toward the camera so the sphere behind it is fully covered
  mat.positionNode = centre.add(toCam.mul(R.mul(0.98))).add(right.mul(c.x.mul(R).mul(2.1).mul(showing))).add(upv.mul(c.y.mul(R).mul(2.1).mul(showing)));
  const toLamp = U.lamp.sub(centre);
  const vLamp = varying(U.lampCol.div(dot(toLamp, toLamp).add(1.0)), 'vLamp');
  const vC = varying(centre, 'vC'), vR = varying(R, 'vR'), vK = varying(k, 'vK');

  mat.fragmentNode = Fn(() => {
    const ro = cameraPosition;
    const rd = normalize(positionWorld.sub(ro));
    // where the line of sight crosses the sphere
    const oc = ro.sub(vC);
    const bq = dot(oc, rd);
    const cq = dot(oc, oc).sub(vR.mul(vR));
    const disc = bq.mul(bq).sub(cq);
    const sq = sqrt(max(disc, 0));
    const t0 = max(bq.negate().sub(sq), 0), t1 = bq.negate().add(sq);
    const span = max(t1.sub(t0), 0);
    const dt = span.div(steps);
    // a different start in every pixel, so the steps never show as slices
    const jit = fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
    const T = float(1).toVar(), col = vec3(0).toVar();
    const seed = vec3(z.z.mul(13.1), z.z.mul(7.7), z.z.mul(3.3));
    const drift = vec3(0, time.mul(-0.07), time.mul(0.03));
    Loop(steps, ({ i }) => {
      const p = ro.add(rd.mul(t0.add(dt.mul(float(i).add(jit)))));
      const q = p.sub(vC).div(vR);                                   // -1..1 inside the sphere
      const r = length(q);
      const uvw = q.mul(0.42).add(seed).add(drift).add(vK.mul(0.18));
      const nz = noise.sample(uvw).level(0);
      const shape = smoothstep(0.35, 1.0, r.add(nz.b.sub(0.5).mul(0.7))).oneMinus();
      const thin = float(1).sub(smoothstep(0.35, 1.0, vK));           // it thins out as it ages
      const dens = max(nz.r.mul(1.3).sub(0.4), 0).mul(shape).mul(thin).mul(x.w).mul(1.8);
      // light: the moon from its side, shaded by the puff itself; a little sky all round; the spell's light; a glow from below when fresh
      const qs = q.add(L.mul(0.35));
      const shadow = exp(max(noise.sample(qs.mul(0.42).add(seed).add(drift)).level(0).r.mul(1.25).sub(0.32), 0).mul(smoothstep(0.3, 1.0, length(qs)).oneMinus()).mul(-2.6));
      const under = smoothstep(-0.6, 0.2, q.y).oneMinus();
      const lit = U.moon.mul(shadow).add(U.ambient).add(vLamp).add(U.warm.mul(z.w).mul(exp(vK.mul(-6))).mul(under).mul(2.2));
      const base = mix(U.pale, U.deep, x.x);
      const a2 = float(1).sub(exp(dens.mul(dt).div(vR).mul(-2.2)));
      col.addAssign(T.mul(a2).mul(base.mul(lit)));
      T.mulAssign(float(1).sub(a2));
    });
    const alpha = float(1).sub(T).mul(U.power);
    return vec4(col.mul(U.power), alpha);
  })();
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;

  function set(list = []) {
    list.slice(0, n).forEach((s, i) => {
      A.set([...s.at, s.t], i * 4); V.set([...s.vel, s.life], i * 4);
      Z.set([s.size[0], s.size[1], (i * 0.618) % 1, s.warm ?? 0], i * 4);
      X.set([s.dark ?? 0.5, s.rise ?? 0.35, s.drag ?? 2.4, s.dense ?? 1], i * 4);
    });
    for (let i = list.length; i < n; i++) { A.set([0, -50, 0, 1e9], i * 4); V.set([0, 0, 0, 1], i * 4); Z.set([0.1, 0.1, 0, 0], i * 4); X.set([0.5, 0, 2.4, 0], i * 4); }
    for (const at of attrs) at.needsUpdate = true;
  }
  function look({ pale = [0.34, 0.31, 0.28], deep = [0.12, 0.11, 0.1], warm = [1.0, 0.42, 0.12], moon = [0.3, 0.36, 0.52], ambient = [0.05, 0.055, 0.075] } = {}) {
    U.pale.value.setRGB(...pale); U.deep.value.setRGB(...deep); U.warm.value.setRGB(...warm); U.moon.value.setRGB(...moon); U.ambient.value.setRGB(...ambient);
  }
  set([]);
  return { mesh, U, set, look };
}
