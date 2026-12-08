// What spells leave in the paving, all drawn in the floor's own shader: the seal, craters with glowing cracks,
// fissures that race along a line, scorch rings, and a sheet of frost that spreads from a point and freezes
// the puddles. Each kind is a small fixed table of numbers a spell fills in; an empty table costs almost nothing.
import * as THREE from 'three/webgpu';
import {
  vec2, vec3, vec4, float, uniform, uniformArray, texture, texture3D, smoothstep, exp, max, min, mix, clamp,
  length, atan, fract, abs, dot, Loop, Fn, If,
} from 'three/tsl';

const NC = 8, NL = 4, NS = 4;
// 1 below `lo`, 0 above `hi` (a smoothstep with its edges the wrong way round is undefined on some cards)
export const fall = (hi, lo, x) => smoothstep(lo, hi, x).oneMinus();
const FAR = 1e6;

export function createMarks({ time, noiseTex, noise3, rune }) {
  const V4 = () => new THREE.Vector4(0, 0, FAR, 0);
  const craters = Array.from({ length: NC }, V4);            // x, z, when, radius
  const lineA = Array.from({ length: NL }, () => new THREE.Vector4());   // from x,z to x,z
  const lineB = Array.from({ length: NL }, () => new THREE.Vector4(FAR, 1, 0.1, 1.6));   // when, speed, width, seconds to cool
  const scorch = Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 1, 0));        // x, z, radius, how burnt
  const U = {
    craters: uniformArray(craters, 'vec4'), lineA: uniformArray(lineA, 'vec4'), lineB: uniformArray(lineB, 'vec4'),
    scorch: uniformArray(scorch, 'vec4'), scorchHeat: uniformArray([0, 0, 0, 0], 'float'),
    gate: uniform(0),                                         // 0: no craters or fissures anywhere, skip them
    hot: uniform(new THREE.Color(1.0, 0.38, 0.08)),           // what glows in the cracks
    frost: uniform(new THREE.Vector4(0, 0, 0, 0)),            // x, z, how far it has spread, how much is left
    frostEdge: uniform(0),                                    // the bright line at the front while it spreads
  };
  const noise = texture3D(noise3);

  const cracks = Fn(([wp]) => {
    const glow = float(0).toVar(), dark = float(0).toVar();
    If(U.gate.greaterThan(0.001), () => {
      Loop(NC, ({ i }) => {
        const c = U.craters.element(i);
        const rel = wp.sub(c.xy);
        const d = length(rel);
        const age = time.sub(c.z);
        If(age.greaterThan(0).and(d.lessThan(c.w.mul(2.5))), () => {
          const R = c.w.mul(smoothstep(0.0, 0.12, age));
          const a = atan(rel.y, rel.x);
          const jag = noise.sample(vec3(a.mul(0.6), d.mul(0.35), c.x.mul(0.1))).level(0).g;
          const hole = fall(R.mul(0.75), R.mul(0.45), d.add(jag.sub(0.5).mul(R).mul(0.5)));
          const spokes = fract(a.mul(1.7).add(jag.mul(1.3)));
          const crack = fall(0.035, 0.0, min(spokes, float(1).sub(spokes)).mul(d).sub(0.004)).mul(fall(R.mul(2.4), R.mul(0.4), d)).mul(smoothstep(R.mul(0.3), R.mul(0.6), d));
          const heat = exp(age.div(-1.1)).mul(0.96).add(0.04);
          glow.addAssign(crack.mul(heat).mul(3).add(hole.mul(heat).mul(0.8)));
          dark.assign(max(dark, max(hole.mul(0.75), crack.mul(0.5))));
        });
      });
      Loop(NL, ({ i }) => {
        const la = U.lineA.element(i), lb = U.lineB.element(i);
        const A = la.xy, Bp = la.zw;
        const ab = Bp.sub(A);
        const L2 = dot(ab, ab).max(1e-4);
        const s = clamp(dot(wp.sub(A), ab).div(L2), 0, 1);
        const side = vec2(ab.y.negate(), ab.x).div(L2.sqrt());
        const off = dot(wp.sub(A.add(ab.mul(s))), side);
        const age = time.sub(lb.x);
        If(age.greaterThan(0).and(abs(off).lessThan(lb.z.mul(3).add(0.5))), () => {
          const along = s.mul(L2.sqrt());
          // a fissure: it wanders at three scales and opens and narrows as it goes
          const n1 = noise.sample(vec3(along.mul(0.3), lb.x, 0.3)).level(0).g.sub(0.5);
          const n2 = noise.sample(vec3(along.mul(1.3), lb.x, 0.7)).level(0);
          const wob = n1.mul(0.6).add(n2.g.sub(0.5).mul(0.16)).add(n2.b.sub(0.5).mul(0.06));
          const dl = abs(off.sub(wob));
          const wide = lb.z.mul(n2.r.mul(1.6).add(0.3));
          const front = age.mul(lb.y);
          const reached = fall(front, front.sub(0.3), along);
          const heat = exp(age.sub(along.div(lb.y)).max(0).div(lb.w.negate()));
          const core = fall(wide.mul(0.45), wide.mul(0.05), dl);
          const gash = fall(wide.mul(1.6), wide.mul(0.5), dl);
          glow.addAssign(core.mul(reached).mul(heat).mul(4.5));
          dark.assign(max(dark, gash.mul(reached).mul(0.8)));
        });
      });
    });
    return vec2(glow, dark);
  });

  // burnt rings: a black heart, a ragged edge, embers in it while it is hot
  const burns = Fn(([wp]) => {
    const black = float(0).toVar(), ember = float(0).toVar();
    // the noise is read once, outside the loop: a filtered texture read may not sit inside a branch
    const rag = texture(noiseTex, wp.mul(0.9)).g.sub(0.5).mul(0.5).add(texture(noiseTex, wp.mul(3.1)).b.sub(0.5).mul(0.22)).toVar();
    const seam = smoothstep(0.52, 0.7, texture(noiseTex, wp.mul(1.7).add(vec2(0.2, 0.6))).b).toVar();
    Loop(NS, ({ i }) => {
      const s = U.scorch.element(i);
      If(s.w.greaterThan(0.001), () => {
        const d = length(wp.sub(s.xy)).div(s.z);
        const b = smoothstep(0.25, 1.0, d.add(rag)).oneMinus().mul(s.w);
        black.assign(max(black, b));
        ember.addAssign(b.mul(seam).mul(U.scorchHeat.element(i)));
      });
    });
    return vec2(black, ember);
  });

  const decal = ({ wp, wet, joint, puddle, color, rough }) => {
    let col = color, rgh = rough, glow = vec3(0);
    if (rune) {
      const d = rune.decal({ wp, wet, joint });
      col = col.mul(d.tint);
      rgh = mix(rgh, d.rough, d.cover);
      glow = glow.add(d.glow);
    }
    const m = cracks(wp);
    const b = burns(wp);
    col = col.mul(float(1).sub(m.y)).mul(mix(vec3(1), vec3(0.13, 0.115, 0.105), b.x));
    rgh = mix(rgh, float(0.88), max(m.y, b.x));
    glow = glow.add(U.hot.mul(m.x).mul(col.mul(0.3).add(0.12))).add(vec3(1.0, 0.3, 0.04).mul(b.y).mul(1.6));

    // frost: a ragged front that runs out from a point; rime on the stone, ice on the puddles
    const fd = length(wp.sub(U.frost.xy));
    const rag = texture(noiseTex, wp.mul(0.35)).g.sub(0.5).mul(1.5).add(texture(noiseTex, wp.mul(1.6)).b.sub(0.5).mul(0.5));
    const reach = U.frost.z.sub(fd.add(rag));
    const ice = smoothstep(0.0, 0.55, reach).mul(U.frost.w);
    const fern = texture(noiseTex, wp.mul(2.6)).b.mul(0.6).add(texture(noiseTex, wp.mul(7.0)).b.mul(0.4));
    const rime = mix(vec3(0.34, 0.42, 0.52), vec3(0.74, 0.84, 0.95), smoothstep(0.32, 0.7, fern));
    const sheet = mix(vec3(0.3, 0.42, 0.56), vec3(0.75, 0.87, 1.0), smoothstep(0.75, 0.96, noise.sample(vec3(wp.x.mul(0.5), 0.37, wp.y.mul(0.5))).level(0).a));
    const frozen = mix(rime, sheet, puddle);
    col = mix(col, frozen, ice.mul(mix(float(0.45).add(fern.mul(0.5)), float(0.92), puddle)));
    rgh = mix(rgh, mix(float(0.5), float(0.1), puddle), ice);
    const front = smoothstep(0.0, 0.22, reach).mul(fall(0.75, 0.22, reach)).mul(U.frostEdge);
    glow = glow.add(vec3(0.35, 0.72, 1.0).mul(front).mul(1.4));
    return { color: col, rough: rgh, glow };
  };

  const api = {
    U, decal,
    // put every table back to nothing
    clear() {
      craters.forEach((c) => c.set(0, 0, FAR, 0));
      lineB.forEach((l) => l.set(FAR, 1, 0.1, 1.6));
      scorch.forEach((s) => s.set(0, 0, 1, 0));
      U.scorchHeat.array.fill(0);
      U.gate.value = 0; U.frost.value.set(0, 0, 0, 0); U.frostEdge.value = 0;
      U.hot.value.setRGB(1.0, 0.38, 0.08);
    },
    // craters: [{ x, z, t, r }]; lines: [{ a: [x,z], b: [x,z], t, speed, w, cool }]
    set({ craters: cs = [], lines: ls = [] } = {}) {
      cs.slice(0, NC).forEach((c, i) => craters[i].set(c.x, c.z, c.t, c.r));
      ls.slice(0, NL).forEach((l, i) => { lineA[i].set(l.a[0], l.a[1], l.b[0], l.b[1]); lineB[i].set(l.t, l.speed, l.w, l.cool ?? 1.6); });
      U.gate.value = cs.length + ls.length > 0 ? 1 : 0;
    },
    burn(i, x, z, r, amount, heat = 0) { scorch[i].set(x, z, r, amount); U.scorchHeat.array[i] = heat; },
  };
  return api;
}
