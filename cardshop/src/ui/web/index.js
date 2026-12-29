// The phone's browser. The bigger apps are websites that fill the screen: the wholesaler, the furniture store, the builders
// and the price guide. This file is the browser around them: the strip on top, the address bar, dialogs and the keys.
import {h, clockText} from '../dom.js';
import {fmt, ic, meter} from '../kit.js';
import {supplySite} from './supply.js';
import {furnitureSite} from './furniture.js';
import {worksSite} from './works.js';
import {guideSite} from './guide.js';

const isText = (n) => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && n.type !== 'range');
const ALIAS = {licences: ['orders', 'licences']};                         // pages other parts of the game ask for by an older name
const ARROW = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};

// A site: {name, url, cls, view(), enter?(part), search?: text placeholder, badge?()}. It can show one dialog at a time.
export function createWeb(env) {
  const {state, layer, sim} = env;
  let page = 'orders', trail = [], at = -1, dialog = null, q = '', back = true;
  const web = {
    get q() { return q; }, dialog: (fn) => { dialog = fn; env.redraw(); if (fn) { const d = layer.querySelector('.w-dim > *'); if (d) { d.tabIndex = -1; d.focus({preventScroll: true}); } } },
    go: (id) => go(id), top: () => { const p = layer.querySelector('.w-page'); if (p) p.scrollTop = 0; },
    // Put everything away, for steps that go on in the shop.
    leave() { back = false; env.ui.close(); },
  };
  const sites = {orders: supplySite(env, web), furniture: furnitureSite(env, web), shop: worksSite(env, web), market: guideSite(env, web)};
  const search = (v) => { q = v; env.redraw(); web.top(); };
  function show(id, part) { page = id; dialog = null; q = ''; env.price.set(null); sites[id].enter?.(part); }
  function go(id, push = true) {
    if (push) { trail = [...trail.slice(0, at + 1), id].slice(-20); at = trail.length - 1; }
    show(id); env.redraw(); web.top();
  }
  const step = (d) => { if (trail[at + d]) { at += d; go(trail[at], false); } };

  function view() {
    const s = sites[page], xp = env.xp();
    return h('section.hh-web', {class: `site-${s.cls}`, 'aria-label': s.name},
      h('div.w-top', {key: 'top'}, h('b', null, `Day ${state.day}`), h('b', null, clockText(state.minute)), h('span.grow'), h('span.lvl', null, `Shop level ${state.level}`, meter(xp.t, '#4fc3ff')), h('b.money', null, fmt(state.money))),
      h('div.w-bar', {key: 'bar'},
        h('button.w-nav', {type: 'button', 'aria-label': 'Back', disabled: at < 1, onclick: () => step(-1)}, ic('left', 1.5)), h('button.w-nav', {type: 'button', 'aria-label': 'Forward', disabled: at >= trail.length - 1, onclick: () => step(1)}, ic('right', 1.5)),
        h('div.w-url', null, ic('lock', 0.95), h('span', null, s.url), s.search ? h('input', {key: 'q', type: 'text', placeholder: s.search, 'aria-label': s.search, value: q, oninput: (e) => search(e.target.value)}) : h('span.grow'),
          q && h('button', {key: 'x', type: 'button', 'aria-label': 'Clear the search', onclick: () => search('')}, ic('cross', 1.05))),
        h('button.w-close', {type: 'button', onclick: () => env.shut('web')}, 'Close')),
      h('div.w-page', {key: `p-${page}`, inert: !!dialog}, s.view()),
      dialog && h('div.w-dim', {key: 'dim', onpointerdown: (e) => { if (e.target === e.currentTarget) web.dialog(null); }}, dialog()));
  }

  // Arrows walk between the controls by where they are on screen.
  function move(dx, dy) {
    const root = layer.querySelector(dialog ? '.w-dim' : '.hh-web'), all = [...root.querySelectorAll('button,select,input')].filter((n) => !n.disabled && n.getClientRects().length && !n.closest('[inert]')), act = document.activeElement;
    const page_ = root.querySelector('.w-page');
    if (!all.includes(act)) { const first = page_?.querySelector('button:not(:disabled)') || all[0]; first?.focus(); return; }
    const a = act.getBoundingClientRect(), cx = a.x + a.width / 2, cy = a.y + a.height / 2;
    let best = null, score = Infinity;
    for (const n of all) {
      if (n === act) continue;
      const r = n.getBoundingClientRect(), x = r.x + r.width / 2 - cx, y = r.y + r.height / 2 - cy, along = x * dx + y * dy, off = dx ? Math.max(0, Math.abs(y) - (r.height + a.height) / 2) : Math.max(0, Math.abs(x) - (r.width + a.width) / 2);
      if (along < 4 || (dx && off > 0)) continue;
      const v = along + off * 2.2 + Math.abs(dx ? y : x) * 0.15;
      if (v < score) { score = v; best = n; }
    }
    if (best) { best.focus({preventScroll: true}); best.scrollIntoView({block: 'nearest'}); } else if (dy && page_) page_.scrollTop += dy * 160;
  }
  function key(e) {
    const el = document.activeElement, arrow = ARROW[e.code], mine = layer.contains(el);
    if (e.code === 'Tab') { if (!e.repeat) { back = false; env.shut('web'); } return true; }
    if (/^(Enter|NumpadEnter|Escape)$/.test(e.code) && env.price.key(e)) return true;
    if (e.code === 'Escape') { if (mine && isText(el) && !el.matches('.pricebox')) el.blur(); else if (dialog) web.dialog(null); else env.shut('web'); return true; }
    if (arrow) {
      if (mine && arrow[0] && el.matches('select,input') || mine && arrow[1] && el.matches('select')) return false;
      move(...arrow); return true;
    }
    return false;
  }
  return {
    has: (id) => id in sites || id in ALIAS,
    badge: (id) => sites[id]?.badge?.() || 0,
    open(id) {
      const [to, part] = ALIAS[id] || [id];
      if (env.isOpen('web')) { go(to); if (part) { sites[to].enter?.(part); env.redraw(); } return; }
      trail = [to]; at = 0; show(to, part); back = true;
      // Closing the browser leads back to the phone it runs on.
      env.open('web', {label: sites[to].name, view, key, tab: true, solid: true, rate: 2, sound: 'key', close: () => { dialog = null; env.price.set(null); if (back) queueMicrotask(() => { if (!env.isOpen('web') && !env.panelOpen()) env.ui.phoneHome(); }); }});
    },
    leave: () => { back = false; },
    remote: () => !!sim.remote,
  };
}
