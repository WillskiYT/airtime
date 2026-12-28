// Orders and Furniture: everything that arrives in a carton.
import {h, plural} from '../dom.js';
import {btn, fmt, fmtShort, ic, seg, stepper, search, has, none, toggle} from '../kit.js';
import {PRODUCTS, PRODUCT, CATEGORY_NAMES} from '../../data/products.js';
import {FURNITURE, FURN} from '../../data/furniture.js';

export function ordersTab(env) {
  const {state, sim} = env, cart = new Map();
  let q = '', cat = 'all', low = false, racks = false, last = null;
  const owned = () => PRODUCTS.filter((p) => !p.crafted && state.licenses.includes(p.id));
  const set = (id, n) => { n > 0 ? cart.set(id, n) : cart.delete(id); env.redraw(); };
  const lines = () => [...cart].map(([product, cartons]) => ({product, cartons}));
  const cost = (p) => sim.unitCost(p.id) * p.carton;

  function fill() {
    let n = 0;
    for (const p of owned()) { const need = env.cartonsShort(p.id); if (need > (cart.get(p.id) || 0)) { n += need - (cart.get(p.id) || 0); cart.set(p.id, need); } }
    env.toast(n ? `Added ${plural(n, 'carton')} to your order` : 'Your labelled shelves are covered', n ? 'good' : 'info');
    env.redraw();
  }
  function place() {
    const l = lines();
    if (env.run(sim.order(l, {toRacks: racks}), {sound: 'order', text: 'Order placed'})) { last = l; cart.clear(); env.redraw(); }
  }
  const quote = () => { const r = sim.quote(lines(), {toRacks: racks}); return r.ok ? r : {goods: 0, fee: 0, total: 0, reason: r.reason}; };

  function row(p) {
    const s = env.stockOf(p.id), n = cart.get(p.id) || 0, low1 = env.isLow(p.id), c = cost(p);
    return h('div.item.o-row', {key: p.id},
      env.porthole(p.id),
      h('span.n', null, h('b', null, p.name), h('small.wide', null, `${p.carton} at ${fmt(sim.unitCost(p.id))}`), h('small.slim', {class: low1 ? 'loss' : ''}, s.labels ? `${s.shelf} of ${s.room}, ${fmtShort(c)}` : `No shelf, ${fmtShort(c)}`)),
      h('span.opt.sm', null, h('b', {class: low1 ? 'loss' : ''}, s.labels ? `${s.shelf} of ${s.room}` : 'No shelf yet'), h('small', null, s.coming ? `${s.back} in cartons, ${s.coming} coming` : `${s.back} in cartons`)),
      h('span.num.opt', null, h('b', null, fmtShort(c))),
      h('span', {style: {'justify-self': 'end'}}, stepper(n, (v) => set(p.id, v), {max: 40, label: `Cartons of ${p.name}`})));
  }
  function aside() {
    const l = lines(), z = quote(), after = state.money - z.total, coming = state.orders || [];
    return h('div.aside', null,
      h('h3', null, 'This order'),
      l.length ? h('div.stack.tight', null, l.map((x) => h('div.row.sm', {key: x.product}, h('b', null, `${x.cartons}x`), h('span.grow.cut', null, PRODUCT[x.product].name), h('span', null, fmtShort(cost(PRODUCT[x.product]) * x.cartons)),
        h('button', {type: 'button', 'aria-label': `Remove ${PRODUCT[x.product].name}`, onclick: () => set(x.product, 0)}, ic('cross', 0.9)))))
        : h('p.sm.mut', null, 'Add cartons from the list, or let the console work out what your shelves need.'),
      btn('Fill the gaps', fill, {ic: 'bolt', title: 'Adds what your labelled shelves are missing'}),
      last && !l.length && btn('Same as last time', () => { for (const x of last) cart.set(x.product, x.cartons); env.redraw(); }),
      toggle('Straight to racks', racks, (v) => { racks = v; env.redraw(); }, 'A small fee, no carrying'),
      l.length > 0 && h('div.kv', null, z.fee > 0 && h('span', {key: 'a'}, 'Goods'), z.fee > 0 && h('span', {key: 'b'}, fmt(z.goods)), z.fee > 0 && h('span', {key: 'e'}, 'Rack service'), z.fee > 0 && h('span', {key: 'f'}, fmt(z.fee)),
        h('b', {key: 'g'}, 'Total'), h('b', {key: 'h'}, fmt(z.total)), h('span.mut', {key: 'i'}, 'Left after'), h('span', {key: 'j', class: after < 0 ? 'loss' : ''}, fmt(after))),
      z.reason && l.length > 0 && h('p.sm.loss', null, z.reason),
      l.length > 0 && btn(after < 0 ? 'Not enough money' : `Order for ${fmtShort(z.total)}`, place, {cls: 'go', disabled: after < 0 || !!z.reason, snd: 'none'}),
      l.length > 0 && btn('Clear', () => { cart.clear(); env.redraw(); }, {cls: 'small'}),
      coming.length > 0 && h('div.stack.tight', {style: {'margin-top': 'auto', 'padding-top': '.8rem'}}, h('h4', null, 'On the way'), coming.map((o, i) => h('div.row.sm', {key: o.id ?? i}, ic('orders', 1.1), h('span.grow', null, arrival(o)), h('span.mut', null, count(o))))));
  }
  const arrival = (o) => (o.eta > 60 ? `In ${Math.ceil(o.eta / 60)} min` : o.eta > 1 ? `In ${Math.ceil(o.eta)} s` : 'At the dock');
  const count = (o) => plural(o.lines.reduce((n, x) => n + (x.cartons || x.qty), 0), 'carton');

  return {
    badge: () => 0,
    view() {
      const all = owned(), cats = ['all', ...new Set(all.map((p) => p.cat))], gaps = all.filter((p) => env.isLow(p.id)).length;
      if (!cats.includes(cat)) cat = 'all';
      const show = all.filter((p) => (cat === 'all' || p.cat === cat) && has(p.name, q) && (!low || env.isLow(p.id)));
      return h('div.split.pinned', null,
        h('div.main', null, h('div.tools', null, search(q, (v) => { q = v; env.redraw(); }, 'Search products'),
          cats.length > 2 && h('select', {'aria-label': 'Category', onchange: (e) => { cat = e.target.value; env.redraw(); }}, cats.map((c) => h('option', {key: c, value: c, selected: c === cat}, c === 'all' ? 'All categories' : CATEGORY_NAMES[c]))),
          btn(`Running low (${gaps})`, () => { low = !low; env.redraw(); }, {pressed: low})),
        h('div.scroll.list', null, show.length > 0 && h('div.item.o-row.headrow', {key: 'head'}, h('span', null), h('span', null, 'Product'), h('span.opt', null, 'On shelves'), h('span.num.opt', null, 'Carton'), h('span.num', null, 'Cartons to order')), show.map(row), !show.length && none('orders', low ? 'Nothing is running low' : 'No match', low ? 'Shelves appear here when they drop under 60% and nothing is on its way.' : 'Try another word or category.'))),
        aside());
    },
  };
}

const GROUPS = [['all', 'All'], ['service', 'Counter'], ['shelf', 'Shelves'], ['storage', 'Storage'], ['cards', 'Cards'], ['play', 'Tables'], ['machine', 'Machines'], ['decor', 'Decor']];
export const holds = (t) => [t.slots.length && plural(t.slots.length, 'shelf space'), t.cardSlots.length && plural(t.cardSlots.length, 'card spot'), t.rackSlots.length && plural(t.rackSlots.length, 'carton space'), t.seats.length && plural(t.seats.length, 'seat'), t.appeal && `+${t.appeal} appeal`].filter(Boolean).join(', ');
export function furnitureTab(env) {
  const {state, sim, actions} = env;
  let group = 'all', view = 'buy', sure = null;
  const kits = () => state.cartons.filter((c) => c.kind === 'furniture');
  const size = (t) => `${t.size[0].toFixed(1)} by ${Math.max(0.1, t.size[2]).toFixed(1)} m`;
  function tile(t) {
    const locked = state.level < t.level, poor = state.money < t.cost;
    return h('div.tile', {key: t.id, class: locked ? 'dim' : ''}, h('div.row', null, env.porthole(t.id, 'furniture', '4.2rem'), h('span.grow', null, h('b', null, t.name), h('small', null, t.mount === 'wall' ? `Hangs on a wall, ${t.size[0].toFixed(1)} m wide` : size(t)))),
      h('span.sm', null, holds(t) || {recycler: 'Clears away empty cartons', bench: 'Bundles and fuses spare cards', packbot: 'Rips packs while you work', purifier: 'Clears moondust around it', counter: 'Take payments here'}[t.id] || ''),
      h('div.acts', null, locked ? h('span.pill', null, ic('lock', 0.95), `Rank ${t.level}`) : btn(`Order, ${fmtShort(t.cost)}`, () => env.run(sim.order([{furn: t.id, qty: 1}], {}), {sound: 'order', text: `${t.name} is on its way`}), {cls: 'go small', disabled: poor, snd: 'none'})));
  }
  function mine(f) {
    const t = FURN[f.type], stock = f.slots?.reduce((n, s) => n + (s?.qty || 0), 0) || 0, up = f.cards?.filter(Boolean).length || 0;
    return h('div.tile', {key: f.uid}, h('div.row', null, env.porthole(f.type, 'furniture'), h('span.grow', null, h('b', null, t.name), h('small', null, stock || up ? `Holds ${[stock && plural(stock, 'item'), up && plural(up, 'card')].filter(Boolean).join(', ')}` : 'Empty'))),
      h('div.acts', null, sure === f.uid
        ? [btn(`Sell for ${fmtShort(t.cost / 2)}`, () => { sure = null; env.run(sim.sell(f.uid), {sound: 'coins', text: `${t.name} sold`}); }, {key: 's', cls: 'bad small', snd: 'none'}), btn('Keep', () => { sure = null; env.redraw(); }, {key: 'k', cls: 'small'})]
        : [btn('Box up', () => env.run(sim.pack(f.uid), {sound: 'drop', text: `${t.name} is boxed up`}), {key: 'b', cls: 'small', snd: 'none'}), btn('Sell', () => { sure = f.uid; env.redraw(); }, {key: 's1', cls: 'small'})]));
  }
  return {
    badge: () => kits().length,
    view() {
      const k = kits(), list = FURNITURE.filter((t) => group === 'all' || t.group === group);
      return h('div.main', {style: {display: 'grid', 'grid-template-rows': 'auto minmax(0,1fr)', height: '100%'}},
        h('div.tools', null, seg([['buy', 'Catalogue'], ['mine', `In the shop (${state.furniture.length})`]], view, (v) => { view = v; sure = null; env.redraw(); }, 'Show'),
          view === 'buy' && h('select', {'aria-label': 'Kind', onchange: (e) => { group = e.target.value; env.redraw(); }}, GROUPS.map(([id, n]) => h('option', {key: id, value: id, selected: id === group}, id === 'all' ? 'Every kind' : n)))),
        h('div.pad', null, h('div.stack', null,
          k.length > 0 && h('div.box.stack.tight', null, h('h3', null, 'Kits waiting to be placed'), k.map((c) => h('div.row', {key: c.uid}, env.porthole(c.furn, 'furniture'), h('b.grow', null, FURN[c.furn].name), btn('Place it', () => { const id = c.uid; env.ui.close(); actions.placeFurniture(id); }, {cls: 'go small'})))),
          h('div.tiles', null, view === 'buy' ? list.sort((a, b) => (state.level < a.level) - (state.level < b.level) || a.level - b.level).map(tile) : state.furniture.map(mine)))));
    },
  };
}
