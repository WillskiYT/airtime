// What stays on screen while walking around. It shows little by default and speaks up only when something changed.
import {h, render, clockText, clamp} from './dom.js';
import {fmt, keycap, meter, ic} from './kit.js';

export function createHud(env) {
  const {layer, state, sim, bus, tutorial} = env, {opens, closes} = sim.clockInfo();
  const make = (cls) => { const n = document.createElement('div'); n.className = cls; return n; };
  const hud = make('hh-hud'), quiet = make('hh-hud'), aim = make('hh-hud'), toasts = make('hh-toasts');
  toasts.setAttribute('role', 'status'); toasts.setAttribute('aria-live', 'polite');
  layer.append(hud, quiet, aim, toasts);
  const list = [];
  let delta = null, rankUp = null, prompt = null, promptSig = '', held = null, heldSig = '', cross = true, toastId = 0, lockHint = 0, dragged = false;

  // Toasts ---------------------------------------------------------------------------------------------------------
  const ICONS = {good: 'check', warn: 'warn', bad: 'warn', gold: 'star', info: 'info'};
  function toast(text, tone = 'info', name) {
    if (!text) return;
    const same = list.find((t) => t.text === text);
    if (same) { same.n++; same.left = 3.2; } else list.push({id: ++toastId, text: String(text), tone: ICONS[tone] ? tone : 'info', icon: name, n: 1, left: 3 + Math.min(4, String(text).length / 28)});
    if (list.length > 4) list.shift();
    drawToasts();
  }
  const drawToasts = () => render(toasts, list.map((t) => h('div.hh-toast', {key: t.id, class: t.tone}, ic(t.icon || ICONS[t.tone]), h('span', null, t.text), t.n > 1 && h('b', null, `x${t.n}`))));

  bus.on('money', ({delta: d}) => {
    if (!d) return;
    delta = delta && delta.left > 0.4 && Math.sign(delta.v) === Math.sign(d) ? {...delta, v: delta.v + d, left: 1.5} : {id: ++toastId, v: d, left: 1.5};
  });
  bus.on('level', ({level, unlocks}) => { rankUp = {level, unlocks: unlocks || [], left: 5}; });
  const nameOf = (u) => (typeof u === 'string' ? u : u?.name || u?.title || '');

  // Pieces ---------------------------------------------------------------------------------------------------------
  const WORD = {prep: 'Closed', open: 'Open', closing: 'Closing up', report: 'Day done'};
  function shipLine() {
    const s = env.forecast()[0];
    return !s ? '' : s.shipId === 'none' ? 'No arrivals today' : s.docked ? `In port: ${s.name}` : `${s.name} at ${clockText(s.dockAt)}`;
  }
  function goalPlate() {
    if (tutorial.active()) return null;
    const g = env.topGoal();
    return g && h('div.hh-goal.plate', null, h('div.row', null, h('span.grow', null, g.title), h('b', {style: {'white-space': 'nowrap'}}, g.done ? 'Done' : `${g.showProgress} of ${g.showTarget}`)),
      meter(g.target ? g.progress / g.target : 0, 'var(--amber)'), (g.done || g.hint) && h('span.sm', {style: {color: 'var(--mute)'}}, g.done ? 'Claim it at the notice board' : g.hint));
  }

  function draw() {
    const xp = env.xp(), open = state.phase === 'open' ? 'open' : state.phase === 'closing' ? 'closing' : '', ship = shipLine();
    render(quiet,
      h('div.hh-till.plate', null, h('span.cash', null, fmt(state.money)), h('span', null, `Day ${state.day}`), h('span.hh-rank', null, `Rank ${state.level}`, meter(xp.t, 'var(--amber)'))),
      delta && h('div.hh-delta', {key: `d${delta.id}`, class: delta.v > 0 ? 'up' : 'down'}, `${delta.v > 0 ? '+' : ''}${fmt(delta.v)}`),
      h('div.hh-dial.plate', null, h('span.time', null, h('span.state', {class: open}, WORD[state.phase] || 'Closed'), h('b', null, clockText(state.minute))), ship && h('span.ship.cut', {style: {display: 'block'}}, ship),
        meter((state.minute - opens) / (closes - opens), '#8b9092')),
      h('div.hh-side', null, tutorial.coach(), goalPlate()),
      env.counter?.hint(),
      env.canFinish() && !env.panelOpen() && !env.counter?.active && h('div.hh-callout.plate', null, 'The shop is empty', keycap('Enter'), 'Finish the day'),
      state.phase === 'report' && !env.panelOpen() && !env.counter?.active && h('div.hh-callout.plate', null, `Day ${state.day} is done`, !env.sim.remote && keycap('Enter'), env.sim.remote ? 'Waiting for the host' : `Start day ${state.day + 1}`),
      rankUp && h('div.hh-rankup', {key: `r${rankUp.level}`, role: 'status'}, h('h2', null, `Rank ${rankUp.level}`),
        rankUp.unlocks.length > 0 && h('p', null, `New: ${rankUp.unlocks.slice(0, 4).map(nameOf).filter(Boolean).join(', ')}${rankUp.unlocks.length > 4 ? ` and ${rankUp.unlocks.length - 4} more` : ''}`)));
  }
  function drawAim() {
    const p = prompt, off = 113 * (1 - clamp(p?.charge || 0, 0, 1));
    render(aim,
      cross && h('div.hh-cross', {html: `<svg viewBox="0 0 48 48" width="100%" height="100%"><circle class="dot" cx="24" cy="24" r="${p ? 4.500 : 3}"/><circle class="ring" cx="24" cy="24" r="18" stroke-dasharray="113" stroke-dashoffset="113"/></svg>`}),
      cross && p && h('div.hh-prompt.plate', null, h('div.t', null, p.title), p.detail && h('div.d', null, p.detail), p.price && h('div.p', null, p.price),
        p.keys?.length > 0 && h('div.hh-keys', null, p.keys.map((k) => h('span', {key: k.key + k.label}, keycap(k.key), k.label)))),
      held && h('div.hh-held.plate', null, h('span', null, h('b', null, held.title), held.detail && h('span.sm', {style: {color: 'var(--mute)', display: 'block'}}, held.detail)),
        held.keys?.length > 0 && h('div.hh-keys', null, held.keys.map((k) => h('span', {key: k.key + k.label}, keycap(k.key), k.label)))),
      cross && !p && !env.isOpen('scanner') && lockHint > 1.2 && !env.panelOpen() && !env.counter?.active && h('div.hh-hint.plate', null, env.noLock() ? 'Drag to look around' : 'Click to look around'));
    const ring = aim.querySelector('.ring');
    if (ring) ring.setAttribute('stroke-dashoffset', off.toFixed(1));
  }
  const sig = (o) => (o ? `${o.title}|${o.detail}|${o.price}|${(o.keys || []).map((k) => k.key + k.label).join()}` : '');
  window.addEventListener('mousemove', (e) => { if (e.buttons && !env.panelOpen()) dragged = true; });

  let t = 0, hintShown = false;
  return {
    toast, draw, idle: () => !cross,
    prompt(p) {
      const s = sig(p);
      if (s !== promptSig) { promptSig = s; prompt = p; drawAim(); return; }
      if ((p?.charge || 0) !== (prompt?.charge || 0)) {
        prompt = p;
        aim.querySelector('.ring')?.setAttribute('stroke-dashoffset', (113 * (1 - clamp(p?.charge || 0, 0, 1))).toFixed(1));
      }
    },
    held(o) { const s = sig(o); if (s !== heldSig) { heldSig = s; held = o; drawAim(); } },
    crosshair(on) { cross = on; quiet.classList.toggle('off', !on); drawAim(); },
    cover(on, any) { quiet.classList.toggle('off', on || !cross); aim.classList.toggle('off', any); toasts.classList.toggle('over', on); },
    update(dt) {
      if (list.length) { for (const x of list) x.left -= dt; const n = list.length; while (list[0]?.left <= 0) list.shift(); const live = list.filter((x) => x.left > 0); if (live.length !== n) { list.splice(0, list.length, ...live); drawToasts(); } }
      if (delta && (delta.left -= dt) <= 0) delta = null;
      if (rankUp && !env.panelOpen() && (rankUp.left -= dt) <= 0) rankUp = null;
      const looking = document.pointerLockElement || env.panelOpen() || (env.noLock() && dragged);
      lockHint = looking ? 0 : lockHint + dt;
      if ((lockHint > 1.2) !== hintShown) { hintShown = lockHint > 1.2; drawAim(); }
      if ((t += dt) > 0.1) { t = 0; draw(); }
    },
  };
}
