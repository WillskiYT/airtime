// The instrument box: a few oscillator and noise shapes that every effect and the music are built from.
export const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// ctx may be live or offline, so the same sounds can be rendered and measured in a test.
export function createVoices(ctx, levels) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  // Everything ends in one limiter and a soft clip, so no pile-up of sounds can leave the safe range.
  const clip = ctx.createWaveShaper(), curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) curve[i] = 0.86 * Math.tanh((i / 1024 - 1) * 1.25) / Math.tanh(1.25);
  clip.curve = curve; clip.connect(ctx.destination);
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12; limit.knee.value = 8; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.16;
  limit.connect(clip);
  const master = gain(levels.master, limit), sfx = gain(levels.sfx, master), music = gain(levels.music, master);

  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // A small metal room, shared by both busses.
  const len = Math.floor(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let low = 0; for (let i = 0; i < len; i++) { low += ((Math.random() * 2 - 1) - low) * (0.5 - 0.35 * i / len); d[i] = low * (1 - i / len) ** 3.2; } }
  const room = (to, level) => { const v = ctx.createConvolver(); v.buffer = ir; v.connect(gain(level, to)); return v; };
  const rooms = {sfx: room(sfx, 0.55), music: room(music, 0.7)};
  let live = 0;

  function chain(o, t, end) {
    const out = gain(0), bus = o.bus === 'music' ? 'music' : 'sfx';
    let node = out;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); out.connect(p); node = p; }
    node.connect(bus === 'music' ? music : sfx);
    if (o.room) node.connect(gain(o.room, rooms[bus]));
    const g = out.gain, a = o.a ?? 0.004, peak = o.g ?? 0.2;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + a);
    if (o.hold) g.setValueAtTime(peak, t + a + o.hold);
    g.exponentialRampToValueAtTime(0.0001, end);
    return out;
  }
  function track(src, t, end) { live++; src.onended = () => { live--; src.disconnect(); }; src.start(t); src.stop(end + 0.02); }
  const slide = (param, from, to, t, end) => { param.setValueAtTime(from, t); if (to && to !== from) param.exponentialRampToValueAtTime(Math.max(1, to), end); };

  // {f, to, type, d, a, hold, g, pan, room, cut, bus, bend}: bend = seconds the slide takes
  function tone(t, o) {
    const end = t + (o.a ?? 0.004) + (o.hold || 0) + (o.d ?? 0.2), osc = ctx.createOscillator(), out = chain(o, t, end);
    osc.type = o.type || 'sine';
    slide(osc.frequency, o.f, o.to, t, o.bend ? t + o.bend : end);
    if (o.cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; osc.connect(f); f.connect(out); } else osc.connect(out);
    track(osc, t, end);
  }
  // {f, to, q, kind, d, a, hold, g, pan, room, rate}
  function hiss(t, o) {
    const end = t + (o.a ?? 0.002) + (o.hold || 0) + (o.d ?? 0.1), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), out = chain(o, t, end);
    src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = o.rate || 1;
    f.type = o.kind || 'bandpass'; f.Q.value = o.q ?? 1;
    slide(f.frequency, o.f, o.to, t, end);
    src.connect(f); f.connect(out);
    live++; src.onended = () => { live--; src.disconnect(); };
    src.start(t, Math.random() * 1.5); src.stop(end + 0.02);
  }
  // Two-operator FM. ratio and depth decide whether it reads as glass, wood or a soft electric piano.
  function fm(t, o) {
    const end = t + (o.a ?? 0.004) + (o.hold || 0) + (o.d ?? 0.6), car = ctx.createOscillator(), mod = ctx.createOscillator(), dep = ctx.createGain(), out = chain(o, t, end);
    car.frequency.value = o.f; mod.frequency.value = o.f * (o.ratio || 2);
    dep.gain.setValueAtTime(o.f * (o.depth ?? 1), t); dep.gain.exponentialRampToValueAtTime(Math.max(0.01, o.f * 0.01), t + (o.ring || 0.25));
    mod.connect(dep); dep.connect(car.frequency);
    if (o.cut) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.cut; car.connect(f); f.connect(out); } else car.connect(out);
    track(car, t, end); track(mod, t, end);
  }
  // Quiet air handling and a slow hum, so silence never sounds broken.
  function ambience() {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gain(0, sfx), lfo = ctx.createOscillator(), sway = gain(0.006);
    src.buffer = noiseBuf; src.loop = true; src.playbackRate.value = 0.35;
    f.type = 'lowpass'; f.frequency.value = 210; f.Q.value = 0.4;
    lfo.frequency.value = 0.07; lfo.connect(sway); sway.connect(g.gain);
    g.gain.setTargetAtTime(0.03, ctx.currentTime, 2);
    src.connect(f); f.connect(g); src.start(); lfo.start();
  }
  return {ctx, tone, hiss, fm, ambience, master, sfx, music, get live() { return live; }};
}
