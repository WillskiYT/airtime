// The builders. Lot A is the shop itself, which grows by modules; lot B is the building next door; and finishes for both.
import {h, plural} from '../dom.js';
import {btn, fmt, fmtShort, ic, seg} from '../kit.js';
import {STYLES, STYLE_SLOTS} from '../../data/styles.js';
import {stationPlan, swatch} from '../tabs/place.js';
import * as L from '../../core/layout.js';

const SLOT_NAMES = {wall: 'Walls', floor: 'Floor', trim: 'Trim'};
// A little drawing for each kind of job.
const HAMMER = '<svg viewBox="0 0 120 100" aria-hidden="true"><defs><linearGradient id="wk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9a066"/><stop offset="1" stop-color="#8c552a"/></linearGradient><linearGradient id="wk2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef2f5"/><stop offset="1" stop-color="#7d8790"/></linearGradient></defs><g transform="rotate(38 60 50)"><rect x="54" y="26" width="12" height="66" rx="5" fill="url(#wk1)"/><rect x="55.500" y="66" width="9" height="24" rx="4" fill="#e8722c"/><path d="M34 12h38c8 0 14 4 20 11l-5 3c-5-4-9-5-14-5v9H34z" fill="url(#wk2)"/><rect x="26" y="9" width="12" height="24" rx="3" fill="url(#wk2)"/></g></svg>';
const DOOR = '<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="16" y="14" width="88" height="76" fill="#a5967c"/><path d="M16 33h88M16 52h88M16 71h88M38 14v19M74 14v19M26 33v19M92 33v19M38 52v19M26 71v19M92 71v19" stroke="#7d705a" stroke-width="2"/><rect x="33" y="32" width="54" height="58" fill="#1f2226"/><rect x="37" y="37" width="10" height="40" fill="#f3c98a"/><rect x="73" y="37" width="10" height="40" fill="#f3c98a"/><rect x="51" y="36" width="18" height="54" fill="#3d302a"/><rect x="63" y="62" width="5" height="2.500" fill="#e8eaec"/><circle cx="60" cy="23" r="7" fill="#111"/><text x="60" y="27" font-size="11" font-weight="700" text-anchor="middle" fill="#ffd9a0">B</text></svg>';
export function worksSite(env, web) {
  const {state, sim} = env;
  let tab = 'a', slot = 'wall', at = null, kind = 'shop';
  const inB = (m) => m.cx > 0 && !L.lotTaken(state), spots = (b) => sim.moduleQuote().spots.filter((s) => !!s.b === b);

  function dock(b) {
    const q = sim.moduleQuote(), m = at && L.moduleAt(state, at.cx, at.cz), free = at && q.spots.find((s) => s.cx === at.cx && s.cz === at.cz), front = m && m.cx === 0 && m.cz === 0;
    return h('div.w-dialog', {role: 'dialog', 'aria-label': 'Floor plan'}, h('header', null, h('h2.grow', null, 'Floor plan'), h('button.w-x', {type: 'button', 'aria-label': 'Close the floor plan', onclick: () => web.dialog(null)}, ic('cross', 1.2))),
      h('div.in.cols', null, h('div.stack.tight', null, stationPlan(env, at, (c) => { at = c; env.redraw(); }), h('small', null, 'The street runs along the bottom edge. Plus signs can be built on.')),
        h('div.stack', null, m ? [h('h3', {key: 'h'}, m.kind === 'shop' ? 'Shop floor' : 'Stock room'), h('p', {key: 'p'}, front ? 'This part holds the entrance, so it always stays a shop.' : m.kind === 'shop' ? 'Customers walk here.' : 'Only you and your crew go in. Good for racks and cartons.'), !front && btn(m.kind === 'shop' ? 'Turn into a stock room' : 'Turn into shop floor', () => env.run(sim.setModuleKind(m.cx, m.cz, m.kind === 'shop' ? 'storage' : 'shop'), {sound: 'place'}), {key: 'b', snd: 'none'})]
          : [h('h3', {key: 'h'}, 'Build here'), h('p', {key: 'p'}, `${fmt(q.cost)} once and ${fmt(q.rent)} rent a day. ${free?.b ? 'Four' : 'Six'} by six metres.`), seg([['shop', 'Shop floor'], ['storage', 'Stock room']], kind, (v) => { kind = v; env.redraw(); }, 'Use as'),
            state.level < q.level ? h('span.pill', {key: 'l'}, ic('lock', 0.95), `Level ${q.level}`) : btn(free ? `Build it for ${fmtShort(q.cost)}` : 'Pick a plus sign', () => { const c = at; if (env.run(sim.buyModule(c.cx, c.cz, kind), {text: 'Expansion built'})) { at = null; web.dialog(null); } }, {key: 'b', cls: 'go', snd: 'none', disabled: !free || state.money < q.cost})])));
  }
  const plan = (b) => { const s = spots(b); at = s[0] ? {cx: s[0].cx, cz: s[0].cz} : {cx: 0, cz: 0}; web.dialog(() => dock(b)); };
  const card = (key, pic, price, name, note, foot, cls = '') => h('div.w-card.work', {key, class: cls}, h('div.pic', {html: pic}), h('div.txt', null, h('b.price', null, price), h('b.name', null, name), note && h('small', null, note)), h('div.buy', null, foot));
  const shut = (text) => h('span.cart.shut', null, ic('lock', 1.2), text);
  function expansions(b) {
    const q = sim.moduleQuote(), cells = [], old = L.lotTaken(state);
    for (let cz = L.GRID.minZ; cz <= L.GRID.maxZ; cz++) for (let cx = L.GRID.minX; cx <= L.GRID.maxX; cx++) if (b ? cx === L.LOT.cx : old || cx <= 0) cells.push([cx, cz]);
    const built = state.modules.filter((m) => inB(m) === b).length - 2, n = cells.length - 2, ready = state.level >= q.level;
    return [...Array(Math.max(0, n))].map((_, i) => {
      const k = i - built, a = q.ahead[Math.max(0, Math.min(k, q.ahead.length - 1))], name = `Shop Expansion ${b ? 'B' : ''}${i + 1}`;
      if (k < 0) return card(name, HAMMER, 'Built', name, null, h('span.cart.done', null, ic('check', 1.4)), 'done');
      if (k > 0) return card(name, HAMMER, fmtShort(a.cost), name, `Level ${a.level}`, shut(''), 'far');
      return card(name, HAMMER, fmtShort(q.cost), name, `${fmt(q.rent)} rent a day`, ready ? h('button.cart', {type: 'button', 'aria-label': `Buy ${name} for ${fmt(q.cost)}`, disabled: state.money < q.cost, title: state.money < q.cost ? 'Not enough money' : null, onclick: () => plan(b)}, ic('cart', 1.5)) : shut(`Level ${q.level}`));
    });
  }
  const planCard = () => { const n = state.modules.length; return card('plan', '<svg viewBox="0 0 120 100" aria-hidden="true"><rect x="22" y="12" width="76" height="76" rx="3" fill="#1d4f86"/><path d="M34 24h30v26H34zM64 24h22v52H34V50" fill="none" stroke="#dbeaff" stroke-width="2.500"/><path d="M50 76v-9M34 60h10" stroke="#dbeaff" stroke-width="2.500"/></svg>', 'Free', 'Change rooms', `${plural(n, 'room')}, ${state.modules.filter((m) => m.kind === 'shop').length} open to customers`, h('button.cart.blue', {type: 'button', 'aria-label': 'Open the floor plan', onclick: () => { at = {cx: 0, cz: 0}; web.dialog(() => dock(false)); }}, ic('swap', 1.4))); };
  function lotB() {
    const q = sim.lotQuote();
    if (q.taken) return [card('taken', DOOR, 'Not for rent', 'Building B', 'Your shop already fills that side.', shut(''), 'far')];
    return [card('lease', DOOR, q.owned ? 'Yours' : fmtShort(q.cost), 'Building B', q.owned ? 'A door at the back of your right wall leads in.' : `Twelve by four metres next door, ${fmt(q.rent)} rent a day.`,
      q.owned ? h('span.cart.done', null, ic('check', 1.4)) : state.level < q.level ? shut(`Level ${q.level}`) : h('button.cart', {type: 'button', 'aria-label': `Rent building B for ${fmt(q.cost)}`, 'data-snd': 'none', disabled: state.money < q.cost, title: state.money < q.cost ? 'Not enough money' : null, onclick: () => env.run(sim.leaseLot(), {text: 'Building B is yours'})}, ic('cart', 1.5)), q.owned ? 'done' : ''),
    ...(q.owned ? expansions(true) : [1, 2].map((i) => card(`x${i}`, HAMMER, 'Later', `Shop Expansion B${i}`, 'Rent building B first', shut(''), 'far')))];
  }
  function finish(s) {
    const own = state.stylesOwned.includes(s.id), on = state.style[s.slot] === s.id, locked = state.level < s.level && !own;
    return h('div.w-card.work', {key: s.id, class: `${on ? 'done' : ''} ${locked ? 'far' : ''}`}, h('div.pic.sw', null, swatch(s)), h('div.txt', null, h('b.price', null, on ? 'In use' : own ? 'Yours' : fmtShort(s.cost)), h('b.name', null, s.name), h('small', null, s.appeal ? `+${s.appeal} appeal` : 'No appeal bonus')),
      h('div.buy', null, on ? h('span.cart.done', null, ic('check', 1.4)) : own ? h('button.cart.blue', {type: 'button', 'aria-label': `Use ${s.name}`, 'data-snd': 'none', onclick: () => env.run(sim.setStyle(s.slot, s.id), {sound: 'place'})}, 'Use it') : locked ? shut(`Level ${s.level}`)
        : h('button.cart', {type: 'button', 'aria-label': `Buy ${s.name} for ${fmt(s.cost)}`, 'data-snd': 'none', disabled: state.money < s.cost, onclick: () => { if (env.run(sim.buyStyle(s.id))) env.run(sim.setStyle(s.slot, s.id)); }}, ic('cart', 1.5))));
  }
  return {
    name: 'Ringworks', url: 'www.ringworks-build.ring', cls: 'works', enter() { at = null; },
    view() {
      const pick = (id) => { tab = id; env.redraw(); web.top(); };
      return h('div.w-site', null, h('header.w-head', null, h('div.logo', null, h('b', null, 'Ring'), h('b.two', null, 'works'), h('small', null, 'Renovation')), h('nav.w-nav-row', null, [['a', 'Shop Lot A'], ['b', 'Shop Lot B'], ['f', 'Finishes']].map(([id, label]) => h('button.w-tab', {key: id, type: 'button', 'aria-pressed': String(tab === id), onclick: () => pick(id)}, label))), h('div.slogan', null, 'Measure twice, spin once')),
        tab === 'f' && h('div.w-facts', {key: 'facts'}, seg(STYLE_SLOTS.map((s) => [s, SLOT_NAMES[s]]), slot, (v) => { slot = v; env.redraw(); }, 'Surface'), h('span', null, `Appeal ${Math.round(state.appeal)}. People pay a little more in a nicer shop.`)),
        h('div.w-grid.four', {key: tab}, tab === 'a' ? [planCard(), ...expansions(false)] : tab === 'b' ? lotB() : STYLES.filter((s) => s.slot === slot).map(finish)));
    },
  };
}
