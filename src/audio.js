// Plays the sound of whichever spell is running, locked to that spell's own clock. Each spell has one rendered
// track as long as its loop; every frame the page says where its clock is, and the track is restarted from
// there whenever the two disagree (pause, cast again, quarter speed, a loop join, a hidden tab coming back).
export function createAudio() {
  let ctx = null, master = null, tap = null;
  const data = {}, buffers = {};
  let id = null, src = null, gain = null, startedAt = 0, startedOff = 0, rate = 1, on = false, starts = 0;

  const take = (d) => { data[d.id] = d; };
  const here = () => import('./sound.js').then((m) => { for (const k of m.TRACKS) { const t = m.renderTrack(k); take({ id: k, sr: t.sr, L: t.L, R: t.R }); } });
  try {
    const w = new Worker(new URL('./sound-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { if (e.data.done) w.terminate(); else take(e.data); };
    w.onerror = () => { w.terminate(); here(); };
  } catch { here(); }

  const bufferOf = (k) => {
    if (buffers[k]) return buffers[k];
    const d = data[k];
    if (!d || !ctx) return null;
    const b = ctx.createBuffer(2, d.L.length, d.sr);
    b.copyToChannel(d.L, 0); b.copyToChannel(d.R, 1);
    return (buffers[k] = b);
  };
  const stop = () => {
    if (!src) return;
    const s = src, g = gain;
    src = null;
    try { g.gain.setTargetAtTime(0, ctx.currentTime, 0.008); s.stop(ctx.currentTime + 0.06); } catch { /* already stopped */ }
  };
  const start = (buffer, T, speed) => {
    stop();
    if (T >= buffer.duration - 0.03) return;
    src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = speed;                      // quarter speed plays the sound slowed too, two octaves down
    gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.012);
    src.connect(gain).connect(master);
    src.start(ctx.currentTime, Math.max(0, T));
    startedAt = ctx.currentTime; startedOff = Math.max(0, T); rate = speed; starts++;
  };

  return {
    get on() { return on; },
    get loaded() { return Object.keys(data); },
    // must be called from a click: browsers keep sound off until the user asks for it
    async enable() {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.9;
        tap = ctx.createAnalyser(); tap.fftSize = 1024;
        master.connect(tap); master.connect(ctx.destination);
      }
      await ctx.resume();
      on = true;
    },
    disable() { on = false; stop(); },
    hush: stop,
    // which spell's track to play from now on
    use(k) { if (k !== id) { stop(); id = k; } },
    // every frame: where the spell's clock is, whether it runs, how fast
    sync(T, playing, speed) {
      if (!on) return;
      if (!playing) { stop(); return; }
      const buffer = bufferOf(id);
      if (!buffer) return;
      const at = startedOff + (ctx.currentTime - startedAt) * rate;
      if (!src || speed !== rate || Math.abs(at - T) > 0.09) start(buffer, T, speed);
    },
    // for checks: is it running, where is it, how loud is what goes out right now
    probe() {
      if (!ctx) return { on, state: 'none', loaded: Object.keys(data) };
      const x = new Float32Array(tap.fftSize);
      tap.getFloatTimeDomainData(x);
      let s = 0;
      for (const v of x) s += v * v;
      return { on, id, state: ctx.state, playing: !!src, at: +(startedOff + (ctx.currentTime - startedAt) * rate).toFixed(3), starts, level: Math.sqrt(s / x.length), loaded: Object.keys(data) };
    },
  };
}
