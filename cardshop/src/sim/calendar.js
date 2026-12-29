// What is on: visiting ships, event nights, tournaments and contracts.
import {SHIPS, SHIP, EVENTS, EVENT, RIVAL, TOURNAMENT_ROUNDS, CLIENTS, CARD_CLIENTS} from '../data/events.js';
import {PRODUCT} from '../data/products.js';
import {FURN} from '../data/furniture.js';
import {nextUid} from '../core/state.js';
import {fmt} from '../core/money.js';

const AHEAD = 2, MAX_OFFERS = 3, MAX_ACTIVE = 3, DOCKED_FOR = 170;
export const OPEN_AT = 480, CLOSE_AT = 1200;

export function installCalendar(S) {
  const {state, sim, bus, rng, cards, no, yes} = S;

  // Ships ------------------------------------------------------------------------------------------
  S.planShips = () => {
    state.ships = state.ships.filter((s) => s.day >= state.day);
    for (let day = state.day; day <= state.day + AHEAD; day++) {
      if (state.ships.some((s) => s.day === day)) continue;
      const last = state.ships[state.ships.length - 1]?.shipId;
      const list = SHIPS.filter((s) => s.level <= state.level && (s.id === 'none' || s.id !== last)).map((s) => [s.id, s.id === 'none' ? 2.2 : 1 + s.level * 0.04]);
      state.ships.push({day, shipId: day === 1 ? 'none' : rng.weighted(list), dockAt: 570 + rng.int(0, 28) * 10, docked: false});
    }
  };
  S.shipOn = (day) => SHIP[state.ships.find((s) => s.day === day)?.shipId || 'none'];
  S.tickShip = () => {
    const s = state.ships.find((o) => o.day === state.day);
    if (!s || s.docked || s.shipId === 'none' || state.minute < s.dockAt) return;
    s.docked = true;
    bus.emit('ship:dock', {shipId: s.shipId});
    bus.emit('toast', {text: `${SHIP[s.shipId].name} has docked`, tone: 'info'});
  };

  // Footfall in visitors per open minute, split into locals and people off the ship.
  const HOURS = [0.7, 0.8, 0.95, 1.05, 1.3, 1.35, 1, 0.85, 1, 1.2, 1.1, 0.7];
  S.dayVisitors = () => {
    const looks = 1 + 0.35 * (1 - Math.exp(-state.appeal / 50)), range = Math.min(1, S.stockedCats().size / Math.min(9, 1 + state.level * 0.45));
    return (46 + 4.4 * (state.level - 1)) * looks * (0.72 + 0.28 * range) * state.buzz * (1 + 0.12 * state.moves);
  };
  S.footfall = () => {
    const m = state.minute - OPEN_AT, hour = HOURS[Math.max(0, Math.min(11, Math.floor(m / 60)))], base = S.dayVisitors();
    const s = state.ships.find((o) => o.day === state.day), here = s?.docked && state.minute < s.dockAt + DOCKED_FOR;
    return {local: base / 720 * hour * (state.minute > CLOSE_AT - 18 ? 0.2 : 1), ship: here ? base * SHIP[s.shipId].crowd / DOCKED_FOR : 0};
  };

  // Events -----------------------------------------------------------------------------------------
  S.eventNow = () => (state.event?.day === state.day && EVENT[state.event.id]) || EVENT.open;
  // What players expect to pay per match. It creeps up with the shop's name.
  S.usualFee = (e = S.eventNow()) => Math.round(e.fee * (1 + 0.05 * (state.level - 1)) / 25) * 25;
  const rescaleFee = (from, to) => { state.fee = Math.max(0, Math.round(state.fee / from.fee * to.fee / 25) * 25); };
  S.startEvent = () => { if (state.event?.day === state.day && !state.event.on) { state.event.on = true; bus.emit('event:start', {id: state.event.id}); } };
  S.endEvent = () => {
    if (!state.event || state.event.day > state.day) return;
    if (state.event.on) bus.emit('event:end', {id: state.event.id});
    rescaleFee(EVENT[state.event.id], EVENT.open);
    state.event = null;
  };
  const tour = () => (state.event?.day === state.day ? state.event.tour : null);
  S.tournamentOpponent = () => {
    const t = tour();
    if (!t || t.over || (t.who || null) !== S.actor) return no('You are not in a tournament');
    const final = t.round === TOURNAMENT_ROUNDS, skill = Math.min(0.97, 0.25 + 0.14 * t.round + state.level * 0.011);
    return yes({round: t.round, rounds: TOURNAMENT_ROUNDS, opponent: S.makeOpponent(`cup:${state.day}:${t.round}`, final ? RIVAL.name : null, skill, final ? RIVAL.look : null)});
  };
  S.tournamentResult = ({won, draw, left}) => {
    const t = tour(), e = S.eventNow();
    if (!t || t.over || (t.who || null) !== S.actor) return no('You are not in a tournament');
    if (draw && !left) return yes({again: true, round: t.round});        // a drawn round is simply played again
    if (won) { state.duel.wins++; state.duel.rank += 2; S.addXp(20 + state.level * 3); if (++t.round <= TOURNAMENT_ROUNDS) return yes({round: t.round}); }
    else { if (left) S.mood(-0.02); else state.duel.losses++; }
    t.over = true;
    const beaten = t.round - 1, prize = beaten >= TOURNAMENT_ROUNDS ? e.tournament.prize : left ? 0 : Math.round(e.tournament.prize * [0, 0.12, 0.35][beaten]);
    if (prize) S.earn('prize', prize);
    if (beaten >= TOURNAMENT_ROUNDS) { S.stat('cups'); S.mood(0.05); }
    return yes({over: true, champion: beaten >= TOURNAMENT_ROUNDS, prize});
  };

  // Contracts --------------------------------------------------------------------------------------
  const has = (need) => {
    if (need.product) return state.cartons.reduce((n, c) => n + (c.product === need.product && !c.by && !c.contents ? c.qty : 0), 0) + state.furniture.reduce((n, f) => n + f.slots.reduce((k, s) => k + (s?.product === need.product ? s.qty : 0), 0), 0);
    return matching(need).length;
  };
  const matching = (need) => {                                           // cheapest first, never cards from the duel deck
    const out = [];
    for (const key of Object.keys(state.cards)) { const i = cards.cardInfo(key); if (i.element === need.element && i.finish >= need.finish) for (let k = 0; k < S.spare(key); k++) out.push(key); }
    return out.map((k) => [k, S.cardValue({key: k, grade: null})]).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map((e) => e[0]);
  };
  function makeContract() {
    if (state.level >= 5 && rng.chance(0.25)) {
      const c = rng.pick(CARD_CLIENTS), e = rng.pick(cards.ELEMENTS), finish = state.level >= 14 && rng.chance(0.4) ? 2 : 1, qty = rng.int(3, 6);
      return {client: c.name, title: `${e.name} cards ${c.line}`, needs: [{element: e.id, finish, qty, text: `${qty} ${e.name} cards, ${cards.FINISHES[finish].name} or better`}], reward: Math.round(qty * (finish === 2 ? 900 : 380) * rng.range(0.9, 1.2) / 50) * 50, xp: 20 + qty * finish * 5};
    }
    const c = rng.pick(CLIENTS), can = state.licenses.map((id) => PRODUCT[id]).filter((p) => c.wants.includes(p.cat));
    if (!can.length) return null;
    const needs = rng.shuffle(can).slice(0, 1 + (can.length > 2 && rng.chance(0.4))).map((p) => { const qty = Math.max(2, Math.round(p.carton * rng.range(0.4, 1) * (1 + state.level / 22))); return {product: p.id, qty, text: `${qty} x ${p.name}`}; });
    const worth = needs.reduce((n, d) => n + d.qty * S.marketPrice(d.product), 0);
    return {client: c.name, title: `Supplies ${c.line}`, needs, reward: Math.round(worth * rng.range(1.12, 1.3) / 100) * 100, xp: 12 + Math.round(needs.reduce((n, d) => n + d.qty * PRODUCT[d.product].xp, 0) * 0.8)};
  }
  S.contractMorning = () => {
    for (const c of [...state.contracts]) {
      if (c.active && state.day > c.dueDay) { state.contracts.splice(state.contracts.indexOf(c), 1); S.mood(-0.03); bus.emit('contract:late', {id: c.id}); bus.emit('toast', {text: `Too late: ${c.client} went elsewhere`, tone: 'warn'}); }
      else if (!c.active && state.day >= c.expires) state.contracts.splice(state.contracts.indexOf(c), 1);
    }
    if (state.level < 3 || state.contracts.filter((c) => !c.active).length >= MAX_OFFERS || !rng.chance(0.6)) return;
    const c = makeContract();
    if (!c) return;
    state.contracts.push({id: nextUid(state), ...c, active: false, days: 3 + rng.int(0, 2), expires: state.day + 3, dueDay: null});
    bus.emit('contract:new');
  };

  Object.assign(sim, {
    forecast: () => state.ships.filter((s) => s.day >= state.day && s.day <= state.day + AHEAD).map((s) => { const d = SHIP[s.shipId]; return {day: s.day, shipId: s.shipId, name: d.name, text: d.text, crowd: d.crowd, wants: d.wants, dockAt: s.dockAt, docked: s.docked}; }),
    setEvent(id) {
      const e = EVENT[id], day = state.phase === 'report' ? state.day + 1 : state.day;
      if (!e) return no('No such event');
      if (state.level < e.level) return no(`${e.name} unlocks at level ${e.level}`);
      if (state.phase === 'closing') return no('Plan the next one after closing');
      if (state.event?.on) return no('Tonight already has an event');
      const seats = state.furniture.reduce((n, f) => n + FURN[f.type].seats.length, 0);
      if (seats < e.seats) return no(`You need ${e.seats} seats at tables`);
      const was = state.event ? EVENT[state.event.id] : EVENT.open;
      if (state.event?.id === id) return yes({day: state.event.day});
      if (state.money + was.cost < e.cost) return no(`Hosting costs ${fmt(e.cost)}`);
      if (was.cost) S.gain(was.cost, 'event');                           // changing plans before opening costs nothing
      if (e.cost) S.spend(e.cost, 'event');
      if (day === state.day) S.today().running.hosting += e.cost - was.cost;
      state.event = id === 'open' ? null : {id, day, on: false, tour: null, prepaid: day !== state.day ? e.cost : 0};
      rescaleFee(was, e);
      if (state.event && state.phase === 'open') S.startEvent();
      S.stat('events', id === 'open' ? 0 : 1);
      return yes({day});
    },
    tableFee(cents) {
      if (cents === undefined) return yes({fee: state.fee, usual: S.usualFee()});
      if (!Number.isSafeInteger(cents) || cents < 0) return no('Enter a fee');
      if (cents > 20000) return no('Nobody would sit down for that');
      state.fee = cents;
      return yes({fee: cents, usual: S.usualFee()});
    },
    eventList: () => EVENTS.map((e) => ({...e, open: state.level >= e.level, tonight: S.eventNow().id === e.id})),
    enterTournament() {
      const e = S.eventNow();
      if (!e.tournament) return no('There is no tournament today');
      if (state.phase !== 'open') return no('Doors have to be open');
      if (state.event.tour) return no((state.event.tour.who || null) !== S.actor ? 'Someone from this shop is already playing' : state.event.tour.over ? 'You are out of this one' : 'You are already in');
      if (!S.spend(e.tournament.entry, 'event')) return no(`Entry costs ${fmt(e.tournament.entry)}`);
      state.event.tour = {round: 1, over: false, ...(S.actor ? {who: S.actor} : {})};
      return yes({rounds: TOURNAMENT_ROUNDS, prize: e.tournament.prize});
    },
    contracts: () => state.contracts.map((c) => ({...c, needs: c.needs.map((n) => ({...n, have: Math.min(n.qty, has(n))})), ready: c.needs.every((n) => has(n) >= n.qty)})),
    acceptContract(id) {
      const c = state.contracts.find((o) => o.id === id);
      if (!c) return no('That offer is gone');
      if (c.active) return no('You already took this one');
      if (state.contracts.filter((o) => o.active).length >= MAX_ACTIVE) return no(`Finish one first. ${MAX_ACTIVE} at a time`);
      c.active = true; c.dueDay = state.day + c.days;
      return yes({dueDay: c.dueDay});
    },
    fillContract(id) {
      const c = state.contracts.find((o) => o.id === id);
      if (!c) return no('That contract is gone');
      if (!c.active) return no('Accept it first');
      const short = c.needs.find((n) => has(n) < n.qty);
      if (short) return no(`Still short: ${short.text}`);
      for (const n of c.needs) {
        if (!n.product) { for (const k of matching(n).slice(0, n.qty)) S.dropCard(k); continue; }
        let left = n.qty;
        const list = state.cartons.filter((o) => o.product === n.product && !o.by && !o.contents).sort((a, b) => a.qty - b.qty);
        for (const o of list) { const k = Math.min(left, o.qty); if (!k) continue; o.qty -= k; left -= k; if (!o.qty && o.where !== 'held') S.removeCarton(o); else bus.emit('carton:change', {uid: o.uid}); }
        for (const f of state.furniture) f.slots.forEach((s, slot) => { if (left && s?.product === n.product && s.qty) { const k = Math.min(left, s.qty); left -= k; S.slotDelta(f, slot, -k); } });
        S.today().goods += n.qty * S.unitCost(n.product);
      }
      state.contracts.splice(state.contracts.indexOf(c), 1);
      S.earn('contract', c.reward);
      S.addXp(c.xp); S.mood(0.02); S.stat('contracts');
      bus.emit('contract:done', {id});
      return yes({reward: c.reward});
    },
  });
}
