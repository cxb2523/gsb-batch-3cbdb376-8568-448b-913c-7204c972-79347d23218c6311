// The mage (a Meshy model, slimmed, with eleven animation clips). Every pose is a pure function of the spell's
// clock: a list of clip segments with crossfades, so any moment can be drawn on its own.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function prepare(gltf, height) {
  const root = gltf.scene;
  let skin = null;
  root.traverse((o) => {
    if (o.isSkinnedMesh) { skin = o; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } else if (o.isMesh) o.visible = false;
  });
  skin.geometry.computeBoundingBox();
  const bb = skin.geometry.boundingBox;
  const h = bb.max.y - bb.min.y;
  const holder = new THREE.Group();
  holder.add(root);
  root.scale.setScalar(height / h);
  root.position.y = -bb.min.y * height / h;
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    a.play(); a.setEffectiveWeight(0); a.setEffectiveTimeScale(0);
    actions[clip.name] = { action: a, duration: clip.duration };
  }
  const bones = {};
  root.traverse((o) => { if (o.isBone) bones[o.name.replace('mixamorig:', '').replace('mixamorig', '')] = o; });
  return { holder, root, skin, mixer, actions, bones, bb, unit: h, scale: height / h, track: [] };
}

const ease = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// track: [{ clip, at, fade, speed = 1, from = 0, loop = false }], in order of `at`.
// At time t the latest segment that has started is in charge; it fades in over `fade` from the one before.
export function pose(ch, t) {
  for (const k in ch.actions) ch.actions[k].action.setEffectiveWeight(0);
  let cur = 0;
  for (let i = 0; i < ch.track.length; i++) if (t >= ch.track[i].at) cur = i;
  const set = (seg, w) => {
    if (!seg || w <= 0) return;
    const a = ch.actions[seg.clip];
    let ct = (seg.from || 0) + (t - seg.at) * (seg.speed ?? 1);
    ct = seg.loop ? ((ct % a.duration) + a.duration) % a.duration : Math.min(Math.max(ct, 0), a.duration - 1e-3);
    a.action.time = ct;
    a.action.setEffectiveWeight(a.action.getEffectiveWeight() + w);
  };
  const seg = ch.track[cur];
  const w = seg.fade > 0 ? ease((t - seg.at) / seg.fade) : 1;
  set(seg, w);
  set(ch.track[cur - 1], 1 - w);
  ch.mixer.update(0);
}

export async function createMage() {
  const gltf = await new GLTFLoader().loadAsync('./models/mage.glb');
  return prepare(gltf, 1.72);
}
