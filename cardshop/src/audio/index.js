// Sound for the whole game. Nothing is loaded: effects and music are synthesised, and everything here stays silent
// without complaint when the browser has no audio or has not been clicked yet.
import {createVoices} from './voices.js';
import {EFFECTS} from './effects.js';
import {createMusic, MOODS} from './music.js';

const curve = (v) => { const x = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)); return x * x; };   // sliders follow the ear
export const levelsOf = (s) => ({master: curve(s.master ?? 0.8), sfx: curve(s.sfx ?? 0.8) * 1.5, music: curve(s.music ?? 0.5) * 1.5});
// Shortest time between two of the same sound, in seconds.
const GAP = {tap: 0.05, detent: 0.03, step: 0.12, stock: 0.035, unstock: 0.035, door: 1.5, coin: 0.05, coins: 0.12, deny: 0.15, page: 0.07, tear: 0.2, hit: 0.06, arrive: 1, mail: 0.5, sweep: 0.25};
const MAX_VOICES = 90, QUIET = new Set(['tap', 'step', 'tick', 'detent', 'door']);

// The part that turns names into sound. Works on a live or an offline context.
export function createPlayer(voices, now = () => voices.ctx.currentTime) {
  const last = {}, streaks = {};
  const helpers = {
    near: (amount) => 1 + (Math.random() * 2 - 1) * amount,
    streak(name, within) { const t = now(), s = streaks[name]; const n = s && t - s.t < within ? s.n + 1 : 0; streaks[name] = {n, t}; return n; },
  };
  return function play(name, o = {}) {
    const fx = Object.hasOwn(EFFECTS, name) && EFFECTS[name], t = now();
    if (!fx || t - (last[name] ?? -9) < (GAP[name] ?? 0.04) || voices.live > (QUIET.has(name) ? MAX_VOICES * 0.6 : MAX_VOICES)) return false;
    last[name] = t;
    fx(voices, t + 0.004, o || {}, helpers);
    return true;
  };
}

export function createAudio({bus, settings = {}} = {}) {
  let ctx = null, voices = null, playNow = null, band = null, dead = false, forced = null, auto = 'prep', before = 'prep', inside = 0, silent = false;

  function boot() {
    if (ctx || dead) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) { dead = true; return; }
    try {
      ctx = new AC({latencyHint: 'interactive'});
      voices = createVoices(ctx, levelsOf(settings));
      playNow = createPlayer(voices);
      band = createMusic(voices);
      band.set(forced || auto);
      voices.ambience();
    } catch (err) { dead = true; ctx = null; console.warn('Sound is off:', err.message); }
  }
  const resume = () => { try { ctx?.resume?.()?.catch?.(() => {}); } catch { /* stays quiet until the next click */ } };
  const api = {
    unlock() { boot(); if (ctx && ctx.state !== 'running') resume(); },
    play(name, o) { if (!ctx || ctx.state !== 'running') return; try { playNow(name, o); } catch (err) { console.warn(`Sound "${name}" failed:`, err.message); } },
    setVolumes() {
      if (!ctx) return;
      const l = levelsOf(settings);
      for (const k of ['master', 'sfx', 'music']) voices[k].gain.setTargetAtTime(l[k], ctx.currentTime, 0.03);
    },
    // music('duel') holds one mood; music(null) hands it back to the shop.
    music(mood) { forced = MOODS[mood] ? mood : null; band?.set(forced || auto); },
    get mood() { return forced || auto; },
    update() { if (ctx?.state === 'running' && !silent && settings.music > 0 && settings.master > 0) { try { band.update(ctx.currentTime); } catch (err) { console.warn('Music stopped:', err.message); silent = true; } } },
  };
  const mood = (m) => { auto = m; band?.set(forced || auto); };

  if (typeof window !== 'undefined') {
    const wake = () => { api.unlock(); if (dead || ctx?.state === 'running') for (const e of ['pointerdown', 'keydown']) window.removeEventListener(e, wake, true); };
    for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, wake, true);
    document.addEventListener('visibilitychange', () => { try { if (document.hidden) ctx?.suspend?.()?.catch?.(() => {}); else resume(); } catch { /* nothing to pause */ } });
  }

  const on = (event, fn) => bus?.on(event, fn), say = (event, name, o) => on(event, (e) => api.play(name, o ? o(e || {}) : undefined));
  say('counter:scan', 'scan'); say('counter:pay', 'ask'); say('counter:wrong', 'wrong'); say('counter:done', 'sale', (e) => ({tip: e.tip}));
  say('order:placed', 'order'); say('order:arrived', 'arrive'); say('license', 'stamp'); say('module', 'place'); say('style', 'stamp');
  say('rip:start', 'crinkle'); say('rip:tear', 'tear'); say('rip:flip', 'flip', (e) => ({excitement: e.excitement})); say('rip:done', 'settle');
  say('level', 'rank'); say('goal', 'goal'); say('ship:dock', 'dock'); say('contract:new', 'mail'); say('contract:done', 'deal'); say('contract:late', 'late');
  say('grade:sent', 'stamp'); say('grade:back', 'graded'); say('offer:new', 'offer'); say('crew:hire', 'hire'); say('crew:level', 'step_done'); say('dust:remove', 'sweep');
  on('money', (e) => { if (e?.delta > 0 && !['sale', 'tip'].includes(e.reason)) api.play('coins'); });
  on('customer:enter', () => { api.play('door'); inside++; if (inside >= 9 && auto === 'open') mood('busy'); });
  on('customer:leave', () => { inside = Math.max(0, inside - 1); if (inside < 6 && auto === 'busy') mood('open'); });
  on('day:open', () => { api.play('opened'); mood('open'); });
  on('day:closing', () => { api.play('closing'); mood('evening'); });
  on('day:end', () => { api.play('dayend'); inside = 0; mood('report'); });
  on('day:start', () => mood('prep'));
  on('duel:start', () => { api.play('duel'); before = auto; mood('duel'); });
  on('duel:play', () => api.play('card')); on('duel:hit', (e) => api.play('hit', {amount: e?.amount}));
  on('duel:end', (e) => { api.play(e?.won ? 'won' : 'lost'); mood(before); });
  return api;
}
