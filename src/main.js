import * as THREE from 'three/webgpu';
import { pass, vec4, vec2, uniform, vec3, float, smoothstep, min, renderOutput, screenUV, cameraPosition, positionWorld, length, dot } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { createSim } from './sim.js';
import { createVolume } from './volume.js';
import { makeNoise3D } from './noise3d.js';
import { createFloor, nightSky, noiseTexture, wetAt } from './floor.js';
import { createRune } from './rune.js';
import { createMage, pose } from './cast.js';
import { createLamps, createCourt } from './court.js';
import { createTarget, STONE_H } from './target.js';
import { createMarks, fall } from './fx/marks.js';
import { createBursts } from './fx/bursts.js';
import { createDust } from './fx/dust.js';
import { createRings } from './fx/rings.js';
import { createGlows } from './fx/glows.js';
import { createChunks } from './fx/rock.js';
import { PLACE, AHEAD as AHEAD_A, HIT as HIT_A, REACH, ORDER } from './stage.js';
import { SPELL_MAKERS } from './spells/index.js';
import { loader } from './ta-loader.js';
import { createAudio } from './audio.js';

const q = new URLSearchParams(location.search);
const manual = q.has('manual');
if (q.has('noui')) document.body.classList.add('noui');
const $ = (id) => document.getElementById(id);

if (!navigator.gpu) {
  $('nogpu').hidden = false;
  $('ta-loader')?.remove();
  throw new Error('WebGPU is not available in this browser');
}

const canvas = $('stage');
const renderer = new THREE.WebGPURenderer({ canvas, antialias: false });
await renderer.init();
loader.progress(0.1);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const fxScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 300);
const CAM = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const CAM_WIDE = { pos: new THREE.Vector3(...PLACE.camera), look: new THREE.Vector3(...PLACE.look) };
const CAM_TALL = { pos: new THREE.Vector3(0.6, 13.0, 10.5), look: new THREE.Vector3(0.35, 1.4, -0.3) };   // tall windows look down more, so stone fills the frame

const uTime = uniform(0);                       // seconds on the running spell's own clock
const uWall = uniform(0);                       // seconds the court has been running: lamps and the brazier never jump
const noise2 = noiseTexture();
const noise3 = makeNoise3D(64);

// where things stand: the mage on her casting stone, the standing stone across the court
const MAGE = new THREE.Vector3(...PLACE.mage);
const TARGET = new THREE.Vector3(...PLACE.target);
const AHEAD = new THREE.Vector3(...AHEAD_A);
const SIDE = new THREE.Vector3(AHEAD.z, 0, -AHEAD.x);                // to her right
const FACE = Math.atan2(AHEAD.x, AHEAD.z);
const HIT = new THREE.Vector3(...HIT_A);

// ---- picture passes first, so the fire can read the scene's depth and hide behind the mage and the stone
const pipeline = new THREE.RenderPipeline(renderer);
const scenePass = pass(scene, camera);

// ---- fire and smoke: a live fluid simulation, drawn by ray marching (three of the spells use it)
const sim = createSim(renderer, new THREE.Vector3(TARGET.x, 0, TARGET.z));
await sim.init();
loader.progress(0.26);
const SIM_DEFAULT = Object.fromEntries(Object.entries(sim.P).map(([k, u]) => [k, u.value]));
const volume = createVolume(sim, noise3, { viewZ: scenePass.getViewZNode() });
fxScene.add(volume.mesh);
const VOL_DEFAULT = { sigma: volume.U.sigma.value, fire: volume.U.fire.value };

// ---- the courtyard floor and everything a spell can leave in it, the moon, the firelight
const MOON = volume.U.moonDir.value;
const centre2 = new THREE.Vector2(MAGE.x, MAGE.z);
const rune = createRune({ noiseTex: noise2, centre: new THREE.Vector2(TARGET.x, TARGET.z), radius: 1.9 });
const marks = createMarks({ time: uTime, noiseTex: noise2, noise3, rune });
const GLOW = uniform(0);
const fireGlow = (wp) => {
  // light on the stone straight from the gas above it, through the sim's own light grid
  const p = vec3(wp.x, 0.25, wp.y);
  const uvw = p.sub(sim.uOrigin).div(sim.uSize).add(vec3(0.5, 0, 0.5));
  const edge = min(uvw.xz, vec3(1).sub(uvw).xz);
  return sim.lit.sample(uvw).level(0).rgb.mul(smoothstep(0.0, 0.12, min(edge.x, edge.y))).mul(GLOW);
};
const lamps = createLamps({ centre: MAGE, time: uWall });
const floor = createFloor({
  fireGlow, decal: marks.decal, noiseTex: noise2, centre: centre2,
  lamps: (wp) => lamps.light(vec3(wp.x, 0, wp.y), vec3(0, 1, 0)),
});
scene.add(floor.mesh);
const court = await createCourt({ centre: MAGE, lamps, floorMat: floor.mat, noiseTex: noise2, time: uWall });
loader.progress(0.42);
scene.add(court.group);

// what shows in the puddles: anything bright is drawn a second time upside down under the floor, and kept only
// where water stands at the point the eye's ray meets the stone
const puddleAt = wetAt(noise2, centre2);
const mirror = () => {
  const rd = positionWorld.sub(cameraPosition);
  const hit = cameraPosition.add(rd.mul(cameraPosition.y.div(rd.y.negate().max(1e-4))));
  const inCourt = fall(8.2, 7.6, length(hit.xz.sub(vec2(MAGE.x, MAGE.z))));
  return puddleAt(hit.xz).mul(0.5).add(0.03).mul(inCourt);
};

scene.environment = nightSky(MOON);
scene.environmentIntensity = 1.1;
scene.background = new THREE.Color(0x03050a);
scene.fog = new THREE.Fog(0x03050a, 20, 80);

const moon = new THREE.DirectionalLight(0x9db8ff, 1.05);
moon.position.copy(MOON).multiplyScalar(30).add(new THREE.Vector3(0.4, 0, -0.3));
moon.target.position.set(0.4, 0, -0.3);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
Object.assign(moon.shadow.camera, { left: -13, right: 13, top: 12, bottom: -12, near: 5, far: 70 });
moon.shadow.bias = -0.0006;
moon.shadow.normalBias = 0.03;
const hemi = new THREE.HemisphereLight(0x22345c, 0x05060a, 0.17);
scene.add(moon, moon.target, hemi);

// A fixed set of lights, always in the scene (a light that comes and goes makes every material rebuild).
// Three belong to whatever spell is running: it sets their place, colour and power every frame.
const lightA = new THREE.PointLight(0xff8a3c, 0, 0, 2);          // the spell's main light; it throws shadows
lightA.castShadow = true;
lightA.shadow.mapSize.set(1024, 1024);
lightA.shadow.camera.near = 0.12;
lightA.shadow.camera.far = 40;
lightA.shadow.bias = -0.003;
lightA.shadow.normalBias = 0.05;
const lightB = new THREE.PointLight(0xffb060, 0, 0, 2);
const lightC = new THREE.PointLight(0x86aaff, 0, 0, 2);
// a soft warm fill for the lit court, so the mage shares the lamps' light
const courtLight = new THREE.PointLight(0xffc890, 0, 0, 2);
courtLight.position.set(0.3, 6.5, 1.5);
// the brazier is the key light: it throws everyone's shadow down the court toward us
const keyLight = new THREE.SpotLight(0xff9a48, 0, 0, 0.8, 0.6, 2);
keyLight.position.set(lamps.brazier.x, 4.2, lamps.brazier.z);
keyLight.target.position.set(0.3, 0.8, -0.3);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 45;
keyLight.shadow.bias = -0.0008;
keyLight.shadow.normalBias = 0.04;
scene.add(lightA, lightB, lightC, courtLight, keyLight, keyLight.target);
const BASE = { fill: 34, key: 760 };                             // the lit court at rest

// ---- the mage and the standing stone
loader.progress(0.5);
const mage = await createMage();
mage.holder.position.copy(MAGE);
mage.holder.rotation.y = FACE;
scene.add(mage.holder);
const target = createTarget({ at: TARGET, lamps, noiseTex: noise2, noise3, time: uTime });
target.reset();
scene.add(target.group);
loader.progress(0.6);

// ---- the pools every spell draws from
const bursts = createBursts({ time: uTime });
const dust = createDust({ time: uTime, noiseTex: noise3, moonDir: MOON });
const rings = createRings({ noiseTex: noise2 });
const glows = createGlows({ mirror });
const chunks = createChunks({ noise3, kind: 'basalt' });
const shards = createChunks({ noise3, kind: 'ice', heatFade: 1.4 });
scene.add(bursts.mesh, dust.mesh, rings.mesh, glows.group, ...chunks.meshes, ...shards.meshes);

// ---- picture: the scene, the fire at three-quarter size over it, bloom
const bent = scenePass.getTextureNode();
const volPass = pass(fxScene, camera);
volPass.setResolutionScale(Number(q.get('vr')) || 0.75);
const volSoft = q.has('noblur') ? volPass : gaussianBlur(volPass, 0.22, 1);
const comp = vec4(bent.rgb.mul(volSoft.a.oneMinus()).add(volSoft.rgb), 1);
const glow = bloom(comp, 0.24, 0.6, 1.1);
// tone map first, then smooth the stair-steps on thin bright lines
pipeline.outputColorTransform = false;
pipeline.outputNode = fxaa(renderOutput(q.has('nobloom') ? comp : comp.add(glow)));

// ---- what a spell is given to work with
const sat = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { const t = sat(x); return t * t * (3 - 2 * t); };
const S = {
  THREE, scene, fxScene, camera, CAM, uTime, uWall, noise2, noise3, mirror, scenePass,
  MAGE, TARGET, AHEAD, SIDE, FACE, HIT, REACH, STONE_H,
  sim, volume, rune, marks, lamps, target, bursts, dust, rings, glows, chunks, shards,
  lightA, lightB, lightC,
  hands: new THREE.Vector3(), handL: new THREE.Vector3(), handR: new THREE.Vector3(), head: new THREE.Vector3(),
  feet: [new THREE.Vector3(), new THREE.Vector3()], chest: new THREE.Vector3(),
  v0: new THREE.Vector3(), v1: new THREE.Vector3(), v2: new THREE.Vector3(),      // scratch
  shake: new THREE.Vector3(), flash: 0, dim: 1, glowOnFloor: 0,
  sat, ease,
  // a short kick of the camera: `a` seconds since the blow, how hard
  kick(a, amount = 1, rate = 6.5) {
    if (a <= 0) return;
    const k = Math.exp(-a * rate) * Math.min(1, a / 0.04) * amount;
    S.shake.x += Math.sin(a * 71 + 0.3) * 0.11 * k; S.shake.y += Math.sin(a * 93 + 1) * 0.09 * k; S.shake.z += Math.sin(a * 57 + 2) * 0.05 * k;
  },
  // the picture brightens for a moment
  pop(a, amount = 0.35, rate = 7) { if (a > 0) S.flash += amount * Math.exp(-a * rate) * Math.min(1, a / 0.05); },
  off(e) { e.fuel.value = 0; e.temp.value = 0; e.dens.value = 0; e.push.value = 0; e.up.value = 0; e.expand.value = 0; },
};

const spells = ORDER.map((id) => SPELL_MAKERS[id](S));
loader.progress(0.74);
let cur = spells[Math.max(0, ORDER.indexOf(q.get('spell')))] || spells[0];
let T = 0;
const RUN = { speed: 1, playing: true, all: true };              // all: the spells play in turn (on when the page opens)
const VIEW = { fade: 1, live: true };          // live: the simulation is at the clock's own time
let exposure = 1;

function simQuiet() {
  for (const e of sim.emitters) S.off(e);
  sim.blast.v.value = 0; sim.blast.r.value = 1;
}
// everything a spell may have touched goes back to nothing before the next one starts
function clearStage() {
  for (const sp of spells) sp.leave?.();
  bursts.set([]); dust.set([]); dust.look(); rings.set([]); chunks.set([]); shards.set([]);
  marks.clear();
  for (const k in SIM_DEFAULT) sim.P[k].value = SIM_DEFAULT[k];
  volume.U.sigma.value = VOL_DEFAULT.sigma; volume.U.fire.value = VOL_DEFAULT.fire;
  simQuiet();
  sim.reset();
}
function startSpell(sp) {
  clearStage();
  cur = sp;
  mage.track = sp.track;
  if (sp.simOrigin) { sim.uOrigin.value.set(sp.simOrigin.x, 0, sp.simOrigin.z); volume.place(); }
  sp.enter?.();
  T = 0; VIEW.live = true;
}

const mb = mage.bones;
// the stage at time t of the running spell: the court at rest first, then whatever the spell does to it
function present(t) {
  uTime.value = t;
  lightA.intensity = 0; lightB.intensity = 0; lightC.intensity = 0;
  S.shake.set(0, 0, 0); S.flash = 0; S.dim = 1; S.glowOnFloor = 0.22;
  lamps.U.gain.value = 1; lamps.U.glass.value = 1; lamps.U.gutter.value = 0; lamps.U.post.array.fill(0);
  target.reset();
  marks.U.frost.value.set(0, 0, 0, 0); marks.U.frostEdge.value = 0;
  for (let i = 0; i < 4; i++) marks.burn(i, 0, 0, 1, 0, 0);
  const R = rune.U;
  R.time.value = t; R.draw.value = 0; R.heat.value = 0; R.molten.value = 0; R.cool.value = 0; R.scorch.value = 0; R.power.value = 0;

  pose(mage, t);
  mage.holder.position.set(MAGE.x, cur.lift ? cur.lift(t) : 0, MAGE.z);
  mage.holder.rotation.y = FACE;
  mage.holder.updateMatrixWorld(true);
  mb.LeftHand.getWorldPosition(S.handL);
  mb.RightHand.getWorldPosition(S.handR);
  S.hands.addVectors(S.handL, S.handR).multiplyScalar(0.5);
  (mb.LeftToeBase || mb.LeftFoot).getWorldPosition(S.feet[0]);
  (mb.RightToeBase || mb.RightFoot).getWorldPosition(S.feet[1]);
  mb.Head.getWorldPosition(S.head);
  (mb.Spine2 || mb.Spine1 || mb.Spine).getWorldPosition(S.chest);

  glows.begin();
  cur.update(t);
  glows.end();
  // smoke and dust are lit by whatever the spell's main light is doing
  dust.U.lamp.value.copy(lightA.position);
  dust.U.lampCol.value.copy(lightA.color).multiplyScalar(lightA.intensity * 0.004);
  rings.update(t);
  chunks.update(t, cur.dur - 0.55);
  shards.update(t, cur.dur - 0.55);

  // the court's own light, less whatever the spell has taken
  courtLight.intensity = BASE.fill * S.dim;
  keyLight.intensity = BASE.key * S.dim * (0.93 + 0.07 * Math.sin(uWall.value * 13) * Math.sin(uWall.value * 4.7));
  lamps.U.gain.value *= S.dim; lamps.U.glass.value *= 0.25 + 0.75 * S.dim;
  // a shadow map is only redrawn while its light is doing something
  lightA.shadow.autoUpdate = lightA.intensity > 2.5;
  // every loop joins on a short dip to dark, so whatever the spell left behind can be cleared unseen
  const dip = ease(t / 0.4) * (1 - ease((t - (cur.dur - 0.45)) / 0.4));
  exposure = (1 + S.flash) * dip;
  const usesSim = cur.simFrom != null;
  volume.mesh.visible = usesSim && VIEW.live && t > cur.simFrom;
  GLOW.value = volume.mesh.visible ? S.glowOnFloor : 0;
}

const simAwake = (t) => cur.simFrom != null && t > cur.simFrom;
function advance(frames = 1, speed = 1) {
  for (let f = 0; f < frames; f++) {
    const dt = speed / 60;
    if (simAwake(T)) { simQuiet(); cur.sim(T); sim.step(dt); }
    T += dt;
  }
  if (simAwake(T)) sim.light();
}
function restart() { if (cur.simFrom != null) sim.reset(); T = 0; VIEW.live = true; }

// Moving about on the clock. Everything but the fire is a plain function of the time. The fire is a simulation:
// it cannot run backward or skip, so it is rebuilt from the moment it starts.
function rewind(t) {
  if (cur.simFrom == null) { T = t; return; }
  const c = Math.min(t, cur.simFrom);
  if (t < T - 1e-4 || c > T + 1e-4) { sim.reset(); T = c; }
}
function jump(t) {
  rewind(t);
  const n = Math.round((t - T) * 60);
  if (n > 0) advance(n, 1);
  VIEW.live = true;
}
// a short dip to black with something done in the dark: changing spell
const CUT = { phase: 0, t0: 0, fn: null };
function cut(fn) { CUT.fn = fn; CUT.phase = 1; CUT.t0 = performance.now(); }
function cutStep(now) {
  if (CUT.phase === 1) {
    VIEW.fade = Math.max(0, 1 - (now - CUT.t0) / 140);
    if (VIEW.fade === 0) { CUT.fn(); CUT.phase = 2; CUT.t0 = performance.now(); acc = 0; }
  } else if (CUT.phase === 2) {
    VIEW.fade = Math.min(1, (performance.now() - CUT.t0) / 240);
    if (VIEW.fade === 1) CUT.phase = 0;
  }
}

const fwd = new THREE.Vector3();
function draw() {
  camera.position.copy(CAM.pos).add(S.shake);
  camera.lookAt(CAM.look);
  camera.updateMatrixWorld();
  volume.U.camDir.value.copy(camera.getWorldDirection(fwd));
  renderer.toneMappingExposure = exposure * VIEW.fade;
  pipeline.render();
}

// ---- the camera: one fixed shot, fitted to the window and kept clear of the menu and the controls
const dirWide = new THREE.Vector3(), dirTall = new THREE.Vector3(), dirNow = new THREE.Vector3();
const KEY = {
  top: new THREE.Vector3(0.6, 7.2, -1.2),
  front: new THREE.Vector3(MAGE.x, 0, MAGE.z + 2.3), left: new THREE.Vector3(MAGE.x - 2.0, 0.9, MAGE.z),
  right: new THREE.Vector3(TARGET.x + 2.6, 1.5, TARGET.z),
};
const ndcV = new THREE.Vector3();
const FIT = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
const INSET = { left: 0, bottom: 0 };          // CSS pixels the menu and the controls cover
function solveFit(tall, dStart, w, h) {
  const look = FIT.look.lerpVectors(CAM_WIDE.look, CAM_TALL.look, tall);
  const ndc = (p) => ndcV.copy(p).project(camera);
  const leftEdge = -0.95 + 2 * INSET.left / w, bottomEdge = -0.95 + 2 * INSET.bottom / h;
  let d = dStart, last = 0;
  for (let i = 0; i < 120; i++) {
    camera.position.copy(look).addScaledVector(dirNow, d);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    const top = ndc(KEY.top).y - 0.94, bot = bottomEdge - ndc(KEY.front).y;
    const side = Math.max(leftEdge - ndc(KEY.left).x, ndc(KEY.right).x - 0.95);
    if (top <= 0 && bot <= 0 && side <= 0) break;
    const way = top > 0 ? 1 : bot > 0 ? -1 : 0;
    if (side > 0 || (top > 0 && bot > 0) || way * last < 0) d *= 1.02;
    if (way) look.y += way * Math.min(0.4, (way > 0 ? top : bot) * d * Math.tan(camera.fov * Math.PI / 360) * 0.8 + 0.01);
    last = way;
  }
  FIT.pos.copy(look).addScaledVector(dirNow, d);
  return d;
}
function resize() {
  const w = Math.max(8, canvas.clientWidth), h = Math.max(8, canvas.clientHeight);
  // the fire is marched for every pixel, so a big window gets a lower pixel ratio: about 1.9 million pixels at most
  const dpr = window.devicePixelRatio || 1;
  let ratio = Math.min(dpr, 1.5, Math.sqrt(1.9e6 / (w * h)));
  if (ratio > 0.9) ratio = Math.max(ratio, Math.min(1, dpr));       // never just under 1: that only blurs
  if (q.has('film')) ratio = dpr;
  renderer.setPixelRatio(Math.max(0.75, ratio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // the menu stands down the left side on wide windows and lies above the controls on narrow ones
  const menu = $('menu').getBoundingClientRect(), side = menu.height > menu.width * 1.2 && w > 760;
  INSET.left = side && menu.width ? menu.right + 8 : 0;
  INSET.bottom = side || !menu.height ? 64 : h - menu.top + 6;
  // the picture is drawn a little to the right, so the scene sits in the middle of the space the menu leaves
  if (INSET.left) camera.setViewOffset(w, h, -INSET.left * 0.5, 0, w, h); else camera.clearViewOffset();
  const free = (w - INSET.left) / h;
  const tall = Math.min(1, Math.max(0, (1.5 - free) / 0.3));
  dirWide.subVectors(CAM_WIDE.pos, CAM_WIDE.look);
  dirTall.subVectors(CAM_TALL.pos, CAM_TALL.look);
  const dWide = dirWide.length();
  camera.fov = 35 + 11 * tall;
  dirNow.lerpVectors(dirWide.normalize(), dirTall.normalize(), tall).normalize();
  camera.updateProjectionMatrix();
  const d = solveFit(tall, dWide, w, h);
  CAM.pos.copy(FIT.pos); CAM.look.copy(FIT.look);
  scene.fog.near = d * 1.25 + 4;
  scene.fog.far = scene.fog.near + 60;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(canvas);

// ---- controls
const ui = {
  play: $('play'), again: $('again'), slow: $('slow'), fill: $('fill'), sound: $('sound'), track: $('track'), scrub: $('scrub'), ticks: $('ticks'),
  beat: $('beat'), menu: $('menu'), list: $('spells'), all: $('all'), name: $('name'),
};
// sound: off until asked for (browsers insist on a click), then locked to the clock every frame
const audio = manual ? null : createAudio();
const paintSound = () => { ui.sound.dataset.on = audio?.on ? '1' : '0'; ui.sound.setAttribute('aria-label', audio?.on ? 'Turn sound off' : 'Turn sound on'); };
ui.sound.addEventListener('click', async () => {
  if (!audio) return;
  if (audio.on) audio.disable(); else await audio.enable();
  paintSound();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && audio) audio.hush(); });
const setPlay = (p) => { RUN.playing = p; ui.play.dataset.on = p ? '1' : '0'; ui.play.setAttribute('aria-label', p ? 'Pause' : 'Play'); };
ui.play.addEventListener('click', () => setPlay(!RUN.playing));
ui.slow.addEventListener('click', () => { RUN.speed = RUN.speed === 1 ? 0.25 : 1; ui.slow.dataset.on = RUN.speed === 1 ? '0' : '1'; ui.slow.setAttribute('aria-pressed', String(RUN.speed !== 1)); });
ui.all.addEventListener('click', () => { RUN.all = !RUN.all; ui.all.dataset.on = RUN.all ? '1' : '0'; ui.all.setAttribute('aria-pressed', String(RUN.all)); });

// the menu: one row per spell, keys 1 to 8
for (const [i, sp] of spells.entries()) {
  const b = document.createElement('button');
  b.dataset.spell = sp.id;
  b.style.setProperty('--hue', sp.hue);
  b.innerHTML = `<kbd>${i + 1}</kbd><i class="sw"></i><span class="nm"></span><span class="el"></span>`;
  b.querySelector('.nm').textContent = sp.name;
  b.querySelector('.el').textContent = sp.element;
  b.setAttribute('aria-label', `${sp.name}, ${sp.element}. Key ${i + 1}`);
  b.addEventListener('click', () => pick(sp));
  ui.list.append(b);
}
const SEEK = { on: false, t: 0, moved: 0, dragging: false };
function paintSpell() {
  for (const b of ui.list.children) {
    const on = b.dataset.spell === cur.id;
    b.setAttribute('aria-pressed', String(on));
    if (on && ui.list.scrollWidth > ui.list.clientWidth) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }
  document.body.style.setProperty('--hue', cur.hue);
  ui.scrub.max = String(cur.dur - 0.02);
  ui.ticks.textContent = '';
  for (const [t] of cur.beats.slice(1)) { const m = document.createElement('i'); m.style.left = `${(t / cur.dur) * 100}%`; ui.ticks.append(m); }
  ui.name.textContent = cur.name;
  beatShown = -1;
  if (audio) audio.use(cur.id);
}
function pick(sp, { now = false } = {}) {
  if (sp === cur && !now) { SEEK.on = false; restart(); setPlay(true); return; }
  SEEK.on = false;
  const go = () => { startSpell(sp); paintSpell(); present(0); };
  if (now) go(); else cut(go);
  setPlay(true);
}
const step = (n) => pick(spells[(spells.indexOf(cur) + n + spells.length) % spells.length]);

// the time bar: drag it, or use the arrow keys. Marks show where each beat starts.
const seek = (t) => { SEEK.t = Math.min(cur.dur - 0.02, Math.max(0, t)); SEEK.on = true; SEEK.moved = performance.now(); };
ui.scrub.addEventListener('pointerdown', () => { SEEK.dragging = true; document.body.classList.add('scrubbing'); });
addEventListener('pointerup', () => { SEEK.dragging = false; document.body.classList.remove('scrubbing'); });
ui.scrub.addEventListener('input', () => seek(Number(ui.scrub.value)));
ui.again.addEventListener('click', () => { SEEK.on = false; restart(); setPlay(true); });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.getElementById('ta-loader')) return;                         // the loader has the keys until it is gone
  const n = '12345678'.indexOf(e.key);
  if (n >= 0 && spells[n]) { e.preventDefault(); pick(spells[n]); return; }
  if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { e.preventDefault(); step(e.code === 'ArrowUp' ? -1 : 1); return; }
  if (e.key === 'm' || e.key === 'M') { ui.sound.click(); return; }
  if (e.target.closest && e.target.closest('button, input')) return;        // those keep their own keys
  if (e.code === 'Space') { e.preventDefault(); setPlay(!RUN.playing); }
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); seek((SEEK.on ? SEEK.t : T) + (e.code === 'ArrowLeft' ? -0.1 : 0.1)); }
});

let last = 0, acc = 0, beatShown = -1;
// dev timer: __fx.prof.on = true records [clock, ms from the start of a frame until the GPU has finished it]
const prof = { on: false, rec: [] };
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  const p0 = prof.on ? performance.now() : 0;
  cutStep(now);
  if (RUN.playing) uWall.value += dt;
  if (SEEK.on && CUT.phase !== 1) {
    // The handle's time shows at once for everything that is a plain function of the clock. The fire is
    // rebuilt from where it starts, a few steps a frame, as soon as the handle rests.
    const resting = !SEEK.dragging || performance.now() - SEEK.moved > 90;
    if (resting) {
      rewind(SEEK.t);
      const n = Math.round((SEEK.t - T) * 60);
      if (n > 0) advance(Math.min(n, 8), 1);
    }
    const caught = Math.round((SEEK.t - T) * 60) <= 0;
    VIEW.live = cur.simFrom == null || (resting && caught) || SEEK.t <= cur.simFrom;
    present(SEEK.t);
    if (resting && !SEEK.dragging && caught) { T = SEEK.t; SEEK.on = false; acc = 0; VIEW.live = true; }
  } else {
    if (dt > 1e-5 && RUN.playing && CUT.phase !== 1 && canvas.clientWidth > 8) {
      acc = Math.min(acc + dt * 60, 3);
      while (acc >= 1 - 1e-6) { advance(1, RUN.speed); acc -= 1; }   // the margin keeps a rounding error from skipping a step
      if (T >= cur.dur) {
        if (RUN.all) { startSpell(spells[(spells.indexOf(cur) + 1) % spells.length]); paintSpell(); } else restart();
      }
    }
    present(T);
  }
  const shown = SEEK.on ? SEEK.t : T, part = sat(shown / cur.dur);
  ui.fill.style.transform = `scaleX(${part})`;
  ui.track.style.setProperty('--p', String(part));
  if (!SEEK.dragging) ui.scrub.value = String(shown);
  let k = 0;
  for (let i = 0; i < cur.beats.length; i++) if (shown >= cur.beats[i][0] - 1e-3) k = i;
  if (k !== beatShown) { beatShown = k; ui.beat.lastElementChild.textContent = cur.beats[k][1]; }
  ui.beat.firstElementChild.textContent = `${shown.toFixed(1)} s`;
  if (audio) audio.sync(T, RUN.playing && !SEEK.on && CUT.phase !== 1, RUN.speed);
  draw();
  if (prof.on) { const at = T; renderer.backend.device.queue.onSubmittedWorkDone().then(() => prof.rec.push([at, performance.now() - p0])); }
}

window.__fx = {
  prof, audio, THREE, S, spells, mage, sim, volume, camera, renderer, scene, RUN, CAM, VIEW, lamps, target, marks, BASE,
  lights: { lightA, lightB, lightC, courtLight, keyLight, moon, hemi },
  ready: false,
  get T() { return T; },
  get cur() { return cur; },
  pick: (id, now = true) => pick(spells.find((s) => s.id === id), { now }),
  // the stage at one moment of one spell, drawn; the fire is run up to it
  at(id, t) { const sp = spells.find((s) => s.id === id); if (sp !== cur) { startSpell(sp); paintSpell(); } SEEK.on = false; jump(t); T = t; present(t); draw(); return T; },
  runTo(t, speed = 1) { let n = 0; while (T < t - 1e-6 && n++ < 9000) advance(1, speed); present(T); return T; },
  draw, present, seek, jump, restart,
  async settle() { for (let i = 0; i < 2; i++) { draw(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); } },
  get state() { return { spell: cur.id, T: +T.toFixed(3), seeking: SEEK.on, cut: CUT.phase, fade: +VIEW.fade.toFixed(2), live: VIEW.live, playing: RUN.playing, all: RUN.all, speed: RUN.speed }; },
  // where her hands, head and hips are through one clip, sampled, in her own frame (forward, up, right)
  clip(name, step = 1 / 30) {
    const out = [];
    const a = mage.actions[name]; if (!a) return Object.keys(mage.actions);
    const keep = mage.track;
    mage.track = [{ clip: name, at: 0, speed: 1 }];
    const v = new THREE.Vector3(), o = new THREE.Vector3();
    const rel = (b) => { b.getWorldPosition(v).sub(o.set(MAGE.x, 0, MAGE.z)); return [+(v.dot(AHEAD)).toFixed(2), +v.y.toFixed(2), +(v.dot(SIDE)).toFixed(2)]; };
    mage.holder.position.set(MAGE.x, 0, MAGE.z);
    for (let t = 0; t < a.duration; t += step) {
      pose(mage, t); mage.holder.updateMatrixWorld(true);
      out.push([+t.toFixed(2), rel(mb.LeftHand), rel(mb.RightHand), rel(mb.Hips), rel(mb.Head)]);
    }
    mage.track = keep;
    return out;
  },
};

// Warm-up behind the loader: draw one frame of every spell with everything it owns showing and every shadow
// updating, so the graphics card compiles all its shaders and pipelines now. Otherwise the first cast of each
// spell stalls the page.
resize();
{
  for (const L of [lightA, lightB, lightC, courtLight, keyLight]) L.intensity = Math.max(L.intensity, 1);
  lightA.shadow.autoUpdate = keyLight.shadow.autoUpdate = true;
  sim.step(1 / 60); sim.light();
  const first = cur;
  for (const sp of spells) {
    startSpell(sp);
    sp.warm?.();
    present(Math.min(sp.dur * 0.5, (sp.simFrom ?? 0) + 0.5));
    for (const L of [lightA, lightB, lightC]) L.intensity = Math.max(L.intensity, 1);
    lightA.shadow.autoUpdate = true;
    volume.mesh.visible = true;
    draw();
  }
  await renderer.backend.device.queue.onSubmittedWorkDone();
  loader.progress(0.97);
  cur = first;
}
startSpell(cur);
paintSpell();
present(0);
draw();
window.__fx.ready = true;
document.body.classList.add('ready');
$('year').textContent = String(new Date().getFullYear());
// The Techartist loader ends on Enter (that click is what lets the browser play sound) or "Enter without sound".
const enter = (withSound) => {
  restart(); setPlay(true);
  if (withSound && audio && !audio.on) audio.enable().then(paintSound);
};
if (manual || q.has('film')) { $('ta-loader')?.remove(); enter(false); }
else { setPlay(false); loader.ready(enter); }
if (!manual) renderer.setAnimationLoop(frame);
