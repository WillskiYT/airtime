// Setting one price exactly, on the Prices page of the console. The curve is the control: drag along it to trade buyers
// against profit. On the shop floor the wheel does the same job on the tag itself.
import {h, clamp, pct, signed, parseMoney} from './dom.js';
import {btn, fmt, ic, spark} from './kit.js';
import {PRODUCT} from '../data/products.js';

const LO = 0.6, HI = 1.8, N = 48;
export const roundTo = (cents, mode) => {
  const s = {quarter: 25, whole: 100}[mode];
  return s ? Math.max(s, Math.round(cents / s) * s) : Math.max(1, Math.round(cents));
};

export function createPrice(env) {
  const {state, sim} = env;
  let tgt = null, price = 0, text = null, dragging = false, top = 0;

  function facts() {
    if (tgt.product) {
      const p = PRODUCT[tgt.product];
      return {name: p.name, base: sim.marketPrice(p.id), cost: p.crafted ? 0 : sim.unitCost(p.id), now: state.prices[p.id] || 0, hist: env.history(p.id), icon: () => env.porthole(p.id, 'product', '3.6rem'), costText: p.crafted ? 'Made here' : fmt(sim.unitCost(p.id))};
    }
    const f = state.furniture.find((x) => x.uid === tgt.furn), c = f?.cards[tgt.slot];
    if (!c) return null;
    return {name: env.refName(c), base: Math.max(1, sim.cardValue(c)), cost: null, now: c.price || 0, hist: sim.cardHistory(c), ref: c,
      icon: () => h('span', {style: {width: '3.4rem', flex: 'none'}}, env.cardPic(c.key, {grade: c.grade, cls: 'card'})), costText: null};
  }
  const chance = (f, cents) => env.chance(tgt.product ? {product: tgt.product} : {ref: f.ref}, cents);
  // The price that earns most on average per interested customer.
  function best(f) {
    let top = 0, at = f.base;
    for (let i = 0; i <= 120; i++) { const c = Math.round(f.base * (LO + (HI - LO) * i / 120)), v = (c - (f.cost ?? 0)) * chance(f, c); if (v > top) { top = v; at = c; } }
    return at;
  }
  function set0(target) {
    tgt = target; text = null;
    const f = target && facts();
    if (!f) { tgt = null; return; }
    price = f.now || roundTo(f.base * 1.15, f.base > 500 ? 'quarter' : 'none');
    top = best(f);
  }
  const commitText = (el) => { if (el instanceof HTMLInputElement) { const v = parseMoney(el.value); if (v != null) price = clamp(v, 1, 99999999); text = null; } };
  function save() {
    const f = facts();
    if (!f) { tgt = null; return env.redraw(); }
    const r = tgt.product ? sim.setPrice(tgt.product, price) : sim.setCardPrice(tgt.furn, tgt.slot, price);
    if (env.run(r, {sound: 'price', text: `${f.name}: ${fmt(price)}`})) { tgt = null; env.redraw(); }
  }
  const set = (c) => { price = Math.max(1, Math.round(c)); text = null; env.redraw(); };

  function curve(f, top) {
    const at = (c) => clamp((c / f.base - LO) / (HI - LO), 0, 1), y = (p) => 100 - p * 84;
    const pts = [...Array(N + 1)].map((_, i) => `${(i / N * 100).toFixed(2)} ${y(chance(f, f.base * (LO + (HI - LO) * i / N))).toFixed(2)}`).join('L');
    const drag = (e) => { const r = e.currentTarget.getBoundingClientRect(); set(f.base * (LO + (HI - LO) * clamp((e.clientX - r.left) / r.width, 0, 1))); env.audio.play('detent', {v: at(price)}); };
    const x = at(price) * 100, mark = (c, label, low = '') => { const p = at(c) * 100; return h('span.mk', {class: (p > 72 ? 'flip ' : '') + low, style: {left: `${p}%`}}, h('span', null, label)); };
    return h('div.hh-curve', {
      onpointerdown: (e) => { dragging = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointers have no capture */ } drag(e); },
      onpointermove: (e) => { if (dragging) drag(e); }, onpointerup: () => { dragging = false; }, onpointercancel: () => { dragging = false; }, title: 'Drag to change the price',
    }, h('span', {html: `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" d="M0 100L${pts}L100 100z"/><path class="line" d="M${pts}"/></svg>`}),
    f.cost > 0 && f.cost / f.base > LO && mark(f.cost, 'Cost'), mark(f.base, 'Market', 'foot'), Math.abs(at(top) - at(f.base)) > 0.09 && mark(top, 'Best earner'),
    h('span.stem', {style: {left: `${x}%`, height: `${chance(f, price) * 84}%`}}), h('span.grip', {style: {left: `${x}%`, top: `${y(chance(f, price))}%`}}));
  }

  function pane() {
    const f = tgt && facts();
    if (!f) { tgt = null; return null; }
    const p = chance(f, price), over = (price / f.base - 1) * 100, gain = f.cost == null ? null : price - f.cost;
    const quick = [['Market', f.base], ...[5, 10, 15, 25].map((m) => [`+${m}%`, f.base * (1 + m / 100)])];
    return h('div.aside.pricing', {key: 'pane', role: 'group', 'aria-label': `Price of ${f.name}`},
      h('div.row', null, f.icon(), h('span.grow', null, h('b', {style: {display: 'block'}}, f.name), h('small', null, f.ref ? `${env.finish(env.info(f.ref.key).finish)} finish` : `${PRODUCT[tgt.product].carton} in a carton`)), h('button.x', {type: 'button', 'aria-label': 'Close this price', onclick: () => { tgt = null; env.redraw(); }}, ic('cross', 0.95))),
      h('label.row', null, h('span.grow', null, 'Your price'), h('input.pricebox', {type: 'text', inputmode: 'decimal', value: text ?? fmt(price), onfocus: (e) => e.target.select(), oninput: (e) => { text = e.target.value; const v = parseMoney(text); if (v > 0) price = v; env.redraw(); }, onblur: () => { text = null; env.redraw(); }})),
      h('div.kv.sm', null, h('span', {key: 'a'}, 'Would pay this'), h('b', {key: 'b'}, pct(p)), h('span', {key: 'c'}, gain == null ? 'Against its worth' : gain < 0 ? 'Lost on each one' : 'Profit each'), h('b', {key: 'd', class: gain != null && gain < 0 ? 'loss' : ''}, gain == null ? signed(over) : `${fmt(gain)} (${signed(over)})`)),
      curve(f, top),
      h('input', {type: 'range', min: Math.round(LO * 100), max: Math.round(HI * 100), step: 1, value: String(Math.round(clamp(price / f.base, LO, HI) * 100)), 'aria-label': 'Price against market', 'aria-valuetext': `${fmt(price)}, ${signed(over)} on market, ${pct(p)} buy`, style: {'--p': pct((clamp(price / f.base, LO, HI) - LO) / (HI - LO))}, oninput: (e) => { set(f.base * e.target.value / 100); env.audio.play('detent', {v: e.target.value / 180}); }}),
      h('div.quick', null, quick.map(([label, c]) => btn(label, () => set(c), {key: label, cls: 'small'})), btn('To .25', () => set(roundTo(price, 'quarter')), {cls: 'small', title: 'Round to the nearest 25 cents'}), btn('To 1.00', () => set(roundTo(price, 'whole')), {cls: 'small'})),
      btn(`Sell at ${fmt(price)}`, save, {cls: 'go', snd: 'none'}),
      h('span.sm.mut', null, f.costText ? `Costs you ${f.costText}, market ${fmt(f.base)}` : `Worth ${fmt(f.base)}`), h('div', {style: {height: '2.2rem'}}, spark(f.hist.slice(-14))));
  }
  function key(e) {
    if (!tgt) return false;
    if (e.code === 'Escape') { tgt = null; env.redraw(); return true; }
    if (e.code === 'Enter' && e.target?.classList?.contains('pricebox')) { commitText(e.target); save(); return true; }
    return false;
  }
  return {set: set0, pane, key, get target() { return tgt; }};
}
