// The handheld: one small screen that goes everywhere. It opens on what is running low; the other pages are the same ones the
// console and the notice board show, laid out by the narrow rules in the stylesheet. The player keeps walking while it is up,
// so letters stay with the legs, and arrows, digits and Enter work the screen.
import {h, plural} from './dom.js';
import {btn, fmt, fmtShort, ic} from './kit.js';

const PAGES = [['low', 'Running low', 'bell'], ['orders', 'Orders', 'orders'], ['furniture', 'Furniture', 'furniture'], ['prices', 'Prices', 'prices'], ['licences', 'Licences', 'licences'], ['shop', 'Shop', 'shop'], ['crew', 'Crew', 'crew'], ['bills', 'Bills', 'bills'], ['market', 'Market', 'market']];
const isText = (n) => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && n.type !== 'range');

export function createHandheld(env) {
  const {state, sim, layer} = env, pages = env.stations.pages, want = new Map();
  let page = 'low', at = 0, sent = 0, cur = null, spot = null;

  // Running low ------------------------------------------------------------------------------------------------------
  const list = () => env.products && Object.values(env.products).filter((p) => !p.crafted && state.licenses.includes(p.id) && env.isLow(p.id));
  const amount = (p) => want.get(p.id) ?? Math.max(1, env.cartonsShort(p.id));
  const set = (p, n) => { want.set(p.id, Math.max(0, Math.min(40, n))); env.audio.play('tick'); env.redraw(); };
  const lines = () => list().map((p) => ({product: p.id, cartons: amount(p)})).filter((l) => l.cartons);
  function send() {
    const l = lines();
    if (!l.length) return;
    if (env.run(sim.order(l, {}), {sound: 'scan'})) { want.clear(); sent = l.reduce((n, x) => n + x.cartons, 0); env.redraw(); }
  }
  function lowView() {
    const low = list(), l = lines(), q = l.length ? sim.quote(l, {}) : null, short = q?.ok && q.total > state.money, eta = Math.min(...(state.orders || []).map((o) => o.eta));
    at = Math.max(0, Math.min(at, low.length - 1));
    return [
      h('div.scroll', {key: 'low'}, low.map((p, i) => { const s = env.stockOf(p.id), n = amount(p); return h('div.low', {key: p.id, class: i === at ? 'at' : '', onpointerdown: () => { at = i; env.redraw(); }}, h('span.n', null, h('b.cut', null, p.name), h('small', null, `${s.shelf} of ${s.room} on shelves`)), h('span.qty', null, h('button', {type: 'button', 'aria-label': `One carton less of ${p.name}`, 'data-snd': 'none', disabled: !n, onclick: () => set(p, n - 1)}, ic('minus', 0.9)), h('b', null, String(n)), h('button', {type: 'button', 'aria-label': `One carton more of ${p.name}`, 'data-snd': 'none', onclick: () => set(p, n + 1)}, ic('plus', 0.9)))); }),
        !low.length && h('div.none', null, ic('check', 1.8), h('b', null, sent ? `${plural(sent, 'carton')} ordered` : 'Shelves are covered'), h('span.sm', null, Number.isFinite(eta) ? eta > 60 ? `Delivery in ${Math.ceil(eta / 60)} min` : 'Delivery any moment' : 'Labelled shelves show up here below 60%.'))),
      low.length > 0 && h('footer', {key: 'lowfoot'}, btn(short ? 'Not enough money' : l.length ? `Reorder, ${fmtShort(q?.total || 0)}` : 'Nothing picked', send, {cls: 'go', snd: 'none', disabled: !l.length || !q?.ok || short}))];
  }
  function lowKey(e) {
    const low = list(), p = low[at], onButton = document.activeElement?.tagName === 'BUTTON' && layer.contains(document.activeElement);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { at = low.length ? (at + (e.code === 'ArrowDown' ? 1 : -1) + low.length) % low.length : 0; env.redraw(); layer.querySelector('.low.at')?.scrollIntoView?.({block: 'nearest'}); return true; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { if (p) set(p, amount(p) + (e.code === 'ArrowRight' ? 1 : -1)); return true; }
    if (e.code === 'Enter' && low.length) { if (!onButton && !e.repeat) send(); return !onButton; }
    return false;
  }

  // Screen -----------------------------------------------------------------------------------------------------------
  const K = (...k) => k.map((x) => h('span.key', {key: x}, x));
  function view() {
    const [, name] = PAGES.find((p) => p[0] === page);
    return h('section.hh-scanner', {role: 'dialog', 'aria-label': 'Handheld'},
      h('header', null, h('b.grow', null, name), h('span.cash', null, fmt(state.money)), h('button.x', {type: 'button', 'aria-label': 'Put the handheld away', onclick: () => env.shut('scanner')}, ...K('Tab'))),
      h('nav', {'aria-label': 'Handheld pages'}, PAGES.map(([id, label, icon], i) => { const n = id === 'low' ? list().length : pages[id].badge?.() || 0; return h('button', {key: id, type: 'button', 'aria-label': `${label}${n ? `, ${n} waiting` : ''}`, 'aria-current': id === page ? 'page' : null, title: label, 'data-snd': 'none', onclick: () => go(id)}, ic(icon, 1.15), h('small', {'aria-hidden': 'true'}, String(i + 1)), n > 0 && h('em')); })),
      page === 'low' ? lowView() : h('div.hh-page', {key: `p-${page}`}, h('div', null, pages[page].view())),
      h('div.keys', {key: 'keys', 'aria-hidden': 'true'}, page === 'low' ? [...K('Up', 'Down'), 'pick', ...K('Left', 'Right'), 'amount', ...K('Enter'), 'send'] : [...K('1'), 'to', ...K('9'), 'page', h('span.key', {key: 'a'}, 'Arrows'), 'move', ...K('Enter'), 'press']));
  }
  function go(id) {
    if (id === page) return;
    page = id; place(null); spot = null;
    if (layer.contains(document.activeElement)) document.activeElement.blur();
    pages[id]?.enter?.();
    env.audio.play('key', {n: 3}); env.redraw();
    for (const n of layer.querySelectorAll('.hh-scanner .hh-page *')) if (n.scrollTop) n.scrollTop = 0;
  }

  // Moving around with the arrows --------------------------------------------------------------------------------------
  // A text field only gets a frame at first: real focus would take the walking keys. Enter starts typing in it.
  const seen = (n) => n?.isConnected && n.getClientRects().length > 0;
  function place(n) {
    cur?.removeAttribute('data-cur'); cur = n;
    if (!n) return;
    if (isText(n)) { document.activeElement?.blur?.(); n.setAttribute('data-cur', ''); } else n.focus({preventScroll: true});
    n.scrollIntoView({block: 'nearest', inline: 'nearest'});
    spot = area(n);
  }
  // Where something is on the flat page. The screen is usually seen at an angle, which makes on-screen boxes of neighbours overlap.
  function area(n) {
    let x = 0, y = 0;
    for (let q = n; q && !q.classList.contains('hh-scanner'); q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; }
    for (let q = n.parentElement; q && !q.classList.contains('hh-scanner'); q = q.parentElement) { x -= q.scrollLeft; y -= q.scrollTop; }
    return {x, y, w: n.offsetWidth, h: n.offsetHeight, right: x + n.offsetWidth, bottom: y + n.offsetHeight};
  }
  const scroller = (n) => { for (let q = n.parentElement; q && !q.classList.contains('hh-scanner'); q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowY)) return q; return null; };
  const shown = (n) => { const s = scroller(n); if (!s) return true; const a = area(n), b = area(s); return a.bottom <= b.bottom + 4 && a.y >= b.y - 4; };
  function roll(el, dy) { if (!el || !dy) return false; const y = el.scrollTop; el.scrollTop += dy * el.clientHeight * 0.5; return Math.abs(el.scrollTop - y) > 1; }
  function move(dx, dy) {
    const all = [...layer.querySelectorAll('.hh-scanner .hh-page :is(button,select,input)')].filter((n) => !n.disabled && seen(n) && !n.matches('.step input')), act = document.activeElement;
    const from = all.includes(act) ? act : all.includes(cur) ? cur : null;
    if (!from) {
      const near = spot && all.map((n) => { const r = area(n); return [n, Math.hypot(r.x - spot.x, r.y - spot.y)]; }).sort((a, b) => a[1] - b[1])[0]?.[0];
      if (near || all[0]) place(near || all[0]); else roll(layer.querySelector('.hh-scanner .hh-page .pad'), dy);
      return;
    }
    const home = scroller(from), box = area(from), cx = box.x + box.w / 2, cy = box.y + box.h / 2, near = all.filter((n) => n !== from && scroller(n) === home).map((n) => [n, area(n)]);
    const best = (score) => near.map(([n, r]) => [n, ...(score(r, r.x + r.w / 2, r.y + r.h / 2) || [])]).filter((c) => c.length > 1).sort((a, b) => a[1] - b[1])[0];
    const beside = (d) => best((r, x, y) => Math.abs(y - cy) < Math.max(r.h, box.h) / 2 && (x - cx) * d > 2 && [(x - cx) * d]);
    if (dx) { const n = beside(dx); if (n) place(n[0]); return; }
    // Left and Right belong to a list or a slider, so Up and Down also reach whatever stands beside it.
    const side = from.matches('select,input[type=range]') && beside(dy);
    if (side) return place(side[0]);
    const ahead = best((r, x) => { const gap = dy > 0 ? r.y - box.bottom : box.y - r.bottom; return gap > -Math.min(r.h, box.h) / 3 && [gap + Math.max(0, r.x - box.right, box.x - r.right) * 0.3 + Math.abs(x - cx) * 0.02, gap]; });
    // A long stretch without controls is read by scrolling, not jumped over.
    if ((!ahead || ahead[2] > home?.clientHeight * 0.7) && roll(home, dy)) return;
    if (ahead) return place(ahead[0]);
    const i = all.indexOf(from), rest = dy > 0 ? all.slice(i + 1).find((n) => scroller(n) !== home) : all.slice(0, i).reverse().find((n) => scroller(n) !== home && shown(n));
    place(rest || (dy > 0 ? all[0] : all.at(-1)));
  }
  // Stepping through a list must not carry out every entry on the way, so the choice counts once the hand moves on or rests.
  let chosen = null, timer = 0;
  function settle() { clearTimeout(timer); const n = chosen; chosen = null; if (n?.isConnected) n.dispatchEvent(new Event('change', {bubbles: true})); }
  function nudge(n, d) {
    if (n.tagName === 'SELECT') { const i = n.selectedIndex + d; if (i < 0 || i >= n.options.length) return; if (chosen !== n) settle(); n.selectedIndex = i; chosen = n; clearTimeout(timer); timer = setTimeout(settle, 600); }
    else { d > 0 ? n.stepUp() : n.stepDown(); n.dispatchEvent(new Event('input', {bubbles: true})); }
    env.audio.play('tick');
  }

  const ARROW = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
  function key(e) {
    const el = document.activeElement, mine = layer.contains(el), writing = mine && isText(el), arrow = ARROW[e.code];
    if (chosen && !arrow?.[0]) settle();
    if (e.code === 'Tab') { if (!e.repeat) env.shut('scanner'); return true; }
    if (/^(Enter|NumpadEnter|Escape)$/.test(e.code) && page !== 'low' && pages[page].key?.(e)) return true;
    if (writing) {
      if (arrow?.[1]) { el.blur(); place(el); move(...arrow); return true; }
      if (/^(Enter|NumpadEnter|Escape)$/.test(e.code)) { el.blur(); if (seen(el)) place(el); return true; }
      return false;
    }
    if (e.code === 'Escape') { if (!e.repeat) env.shut('scanner'); return true; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && !e.ctrlKey && !e.metaKey && !e.altKey) { go(PAGES[n[1] - 1][0]); return true; }
    if (page === 'low') return lowKey(e);
    if (arrow) { if (arrow[0] && mine && el.matches('select,input[type=range]')) nudge(el, arrow[0]); else move(...arrow); return true; }
    if (/Enter$/.test(e.code) && seen(cur) && cur.hasAttribute('data-cur')) { const c = cur; place(null); cur = c; c.focus(); c.select?.(); return true; }
    if (mine && el.tagName === 'SELECT' && e.key.length === 1) e.preventDefault();      // letters walk; a list would jump to them
    return false;
  }
  const hand = {
    has: (id) => PAGES.some((p) => p[0] === id),
    open(id = 'low') {
      if (env.isOpen('scanner')) return go(id);
      page = id; at = 0; sent = 0; cur = spot = null; want.clear(); env.price.set(null); pages[id]?.enter?.();
      env.open('scanner', {label: 'Handheld', on: 'scanner', prop: true, walk: true, min: [18, 24], view, key, rate: 2, sound: 'lift'});
    },
    toggle() { if (env.isOpen('scanner')) env.shut('scanner'); else hand.open(); },
  };
  return hand;
}
