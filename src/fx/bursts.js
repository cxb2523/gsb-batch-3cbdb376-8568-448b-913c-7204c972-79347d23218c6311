// Sparks, embers, splinters and motes: short streaks whose whole path is a formula of their age, so they need
// no simulation and any moment can be drawn on its own. One draw call for the lot. A spell hands over a list of
// bursts when it starts; the same pool of streaks is refilled for the next spell.
// burst: { at: [x,y,z], t, n, speed: [lo,hi], life: [lo,hi], color: [r,g,b], dir: [x,y,z], spread, up, jitter,
//          grav, drag, size, tail, twinkle, floor, shell, flat, aim: [x,y,z], calm }
import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, float, uniform, exp, max, mix, smoothstep, cameraPosition, uv, normalize, cross, sin, pow } from 'three/tsl';

const rngOf = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

export function createBursts({ time, capacity = 1500 }) {
  const A = new Float32Array(capacity * 4), D = new Float32Array(capacity * 4), P = new Float32Array(capacity * 4);
  const C = new Float32Array(capacity * 4), G = new Float32Array(capacity * 4);
  // an instanced geometry on a plain mesh: no per-instance matrix, which keeps it inside the eight vertex buffers a pipeline may have
  const plane = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(plane.index); geo.setAttribute('position', plane.attributes.position); geo.setAttribute('uv', plane.attributes.uv);
  geo.instanceCount = capacity;
  const attr = (name, arr) => { const a = new THREE.InstancedBufferAttribute(arr, 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const attrs = [attr('aA', A), attr('aD', D), attr('aP', P), attr('aC', C), attr('aG', G)];
  const a = attribute('aA', 'vec4'), d = attribute('aD', 'vec4'), p = attribute('aP', 'vec4'), cc = attribute('aC', 'vec4'), g = attribute('aG', 'vec4');
  const U = { power: uniform(1) };
  const age = time.sub(a.w);
  const drag = g.y, grav = g.x;
  const posAt = (t) => {
    const tt = max(t, 0);
    const fly = float(1).sub(exp(drag.mul(tt).negate())).div(drag);
    const q = a.xyz.add(d.xyz.mul(d.w).mul(fly)).add(vec3(0, -0.5, 0).mul(grav).mul(tt).mul(tt));
    // a little wander, so a cloud of them never moves as one
    const w = q.add(vec3(sin(tt.mul(7).add(cc.w.mul(40))), 0, sin(tt.mul(6).add(cc.w.mul(71)))).mul(p.z).mul(tt));
    return vec3(w.x, max(w.y, p.w), w.z);
  };
  const head = posAt(age), tail = posAt(age.sub(g.z));
  const along = head.sub(tail);
  const sideV = normalize(cross(along.add(vec3(1e-4, 0, 0)), head.sub(cameraPosition)));
  const c = uv();
  const life = age.div(p.x);
  const alive = smoothstep(0.0, 0.012, age).mul(float(1).sub(smoothstep(0.7, 1.0, life)));
  const mat = new THREE.NodeMaterial();
  mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending; mat.side = THREE.DoubleSide;
  const placed = mix(tail, head, c.x).add(sideV.mul(c.y.sub(0.5)).mul(p.y));
  mat.positionNode = age.greaterThan(0).and(life.lessThan(1)).select(placed, vec3(0, -200, 0));
  // white-hot when new, its own colour as it flies, a deeper shade of it as it dies
  const hot = float(1).sub(life).max(0);
  const col = mix(cc.xyz.mul(cc.xyz), mix(cc.xyz, vec3(1), 0.45), hot.mul(hot)).mul(mix(float(1.1), float(6), hot));
  const twinkle = mix(float(1), pow(sin(age.mul(31).add(cc.w.mul(30))).mul(0.5).add(0.5), 3).mul(3.2).add(0.25), g.w);
  const soft = float(1).sub(c.y.sub(0.5).abs().mul(2)).max(0).mul(c.x.mul(0.75).add(0.25));
  mat.fragmentNode = vec4(col.mul(twinkle).mul(soft).mul(alive).mul(U.power), 1);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;

  const v = new THREE.Vector3(), bias = new THREE.Vector3();
  function set(list = []) {
    const r = rngOf(777);
    let k = 0;
    for (const b of list) {
      bias.set(...(b.dir || [0, 1, 0])).normalize();
      const sp = b.speed || [2, 6], lf = b.life || [0.5, 1.2];
      for (let i = 0; i < b.n && k < capacity; i++, k++) {
        v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(b.spread ?? 1).add(bias).normalize();
        v.y += b.up ?? 0; v.normalize();
        // `shell`: start them on a ball round the point, not at it (dust lifting off a ring, motes round a body)
        const sh = b.shell ? b.shell * (0.6 + 0.4 * r()) : 0;
        A.set([b.at[0] + v.x * sh, b.at[1] + Math.abs(v.y) * sh * (b.flat ? 0 : 1), b.at[2] + v.z * sh, b.t + r() * (b.jitter ?? 0.02)], k * 4);
        const life = lf[0] + (lf[1] - lf[0]) * r(), dragK = b.drag ?? 2.0;
        let speed = sp[0] + (sp[1] - sp[0]) * Math.pow(r(), 1.6);
        if (b.aim) {
          // `aim`: it flies to this point instead, and gets there as its life ends (a negative drag makes it speed up on the way)
          v.set(b.aim[0] - A[k * 4], b.aim[1] - A[k * 4 + 1], b.aim[2] - A[k * 4 + 2]);
          const dist = v.length() || 1e-4;
          v.multiplyScalar(1 / dist);
          speed = dist * dragK / (1 - Math.exp(-dragK * life * 0.98));
        }
        D.set([v.x, v.y, v.z, speed], k * 4);
        P.set([life, (b.size ?? 0.016) * (0.6 + 0.8 * r()), b.aim || b.calm ? 0 : 0.05, b.floor ?? 0.02], k * 4);
        C.set([b.color[0], b.color[1], b.color[2], r()], k * 4);
        G.set([b.grav ?? 7.5, b.drag ?? 2.0, b.tail ?? 0.025, b.twinkle ?? 0], k * 4);
      }
    }
    for (; k < capacity; k++) { A[k * 4 + 3] = 1e9; P[k * 4] = 1; G[k * 4 + 1] = 1; }
    for (const at of attrs) at.needsUpdate = true;
  }
  set([]);
  return { mesh, U, set };
}
