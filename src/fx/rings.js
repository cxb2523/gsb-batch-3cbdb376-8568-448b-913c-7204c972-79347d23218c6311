// Shockwave rings: a flat disc whose only bright part is a thin band near its rim, growing fast and fading.
// On the floor by default; give one a `normal` and it stands up to face that way. One draw call for all.
// ring: { at: [x,y,z], t, life, radius, color: [r,g,b], normal: [x,y,z], width, fill }
import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, float, uv, length, exp, mix, smoothstep, texture, vec2, atan } from 'three/tsl';

export function createRings({ noiseTex, capacity = 10 }) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const K = new Float32Array(capacity * 4), W = new Float32Array(capacity * 4);
  const aK = new THREE.InstancedBufferAttribute(K, 4).setUsage(THREE.DynamicDrawUsage);
  const aW = new THREE.InstancedBufferAttribute(W, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aK', aK); geo.setAttribute('aW', aW);
  const k = attribute('aK', 'vec4'), w = attribute('aW', 'vec4');
  const mat = new THREE.NodeMaterial();
  mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending; mat.side = THREE.DoubleSide;
  const ru = uv().sub(0.5).mul(2), rr = length(ru);
  // the band is torn a little round its length, so it reads as a wave in dust, not a drawn circle
  const torn = texture(noiseTex, vec2(atan(ru.y, ru.x).mul(0.8).add(w.z), k.x.mul(0.6))).g;
  const band = exp(rr.sub(0.9).div(mix(w.x, w.x.mul(2.6), k.x)).pow(2).negate()).mul(torn.mul(0.9).add(0.45));
  const inner = smoothstep(0.2, 0.9, rr).oneMinus().mul(0.06).add(smoothstep(0.3, 0.88, rr).mul(smoothstep(0.86, 0.92, rr).oneMinus()).mul(w.y));
  mat.fragmentNode = vec4(k.yzw.mul(band.mul(1.9).add(inner)).mul(float(1).sub(k.x).pow(1.8)), 1);
  const mesh = new THREE.InstancedMesh(geo, mat, capacity);
  mesh.frustumCulled = false; mesh.renderOrder = 11;

  let list = [];
  const zero = new THREE.Matrix4().makeScale(0, 0, 0), mx = new THREE.Matrix4(), q = new THREE.Quaternion();
  const z = new THREE.Vector3(0, 0, 1), nrm = new THREE.Vector3(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  function update(t) {
    for (let i = 0; i < capacity; i++) {
      const def = list[i];
      const kk = def ? (t - def.t) / def.life : -1;
      if (!(kk > 0 && kk < 1)) { mesh.setMatrixAt(i, zero); continue; }
      nrm.set(...(def.normal || [0, 1, 0])).normalize();
      q.setFromUnitVectors(z, nrm);
      const s = 2 * def.radius * (1 - Math.pow(1 - kk, def.ease ?? 2.4)) / 0.9;
      mx.compose(pos.set(...def.at), q, sc.set(s, s, s));
      mesh.setMatrixAt(i, mx);
      K.set([kk, ...def.color], i * 4);
      W.set([def.width ?? 0.02, def.fill ?? 0, i * 1.7, 0], i * 4);
    }
    mesh.instanceMatrix.needsUpdate = true; aK.needsUpdate = true; aW.needsUpdate = true;
  }
  return { mesh, set(l = []) { list = l.slice(0, capacity); }, update };
}
