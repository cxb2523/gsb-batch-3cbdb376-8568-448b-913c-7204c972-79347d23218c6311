// Points of light that always face the camera: the heart of a fireball, a flash where something lands, the head
// of a missile. A spell places them afresh every frame (begin, add, add, ... end), so they can ride anything.
// Each can have a hard core, a soft halo and a star of rays. With `mirror`, a second copy is drawn upside down
// under the floor and shown only where water stands, which is what a reflection in a puddle is.
import * as THREE from 'three/webgpu';
import { attribute, vec3, vec4, float, uv, length, exp, cameraPosition, normalize, cross, atan, abs, cos, pow, smoothstep } from 'three/tsl';

export function createGlows({ capacity = 40, mirror = null }) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const A = new Float32Array(capacity * 4), C = new Float32Array(capacity * 4), R = new Float32Array(capacity * 4);
  const aA = new THREE.InstancedBufferAttribute(A, 4).setUsage(THREE.DynamicDrawUsage);
  const aC = new THREE.InstancedBufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage);
  const aR = new THREE.InstancedBufferAttribute(R, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aA', aA); geo.setAttribute('aC', aC); geo.setAttribute('aR', aR);
  const a = attribute('aA', 'vec4'), cc = attribute('aC', 'vec4'), rr = attribute('aR', 'vec4');
  const make = (flip) => {
    const mat = new THREE.NodeMaterial();
    mat.depthWrite = false; mat.blending = THREE.AdditiveBlending;
    const centre = a.xyz.mul(vec3(1, flip, 1));
    const toCam = normalize(cameraPosition.sub(centre));
    const right = normalize(cross(vec3(0, 1, 0), toCam));
    const upv = cross(toCam, right);
    const c = uv().sub(0.5);
    mat.positionNode = centre.add(toCam.mul(flip > 0 ? 0.15 : 0)).add(right.mul(c.x.mul(a.w))).add(upv.mul(c.y.mul(a.w)));
    const r = length(c).mul(2);
    const edge = smoothstep(0.8, 1.0, r).oneMinus();
    const core = exp(r.mul(r).mul(-22)).mul(rr.z);
    const halo = exp(r.mul(-5.5)).mul(rr.w);
    const ang = atan(c.y, c.x).add(rr.y);
    const rays = pow(abs(cos(ang.mul(rr.x).mul(0.5))), 22).mul(smoothstep(0.0, 1.0, r).oneMinus()).mul(rr.x.greaterThan(0.5).select(float(1), float(0)));
    let out = mix3(cc.xyz, core, halo, rays).mul(cc.w).mul(edge);
    if (flip < 0) out = out.mul(mirror());
    mat.fragmentNode = vec4(out, 1);
    if (flip > 0) mat.transparent = true; else { mat.transparent = false; mat.depthTest = false; }
    const mesh = new THREE.InstancedMesh(geo, mat, capacity);
    mesh.frustumCulled = false; mesh.renderOrder = flip > 0 ? 12 : -9;
    mesh.count = 0;
    return mesh;
  };
  // the core burns toward white, the halo and rays keep the colour
  const mix3 = (col, core, halo, rays) => col.mul(halo.add(rays.mul(4))).add(col.mul(0.5).add(vec3(0.5)).mul(core.mul(7)));
  const mesh = make(1);
  const under = mirror ? make(-1) : null;
  const group = new THREE.Group();
  group.add(mesh); if (under) group.add(under);

  let n = 0;
  return {
    group, mesh, under,
    begin() { n = 0; },
    // size: the sprite's full width in metres. rays: 0 for none, else how many points the star has.
    add(p, size, color, power = 1, { rays = 0, turn = 0, core = 1, halo = 0.35 } = {}) {
      if (n >= capacity || power <= 0 || size <= 0) return;
      A.set([p.x, p.y, p.z, size], n * 4); C.set([color[0], color[1], color[2], power], n * 4); R.set([rays, turn, core, halo], n * 4);
      n++;
    },
    end() {
      mesh.count = n; if (under) under.count = n;
      aA.needsUpdate = true; aC.needsUpdate = true; aR.needsUpdate = true;
    },
  };
}
