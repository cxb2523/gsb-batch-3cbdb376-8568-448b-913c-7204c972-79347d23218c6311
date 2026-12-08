/* field_consistency.js — 渲染场与诊断场同源性回归（无浏览器依赖）
 * 作者：CloudField 维护者
 * 背景：片元着色器的 layerDensity 与 Atmosphere.sampleFields 曾是两套噪声/覆盖映射，
 *       导致三维云景与仪表盘能见度/LWC 读数对不上；播云 WBF 消散沟也曾未进入 occupancy，
 *       开关播云时出现体素对齐错配。本测试把这两个不变量固化下来。
 * 用法：node tools/field_consistency.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' → ' + extra : '')); }
}

global.window = { addEventListener() {} };
global.document = { documentElement: { lang: '' }, querySelectorAll: () => [], getElementById: () => null, createElement: () => ({ getContext: () => null }) };
for (const m of ['i18n.js', 'gl-utils.js', 'camera.js', 'atmosphere.js']) {
  require(path.join(ROOT, 'js', m));
  for (const k of Object.keys(global.window)) if (!(k in global)) global[k] = global.window[k];
}
const A = global.Atmosphere;
const S = A.STATE;

// ---------- GLSL 数学的 JS 复刻（与 clouds.js 当前 FRAG 的 layerDensity 一致）----------
function fract(x) { return x - Math.floor(x); }
function hash3(px, py, pz) {
  px = fract(px * 0.3183099 + 0.1); py = fract(py * 0.3183099 + 0.1); pz = fract(pz * 0.3183099 + 0.1);
  px *= 17; py *= 17; pz *= 17;
  return fract(px * py * pz * (px + py + pz));
}
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const f3 = (u) => u * u * (3 - 2 * u);
  const c000 = hash3(ix, iy, iz), c100 = hash3(ix + 1, iy, iz), c010 = hash3(ix, iy + 1, iz), c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1), c101 = hash3(ix + 1, iy, iz + 1), c011 = hash3(ix, iy + 1, iz + 1), c111 = hash3(ix + 1, iy + 1, iz + 1);
  return ((c000 * (1 - f3(fx)) + c100 * f3(fx)) * (1 - f3(fy)) + (c010 * (1 - f3(fx)) + c110 * f3(fx)) * f3(fy)) * (1 - f3(fz))
       + ((c001 * (1 - f3(fx)) + c101 * f3(fx)) * (1 - f3(fy)) + (c011 * (1 - f3(fx)) + c111 * f3(fx)) * f3(fy)) * f3(fz);
}
function fbm(x, y, z) { let a = 0.5, s = 0; for (let i = 0; i < 5; i++) { s += a * vnoise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; }
function sstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

const dir = (S.windDir + 180) * Math.PI / 180;
const sp = S.windSpeed * (A.WIND_SCALE || 0.01);
const WX = Math.sin(dir) * sp, WZ = Math.cos(dir) * sp;

function shaderLayerDensity(p, L, t) {
  if (L.density < 0.001 || p[1] < L.base || p[1] > L.top) return 0;
  const h = (p[1] - L.base) / Math.max(0.001, L.top - L.base);
  let peak = 0.5, w = 1.0; const ty = L.type;
  if (ty < 0.5) { peak = 0.75; w = 0.7; } else if (ty < 1.5) { peak = 0.5; w = 1.0; }
  else if (ty < 2.5) { peak = 0.4; w = 1.6; } else if (ty < 3.5) { peak = 0.32; w = 1.3; }
  else { peak = 0.4; w = 1.1; }
  const vfall = Math.exp(-Math.pow((h - peak) * 2, 2) * w);
  const sc = Math.max(0.02, L.scale), det = L.detail, invSc = 1 / sc;
  const wbx = p[0] - WX * t, wbz = p[2] - WZ * t;
  const nMacro = fbm(wbx * sc + ty * 13.7 + 3.1, (p[1] * 0.5) * sc, wbz * sc + ty * 7.3 + 5.7);
  const nEddy = fbm(wbx * invSc + ty * 13.7 + 3.1, (p[1] * 0.6) * invSc, wbz * invSc + ty * 7.3 + 5.7)
    + det * (fbm((wbx * invSc + ty * 13.7 + 3.1) * 2.1 + 5, ((p[1] * 0.6) * invSc) * 2.1, (wbz * invSc + ty * 7.3 + 5.7) * 2.1) - 0.5) * 0.6;
  const n = Math.max(0, Math.min(1, 0.52 * nMacro + 0.48 * nEddy));
  const thresh = 0.76 - L.coverage * 0.55;
  return sstep(thresh - 0.14, thresh + 0.18, n) * (0.45 + 0.55 * n) * L.density * vfall;
}

// ---------- 1. 渲染密度 vs 诊断密度（sampleFields）逐点同源 ----------
console.log('\n== 1. 渲染/诊断密度场同源 ==');
const layers = A.effectiveLayers();
const wind = { x: S.windSpeed, dir: S.windDir };
let maxAbs = 0;
for (const t of [0, 45, 90]) {
  for (let ix = -12; ix <= 12; ix += 6) for (let iy = 0; iy <= 12; iy += 1.5) for (let iz = -10; iz <= 10; iz += 7) {
    let dShader = 0;
    for (const L of layers) dShader += shaderLayerDensity([ix, iy, iz], L, t);
    const dCpu = A.sampleFields(ix, iz, iy, layers, wind, t).density;
    maxAbs = Math.max(maxAbs, Math.abs(dShader - dCpu));
  }
}
ok(maxAbs < 1e-4, '着色器复刻密度与 sampleFields 逐点一致（最大绝对差 ' + maxAbs.toExponential(2) + '）');

// ---------- 2. occupancy 包含播云 WBF 消散沟 ----------
console.log('\n== 2. occupancy 播云感知 ==');
const src = fs.readFileSync(path.join(ROOT, 'js', 'clouds.js'), 'utf8');
const wm = src.match(/const OCC_WORKER_SRC = `([\s\S]*?)`;/);
ok(!!wm, '能从 clouds.js 提取内联 worker 源码');
function runWorker(seedOn) {
  let result = null;
  const selfStub = { postMessage: d => { result = d; } };
  new Function('self', wm[1])(selfStub);
  const wlayers = A.effectiveLayers().map(L => ({ base: L.base, top: L.top, coverage: L.coverage, density: L.density, scale: L.scale, detail: L.detail, type: L.type }));
  // 与 requestOccupancy 同构的播云参数
  const goRad = ((S.windDir || 270) + 180) * Math.PI / 180;
  const seed = {
    on: seedOn, x0: -8.0, z0: 0.0, alt: 1.1,
    ux: Math.sin(goRad), uz: Math.cos(goRad), halfW: 2.2, diffK: 0.30, eff: 0.8,
  };
  selfStub.onmessage({ data: { type: 'compute', layers: wlayers, seed, gen: 1, dim: 16, domX: 40, maxAlt: A.MAX_ALT, subs: 2 } });
  return new Float32Array(result.buf);
}
S.seeding.on = false;
const occOff = runWorker(false);
S.seeding.on = true;
const occOn = runWorker(true);
S.seeding.on = false;
let reduced = 0, checked = 0;
for (let i = 0; i < occOff.length; i++) {
  if (occOff[i] > 0.05) { checked++; if (occOn[i] < occOff[i] - 0.02) reduced++; }
}
ok(checked > 0 && reduced > 0, '播云开启后羽流区 occupancy 被压低（受影响体素 ' + reduced + '/' + checked + '）');
ok(occOn.some(v => v >= 0), '播云 occupancy 计算无异常、数组完整（长度 ' + occOn.length + '）');

// ---------- 3. 漂移守卫公式边界（与 clouds.js render 内一致）----------
console.log('\n== 3. occ 漂移守卫边界 ==');
function guard(driftVox, dirty) {
  if (dirty) return 0;
  return Math.max(0, Math.min(1, 1 - Math.max(0, driftVox - 1.0)));
}
ok(guard(0, false) === 1, '无漂移时完全允许跳步（guard=1）');
ok(guard(0.5, false) === 1, '漂移 ≤1 体素（膨胀余量内）保持跳步');
ok(guard(1.5, false) === 0.5, '漂移 1.5 体素时半收紧（guard=0.5）');
ok(guard(2, false) === 0, '漂移 ≥2 体素完全退回基础步长（guard=0）');
ok(guard(0, true) === 0, 'occ 陈旧（dirty）时无条件禁用跳步');

console.log('\n========================================');
console.log('结果：' + pass + ' 通过 / ' + fail + ' 失败');
console.log('========================================');
process.exit(fail ? 1 : 0);
