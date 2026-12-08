// Renders every spell's sound track off the main thread, one after another, so the picture never waits for them.
import { TRACKS, renderTrack } from './sound.js';

for (const id of TRACKS) {
  const t = renderTrack(id);
  postMessage({ id, sr: t.sr, L: t.L, R: t.R }, [t.L.buffer, t.R.buffer]);
}
postMessage({ done: true });
