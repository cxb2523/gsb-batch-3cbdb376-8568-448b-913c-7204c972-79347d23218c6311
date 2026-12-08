// Ribbons of light that always face the camera: lightning, the trail behind a missile, the streak of a meteor.
// A strip is a row of points with a width and a brightness at each; a white-hot core and a soft coloured halo
// are drawn across its width (a line of even brightness would read as wire). They are rebuilt from the clock
// every frame, so any moment can be drawn on its own. With `mirror`, a second copy is drawn upside down under
// the floor and shown only where water stands: the reflection in the puddles.
import * as THREE from 'three/webgpu';
import { vec3, vec4, attribute, exp } from 'three/tsl';

export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const rng = (seed) => { let s = (seed * 4294967296) >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

export function createStrips({ strips, pts, core = [0.82, 0.9, 1.0], halo = [0.22, 0.36, 1.0], coreGain = 15, haloGain = 2.6, mirror = null }) {
  const verts = strips * pts * 2;
  const pos = new Float32Array(verts * 3), side = new Float32Array(verts), pow = new Float32Array(verts);
  const index = [];
  for (let s = 0; s < strips; s++) for (let i = 0; i < pts - 1; i++) { const a = (s * pts + i) * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  for (let i = 0; i < verts; i++) side[i] = i % 2 ? 1 : -1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  geo.setAttribute('aPow', new THREE.BufferAttribute(pow, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  const look = () => {
    const across = attribute('aSide', 'float'), p = attribute('aPow', 'float');
    const c = exp(across.mul(across).div(0.02).negate()), h = exp(across.mul(across).div(0.2).negate());
    return vec3(...core).mul(c).mul(coreGain).add(vec3(...halo).mul(h).mul(haloGain)).mul(p);
  };
  const mat = new THREE.NodeMaterial();
  mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.blending = THREE.AdditiveBlending;
  mat.fragmentNode = vec4(look(), 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  const group = new THREE.Group();
  group.add(mesh);
  if (mirror) {
    const m2 = new THREE.NodeMaterial();
    m2.transparent = false; m2.depthWrite = false; m2.depthTest = false; m2.side = THREE.DoubleSide; m2.blending = THREE.AdditiveBlending;
    m2.fragmentNode = vec4(look().mul(mirror()), 1);
    const under = new THREE.Mesh(geo, m2);
    under.scale.y = -1; under.frustumCulled = false; under.renderOrder = -9;
    group.add(under);
  }

  const path = new Float32Array(pts * 3), off = new Float32Array(pts * 2);
  const ax = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3();
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), tan = new THREE.Vector3(), sd = new THREE.Vector3(), toCam = new THREE.Vector3();
  // midpoint displacement: big kinks first, then smaller ones between them
  const kink = (n, r, amp) => {
    off.fill(0, 0, n * 2);
    const go = (i0, i1, a) => {
      if (i1 - i0 < 2) return;
      const m = (i0 + i1) >> 1, f = (m - i0) / (i1 - i0);
      for (let k = 0; k < 2; k++) off[m * 2 + k] = off[i0 * 2 + k] * (1 - f) + off[i1 * 2 + k] * f + (r() * 2 - 1) * a;
      go(i0, m, a * 0.58); go(m, i1, a * 0.58);
    };
    go(0, n - 1, amp);
  };
  return {
    group, mesh, path, pts,
    // fill `path` with a jagged line from `from` to `to`: `amp` is the kink as a share of the length, `wobble`
    // a per-frame shiver (metres). r: the random source for the shape, w0: for the shiver.
    jag(n, from, to, r, amp, wobble = 0, w0 = r, minY = 0.02) {
      ax.subVectors(to, from);
      const len = ax.length() || 1e-4;
      ax.multiplyScalar(1 / len);
      u.set(ax.z, 0, -ax.x); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize();
      v.crossVectors(ax, u);
      kink(n, r, amp * len);
      for (let i = 0; i < n; i++) {
        const s = i / (n - 1), ends = Math.sin(Math.PI * s);                  // pinned at both ends
        const ox = off[i * 2] + (w0() * 2 - 1) * wobble * ends, oy = off[i * 2 + 1] + (w0() * 2 - 1) * wobble * ends;
        path[i * 3] = from.x + ax.x * len * s + u.x * ox + v.x * oy;
        path[i * 3 + 1] = Math.max(minY, from.y + ax.y * len * s + u.y * ox + v.y * oy);
        path[i * 3 + 2] = from.z + ax.z * len * s + u.z * ox + v.z * oy;
      }
    },
    // turn the first n points of `path` into strip i. width, power: a number, or a function of 0..1 along it.
    write(i, n, cam, width, power) {
      const first = i * pts, wf = typeof width === 'function', pf = typeof power === 'function';
      for (let j = 0; j < pts; j++) {
        const jj = Math.min(j, n - 1);
        P.fromArray(path, jj * 3);
        Q.fromArray(path, Math.min(n - 1, jj + 1) * 3); tan.fromArray(path, Math.max(0, jj - 1) * 3); tan.subVectors(Q, tan);
        toCam.subVectors(cam, P);
        sd.crossVectors(tan, toCam);
        const sl = sd.length(); if (sl > 1e-6) sd.multiplyScalar(1 / sl); else sd.set(0, 0, 0);
        const s = n > 1 ? jj / (n - 1) : 0;
        const w = j < n ? (wf ? width(s) : width) : 0, pw = j < n ? (pf ? power(s) : power) : 0;
        const k = (first + j) * 2;
        pos[k * 3] = P.x - sd.x * w; pos[k * 3 + 1] = P.y - sd.y * w; pos[k * 3 + 2] = P.z - sd.z * w;
        pos[k * 3 + 3] = P.x + sd.x * w; pos[k * 3 + 4] = P.y + sd.y * w; pos[k * 3 + 5] = P.z + sd.z * w;
        pow[k] = pow[k + 1] = pw;
      }
    },
    off(i) {
      const first = i * pts * 2;
      pos.fill(0, first * 3, (first + pts * 2) * 3); pow.fill(0, first, first + pts * 2);
    },
    clear() { pos.fill(0); pow.fill(0); this.commit(); },
    commit() { geo.attributes.position.needsUpdate = true; geo.attributes.aPow.needsUpdate = true; },
  };
}
