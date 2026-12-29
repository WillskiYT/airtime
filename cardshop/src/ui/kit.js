// Parts every panel shares: buttons, pictures, small charts, and the helpers that talk to the simulation.
import {h, blit, clamp, pct} from './dom.js';
import {icon, elementMark} from './icons.js';
import {fmt, fmtShort} from '../core/money.js';
import * as L from '../core/layout.js';
import {FURN} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';

export {h, clamp, pct, fmt, fmtShort};
export const ic = (name, size) => h('span.i', {html: icon(name, size)});

export function btn(label, run, o = {}) {
  return h(`button.btn${o.cls ? `.${o.cls.replace(/ /g, '.')}` : ''}`, {
    type: 'button', onclick: run, disabled: o.disabled, title: o.title, key: o.key, 'aria-label': o.aria, 'data-focus': o.focus,
    'aria-pressed': o.pressed == null ? null : String(!!o.pressed), 'data-snd': o.snd,
  }, o.ic && ic(o.ic), label);
}
export const seg = (options, value, pick, label, multi) => h(`div.seg${multi ? '.multi' : ''}`, {role: 'group', 'aria-label': label},
  options.map(([id, text]) => h('button', {key: String(id), type: 'button', 'aria-pressed': String(id === value), onclick: () => pick(id)}, text)));
export function stepper(value, set, {min = 0, max = 99, label = 'Amount', input = true, show} = {}) {
  const go = (n) => set(clamp(n, min, max));
  return h('div.step', {role: 'group', 'aria-label': label},
    h('button', {type: 'button', disabled: value <= min, 'aria-label': 'One less', onclick: (e) => go(value - (e.shiftKey ? 10 : 1)), html: icon('minus', 1)}),
    input ? h('input', {type: 'text', inputmode: 'numeric', 'aria-label': label, value: String(value), onchange: (e) => { go(parseInt(e.target.value, 10) || 0); e.target.value = String(clamp(parseInt(e.target.value, 10) || 0, min, max)); }})
      : h('output', {style: {width: 'auto', 'min-width': '3rem', padding: '0 .4rem'}}, show ? show(value) : value),
    h('button', {type: 'button', disabled: value >= max, 'aria-label': 'One more', onclick: (e) => go(value + (e.shiftKey ? 10 : 1)), html: icon('plus', 1)}));
}
export const toggle = (label, on, set, detail) => h('button.switch', {type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick: () => set(!on)},
  h('span.grow', null, h('b', null, label), detail && h('small', null, detail)), h('span.knob'));
export const meter = (v, color, cls = '') => h('div.bar', {class: cls, style: {'--v': pct(clamp(v, 0, 1)), ...(color ? {'--c': color} : {})}}, h('i'));
export const range = (value, set, {min, max, step = 1, label, text, commit}) => h('input', {
  type: 'range', min, max, step, value: String(value), 'aria-label': label, 'aria-valuetext': text,
  style: {'--p': pct((value - min) / (max - min))}, oninput: (e) => set(+e.target.value), onchange: commit && ((e) => commit(+e.target.value)),
});
export const none = (name, title, text, extra) => h('div.none', null, ic(name, 2.6), h('b', null, title), text && h('span', null, text), extra);
export const search = (value, set, label = 'Search') => h('input', {type: 'search', placeholder: label, 'aria-label': label, value, oninput: (e) => set(e.target.value)});
export const has = (text, q) => !q || text.toLowerCase().includes(q.trim().toLowerCase());
const MOUSE = {LMB: ['mouseL', 'Left mouse button'], RMB: ['mouseR', 'Right mouse button'], Wheel: ['wheel', 'Mouse wheel']};
export const keycap = (k) => (MOUSE[k]
  ? h('span.key.mouse', {html: icon(MOUSE[k][0], 1.6), role: 'img', 'aria-label': MOUSE[k][1]})
  : h('span.key', null, k));

// A line of numbers as SVG. Only numbers go into the markup.
export function spark(values, {color = '#b9bdbf', fill = true, w = 100, hgt = 32} = {}) {
  const v = values.filter(Number.isFinite);
  if (v.length < 2) return h('span.sm.mut', null, 'New');
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((y, i) => `${(i / (v.length - 1) * w).toFixed(1)} ${(hgt - 3 - (y - lo) / span * (hgt - 6)).toFixed(1)}`);
  return h('span', {style: {display: 'block', height: `${hgt / 16}rem`}, html: `<svg class="spark" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-hidden="true">${
    fill ? `<path d="M0 ${hgt}L${pts.join('L')}L${w} ${hgt}z" fill="${color}" opacity=".1"/>` : ''}<path d="M${pts.join('L')}" fill="none" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`});
}
export const trend = (now, before) => {
  const d = before ? (now - before) / before * 100 : 0, up = d > 0.5, down = d < -0.5;
  return h(`span.row${up ? '.good' : down ? '.loss' : '.mut'}`, {style: {gap: '.2rem', 'font-weight': 600}}, ic(up ? 'up' : down ? 'down' : 'flat', 0.95), `${Math.abs(d).toFixed(Math.abs(d) < 10 ? 1 : 0)}%`);
};

export function createKit(ctx) {
  const {state, sim, cards, world, settings} = ctx, queue = [];
  const elements = Object.fromEntries((cards.ELEMENTS || []).map((e) => [e.id, e]));

  // Card faces are painted a few per frame so turning a page never stutters.
  const cardPic = (key, {grade = null, w = 220, cls = '', use} = {}) => h('canvas', {
    class: cls, width: 5, height: 7, 'aria-hidden': 'true', use,
    draw: [`${key}:${grade}:${w}`, (el) => queue.push([el, el.__draw, () => blit(cards.drawCard(key, {w, grade}), el, w, Math.round(w * 1.4))])],
  });
  function paint(ms = 7) {
    const t = performance.now();
    while (queue.length && performance.now() - t < ms) {
      const [el, id, run] = queue.shift();
      if (el.isConnected && el.__draw === id) { try { run(); } catch (err) { console.error('[ui] card picture failed', err); } }
    }
  }
  const pic = (id, size = 96, kind = 'product') => h('canvas', {
    width: 1, height: 1, 'aria-hidden': 'true',
    draw: [`${kind}:${id}`, (el) => { try { blit(kind === 'product' ? world.productIcon(id, size) : world.furnitureIcon(id, size), el, size, size); } catch (err) { console.error('[ui] picture failed', err); } }],
  });
  // Big pictures for the shop pages. Drawn a few per frame, because a page shows dozens of them at once.
  const bigPic = (id, kind = 'product', size = 224) => h('canvas', {width: 1, height: 1, 'aria-hidden': 'true',
    draw: [`big:${kind}:${id}`, (el) => queue.push([el, el.__draw, () => blit(kind === 'product' ? world.productIcon(id, size) : world.furnitureIcon(id, size), el, size, size)])]});
  const porthole = (id, kind, s) => h('span.port', {style: s ? {'--s': s} : null}, pic(id, 96, kind));

  const element = (id, size) => h('span.elt', {style: {'--c': elements[id]?.color || '#777'}, title: elements[id]?.name, html: elementMark(id, size || 0.95)});
  const info = (key) => cards.cardInfo(key);
  const finish = (n) => cards.FINISHES[n]?.name || '';
  const refName = (ref) => { const i = info(ref.key); return ref.grade ? `${i.name}, grade ${ref.grade}` : i.name; };
  const worth = (ref) => sim.cardValue(ref.key ? ref : {key: ref, grade: null, uid: null});

  // Copies the player can part with. Cards in the duel deck stay put.
  const spare = (key) => (sim.spare ? sim.spare(key) : state.cards[key] || 0);

  // Stock arithmetic used by Orders, Prices and the running-low filter.
  function stockOf(id) {
    let shelf = 0, room = 0, labels = 0;
    for (const f of state.furniture) f.slots?.forEach((s, i) => {
      if (s?.product !== id) return;
      labels++; shelf += s.qty; room += L.slotGrid(FURN[f.type].slots[i], PRODUCT[id]).cap;
    });
    const back = state.cartons.reduce((n, c) => n + (c.kind === 'stock' && c.product === id ? c.qty : 0), 0);
    let coming = 0;
    for (const o of state.orders || []) for (const l of o.lines || [o]) if (l.product === id) coming += (l.cartons || 0) * PRODUCT[id].carton || l.qty || 0;
    return {shelf, room, labels, back, coming, total: shelf + back};
  }
  // Cartons needed so that every shelf labelled for this product could be filled.
  const cartonsShort = (id) => { const s = stockOf(id); return Math.max(0, Math.ceil((s.room - s.shelf - s.back - s.coming) / PRODUCT[id].carton)); };
  const isLow = (id) => { const s = stockOf(id); return s.labels > 0 && s.shelf + s.back + s.coming < s.room * 0.6; };

  const market = (id) => sim.marketPrice(id);
  const history = (id) => state.market.products[id]?.hist || [];
  const chance = (target, cents) => clamp(target.product ? sim.buyChance(target.product, Math.round(cents)) : sim.cardBuyChance(target.ref, Math.round(cents)), 0, 1);
  return {products: PRODUCT, cardPic, paint, pic, bigPic, porthole, element, elements, info, finish, refName, worth, spare, stockOf, cartonsShort, isLow, market, history, chance, settings};
}
