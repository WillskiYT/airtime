// The phone: a home screen with an app for everything the shop needs. Some apps have a page made for the phone (apps.js), some
// show the same page as the console or the notice board, laid out narrow, and the big ones open the browser (web/index.js). While it is up the pointer is free to tap, and the legs keep walking,
// so letters stay with the player, and arrows, digits and Enter work the screen too.
import {h, clockText, plural} from './dom.js';
import {btn, fmt, fmtShort, ic, meter} from './kit.js';
import {createApps} from './apps.js';

// id, name, icon, and the two colours of its tile. The digits 1 to 9 open the first nine.
const PAGES = [['low', 'Restock', 'bell', '#ff7a59', '#d63a4a'], ['orders', 'Products', 'orders', '#4aa3ff', '#1f63d6'], ['prices', 'Prices', 'prices', '#4fd18b', '#17955a'], ['furniture', 'Furniture', 'furniture', '#ffd447', '#f0a800'],
  ['shop', 'Renovate', 'hammer', '#4b4f57', '#17191d'], ['market', 'Price Guide', 'market', '#ff9a3d', '#e2620f'], ['crew', 'Hiring', 'crew', '#7fd0ff', '#2f93d8'], ['bills', 'Bills', 'bills', '#f0605a', '#b3231f'], ['reviews', 'Reviews', 'star', '#a77bff', '#5f2fc4'],
  ['goals', 'Goals', 'goals', '#ff86b0', '#cc3a79'], ['contracts', 'Contracts', 'contracts', '#e2c15a', '#a77d18'], ['events', 'Events', 'events', '#7f8cff', '#3f48c4']];
const PHASE = {open: 'Open', closing: 'Closing up', report: 'Day done'};
// The wallpaper: the view from the shop's own window, drawn flat.
const WALL = `<svg viewBox="0 0 210 430" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="hw1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a1024"/><stop offset=".55" stop-color="#1b2347"/><stop offset="1" stop-color="#4a2f56"/></linearGradient><radialGradient id="hw2" cx=".3" cy=".22" r=".9"><stop offset="0" stop-color="#ffd9a6"/><stop offset=".42" stop-color="#c8785a"/><stop offset=".8" stop-color="#4c2440"/><stop offset="1" stop-color="#1c1130"/></radialGradient><linearGradient id="hw3" x1="0" x2="1"><stop offset="0" stop-color="#ffe3bd" stop-opacity=".05"/><stop offset=".35" stop-color="#ffe3bd" stop-opacity=".85"/><stop offset="1" stop-color="#d79a86" stop-opacity=".12"/></linearGradient></defs><rect width="210" height="430" fill="url(#hw1)"/>${Array.from({length: 46}, (_, i) => `<circle cx="${(i * 67.3) % 210}" cy="${((i * 41.9) % 300).toFixed(1)}" r="${(0.35 + (i % 4) * 0.2).toFixed(2)}" fill="#fff" opacity="${(0.25 + (i % 5) * 0.13).toFixed(2)}"/>`).join('')}<g transform="rotate(-18 138 318)"><path d="M10 318a128 27 0 0 1 256 0" fill="none" stroke="url(#hw3)" stroke-width="9"/><circle cx="138" cy="318" r="76" fill="url(#hw2)"/><path d="M10 318a128 27 0 0 0 256 0" fill="none" stroke="url(#hw3)" stroke-width="9"/><path d="M-6 318a144 32 0 0 0 288 0" fill="none" stroke="url(#hw3)" stroke-width="2.500"/></g></svg>`;
const SIGNAL = '<svg viewBox="0 0 46 12" style="width:2.900rem;height:.76rem;display:block" fill="currentColor"><rect x="0" y="8" width="2.600" height="4" rx=".6"/><rect x="4" y="5.500" width="2.600" height="6.500" rx=".6"/><rect x="8" y="3" width="2.600" height="9" rx=".6"/><rect x="12" y="0" width="2.600" height="12" rx=".6"/><rect x="21.500" y=".5" width="20" height="11" rx="3" fill="none" stroke="currentColor" opacity=".55"/><rect x="23.200" y="2.200" width="14" height="7.600" rx="1.600"/><rect x="42.700" y="4" width="1.800" height="4" rx=".9" opacity=".55"/></svg>';
const isText = (n) => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && n.type !== 'range');

export function createPhone(env) {
  const {state, sim, layer} = env, pages = env.stations.pages, want = new Map();
  const apps = createApps(env);
  let page = 'home', at = 0, sent = 0, cur = null, spot = null;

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
      low.length > 0 && btn(short ? 'Not enough money' : l.length ? `Reorder, ${fmtShort(q?.total || 0)}` : 'Nothing picked', send, {key: 'send', cls: 'go', snd: 'none', disabled: !l.length || !q?.ok || short})];
  }
  function lowKey(e) {
    const low = list(), p = low[at], onButton = document.activeElement?.tagName === 'BUTTON' && layer.contains(document.activeElement);
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { at = low.length ? (at + (e.code === 'ArrowDown' ? 1 : -1) + low.length) % low.length : 0; env.redraw(); layer.querySelector('.low.at')?.scrollIntoView?.({block: 'nearest'}); return true; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { if (p) set(p, amount(p) + (e.code === 'ArrowRight' ? 1 : -1)); return true; }
    if (e.code === 'Enter' && low.length) { if (!onButton && !e.repeat) send(); return !onButton; }
    return false;
  }

  // Screen -----------------------------------------------------------------------------------------------------------
  const badge = (id) => (id === 'low' ? list().length : env.web.has(id) ? env.web.badge(id) : pages[id]?.badge?.() || 0);
  const tile = (key, label, icon, a, b, n, run) => h('button.app', {key, type: 'button', 'aria-label': `${label}${n ? `, ${n} waiting` : ''}`, onclick: run},
    h('span.ico', {style: {'--a': a, '--b': b}}, ic(icon, 1.7), n > 0 && h('em', null, n > 99 ? '99' : n)), h('small', null, label));
  const app = ([id, label, icon, a, b]) => tile(id, label, icon, a, b, badge(id), () => go(id));
  function homeView() {
    const xp = env.xp(), t = state.today || {}, by = (...ids) => ids.map((id) => app(PAGES.find((p) => p[0] === id)));
    return h('div.hh-page.home', {key: 'home'}, h('div.wall', {'aria-hidden': 'true', html: WALL}),
      h('div.nowtime', null, h('b', null, clockText(state.minute)), h('span', null, `Day ${state.day}, ${(PHASE[state.phase] || 'Closed').toLowerCase()}`)),
      h('div.wid', null, h('div.row', null, h('span.grow', null, h('small', null, state.shopName), h('b.big', null, fmt(state.money))), h('span.num', null, h('small', null, 'Sold today'), h('b', null, fmtShort(t.revenue || 0)))),
        h('div.row', null, h('small', null, `Level ${state.level}`), meter(xp.t, '#ffc163'), h('small', null, `Level ${state.level + 1}`))),
      h('div.apps', null, by('furniture', 'shop', 'market', 'crew', 'bills', 'reviews', 'goals', 'contracts', 'events'),
        tile('album', 'Album', 'book', '#e35d5d', '#8f2436', 0, () => env.ui.openBinder({})), tile('friends', 'Friends', 'people', '#58d6b4', '#1b8f86', 0, () => env.ui.openMenu('friends')), tile('settings', 'Settings', 'gear', '#9aa3ad', '#5b636d', 0, () => env.ui.openMenu('settings'))),
      h('div.dock', null, by('low', 'orders', 'prices'), tile('menu', 'Save', 'save', '#6fb7ff', '#3377d6', 0, () => env.ui.openMenu(sim.remote ? 'main' : 'save'))));
  }
  function view() {
    const p = PAGES.find((x) => x[0] === page), app = apps[page], out = page === 'low' && lowView();
    return h('section.hh-phone', {role: 'dialog', 'aria-label': 'Phone', class: page === 'home' ? 'at-home' : `app-${page}`, style: p && {'--a': p[3], '--b': p[4]}},
      h('div.status', {key: 'status'}, h('b', null, clockText(state.minute)), h('i.lens', {'aria-hidden': 'true'}), h('span', {'aria-hidden': 'true', html: SIGNAL})),
      p && h('header', {key: `head-${page}`}, app ? app.hero() : h('div.hero.row', null, ic(p[2], 1.6), h('b.title.grow', null, p[1]), h('span.cash', null, fmt(state.money)))),
      page === 'home' ? homeView() : out ? h('div.hh-page.lowpage', {key: 'p-low'}, out[0]) : h('div.hh-page', {key: `p-${page}`}, h('div', null, (app || pages[page]).view())),
      page === 'home' ? h('button.bar-home', {key: 'bar', type: 'button', 'aria-label': 'Put the phone away', onclick: () => env.shut('phone')})
        : h('footer', {key: 'foot'}, out ? out[1] : app?.foot?.(), h('button.quit', {type: 'button', 'aria-label': 'Home screen', onclick: () => go('home')}, ic('cross', 1.5))));
  }
  function go(id) {
    if (id === page) return;
    if (env.web.has(id)) { env.web.open(id); return; }
    page = id; place(null); spot = null;
    if (layer.contains(document.activeElement)) document.activeElement.blur();
    (apps[id] || pages[id])?.enter?.();
    env.audio.play('key', {n: 3}); env.redraw();
    const el = layer.querySelector('.hh-phone .hh-page'); if (el) { el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); }
    for (const n of layer.querySelectorAll('.hh-phone .hh-page *')) if (n.scrollTop) n.scrollTop = 0;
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
    for (let q = n; q && !q.classList.contains('hh-phone'); q = q.offsetParent) { x += q.offsetLeft; y += q.offsetTop; }
    for (let q = n.parentElement; q && !q.classList.contains('hh-phone'); q = q.parentElement) { x -= q.scrollLeft; y -= q.scrollTop; }
    return {x, y, w: n.offsetWidth, h: n.offsetHeight, right: x + n.offsetWidth, bottom: y + n.offsetHeight};
  }
  const scroller = (n) => { for (let q = n.parentElement; q && !q.classList.contains('hh-phone'); q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowY)) return q; return null; };
  const shown = (n) => { const s = scroller(n); if (!s) return true; const a = area(n), b = area(s); return a.bottom <= b.bottom + 4 && a.y >= b.y - 4; };
  function roll(el, dy) { if (!el || !dy) return false; const y = el.scrollTop; el.scrollTop += dy * el.clientHeight * 0.5; return Math.abs(el.scrollTop - y) > 1; }
  function move(dx, dy) {
    const all = [...layer.querySelectorAll('.hh-phone :is(.hh-page,header,footer) :is(button,select,input)')].filter((n) => !n.disabled && seen(n) && !n.matches('.step input')), act = document.activeElement;
    const from = all.includes(act) ? act : all.includes(cur) ? cur : null;
    if (!from) {
      const near = spot && all.map((n) => { const r = area(n); return [n, Math.hypot(r.x - spot.x, r.y - spot.y)]; }).sort((a, b) => a[1] - b[1])[0]?.[0];
      if (near || all[0]) place(near || all[0]); else roll(layer.querySelector('.hh-phone .hh-page .pad'), dy);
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
    if (e.code === 'Tab') { if (!e.repeat) env.shut('phone'); return true; }
    if (/^(Enter|NumpadEnter|Escape)$/.test(e.code) && pages[page]?.key?.(e)) return true;
    if (writing) {
      if (arrow?.[1]) { el.blur(); place(el); move(...arrow); return true; }
      if (/^(Enter|NumpadEnter|Escape)$/.test(e.code)) { el.blur(); if (seen(el)) place(el); return true; }
      return false;
    }
    if (e.code === 'Escape' || e.code === 'Backspace') { if (!e.repeat) { if (page === 'home') env.shut('phone'); else go('home'); } return true; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (n && !e.ctrlKey && !e.metaKey && !e.altKey) { go(PAGES[n[1] - 1][0]); return true; }
    if (page === 'low') return lowKey(e);
    if (arrow) { if (arrow[0] && mine && el.matches('select,input[type=range]')) nudge(el, arrow[0]); else move(...arrow); return true; }
    if (/Enter$/.test(e.code) && seen(cur) && cur.hasAttribute('data-cur')) { const c = cur; place(null); cur = c; c.focus(); c.select?.(); return true; }
    if (mine && el.tagName === 'SELECT' && e.key.length === 1) e.preventDefault();      // letters walk; a list would jump to them
    return false;
  }
  const phone = {
    has: (id) => PAGES.some((p) => p[0] === id),
    open(id = 'home') {
      if (env.web.has(id)) return env.web.open(id);
      if (env.isOpen('phone')) return go(id);
      page = id; at = 0; sent = 0; cur = spot = null; want.clear(); env.price.set(null); (apps[id] || pages[id])?.enter?.();
      env.open('phone', {label: 'Phone', on: 'phone', prop: true, walk: true, min: [21, 40], grow: true, view, key, rate: 2, sound: 'lift'});
    },
    toggle() { if (env.isOpen('phone')) env.shut('phone'); else phone.open(); },
  };
  return phone;
}
