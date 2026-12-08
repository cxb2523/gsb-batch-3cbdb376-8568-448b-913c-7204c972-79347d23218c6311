// Renders one spell's sound track to a WAV file under Node, and prints its cues.
//   node tools/sound.mjs <spell> out.wav        spells: fireball pillar lightning spikes ice meteor missiles blades
import fs from 'node:fs';
import { renderTrack, TRACKS } from '../src/sound.js';

const [id, out] = process.argv.slice(2);
if (!TRACKS.includes(id) || !out) { console.log(`usage: node tools/sound.mjs <${TRACKS.join('|')}> out.wav`); process.exit(1); }
const t = renderTrack(id), n = t.L.length;
const pcm = Buffer.alloc(n * 4);
let peak = 0;
for (let i = 0; i < n; i++) {
  peak = Math.max(peak, Math.abs(t.L[i]), Math.abs(t.R[i]));
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, t.L[i])) * 32767), i * 4);
  pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, t.R[i])) * 32767), i * 4 + 2);
}
const head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20);
head.writeUInt16LE(2, 22); head.writeUInt32LE(t.sr, 24); head.writeUInt32LE(t.sr * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
fs.writeFileSync(out, Buffer.concat([head, pcm]));
for (const [at, name] of t.cues) console.log(`${at.toFixed(2).padStart(6)} s  ${name}`);
console.log(`${out}: ${t.seconds} s, peak ${peak.toFixed(2)}`);
