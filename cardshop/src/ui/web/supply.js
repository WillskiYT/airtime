// The wholesaler. Everything the shop may stock, and the licences for what it may not stock yet, on one page of cards.
import {h, plural} from '../dom.js';
import {btn, fmt, fmtShort, ic, has, none, stepper} from '../kit.js';
import {PRODUCTS, PRODUCT} from '../../data/products.js';

const GROUPS = [['packs', 'Booster Packs', ['pack', 'boosterbox', 'deck']], ['gear', 'Accessories', ['sleeves', 'deckbox', 'dice', 'playmat', 'binder']], ['toys', 'Figures & Games', ['plush', 'figure', 'comic', 'game']], ['licences', 'Licences', null]];
const SORTS = [['low', 'Low stock'], ['rank', 'Level'], ['price', 'Price'], ['name', 'Name']];
export function supplySite(env, web) {
  const {state, sim} = env, cart = new Map();
  let group = 'packs', sort = 0, last = null;
  const owned = (p) => state.licenses.includes(p.id), all = PRODUCTS.filter((p) => !p.crafted);
  const set = (id, n) => { n > 0 ? cart.set(id, Math.min(40, n)) : cart.delete(id); env.redraw(); };
  const add = (id) => { set(id, (cart.get(id) || 0) + 1); env.audio.play('tick'); };
  const lines = () => [...cart].map(([product, cartons]) => ({product, cartons}));
  const cost = (p) => sim.unitCost(p.id) * p.carton;
  const quote = () => { const r = cart.size ? sim.quote(lines()) : {ok: true, total: 0}; return r.ok ? r : {total: 0, reason: r.reason}; };
  const count = () => [...cart.values()].reduce((a, b) => a + b, 0);
  function fill() {
    let n = 0;
    for (const p of all.filter(owned)) { const need = env.cartonsShort(p.id), have = cart.get(p.id) || 0; if (need > have) { n += need - have; cart.set(p.id, Math.min(40, need)); } }
    env.toast(n ? `Added ${plural(n, 'carton')} to your cart` : 'Your labelled shelves are covered', n ? 'good' : 'info'); env.redraw();
  }
  function place() {
    const l = lines();
    if (env.run(sim.order(l), {sound: 'order', text: 'Order placed'})) { last = l; cart.clear(); web.dialog(null); }
  }

  function product(p) {
    const n = cart.get(p.id) || 0, s = env.stockOf(p.id), low = env.isLow(p.id);
    return h('div.w-card.goods', {key: p.id},
      h('div.pic', null, env.bigPic(p.id), low && h('em', {key: 'low'}, 'Low stock')),
      h('div.tags', null, h('span.qty', null, `Qty : ${p.carton}`), h('b.price', null, fmt(cost(p)))),
      h('div.txt', null, h('b.cut', null, `${p.name} (${p.carton})`), h('small', null, `Unit price ${fmt(sim.unitCost(p.id))}`), h('small', {class: low ? 'loss' : ''}, s.labels ? `${s.shelf} of ${s.room} on shelves` : 'No shelf yet', s.back + s.coming > 0 && `, ${s.back + s.coming} in cartons`)),
      h('div.buy', null, n > 0 && h('button.cart.less', {key: '-', type: 'button', 'aria-label': `One carton less of ${p.name}`, 'data-snd': 'none', onclick: () => { set(p.id, n - 1); env.audio.play('tick'); }}, ic('minus', 1.2)),
        h('button.cart', {key: '+', type: 'button', 'aria-label': `Add a carton of ${p.name} to the cart`, 'data-snd': 'none', disabled: n >= 40, onclick: () => add(p.id)}, ic('cart', 1.5), n > 0 && h('b', null, `x${n}`))));
  }
  function licence(p) {
    const ready = state.level >= p.license.level, poor = state.money < p.license.cost;
    return h('div.w-card.licence', {key: `l-${p.id}`, class: ready ? '' : 'far'},
      h('div.pic', null, env.bigPic(p.id)),
      h('div.txt', null, h('b', null, `${p.name} Licence`), h('small', null, 'Buy the licence to unlock this product')),
      h('div.foot', null, h('b.price', null, fmtShort(p.license.cost)),
        ready ? h('button.cart', {type: 'button', 'aria-label': `Buy the ${p.name} licence for ${fmt(p.license.cost)}`, 'data-snd': 'none', disabled: poor, title: poor ? 'Not enough money' : null, onclick: () => env.run(sim.buyLicense(p.id), {sound: 'stamp', text: `You can now order ${p.name}`})}, ic('cart', 1.5)) : h('span.cart.shut', null, ic('lock', 1.1), `Level ${p.license.level}`)));
  }
  function basket() {
    const l = lines(), z = quote(), after = state.money - z.total, coming = state.orders || [];
    return h('div.w-dialog.basket', {role: 'dialog', 'aria-label': 'Your cart'}, h('header', null, h('h2.grow', null, 'Your cart'), h('button.w-x', {type: 'button', 'aria-label': 'Close the cart', onclick: () => web.dialog(null)}, ic('cross', 1.2))),
      h('div.in', null, h('div.stack.tight', {key: 'lines'}, l.length ? l.map((x) => { const p = PRODUCT[x.product]; return h('div.row.line', {key: x.product}, env.porthole(x.product, 'product', '2.8rem'), h('span.grow.cut', null, h('b', null, p.name), h('small', null, `${x.cartons * p.carton} pieces`)), stepper(x.cartons, (v) => set(x.product, v), {max: 40, label: `Cartons of ${p.name}`}), h('b.num', {style: {width: '6rem'}}, fmt(cost(p) * x.cartons))); })
        : none('cart', 'Your cart is empty', 'Add cartons from the page, or let it work out what your shelves need.')),
      h('div.row.wrap', {key: 'tools'}, btn('Fill the gaps', fill, {ic: 'bolt', cls: 'small', title: 'Adds what your labelled shelves are missing'}), last && !l.length && btn('Same as last time', () => { for (const x of last) cart.set(x.product, x.cartons); env.redraw(); }, {key: 'last', cls: 'small'}), l.length > 0 && btn('Empty the cart', () => { cart.clear(); env.redraw(); }, {key: 'clear', cls: 'small'})),
      l.length > 0 && h('div.kv', {key: 'sum'}, h('b', {key: 'g'}, 'Total'), h('b', {key: 'h'}, fmt(z.total)), h('span.mut', {key: 'i'}, 'Left after'), h('span', {key: 'j', class: after < 0 ? 'loss' : ''}, fmt(after))),
      z.reason && l.length > 0 && h('p.sm.loss', {key: 'why'}, z.reason),
      l.length > 0 && btn(after < 0 ? 'Not enough money' : `Check out, ${fmt(z.total)}`, place, {key: 'go', cls: 'go', disabled: after < 0 || !!z.reason, snd: 'none'}),
      coming.length > 0 && h('div.stack.tight', {key: 'way'}, h('h3', null, 'On the way'), coming.map((o, i) => h('div.row.sm', {key: o.id ?? i}, ic('orders', 1.1), h('span.grow', null, o.eta > 60 ? `In ${Math.ceil(o.eta / 60)} min` : o.eta > 1 ? `In ${Math.ceil(o.eta)} s` : 'At the dock'), h('span', null, plural(o.lines.reduce((n, x) => n + (x.cartons || x.qty), 0), 'carton')))))));
  }
  return {
    name: 'Packrat Supply', url: 'www.packrat-supply.ring', cls: 'supply', search: 'Search products',
    badge: () => all.filter((p) => p.license && !owned(p) && state.level >= p.license.level && state.money >= p.license.cost).length,
    enter(part) { group = part || (group === 'licences' ? 'packs' : group); },
    view() {
      const cats = GROUPS.find((g) => g[0] === group)[2], hit = (p) => has(p.name, web.q) && (web.q || !cats || cats.includes(p.cat)), z = quote(), n = count();
      const by = {low: (a, b) => env.isLow(b.id) - env.isLow(a.id) || (env.stockOf(b.id).labels > 0) - (env.stockOf(a.id).labels > 0), rank: (a, b) => (b.license?.level || 0) - (a.license?.level || 0), price: (a, b) => cost(a) - cost(b), name: (a, b) => a.name.localeCompare(b.name)}[SORTS[sort][0]];
      const mine = group === 'licences' && !web.q ? [] : all.filter((p) => owned(p) && hit(p)).sort(by), left = all.filter((p) => !owned(p) && hit(p)).sort((a, b) => a.license.level - b.license.level || a.license.cost - b.license.cost);
      return h('div.w-site', null, h('header.w-head', null, h('div.logo', null, h('span.mark', null, ic('orders', 1.5)), h('span', null, h('b', null, 'Packrat'), h('b.two', null, 'Supply'))),
        h('nav.w-nav-row', null, h('button.w-tab.sort', {type: 'button', title: 'Change the order', onclick: () => { sort = (sort + 1) % SORTS.length; env.redraw(); }}, h('span', null, 'Sort'), h('small', null, SORTS[sort][1])), GROUPS.map(([id, label]) => h('button.w-tab', {key: id, type: 'button', 'aria-pressed': String(id === group && !web.q), onclick: () => { group = id; env.redraw(); web.top(); }}, label))),
        h('div.w-cart', null, h('b', null, fmt(z.total)), h('button.cart', {type: 'button', 'aria-label': `Open the cart, ${plural(n, 'carton')}`, onclick: () => web.dialog(basket)}, ic('cart', 1.6), n > 0 && h('em', null, String(n))))),
      h('div.w-grid.four', null, mine.map(product), left.map(licence)), !mine.length && !left.length && none('search', web.q ? 'No match' : 'You hold every licence', web.q ? 'Try another word.' : 'There is nothing left to buy here.'));
    },
  };
}
