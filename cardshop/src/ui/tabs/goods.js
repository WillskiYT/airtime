// Prices, Licences and Market: what things are worth and what may be sold.
import {h, pct, signed, plural} from '../dom.js';
import {btn, fmt, fmtShort, ic, seg, search, has, none, meter, range, spark, trend} from '../kit.js';
import {PRODUCTS, PRODUCT, CATEGORY_NAMES} from '../../data/products.js';
import {FURN} from '../../data/furniture.js';
import {SETS} from '../../data/sets.js';

export function pricesTab(env) {
  const {state, sim} = env;
  let view = 'goods', q = '', order = 'shelf', shown = 60;
  const pick = (target) => { env.price.set(target); env.redraw(); env.layer.querySelector('.pricebox')?.focus(); };
  const same = (t) => { const c = env.price.target; return !!c && (t.product ? c.product === t.product : c.furn === t.furn && c.slot === t.slot); };
  const CATS = () => [...new Set(PRODUCTS.filter((p) => state.licenses.includes(p.id) || state.prices[p.id]).map((p) => p.cat)), 'card'];
  const catName = (c) => (c === 'card' ? 'Single cards' : CATEGORY_NAMES[c]);
  const setRule = (cat, rule, quiet) => { const r = sim.setPriceRule(cat, rule); if (!quiet) env.run(r, {sound: 'price'}); else env.redraw(); };
  const chanceCell = (p) => h('span.row', {style: {gap: '.45rem'}}, h('span.grow', null, meter(p, p > 0.6 ? 'var(--green)' : p > 0.3 ? 'var(--amber)' : 'var(--red)')), h('span.sm', {style: {'min-width': '2.4rem', 'text-align': 'right'}}, pct(p)));

  function goods() {
    const list = PRODUCTS.filter((p) => (state.licenses.includes(p.id) || env.stockOf(p.id).total) && has(p.name, q)).map((p) => {
      const mk = sim.marketPrice(p.id), now = state.prices[p.id] || 0;
      return {p, mk, now, over: now ? (now / mk - 1) * 100 : 0, chance: now ? env.chance({product: p.id}, now) : 0, on: env.stockOf(p.id).shelf};
    });
    const by = {shelf: (a, b) => (b.on > 0) - (a.on > 0), name: (a, b) => a.p.name.localeCompare(b.p.name), over: (a, b) => b.over - a.over, chance: (a, b) => a.chance - b.chance}[order];
    list.sort(by);
    if (!list.length) return none('prices', 'No match', 'Try another word.');
    return h('div.scroll.list', null,
      h('div.item.p-row.headrow', {key: 'head'}, h('span', null), h('span', null, 'Product'), h('span.num.opt', null, 'Market'), h('span.num', null, 'Yours'), h('span.num', null, 'Markup'), h('span', null, 'Buyers')),
      list.map((x) => h('button.item.p-row', {key: x.p.id, type: 'button', 'aria-pressed': String(same({product: x.p.id})), onclick: () => pick({product: x.p.id})}, env.porthole(x.p.id),
        h('span.n', null, h('b', null, x.p.name), h('small', null, x.on ? `${x.on} on shelves` : 'Not on a shelf')), h('span.num.opt', null, fmt(x.mk)), h('b.num', null, x.now ? fmt(x.now) : 'Not set'),
        h('span.num', {class: x.now && (x.over > 30 || x.over < 0) ? 'loss' : ''}, x.now ? signed(x.over) : ''), x.now ? chanceCell(x.chance) : h('span', null))));
  }
  function singles() {
    const list = [];
    for (const f of state.furniture) if (!FURN[f.type].notForSale) f.cards?.forEach((c, slot) => { if (c) list.push({f, slot, c, v: sim.cardValue(c)}); });
    const m = list.filter((x) => has(env.refName(x.c), q)).sort((a, b) => b.v - a.v);
    if (!m.length) return none('card', list.length ? 'No match' : 'No single cards for sale', list.length ? 'Try another word.' : 'Put a card up on a card table and it will be listed here.');
    return h('div.scroll.list', {onscroll: (e) => { const el = e.currentTarget; if (shown < m.length && el.scrollTop + el.clientHeight > el.scrollHeight - 300) { shown += 60; env.redraw(); } }},
      h('div.item.p-row.headrow', {key: 'head'}, h('span', null), h('span', null, 'Card'), h('span.num.opt', null, 'Worth'), h('span.num', null, 'Yours'), h('span.num', null, 'Markup'), h('span', null, 'Buyers')),
      m.slice(0, shown).map((x) => h('button.item.p-row', {key: `${x.f.uid}:${x.slot}`, type: 'button', 'aria-pressed': String(same({furn: x.f.uid, slot: x.slot})), onclick: () => pick({furn: x.f.uid, slot: x.slot})},
        h('span', {style: {width: '2.1rem', 'justify-self': 'center'}}, env.cardPic(x.c.key, {grade: x.c.grade, w: 120, cls: 'card'})),
        h('span.n', null, h('b', null, env.refName(x.c)), h('small', null, `${env.finish(env.info(x.c.key).finish)}, ${FURN[x.f.type].name}`)), h('span.num.opt', null, fmt(x.v)), h('b.num', null, fmt(x.c.price)),
        h('span.num', null, signed((x.c.price / x.v - 1) * 100)), chanceCell(env.chance({ref: x.c}, x.c.price)))));
  }
  function rules() {
    const any = CATS();
    const all = (rule) => { for (const c of any) setRule(c, rule, true); env.run({ok: true}, {sound: 'price', text: rule ? `Every category follows market ${signed(rule.markup)}` : 'Rules are off'}); };
    return h('div.pad.stack', null,
      h('p.mut', null, 'A rule keeps a whole category at a set markup. It applies now and again every morning, after the market moves. Prices you set by hand hold until then.'),
      h('div.row.wrap', null, btn('All at +10%', () => all({markup: 10, round: 'quarter'}), {cls: 'small'}), btn('All at +15%', () => all({markup: 15, round: 'quarter'}), {cls: 'small'}), btn('Turn all off', () => all(null), {cls: 'small'})),
      h('div.tiles', {style: {'--t': '19rem'}}, any.map((c) => {
        const r = state.rules[c], cur = r || {markup: 15, round: 'quarter'};
        const p = c === 'card' ? null : PRODUCTS.find((x) => x.cat === c && state.licenses.includes(x.id)), now = p && state.prices[p.id];
        return h('div.tile', {key: c, class: r ? 'on' : ''},
          h('button.switch', {type: 'button', role: 'switch', 'aria-checked': String(!!r), onclick: () => setRule(c, r ? null : cur)}, h('b.grow', null, catName(c)), h('span.knob')),
          r && h('div.row', null, h('b', {style: {width: '3.2rem'}}, signed(r.markup)), range(r.markup, (v) => { setRule(c, {...r, markup: v}, true); }, {min: -10, max: 60, label: `Markup for ${catName(c)}`, text: signed(r.markup)})),
          r && seg([['none', 'Exact'], ['quarter', 'To .25'], ['whole', 'To 1.00']], r.round, (v) => setRule(c, {...r, round: v}), 'Rounding'),
          p && now && h('span.sm.mut', null, `${p.name}: ${fmt(now)}, ${pct(env.chance({product: p.id}, now))} buy`));
      })));
  }
  const table = () => h('div.main', {key: 'table'},
      h('div.tools', null, seg([['goods', 'Products'], ['cards', 'Single cards'], ['rules', 'Rules']], view, (v) => { view = v; q = ''; env.redraw(); }, 'Show'),
        view !== 'rules' && search(q, (v) => { q = v; shown = 60; env.redraw(); }),
        view === 'goods' && h('select', {'aria-label': 'Sort by', onchange: (e) => { order = e.target.value; env.redraw(); }}, [['shelf', 'On shelves first'], ['over', 'Highest markup'], ['chance', 'Fewest buyers'], ['name', 'Name']].map(([v, n]) => h('option', {key: v, value: v, selected: v === order}, n)))),
      h('div', {key: view, style: {display: 'grid', 'min-height': 0}}, view === 'goods' ? goods() : view === 'cards' ? singles() : rules()));
  return {
    enter: () => {}, key: (e) => view !== 'rules' && env.price.key(e),
    view: () => { const pane = view !== 'rules' && env.price.pane(); return h('div.split', {class: pane ? 'slim' : 'solo'}, table(), pane); },
  };
}

export function licencesTab(env) {
  const {state, sim} = env;
  let show = 'next';
  const have = (p) => state.licenses.includes(p.id);
  const open = (p) => !have(p) && state.level >= p.license.level;
  function tile(p) {
    const own = have(p), ready = open(p), per = sim.marketPrice(p.id) - sim.unitCost(p.id);
    return h('div.tile', {key: p.id, class: !own && !ready ? 'dim' : ''},
      h('div.row', null, env.porthole(p.id, 'product', '4rem'), h('span.grow', null, h('b', null, p.name), h('small', null, CATEGORY_NAMES[p.cat]))),
      h('span.sm', null, `Costs ${fmt(sim.unitCost(p.id))}, market ${fmt(sim.marketPrice(p.id))}. Earns about ${fmtShort(per * p.carton)} per carton at market.`),
      h('div.acts', null, own ? h('span.pill.mint', null, ic('check', 0.95), 'Yours') : !ready ? h('span.pill', null, ic('lock', 0.95), `Level ${p.license.level}, ${fmtShort(p.license.cost)}`)
        : btn(`Buy for ${fmtShort(p.license.cost)}`, () => env.run(sim.buyLicense(p.id), {sound: 'stamp', text: `You can now order ${p.name}`}), {cls: 'go small', disabled: state.money < p.license.cost, snd: 'none'})));
  }
  return {
    badge: () => PRODUCTS.filter((p) => p.license && open(p) && state.money >= p.license.cost).length,
    view() {
      const all = PRODUCTS.filter((p) => !p.crafted), lic = all.filter((p) => p.license);
      const list = show === 'own' ? all.filter(have) : show === 'next' ? lic.filter((p) => !have(p) && p.license.level <= state.level + 4) : lic.filter((p) => !have(p));
      list.sort((a, b) => (a.license?.level || 0) - (b.license?.level || 0));
      return h('div', {style: {display: 'grid', 'grid-template-rows': 'auto minmax(0,1fr)', height: '100%'}},
        h('div.tools', null, seg([['next', 'Now and soon'], ['all', 'Everything left'], ['own', `Yours (${state.licenses.length})`]], show, (v) => { show = v; env.redraw(); }, 'Show')),
        h('div.pad', null, list.length ? h('div.tiles', null, list.map(tile)) : none('licences', 'You hold every licence', 'There is nothing left to buy here.')));
    },
  };
}

export function marketTab(env) {
  const {state, sim, cards} = env;
  let view = 'goods', q = '', order = 'move';
  const move = (hist) => (hist.length > 1 ? hist.at(-1) / hist[Math.max(0, hist.length - 8)] - 1 : 0);
  function rows() {
    if (view === 'goods') return PRODUCTS.filter((p) => !p.crafted && has(p.name, q)).map((p) => ({id: p.id, name: p.name, sub: state.licenses.includes(p.id) ? CATEGORY_NAMES[p.cat] : `Level ${p.license.level} licence`, hist: env.history(p.id), price: sim.marketPrice(p.id), icon: () => env.porthole(p.id), click: state.licenses.includes(p.id) ? () => env.ui.openPrice({product: p.id}) : null}));
    // The binder can hold 864 different cards, so only the ones worth watching are listed until a search narrows it down.
    const own = Object.keys(state.cards).filter((k) => state.cards[k] > 0 && has(env.info(k).name, q)).map((k) => ({k, v: env.worth(k)})).sort((a, b) => b.v - a.v).slice(0, 60);
    return own.map(({k, v}) => ({id: k, name: env.info(k).name, sub: `${env.finish(env.info(k).finish)}, you own ${state.cards[k]}`, hist: sim.cardHistory({key: k, grade: null, uid: null}), price: v, icon: () => h('span', {style: {width: '2.1rem', 'justify-self': 'center'}}, env.cardPic(k, {w: 120, cls: 'card'}))}));
  }
  const index = (id, name, el) => { const c = state.market.cards[id]; return c && h('div.row.sm', {key: id}, el, h('span.grow.cut', null, name), h('span', {style: {width: '4rem'}}, spark(c.hist.slice(-14), {hgt: 20})), trend(c.price, 100)); };
  return {
    view() {
      const list = rows(), news = state.market.news || [];
      list.sort({move: (a, b) => Math.abs(move(b.hist)) - Math.abs(move(a.hist)), price: (a, b) => b.price - a.price, name: (a, b) => a.name.localeCompare(b.name)}[order]);
      return h('div.split', null, h('div.main', null,
        h('div.tools', null, seg([['goods', 'Products'], ['cards', 'Your cards']], view, (v) => { view = v; q = ''; env.redraw(); }, 'Show'), search(q, (v) => { q = v; env.redraw(); }),
          h('select', {'aria-label': 'Sort by', onchange: (e) => { order = e.target.value; env.redraw(); }}, [['move', 'Biggest moves'], ['price', 'Highest price'], ['name', 'Name']].map(([v, n]) => h('option', {key: v, value: v, selected: v === order}, n)))),
        h('div.scroll.list', null, list.map((x) => h(x.click ? 'button.item.m-row' : 'div.item.m-row', {key: x.id, type: x.click ? 'button' : null, onclick: x.click, title: x.click ? 'Set your price' : null}, x.icon(), h('span.n', null, h('b', null, x.name), h('small', null, x.sub)),
          h('span.opt', null, spark(x.hist.slice(-14))), h('b.num', null, fmt(x.price)), h('span', {style: {'justify-self': 'end'}}, trend(x.price, x.hist[Math.max(0, x.hist.length - 8)])))),
        !list.length && none('market', view === 'cards' ? 'No cards yet' : 'No match', view === 'cards' ? 'Rip a pack and your cards appear here with their prices.' : 'Try another word.'))),
      h('div.aside', null, h('h3', null, 'Station news'),
        news.length ? news.map((n) => h('div.stack.tight', {key: n.title}, h('b', null, n.title), h('span.sm', null, n.text), h('span.pill', {class: n.effect > 0 ? 'mint' : 'berry', style: {'justify-self': 'start'}}, ic(n.effect > 0 ? 'up' : 'down', 0.9), `${signed(n.effect * 100)} for ${plural(n.left, 'day')}`))) : h('p.sm.mut', null, 'Nothing is moving prices today.'),
        h('h3', {style: {'margin-top': '.6rem'}}, 'Card demand'), h('p.sm.mut', null, 'Against a normal week'),
        h('div.stack.tight', null, SETS.map((s) => index(s.id, s.name, h('span', {style: {width: '.8rem', height: '1.1rem', background: s.colors[0]}}))), cards.ELEMENTS.map((e) => index(e.id, e.name, env.element(e.id, 0.75))))));
    },
  };
}
