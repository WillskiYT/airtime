// The interface: HUD, panel stack, keyboard rules, and one opener per panel. Everything here is DOM over the shop canvas.
import css from './style.css';
import webCss from './web.css';
import {render, h} from './dom.js';
import {createKit, fmt, fmtShort, ic} from './kit.js';
import {createHud} from './hud.js';
import {createTutorial} from './tutorial.js';
import {createStations} from './stations.js';
import {createPhone} from './phone.js';
import {createWeb} from './web/index.js';
import {fitPanel} from './fit.js';
import {createCounter} from './counter.js';
import {createBinder} from './binder.js';
import {createPrice} from './price.js';
import {createOffer} from './offer.js';
import {createBench, createBot} from './bench.js';
import {createReport} from './report.js';
import {createMenu, applyLook} from './menu.js';
import {createFriends} from './friends.js';
import {title} from './title.js';

export function injectStyle() {
  if (document.getElementById('hh-css')) return;
  const s = document.createElement('style');
  s.id = 'hh-css'; s.textContent = css + webCss;
  document.head.append(s);
}
const FOCUS = 'button:not(:disabled),input:not(:disabled),select,textarea,[tabindex="0"]';
const typing = (t) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLSelectElement;

export function createUI(ctx) {
  const {root, state, sim, bus, audio, settings, actions} = ctx;
  injectStyle();
  const layer = document.createElement('div');
  layer.className = 'hh';
  root.append(layer);
  applyLook(settings, layer);

  const stack = [];
  let dirty = true, wait = 0, noLock = false;
  const env = {...ctx, layer, ...createKit(ctx), fmt, fmtShort};

  // Panels ---------------------------------------------------------------------------------------------------------
  //   view() -> vnodes   label   close()   pause: stops the shop clock
  //   key(e) -> true when the panel used the key   solid: clicking outside does not close it   rate: redraws per second
  //   on: name of the object in the shop the page is laid onto   min: its smallest size in rem, grow: scale it up instead of giving it more room   prop: the object is held, so raise it
  //   tab: the panel uses the Tab key itself
  //   walk: held in one hand, the player keeps walking   near: a note beside a person, moved by place()   wheel(e)
  env.open = (name, o) => {
    for (const x of [...stack]) if (x.walk && x.name !== name) shut(x, true);
    // A locked pointer cannot click anything, so it is let go.
    try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* it was not locked */ }
    const old = stack.findIndex((p) => p.name === name);
    if (old >= 0) shut(stack[old], true);
    const wrap = document.createElement('div');
    wrap.className = `hh-wrap${o.walk ? ' walk' : ''}${o.near ? ' near' : ''}${o.on ? ` on-${o.on}` : ''}`;
    const p = {name, wrap, ...o, from: document.activeElement, t: 0,
      // Taking a focused field away fires its blur, which may ask for a redraw in the middle of this one.
      draw() { if (p.busy) { p.again = true; return; } p.busy = true; p.again = false; try { render(wrap, o.view()); } finally { p.busy = false; } if (p.again) { p.busy = true; try { render(wrap, o.view()); } finally { p.busy = false; } } }};
    if (!o.walk) wrap.addEventListener('pointerdown', (e) => { if (e.target === wrap && !o.solid) shut(p); });
    wrap.addEventListener('contextmenu', (e) => e.preventDefault());
    layer.insertBefore(wrap, layer.querySelector('.hh-toasts'));
    stack.push(p);
    p.draw();
    if (o.prop) env.world.prop?.(o.on);
    if (o.on) fitPanel(p, env.world, 0);
    if (o.wheel) wrap.addEventListener('wheel', (e) => { o.wheel(e); e.stopPropagation(); }, {passive: true});
    const box = wrap.firstElementChild;
    if (box && !box.hasAttribute('role')) { box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', o.label || name); if (!o.walk) box.setAttribute('aria-modal', 'true'); }
    if (!o.walk) (wrap.querySelector('[data-focus]') || box)?.focus?.({preventScroll: true});
    if (box && document.activeElement !== wrap.querySelector('[data-focus]')) { box.tabIndex = -1; if (!o.walk) box.focus({preventScroll: true}); }
    hud.cover(stack.some((x) => !x.walk && !x.near), env.panelOpen());
    if (o.sound !== false) audio.play(o.sound || 'open');
    return p;
  };
  // making room: another panel follows at once, so the pointer is not taken back in between
  function shut(p, room = false) {
    const i = stack.indexOf(p);
    if (i < 0) return;
    stack.splice(i, 1);
    p.wrap.remove();
    if (p.prop) env.world.prop?.(stack.findLast((x) => x.prop)?.on || null);
    p.close?.();
    hud.cover(stack.some((x) => !x.walk && !x.near), env.panelOpen());
    if (p.sound !== false) audio.play('close');
    if (stack.length) { stack.at(-1).draw(); if (p.from?.isConnected) p.from.focus?.({preventScroll: true}); }
    else { document.getElementById('stage')?.focus?.({preventScroll: true}); if (!room) actions.resume?.(); }
  }
  env.shut = (name) => { const p = stack.find((x) => x.name === name); if (p) shut(p); };
  env.isOpen = (name) => stack.some((x) => x.name === name);
  env.panelOpen = () => stack.some((x) => !x.walk);
  env.redraw = () => { for (const p of stack) p.draw(); };
  env.head = (title, name, badge, extra) => h('header', null, h('span.badge', null, ic(badge, 1.35)), h('h2.grow', null, title), extra,
    h('button.x', {type: 'button', 'aria-label': `Close ${title}`, onclick: () => env.shut(name)}, ic('cross', 0.95), 'Esc'));
  env.panel = (w, head, ...body) => h('section.hh-panel', {style: {'--w': w}}, head, h('div.hh-body', null, ...body));

  // Every command goes through here, so a refusal is always explained in the same way.
  env.run = (result, {sound, text, tone = 'good'} = {}) => {
    if (!result || result.ok === false) { hud.toast(result?.reason || 'That did not work', 'warn'); audio.play('deny'); }
    else { if (sound) audio.play(sound); if (text) hud.toast(text, tone); }
    dirty = true;
    env.redraw();
    return !!result && result.ok !== false;
  };

  // For commands whose answer is shown on the page. In a friend's shop the answer takes a moment, and pressing again meanwhile does nothing.
  let asking = false;
  env.ask = (command, then) => {
    if (asking) return;
    const r = command();
    if (typeof r?.then !== 'function') { then(r); return; }
    asking = true;
    r.then((x) => { asking = false; then(x); }, (err) => { asking = false; console.error('[ui]', err); });
  };

  // Facts the HUD and the pages read ------------------------------------------------------------------------------------
  const safe = (fn, fallback) => { try { return fn() ?? fallback; } catch (err) { console.error('[ui]', err); return fallback; } };
  env.xp = () => { const need = safe(() => sim.xpNeed(state.level), 0) || 1; return {have: state.xp, need, t: Math.max(0, Math.min(1, state.xp / need))}; };
  env.forecast = () => safe(() => sim.forecast(), []);
  env.goals = () => safe(() => sim.goals(), []);
  env.goalText = (g, v) => Math.floor(v).toLocaleString('en-US');
  env.topGoal = () => {
    const open = env.goals().filter((g) => !g.claimed);
    const g = open.find((x) => x.done) || open.find((x) => x.tutorial) || open.sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
    return g && {...g, showProgress: env.goalText(g, Math.min(g.progress, g.target)), showTarget: env.goalText(g, g.target)};
  };
  env.customers = () => sim.runtime?.customers || [];
  env.canFinish = () => !sim.remote && state.phase === 'closing' && env.customers().every((p) => p.leaving || !p.entered);
  env.portrait = (c) => h('span.portrait', {'aria-hidden': 'true'}, typeof env.world.portrait === 'function'
    ? h('canvas', {width: 1, height: 1, draw: [`face:${c.id}`, (el) => { try { const src = env.world.portrait(c.id, 160); if (src) { el.width = src.width; el.height = src.height; el.getContext('2d').drawImage(src, 0, 0); } } catch (err) { console.error('[ui] portrait failed', err); } }]})
    : c.name.split(' ').map((w) => w[0]).slice(0, 2).join(''));
  env.finishDay = () => { const r = sim.finishDay(); if (env.run(r) && !env.isOpen('report')) ui.openReport(r.report); };
  env.nextDay = () => env.run(sim.startNextDay());
  env.noLock = () => noLock;

  const tutorial = env.tutorial = createTutorial(env);
  const hud = env.hud = createHud(env);
  env.toast = hud.toast;

  const counter = env.counter = createCounter(env), binder = createBinder(env), offer = createOffer(env);
  env.price = createPrice(env);
  const stations = env.stations = createStations(env), web = env.web = createWeb(env), phone = createPhone(env);
  const bench = createBench(env), bot = createBot(env), report = createReport(env), friends = env.friends = createFriends(env), menu = createMenu(env);

  // Things worth saying out loud -------------------------------------------------------------------------------------
  bus.on('*', () => { dirty = true; });
  bus.on('toast', ({text, tone}) => hud.toast(text, tone));
  bus.on('goal', ({id}) => { const g = env.goals().find((x) => x.id === id); if (g) hud.toast(`Goal done: ${g.title}${g.tutorial && g.reward.money ? `, paid ${fmtShort(g.reward.money)}` : ''}`, 'gold'); });
  bus.on('save', () => hud.toast('Game saved', 'good', 'save'));
  bus.on('day:start', () => { if (sim.remote) env.shut('report'); });
  bus.on('day:end', ({report: r}) => { if (!env.isOpen('report')) ui.openReport(r); });

  // Keys -------------------------------------------------------------------------------------------------------------
  function trap(e, p) {
    const all = [...p.wrap.querySelectorAll(FOCUS)].filter((n) => n.offsetParent !== null && n.tabIndex >= 0 && !n.closest('[inert]'));
    if (!all.length) { e.preventDefault(); return; }
    const at = all.indexOf(document.activeElement), last = all.length - 1;
    if (at < 0) { e.preventDefault(); all[e.shiftKey ? last : 0].focus(); }
    else if (e.shiftKey && at === 0) { e.preventDefault(); all[last].focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); all[0].focus(); }
  }
  // Runs before the player controller, and keeps panel keys away from it.
  function onKey(e) {
    if (root.querySelector(':scope > .duel')) return;
    const top = stack.at(-1);
    if (!top) {
      if (e.code === 'Enter' && !hud.idle() && !e.repeat && !counter.active && !typing(e.target) && (env.canFinish() || (state.phase === 'report' && !sim.remote))) { e.preventDefault(); e.stopPropagation(); if (state.phase === 'report') env.nextDay(); else env.finishDay(); }
      return;
    }
    if (e.code === 'Enter' && e.repeat && !typing(e.target)) { e.preventDefault(); e.stopPropagation(); return; }   // holding Enter presses a button once
    if (top.walk) { if (top.key?.(e)) { e.preventDefault(); e.stopPropagation(); } return; }   // the rest still moves the player
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat && !top.key?.(e)) shut(top); }
    else if (e.code === 'Tab' && !top.tab) trap(e, top);
    else if (top.key?.(e)) e.preventDefault();
    e.stopPropagation();
  }
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerlockerror', () => { noLock = true; });
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) noLock = false; });
  // Over a note beside a person the wheel haggles, wherever the pointer is.
  window.addEventListener('wheel', onWheel, {passive: true, capture: true});
  function onWheel(e) { const top = stack.at(-1); if (top?.wheel && !top.wrap.contains(e.target)) { top.wheel(e); e.stopPropagation(); } }
  // One quiet click for every control, unless the control makes its own sound.
  layer.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b && !b.disabled && b.dataset.snd !== 'none') audio.play('tap'); }, true);

  const inHand = (tab) => phone.has(tab) && (env.isOpen('phone') || !stack.length);
  const ui = {
    update(dt) {
      env.paint();
      tutorial.update(dt);
      hud.update(dt);
      friends.update(dt);
      wait += dt;
      for (const p of stack) { p.t += dt; if (p.on) fitPanel(p, env.world, dt); p.place?.(p); }
      if (!stack.length) { dirty = false; return; }
      const due = dirty && wait > 0.08;
      for (const p of [...stack]) if (due || (p.rate && p.t > 1 / p.rate)) { p.t = 0; p.draw(); }
      if (due) { dirty = false; wait = 0; }
    },
    phoneHome: () => { if (!stack.length) phone.open(); },
    blocking: () => env.panelOpen(), phoneUp: () => env.isOpen('phone'),
    // A held page is still on its way up for a moment, and the shop has to keep moving for that.
    paused: () => stack.some((p) => p.pause && !(p.on && !p.fit?.on && p.fit?.t < 0.7)),
    prompt: (p) => hud.prompt(p), held: (o) => hud.held(o), toast: (text, tone) => hud.toast(text, tone), crosshair: (on) => hud.crosshair(on),
    openStation: (id) => stations.open(id),
    // Without a page this raises or lowers the phone. A page opens on the phone when it is up or the hands are free;
    // over another panel, or when the phone has no app for it, it is shown flat. Websites always fill the screen.
    openTablet: (tab) => (!tab ? phone.toggle() : web.has(tab) ? web.open(tab) : inHand(tab) ? phone.open(tab) : stations.page(tab)), openBinder: (o = {}) => binder.open(o),
    openPrice: (target) => { ui.openTablet('prices'); env.price.set(target); env.redraw(); env.layer.querySelector('.pricebox')?.focus(); },
    openCounter: (uid) => counter.open(uid), openOffer: (id) => offer.open(id), openBench: (uid) => bench.open(uid), openBot: (uid) => bot.open(uid),
    openReport: (r) => report.open(r), openMenu: (view) => menu.open(view), refresh: () => env.redraw(), ended: (reason) => friends.ended(reason),
    close() { counter.close(); web.leave(); while (stack.length) shut(stack.at(-1)); },
    dispose() { window.removeEventListener('keydown', onKey, true); window.removeEventListener('wheel', onWheel, true); layer.remove(); },
  };
  env.ui = ui;
  if (state.phase === 'report' && state.history.length) ui.openReport(state.history.at(-1));
  return ui;
}
createUI.title = title;
