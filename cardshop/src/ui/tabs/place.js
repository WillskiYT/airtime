// Shop, Crew and Events: the station plan, the people, and what is on tonight.
import {h, clamp, signed, plural, clockText} from '../dom.js';
import {btn, fmt, fmtShort, ic, seg, stepper, none, meter, range, toggle} from '../kit.js';
import {STYLES, STYLE_SLOTS} from '../../data/styles.js';
import {EVENTS, TOURNAMENT_ROUNDS} from '../../data/events.js';
import {TASKS, SKILLS, MAX_SKILL, MAX_CREW} from '../../data/crew.js';
import {CATEGORY_NAMES} from '../../data/products.js';
import {FURN} from '../../data/furniture.js';
import * as L from '../../core/layout.js';

export const swatch = (s) => h('span.swatch', {style: {display: 'block', background: s.slot === 'trim' ? `linear-gradient(90deg,${s.colors[0]} 0 68%,${s.colors[1]} 0)` : `linear-gradient(115deg,${s.colors[0]} 0 48%,${s.colors[1]} 0 80%,${s.colors[2]} 0)`}});
// The station from above, one button for each room and each free spot. `at` is the chosen one, pick(cell) chooses another.
export function stationPlan({state, sim}, at, pick) {
  const spots = sim.moduleQuote().spots, cells = [], every = [...state.modules, ...spots], xs = every.map((m) => m.cx), zs = every.map((m) => m.cz);
  const x0 = Math.min(...xs, -2), x1 = Math.max(...xs, 2), z0 = Math.min(...zs, 0), z1 = Math.max(...zs, 2);
  for (let cz = z1; cz >= z0; cz--) for (let cx = x0; cx <= x1; cx++) {
    const m = L.moduleAt(state, cx, cz), free = spots.some((s) => s.cx === cx && s.cz === cz), key = `${cx}:${cz}`, on = at && at.cx === cx && at.cz === cz ? 'on' : '';
    if (m) cells.push(h('button', {key, type: 'button', class: `${m.kind} ${on}`, onclick: () => pick({cx, cz}), 'aria-label': `${KIND[m.kind]}, column ${cx - x0 + 1}, row ${z1 - cz + 1}`}, cx === 0 && cz === 0 ? h('b', null, 'Front') : h('b', null, `${m.b ? 'B ' : ''}${m.kind === 'shop' ? 'Shop' : 'Stock'}`)));
    else if (free) cells.push(h('button', {key, type: 'button', class: `free ${on}`, onclick: () => pick({cx, cz}), 'aria-label': `Free dock, column ${cx - x0 + 1}, row ${z1 - cz + 1}`}, ic('plus', 1)));
    else cells.push(h('span.far', {key}));
  }
  return h('div.plan', {style: {'grid-template-columns': `repeat(${x1 - x0 + 1},minmax(0,1fr))`}}, cells);
}
const SLOT_NAMES = {wall: 'Walls', floor: 'Floor', trim: 'Trim'}, KIND = {shop: 'Shop floor', storage: 'Stock room'};
export function shopTab(env) {
  const {state, sim} = env;
  let at = null, slot = 'wall', kind = 'shop';
  const same = (a, b) => a && b && a.cx === b.cx && a.cz === b.cz;
  function module(q) {
    const m = at && L.moduleAt(state, at.cx, at.cz);
    if (m) return h('div.box.stack.tight', {key: 'm'}, h('b', null, KIND[m.kind]), m.cx === 0 && m.cz === 0 ? h('p.sm.mut', null, 'The front module holds the entrance, so it always stays a shop.')
      : [h('p.sm.mut', {key: 'p'}, m.kind === 'shop' ? 'Customers walk here.' : 'Only you and your crew go in. Good for racks and cartons.'), btn(m.kind === 'shop' ? 'Turn into a stock room' : 'Turn into shop floor', () => env.run(sim.setModuleKind(m.cx, m.cz, m.kind === 'shop' ? 'storage' : 'shop'), {sound: 'place'}), {key: 'b', cls: 'small', snd: 'none'})]);
    const ready = state.level >= q.level, free = at && q.spots.some((s) => same(s, at));
    return h('div.box.stack.tight', {key: 'n'}, h('b', null, 'Dock a new module'), h('p.sm', null, `${fmtShort(q.cost)} once and ${fmt(q.rent)} rent a day. Six by six metres.`),
      !ready ? h('span.pill', {style: {'justify-self': 'start'}}, ic('lock', 0.95), `Level ${q.level}`) : !free ? h('p.sm.mut', null, 'Pick a dashed spot on the plan.')
        : [seg([['shop', 'Shop floor'], ['storage', 'Stock room']], kind, (v) => { kind = v; env.redraw(); }, 'Use as'), btn(`Dock it for ${fmtShort(q.cost)}`, () => { if (env.run(sim.buyModule(at.cx, at.cz, kind), {text: 'Module docked'})) { at = null; env.redraw(); } }, {cls: 'go small', disabled: state.money < q.cost, snd: 'none'})]);
  }
  function lot() {
    const q = sim.lotQuote(), ready = state.level >= q.level;
    if (q.owned || q.taken) return null;
    return h('div.box.stack.tight', {key: 'lot'}, h('b', null, 'Building B, next door on the right'), h('p.sm', null, `${fmtShort(q.cost)} once and ${fmt(q.rent)} rent a day. A stock room twelve metres long and four wide, with its own entrance and a door at the back of your right wall.`),
      ready ? btn(`Rent it for ${fmtShort(q.cost)}`, () => env.run(sim.leaseLot(), {text: 'Building B is yours'}), {cls: 'go small', disabled: state.money < q.cost, snd: 'none'}) : h('span.pill', {style: {'justify-self': 'start'}}, ic('lock', 0.95), `Level ${q.level}`));
  }
  function styleTile(s) {
    const own = state.stylesOwned.includes(s.id), on = state.style[s.slot] === s.id, locked = state.level < s.level;
    return h('div.tile', {key: s.id, class: `${on ? 'on' : ''} ${locked && !own ? 'dim' : ''}`}, swatch(s), h('span', null, h('b', null, s.name), h('small', null, s.appeal ? `+${s.appeal} appeal` : 'No appeal bonus')),
      h('div.acts', null, on ? h('span.pill.mint', null, ic('check', 0.95), 'In use') : own ? btn('Use it', () => env.run(sim.setStyle(s.slot, s.id)), {cls: 'small', snd: 'none'}) : locked ? h('span.pill', null, ic('lock', 0.95), `Level ${s.level}`)
        : btn(`Buy, ${fmtShort(s.cost)}`, () => { if (env.run(sim.buyStyle(s.id))) env.run(sim.setStyle(s.slot, s.id)); }, {cls: 'go small', disabled: state.money < s.cost, snd: 'none'})));
  }
  return {
    view() {
      const q = sim.moduleQuote(), grid = stationPlan(env, at, (c) => { at = c; env.redraw(); });
      return h('div.pad.stack', {style: {height: '100%'}},
        h('div.stats', null, h('div.stat', null, h('small', null, 'Appeal'), h('b', null, String(Math.round(state.appeal))), h('small', null, 'People pay a little more in a nicer shop')), h('div.stat', null, h('small', null, 'Clean'), h('b', null, `${Math.round((state.cleanliness ?? 1) * 100)}%`), h('small', null, 'Moondust puts people off')), h('div.stat', null, h('small', null, 'Modules'), h('b', null, String(state.modules.length)), h('small', null, `${state.modules.filter((m) => m.kind === 'shop').length} open to customers`))),
        h('h3', null, 'Station plan'), h('div.cols', null, h('div.stack.tight', null, grid, h('span.sm.mut', null, 'The concourse is along the bottom edge.')), h('div.stack.tight', null, module(q), lot())),
        h('div.row.wrap', null, h('h3.grow', null, 'Finishes'), seg(STYLE_SLOTS.map((s) => [s, SLOT_NAMES[s]]), slot, (v) => { slot = v; env.redraw(); }, 'Surface')),
        h('div.tiles', {style: {'--t': '11rem'}}, STYLES.filter((s) => s.slot === slot).map(styleTile)));
    },
  };
}

const SKILL_NAME = {checkout: 'Counter', stock: 'Stocking', cards: 'Cards', clean: 'Cleaning'};
export function crewTab(env) {
  const {state, sim} = env;
  let sure = null;
  const stars = (n) => h('span', {role: 'img', 'aria-label': `${n} of ${MAX_SKILL}`, style: {display: 'inline-flex', gap: '.15rem'}}, [...Array(MAX_SKILL)].map((_, i) => h('i', {key: String(i), style: {width: '.55rem', height: '.55rem', background: i < n ? 'var(--amber)' : 'var(--line2)'}})));
  const skills = (c, train) => h('div.stack.tight', null, SKILLS.map((k) => h('div.row.sm', {key: k}, h('span.grow', null, SKILL_NAME[k]), stars(c.skills[k]), train && c.skills[k] < MAX_SKILL && train(k))));
  function mine(c) {
    const e = state.crew.find((x) => x.id === c.id), taught = e.trainedDay === state.day, only = ['auto', 'rest'].includes(c.task);
    return h('div.tile', {key: c.id}, h('div.row', null, env.portrait(c), h('span.grow', {style: {'min-width': 0}}, h('b', null, c.name), h('small', null, `${fmt(c.wage)} a day`))),
      h('div.box.sm', {style: {padding: '.5rem .7rem'}}, c.status || (c.task === 'rest' ? 'Off today' : 'Ready for the next shift')),
      h('select', {'aria-label': `Job for ${c.name}`, onchange: (ev) => env.run(sim.assign(c.id, ev.target.value), {sound: 'tap'})}, TASKS.map((t) => h('option', {key: t.id, value: t.id, selected: t.id === c.task}, t.name))),
      only ? h('small', null, TASKS.find((t) => t.id === c.task)?.text) : h('label.row.sm.then', null, h('span', null, 'Then'), h('select.grow', {'aria-label': `Second job for ${c.name}`, onchange: (ev) => env.run(sim.assign(c.id, c.task, ev.target.value || null), {sound: 'tap'})}, h('option', {key: 'none', value: '', selected: !c.second}, 'Nothing else'), TASKS.filter((t) => t.id !== c.task && !['auto', 'rest'].includes(t.id)).map((t) => h('option', {key: t.id, value: t.id, selected: t.id === c.second}, t.name)))),
      skills(c, (k) => h('button.link', {type: 'button', 'data-snd': 'none', disabled: taught, style: taught ? {opacity: 0.4} : null, title: taught ? 'One lesson a day is enough' : `Teach ${SKILL_NAME[k].toLowerCase()} for ${fmt(c.wage * 3 * c.skills[k])}`, 'aria-label': `Train ${SKILL_NAME[k]} for ${fmt(c.wage * 3 * c.skills[k])}`, onclick: () => env.run(sim.train(c.id, k), {text: `${c.name} learned something`})}, fmtShort(c.wage * 3 * c.skills[k]))),
      h('div.acts', null, sure === c.id ? [btn('Let them go', () => { sure = null; env.run(sim.fire(c.id), {text: `${c.name} has left`, tone: 'info'}); }, {key: 'y', cls: 'bad small'}), btn('Keep them', () => { sure = null; env.redraw(); }, {key: 'n', cls: 'small'})] : [btn(c.boosted ? 'Bonus paid today' : `Bonus, ${fmt(c.boostCost)}`, () => env.run(sim.boost(c.id), {sound: 'coins', text: `${c.name} will work harder today`}), {key: 'b', cls: 'small', snd: 'none', disabled: c.boosted || c.task === 'rest' || state.money < c.boostCost, title: 'Faster and more skilled for the rest of today'}), btn('Let go', () => { sure = c.id; env.redraw(); }, {key: 'f', cls: 'small dark'})]));
  }
  const applicant = (c) => { const locked = state.level < c.level; return h('div.tile', {key: c.id, class: locked ? 'dim' : ''}, h('div.row', null, env.portrait(c), h('span.grow', {style: {'min-width': 0}}, h('b', null, c.name), h('small', null, `${fmt(c.wage)} a day, carries ${plural(c.carry, 'carton')}`))), h('p.sm', null, c.blurb), skills(c), h('div.acts', null, locked ? h('span.pill', null, ic('lock', 0.95), `Level ${c.level}`) : btn(`Hire for ${fmtShort(c.hire)}`, () => env.run(sim.hire(c.id), {text: `${c.name} joins the crew`}), {cls: 'go small', disabled: state.money < c.hire || state.crew.length >= MAX_CREW, snd: 'none'}))); };
  function rules() {
    const r = state.cardRefill, set = (x) => env.run(sim.setCardRefill(x));
    return h('div.box.stack.tight', null, toggle('Crew may put your cards up for sale', !!r, (v) => set(v ? {minValue: 50, maxValue: 1000, keepOne: true, markup: 5} : null), 'Someone on "Card tables" or "Use judgement" fills empty spots within these limits'),
      r && h('div.cols', null, h('div', null, h('div.row', null, h('span.grow', null, 'Worth at least'), h('b', null, fmt(r.minValue))), range(r.minValue, (v) => set({...r, minValue: Math.min(v, r.maxValue)}), {min: 0, max: 1000, step: 10, label: 'Lowest card value', text: fmt(r.minValue)})),
        h('div', null, h('div.row', null, h('span.grow', null, 'Worth at most'), h('b', null, fmt(r.maxValue))), range(Math.min(r.maxValue, 10000), (v) => set({...r, maxValue: Math.max(v, r.minValue)}), {min: 50, max: 10000, step: 50, label: 'Highest card value', text: fmt(r.maxValue)})),
        h('div', null, h('div.row', null, h('span.grow', null, 'Markup'), h('b', null, signed(r.markup))), range(r.markup, (v) => set({...r, markup: v}), {min: -10, max: 40, label: 'Markup on cards', text: signed(r.markup)})), toggle('Always keep one of each', r.keepOne, (v) => set({...r, keepOne: v}))));
  }
  return {
    view() {
      const all = sim.crewList(), rest = all.filter((c) => !c.hired);
      return h('div.pad.stack', {style: {height: '100%'}}, mineView(all), h('h3', null, 'Looking for work'), h('div.tiles', {style: {'--t': '16rem'}}, rest.map(applicant)));
    },
    // Only the people who already work here, for the phone, which lists applicants its own way.
    mine: () => h('div.pad.stack', {style: {height: '100%'}}, mineView(sim.crewList())),
  };
  function mineView(all) {
    const hired = all.filter((c) => c.hired);
    return [
        h('div.row', null, h('h3.grow', null, `Your crew, ${hired.length} of ${MAX_CREW}`), hired.length > 0 && h('span.sm.mut', null, `${fmt(hired.reduce((n, c) => n + (c.task === 'rest' ? 0 : c.wage), 0))} in wages a day`)),
        hired.length ? h('div.tiles', {style: {'--t': '16rem'}}, hired.map(mine)) : none('crew', 'Nobody works here yet', 'A first helper can stock shelves while you serve, or serve while you stock.'),
        hired.length > 0 && rules()];
  }
}

export function eventsTab(env) {
  const {state, sim, actions} = env;
  const away = (fn, ...a) => { env.ui.close(); fn?.(...a); };
  const seats = () => state.furniture.reduce((n, f) => n + FURN[f.type].seats.length, 0);
  const word = (c) => (c >= 0.3 ? 'Big crowd' : c >= 0.18 ? 'Good crowd' : c > 0 ? 'A few extra' : 'Locals only');
  function ship(s, i) {
    return h('div.tile', {key: `${s.day}:${s.shipId}`, class: i ? '' : 'on'}, h('div.row', null, ic('ship', 1.5), h('span.grow', null, h('b', null, s.name), h('small', null, `${s.day === state.day ? 'Today' : s.day === state.day + 1 ? 'Tomorrow' : `Day ${s.day}`}${s.shipId === 'none' ? '' : s.docked ? ', in port' : `, from ${clockText(s.dockAt)}`}`))),
      h('p.sm', null, s.text), h('div.row.wrap', {style: {gap: '.35rem', 'margin-top': 'auto'}}, h('span.pill', {class: s.crowd >= 0.18 ? 'mint' : ''}, word(s.crowd)), (s.wants || []).map((w) => h('span.pill', {key: w}, CATEGORY_NAMES[w] || w))));
  }
  function event(e) {
    const now = state.event?.id || 'open', on = now === e.id, locked = state.level < e.level, short = seats() < e.seats;
    return h('div.tile', {key: e.id, class: `${on ? 'on' : ''} ${locked ? 'dim' : ''}`}, h('span', null, h('b', null, e.name), h('small', null, e.cost ? `${fmt(e.cost)} a day` : 'Free')), h('p.sm', null, e.text),
      h('div.row.wrap', {style: {gap: '.35rem'}}, Object.keys(e.cats).map((c) => h('span.pill', {key: c}, `More ${CATEGORY_NAMES[c]?.toLowerCase()}`)), e.tournament && h('span.pill.sun', {key: 't'}, `Prize ${fmtShort(e.tournament.prize)}`), e.seats > 0 && h('span.pill', {key: 's', class: short ? 'berry' : ''}, `${e.seats} seats`)),
      h('div.acts', null, on ? h('span.pill.mint', null, ic('check', 0.95), state.event && state.event.day > state.day ? 'Tomorrow' : 'On today') : locked ? h('span.pill', null, ic('lock', 0.95), `Level ${e.level}`) : btn('Host this', () => env.run(sim.setEvent(e.id), {sound: 'stamp', text: `${e.name} is on`}), {cls: 'small', snd: 'none', disabled: short || !!state.event?.on || state.phase === 'closing' || state.money < e.cost, title: short ? `You need ${e.seats} seats` : ''})));
  }
  return {
    view() {
      const e = EVENTS.find((x) => x.id === state.event?.id) || EVENTS[0], fee = state.fee, n = seats(), cup = e.tournament, d = state.duel, high = fee > e.fee * 1.3;
      return h('div.pad.stack', {style: {height: '100%'}}, h('h3', null, 'Ships in port'), h('div.tiles', {style: {'--t': '13rem'}}, env.forecast().slice(0, 3).map(ship)),
        h('div.cols', null, h('div.box.stack.tight', null, h('h3', null, 'Play tables'), n ? [h('div.row', {key: 'f'}, h('span.grow', null, h('b', null, `Fee per match: ${fmt(fee)}`), h('small', {class: high ? 'loss' : ''}, high ? 'Most players will not pay this' : `Players expect about ${fmt(e.fee)} tonight`))), range(clamp(fee, 0, 2000), (v) => { const r = sim.tableFee(v); if (r?.ok === false) env.run(r); else env.redraw(); }, {key: 'r', min: 0, max: 2000, step: 25, label: 'Table fee', text: fmt(fee)}), h('span.sm.mut', {key: 's'}, `${plural(n, 'seat')} in the shop`)] : h('p.sm.mut', null, 'Buy a play table under Furniture and people pay to sit down.')),
          h('div.box.stack.tight', null, h('h3', null, 'Your own duels'), h('span.sm.mut', null, `${plural(d.wins, 'win')}, ${plural(d.losses, 'loss', 'losses')}, ${d.deck.length ? 'deck ready' : 'no deck yet'}`), h('div.row.wrap', null, btn('Practice duel', () => away(actions.practiceDuel), {cls: 'small', ic: 'duel'}), btn('Edit deck', () => away(actions.editDeck), {cls: 'small', ic: 'card'})),
            cup && h('div.stack.tight', {key: 'cup'}, h('b', null, `${e.name}: ${TOURNAMENT_ROUNDS} rounds, prize ${fmtShort(cup.prize)}`), cupLine(cup)))),
        h('h3', null, state.phase === 'report' ? 'Event for tomorrow' : 'Event for today'), h('div.tiles', {style: {'--t': '15rem'}}, EVENTS.map(event)));
      function cupLine(c) {
        const t = state.event?.tour;
        if (t) return t.over ? h('span.sm', null, 'Your run is over for today.') : btn(`Play round ${t.round}`, () => away(actions.startDuel, 'tournament'), {cls: 'go small', ic: 'duel'});
        if (state.phase !== 'open') return h('span.sm.mut', null, `Entry is ${fmt(c.entry)}, once the doors are open.`);
        return btn(`Enter for ${fmt(c.entry)}`, () => env.run(sim.enterTournament(), {sound: 'stamp', text: 'You are in. Play each round from this page'}), {cls: 'go small', snd: 'none', disabled: state.money < c.entry});
      }
    },
  };
}
