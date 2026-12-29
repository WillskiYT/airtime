// The price guide: what everything goes for today, how that moved since yesterday, and the last thirty days behind each price.
import {h, plural, signed} from '../dom.js';
import {btn, fmt, ic, has, none} from '../kit.js';
import {PRODUCTS, PRODUCT} from '../../data/products.js';
import {SETS} from '../../data/sets.js';

const GROUPS = [['packs', 'Booster Packs', ['pack', 'boosterbox', 'deck']], ['gear', 'Accessories', ['sleeves', 'deckbox', 'dice', 'playmat', 'binder']], ['toys', 'Figures', ['plush', 'figure']], ['others', 'Others', ['comic', 'game', 'bulk']], ['cards', 'Cards'], ['demand', 'Demand']];
// Thirty days as a line that is green where it rose, red where it fell and grey where it stood still. Only numbers go into the markup.
export function priceChart(hist, today, money = (v) => fmt(Math.round(v))) {
  const v = hist.filter(Number.isFinite), W = 720, H = 330, L = 78, R = 74, T = 18, B = 42;
  if (!v.length) return null;
  const lo0 = Math.min(...v), hi0 = Math.max(...v), room = Math.max((hi0 - lo0) * 0.18, hi0 * 0.03, 1), lo = Math.max(0, lo0 - room), hi = hi0 + room;
  const x = (i) => L + (v.length < 2 ? 0.5 : i / (v.length - 1)) * (W - L - R), y = (c) => T + (hi - c) / (hi - lo) * (H - T - B), n = (k) => k.toFixed(1);
  let s = '';
  for (let i = 0; i <= 5; i++) { const c = lo + (hi - lo) * i / 5; s += `<path class="grid" d="M${L} ${n(y(c))}H${W - R}"/><text x="${L - 10}" y="${n(y(c) + 5)}" text-anchor="end">${money(c)}</text>`; }
  const every = Math.max(1, Math.ceil(v.length / 10)), first = today - v.length + 1;
  v.forEach((_, i) => { if ((v.length - 1 - i) % every === 0) s += `<text x="${n(x(i))}" y="${H - 18}" text-anchor="middle">${first + i}</text>`; });
  s += `<text class="ax" x="${L - 10}" y="${H - 18}" text-anchor="end">Day</text>`;
  for (let i = 1; i < v.length; i++) s += `<path class="${v[i] > v[i - 1] ? 'up' : v[i] < v[i - 1] ? 'down' : 'flat'}" d="M${n(x(i - 1))} ${n(y(v[i - 1]))}L${n(x(i))} ${n(y(v[i]))}"/>`;
  v.forEach((c, i) => { s += `<circle cx="${n(x(i))}" cy="${n(y(c))}" r="${v.length > 20 ? 3.4 : 4.4}"/>`; });
  s += `<text class="now" x="${n(x(v.length - 1) + 11)}" y="${n(y(v.at(-1)) + 5)}">${money(v.at(-1))}</text>`;
  return h('div.w-chart', {role: 'img', 'aria-label': `Price over ${v.length} days, from ${money(v[0])} to ${money(v.at(-1))}`, html: `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}</svg>`});
}
export function guideSite(env, web) {
  const {state, sim, cards} = env;
  let group = 'packs';
  const pct = (v) => `${Math.round(v)}%`;
  const move = (x) => { const d = x.hist.length > 1 ? x.hist.at(-1) - x.hist.at(-2) : 0; return h('span.move', {class: d > 0 ? 'up' : d < 0 ? 'down' : ''}, ic(d > 0 ? 'up' : d < 0 ? 'down' : 'flat', 1), `${d > 0 ? '+' : d < 0 ? '-' : ''}${(x.money || fmt)(Math.abs(d))}`); };
  function goods() {
    const cats = GROUPS.find((g) => g[0] === group)[2];
    return PRODUCTS.filter((p) => (web.q ? has(p.name, web.q) : cats?.includes(p.cat))).map((p) => ({id: p.id, name: p.name, price: sim.marketPrice(p.id), hist: env.history(p.id), pic: () => env.bigPic(p.id), product: p.id, sub: state.prices[p.id] && (state.licenses.includes(p.id) || p.crafted) ? `Yours ${fmt(state.prices[p.id])}` : ''}));
  }
  // The album can hold hundreds of cards, so only the dearest are listed until a search narrows it down.
  const own = () => Object.keys(state.cards).filter((k) => state.cards[k] > 0 && has(env.info(k).name, web.q)).map((k) => ({k, v: env.worth(k)})).sort((a, b) => b.v - a.v).slice(0, 60)
    .map(({k, v}) => ({id: k, name: env.info(k).name, price: v, hist: sim.cardHistory({key: k, grade: null, uid: null}), pic: () => env.cardPic(k, {w: 200, cls: 'card'}), sub: `${env.finish(env.info(k).finish)}, you own ${state.cards[k]}`}));
  const demand = () => [...SETS.map((s) => ({id: s.id, name: `${s.name} cards`, pic: () => h('span.set', {style: {background: `linear-gradient(150deg,${s.colors[0]},${s.colors[2] || s.colors[1]})`}})})), ...cards.ELEMENTS.map((e) => ({id: e.id, name: `${e.name} cards`, pic: () => h('span.set.el', null, env.element(e.id, 3.2))}))]
    .map((x) => { const c = state.market.cards[x.id]; return c && {...x, price: c.price, hist: c.hist, money: pct, sub: 'Against a normal week'}; }).filter(Boolean);
  const card = (x, open = true) => h('div.w-card.quote', {key: x.id}, h('div.pic', null, x.pic()), h('div.txt', null, h('b.cut', null, x.name), h('small', null, x.sub || ' ')),
    h('div.foot', null, h('b.price', null, (x.money || fmt)(x.price)), move(x), open && h('button.cart', {type: 'button', 'aria-label': `Price history of ${x.name}`, onclick: () => web.dialog(() => history(find(x.id) || x))}, ic('market', 1.4))));
  const list = () => (group === 'demand' && !web.q ? demand() : group === 'cards' ? own() : goods());
  const find = (id) => list().find((x) => x.id === id);
  function history(x) {
    const mine = x.product && (state.licenses.includes(x.product) || PRODUCT[x.product].crafted), pane = mine && env.price.target?.product === x.product && env.price.pane();
    return h('div.w-pair', null, card(x, false), h('div.w-dialog.hist', {role: 'dialog', 'aria-label': `Price history of ${x.name}`}, h('header', null, h('h2.grow', null, pane ? 'Your price' : 'Price History'), h('button.w-x', {type: 'button', 'aria-label': 'Close the price history', onclick: () => { env.price.set(null); web.dialog(null); }}, ic('cross', 1.2))),
      h('div.in', null, pane || [priceChart(x.hist, state.day, x.money), mine && h('div.row', {key: 'set'}, h('span.grow', null, state.prices[x.product] ? `You sell it for ${fmt(state.prices[x.product])}, ${signed((state.prices[x.product] / x.price - 1) * 100) || 'level'} on the market` : 'You have not set a price yet'), btn('Set your price', () => { env.price.set({product: x.product}); env.redraw(); env.layer.querySelector('.pricebox')?.focus(); }, {cls: 'go'}))])));
  }
  return {
    name: 'TallyDeck', url: 'www.tallydeck.ring', cls: 'guide', search: 'Search prices',
    view() {
      const l = list(), news = state.market.news || [];
      return h('div.w-site', null, h('header.w-head', null, h('div.logo', null, h('span.mark', null, ic('market', 1.5)), h('b', null, 'TallyDeck')), h('nav.w-nav-row', null, GROUPS.map(([id, label]) => h('button.w-tab', {key: id, type: 'button', 'aria-pressed': String(id === group && !(web.q && id !== 'cards')), onclick: () => { group = id; env.redraw(); web.top(); }}, label)))),
        news.length > 0 && h('div.w-news', {key: 'news'}, news.map((n) => h('div.row', {key: n.title}, h('span.move', {class: n.effect > 0 ? 'up' : 'down'}, ic(n.effect > 0 ? 'up' : 'down', 1), signed(n.effect * 100)), h('b', null, n.title), h('span.grow', null, n.text), h('small', null, plural(n.left, 'day'))))),
        h('div.w-grid.four', {key: group}, l.map((x) => card(x))), !l.length && none(group === 'cards' ? 'card' : 'search', group === 'cards' && !web.q ? 'No cards yet' : 'No match', group === 'cards' && !web.q ? 'Rip a pack and your cards appear here with their prices.' : 'Try another word.'));
    },
  };
}
