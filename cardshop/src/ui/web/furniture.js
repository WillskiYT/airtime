// The furniture store. One click orders a kit; what already stands in the shop can be boxed up or sold back.
import {h, plural} from '../dom.js';
import {btn, fmt, fmtShort, ic, has, none} from '../kit.js';
import {FURNITURE, FURN} from '../../data/furniture.js';
import {holds} from '../tabs/orders.js';

const GROUPS = [['all', 'Everything'], ['service', 'Counters'], ['shelf', 'Shelves'], ['storage', 'Storage'], ['cards', 'Card tables'], ['play', 'Play tables'], ['machine', 'Machines'], ['decor', 'Decor'], ['mine', 'In my shop']];
const DOES = {recycler: 'Clears away empty cartons', bench: 'Bundles and fuses spare cards', packbot: 'Rips packs while you work', purifier: 'Clears moondust around it', counter: 'Take payments here'};
export function furnitureSite(env, web) {
  const {state, sim, actions} = env;
  let group = 'all', sure = null;
  const kits = () => state.cartons.filter((c) => c.kind === 'furniture');
  const size = (t) => (t.mount === 'wall' ? `Hangs on a wall, ${t.size[0].toFixed(1)} m wide` : `${t.size[0].toFixed(1)} by ${Math.max(0.1, t.size[2]).toFixed(1)} m`);
  function item(t) {
    const locked = state.level < t.level, poor = state.money < t.cost;
    return h('div.w-card.piece', {key: t.id, class: locked ? 'far' : ''}, h('div.pic', null, env.bigPic(t.id, 'furniture')),
      h('div.foot', null, h('span.grow', null, h('b.price', null, fmtShort(t.cost)), h('b.cut', null, t.name), h('small', null, holds(t) || DOES[t.id] || size(t), (holds(t) || DOES[t.id]) && `. ${size(t)}`)),
        locked ? h('span.cart.shut', null, ic('lock', 1.1), `Level ${t.level}`) : h('button.cart', {type: 'button', 'aria-label': `Order ${t.name} for ${fmt(t.cost)}`, 'data-snd': 'none', disabled: poor, title: poor ? 'Not enough money' : null, onclick: () => env.run(sim.order([{furn: t.id, qty: 1}]), {sound: 'order', text: `${t.name} is on its way`})}, ic('cart', 1.5))));
  }
  function mine(f) {
    const t = FURN[f.type], stock = f.slots?.reduce((n, s) => n + (s?.qty || 0), 0) || 0, up = f.cards?.filter(Boolean).length || 0;
    return h('div.w-card.piece', {key: f.uid}, h('div.pic', null, env.bigPic(f.type, 'furniture')),
      h('div.foot', null, h('span.grow', null, h('b.cut', null, t.name), h('small', null, stock || up ? `Holds ${[stock && plural(stock, 'item'), up && plural(up, 'card')].filter(Boolean).join(', ')}` : 'Empty')),
        h('span.row', null, sure === f.uid ? [btn(`Sell for ${fmtShort(t.cost / 2)}`, () => { sure = null; env.run(sim.sell(f.uid), {sound: 'coins', text: `${t.name} sold`}); }, {key: 's', cls: 'bad small', snd: 'none'}), btn('Keep', () => { sure = null; env.redraw(); }, {key: 'k', cls: 'small'})]
          : [btn('Box up', () => env.run(sim.pack(f.uid), {sound: 'drop', text: `${t.name} is boxed up`}), {key: 'b', cls: 'small', snd: 'none'}), btn('Sell', () => { sure = f.uid; env.redraw(); }, {key: 's1', cls: 'small'})])));
  }
  return {
    name: 'Bolt & Beam', url: 'www.boltandbeam.ring', cls: 'furn', search: 'Search furniture', badge: () => kits().length, enter() { sure = null; if (group === 'mine') group = 'all'; },
    view() {
      const k = kits(), own = group === 'mine' && !web.q, list = own ? state.furniture : FURNITURE.filter((t) => has(t.name, web.q) && (web.q || group === 'all' || t.group === group)).sort((a, b) => (state.level < a.level) - (state.level < b.level) || a.level - b.level || a.cost - b.cost);
      return h('div.w-site', null, h('header.w-head', null, h('div.logo', null, h('b.box', null, 'Bolt & Beam'), h('span.tag', null, 'Shelves, tables and counters for small shops')), h('div.promo', null, h('span', null, 'Order online'), h('b', null, 'FREE delivery'))),
        h('nav.w-nav-row.sub', null, GROUPS.map(([id, label]) => h('button.w-tab', {key: id, type: 'button', 'aria-pressed': String(id === group && !web.q), onclick: () => { group = id; sure = null; env.redraw(); web.top(); }}, id === 'mine' ? `${label} (${state.furniture.length})` : label))),
        k.length > 0 && h('div.w-kits', {key: 'kits'}, h('b', null, 'Waiting to be placed'), k.map((c) => h('span.row', {key: c.uid}, env.porthole(c.furn, 'furniture', '2.4rem'), FURN[c.furn].name, btn('Place it', () => { const id = c.uid; web.leave(); actions.placeFurniture(id); }, {cls: 'go small'})))),
        h('div.w-grid.three', {key: own ? 'mine' : 'buy'}, list.map(own ? mine : item)), !list.length && none('search', 'No match', 'Try another word.'));
    },
  };
}
