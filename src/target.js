// The standing stone every spell is thrown at: a hewn menhir of the court's own limestone. It cannot be broken,
// but it shows what hit it: it can glow where it was struck, char, rime over from the ground up, run with
// veins of light, and rock on its base.
import * as THREE from 'three/webgpu';
import {
  vec3, float, uniform, positionWorld, positionGeometry, normalWorld, texture3D, smoothstep, mix, length, exp, sin, abs, max,
  cameraPosition, normalize, dot, pow,
} from 'three/tsl';
import { triplanar } from './court.js';

const rngOf = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

export const STONE_H = 2.75;

function menhir() {
  const r = rngOf(4242);
  const sides = 9;
  const hts = [0, 0.22, 0.75, 1.35, 1.95, 2.4, 2.65, STONE_H];
  const rad = [0.66, 0.6, 0.55, 0.5, 0.45, 0.37, 0.24, 0.0];
  const squash = Array.from({ length: sides }, () => 0.82 + 0.36 * r());
  const lean = [0.05, -0.03];
  const ring = (k) => Array.from({ length: sides }, (_, j) => {
    const a = (j / sides) * Math.PI * 2 + (r() - 0.5) * 0.2;
    const rr = rad[k] * squash[j] * (0.93 + 0.14 * r());
    const y = hts[k] + (k > 0 && k < hts.length - 1 ? (r() - 0.5) * 0.09 : 0);
    return [Math.cos(a) * rr * 0.88 + lean[0] * y, y, Math.sin(a) * rr * 1.08 + lean[1] * y];
  });
  const R = hts.map((_, k) => ring(k));
  const pos = [];
  for (let k = 0; k < hts.length - 1; k++) for (let j = 0; j < sides; j++) {
    const a = R[k][j], b = R[k][(j + 1) % sides], c = R[k + 1][j], d = R[k + 1][(j + 1) % sides];
    if (k < hts.length - 2) pos.push(...a, ...c, ...b, ...b, ...c, ...d); else pos.push(...a, ...R[k + 1][0], ...b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function createTarget({ at, lamps, noiseTex, noise3, time }) {
  const U = {
    hit: uniform(new THREE.Vector3(at.x, 1.45, at.z)),     // where on it the last blow landed
    heat: uniform(0),                                      // it glows there
    heatCol: uniform(new THREE.Color(1.0, 0.36, 0.06)),
    reach: uniform(1.3),                                   // how far the glow and the char spread from the blow, metres
    scorch: uniform(0),
    frost: uniform(0),                                     // 0..1: how far up it has rimed over
    veins: uniform(0),                                     // light running in its seams
    veinCol: uniform(new THREE.Color(0.5, 0.7, 1.0)),
    veinRate: uniform(9),
  };
  const tri = triplanar(noiseTex);
  const noise = texture3D(noise3);
  const m = new THREE.MeshStandardNodeMaterial();
  m.flatShading = true;
  const pg = positionGeometry;
  const n1 = tri(pg, normalWorld, 0.5), n2 = tri(pg, normalWorld, 2.1);
  const grime = float(1).sub(smoothstep(0.0, 0.6, pg.y)).mul(0.4);
  const base = mix(vec3(0.17, 0.165, 0.155), vec3(0.4, 0.385, 0.35), n1.r.mul(0.6).add(n2.b.mul(0.4))).mul(float(1).sub(grime));
  // the blow
  const near = exp(length(positionWorld.sub(U.hit)).div(U.reach).pow(2).negate());
  const seams = noise.sample(pg.mul(0.55).add(vec3(0.21, 0.4, 0.13))).level(0);
  const crack = smoothstep(0.8, 0.97, seams.a).add(smoothstep(0.86, 0.98, noise.sample(pg.mul(1.4)).level(0).a).mul(0.6));
  const charred = mix(base, vec3(0.035, 0.03, 0.028), near.mul(U.scorch).mul(n2.g.mul(0.5).add(0.6)).min(1));
  // rime climbing from the ground: a ragged line, thick below it, sugar-fine above
  const line = U.frost.mul(3.3).sub(0.25);
  const rimed = smoothstep(0.0, 0.5, line.sub(pg.y).add(n1.g.sub(0.5).mul(0.8))).mul(smoothstep(0.0, 0.05, U.frost));
  const rime = mix(vec3(0.36, 0.45, 0.56), vec3(0.8, 0.9, 1.0), smoothstep(0.3, 0.7, n2.b));
  const col = mix(charred, rime, rimed.mul(n2.g.mul(0.35).add(0.6)));
  m.colorNode = col;
  m.roughnessNode = mix(float(0.74).add(n2.g.mul(0.2)), float(0.22), rimed);
  m.metalnessNode = float(0);
  const flick = sin(time.mul(U.veinRate).add(pg.y.mul(7.0)).add(seams.g.mul(9.0))).mul(0.5).add(0.5);
  const view = normalize(cameraPosition.sub(positionWorld));
  const rim = pow(float(1).sub(abs(dot(normalWorld, view))), 3.0);
  m.emissiveNode = col.mul(lamps.light(positionWorld, normalWorld)).mul(1 / Math.PI)
    .add(U.heatCol.mul(near).mul(U.heat).mul(crack.mul(3.2).add(0.35)))
    .add(U.veinCol.mul(crack).mul(U.veins).mul(flick.mul(flick).mul(4.0).add(0.6)))
    .add(vec3(0.5, 0.75, 1.0).mul(rimed).mul(rim.mul(0.5).add(max(n2.b.sub(0.72), 0).mul(1.5))));

  const mesh = new THREE.Mesh(menhir(), m);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const pivot = new THREE.Group();
  pivot.position.copy(at);
  pivot.rotation.order = 'YXZ';
  pivot.add(mesh);
  const ax = new THREE.Vector3();
  return {
    group: pivot, mesh, U,
    reset() {
      pivot.position.copy(at); pivot.rotation.set(0, 0.6, 0);
      U.heat.value = 0; U.scorch.value = 0; U.frost.value = 0; U.veins.value = 0; U.reach.value = 1.3; U.veinRate.value = 9;
      U.heatCol.value.setRGB(1.0, 0.36, 0.06); U.veinCol.value.setRGB(0.5, 0.7, 1.0); U.hit.value.set(at.x, 1.45, at.z);
    },
    // lean it `angle` radians away along the ground direction (dx, dz), and lift it a little
    rock(dx, dz, angle, lift = 0) {
      // rotation.y is fixed, so work in the stone's own frame
      const c = Math.cos(-0.6), s = Math.sin(-0.6);
      ax.set(dx * c + dz * s, 0, -dx * s + dz * c);
      pivot.rotation.x = ax.z * angle;
      pivot.rotation.z = -ax.x * angle;
      pivot.position.y = lift;
    },
  };
}
