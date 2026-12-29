// The whole shop simulation. No DOM, no three.js. Everything saved lives in `state`; everything else in `sim.runtime`.
import {newGame} from '../core/state.js';
import {createNav} from './nav.js';
import {installMarket, roundPrice} from './market.js';
import {installStock} from './stock.js';
import {installBoxes} from './boxes.js';
import {installCollection} from './collection.js';
import {installWalk} from './walk.js';
import {installCustomers} from './customers.js';
import {installCheckout} from './checkout.js';
import {installCrew} from './crew.js';
import {installEconomy, TOP_RANK} from './economy.js';
import {installCalendar, OPEN_AT, CLOSE_AT} from './calendar.js';
import {installDeals} from './deals.js';
import {installGoals} from './goals.js';
import {installFriends} from './friends.js';

export {GRADE_SERVICES} from '../data/events.js';
const MAX_STEP = 0.1, MOVE_RANK = 22;

// me: a friend's id when this is their copy of someone else's shop. A copy never runs the clock; src/net/guest.js feeds it.
export function createSim({state, bus, rng, cards, me = null}) {
  const run = {customers: [], crew: [], counters: {}, offers: {}, tables: {}, player: null, mates: [], away: new Set()};      // away: friends who have not touched anything for a while
  const sim = {runtime: run};
  const S = {
    state, bus, rng, cards, sim, run, roundPrice, clock: 0,
    no: (reason) => ({ok: false, reason}), yes: (data) => ({ok: true, ...data}),
    stat: (k, n = 1) => { state.stats[k] = (state.stats[k] || 0) + n; },
  };
  const {no, yes} = S;

  // Fields this module adds to the save, filled in for new games and old saves alike.
  const extras = {friends: {}, rules: {}, cardRefill: null, fee: 300, contracts: [], ships: [], bags: {}, carry: {}, moves: 0, buzz: 1, stats: {}, pity: 0, gradeSeq: {}};
  for (const [k, v] of Object.entries(extras)) state[k] ??= structuredClone(v);

  S.nav = createNav(state);
  installFriends(S, me);
  installEconomy(S); installMarket(S); installStock(S); installBoxes(S); installCollection(S); installWalk(S);
  installCustomers(S); installCheckout(S); installCrew(S); installCalendar(S); installDeals(S); installGoals(S);
  S.peopleLayoutChanged = () => { S.syncFurniture(); S.linesLayoutChanged(); S.customersLayoutChanged(); S.crewLayoutChanged(); };
  S.furnitureBusy = (f) => {
    const op = run.counters[f.uid]?.operator;
    if (S.isPlayer(op)) return op === S.me() ? 'Step away from the counter first' : 'Someone is working at that counter';
    const t = run.tables[f.uid];
    if (t && t.seats.some((id) => S.customer(id)?.seated)) return 'People are sitting here';
    return null;
  };

  // Pick up a save from any moment of the day: visitors are gone, so whatever they or the crew carried goes back.
  function wake() {
    for (const f of state.furniture) S.normalise(f);
    for (const c of state.cartons.filter((q) => q.loose)) S.stowLoose(c);
    for (const c of state.cartons) if (c.where === 'held') { const at = S.nav.nearest(c.x, c.z, 4) || {x: 4, z: 2.4}; delete c.by; delete c.who; delete c.open; Object.assign(c, {where: 'floor', rack: null, x: at.x, z: at.z}); S.perch(c); }
    state.cartons = state.cartons.filter((c) => c.kind === 'furniture' || c.qty > 0);
    for (const c of state.cartons) if (c.where === 'floor' && c.y === undefined) S.perch(c);
    for (const bag of Object.values(state.bags)) for (const item of bag) S.returnItem(item, 0, -2);
    for (const load of Object.values(state.carry)) for (const s of load) if (s.qty > 0) S.returnStock(s.product, s.qty, 0, -2);
    state.bags = {}; state.carry = {};
    S.planShips(); S.refreshAppeal(); S.layLines(); S.syncFurniture(); S.today();
    if (state.phase !== 'report') for (const e of state.crew) S.spawnCrew(e, true);
    if (state.phase === 'prep') S.gatherOutside();
  }

  // Clock ------------------------------------------------------------------------------------------
  let nextVisitor = 2, nextShip = 1, slow = 0;
  const visitors = () => run.customers.filter((p) => !p.leaving && p.entered);
  function closing(auto) {
    state.open = false; state.phase = 'closing';
    bus.emit('day:closing');
    if (auto) bus.emit('toast', {text: 'Doors are closed. Last visitors are finishing up', tone: 'info'});
  }
  function arrivals(dt) {
    const f = S.footfall();
    if ((nextVisitor -= dt * f.local) <= 0) { nextVisitor += 0.35 + rng() * 1.3; S.spawn(false); }
    if (f.ship > 0 && (nextShip -= dt * f.ship) <= 0) { nextShip += 0.35 + rng() * 1.3; S.spawn(true); }
  }
  function step(dt) {
    S.clock += dt;
    S.pathBudget();
    S.tickOrders(dt);
    if (state.phase === 'open') {
      state.minute = Math.min(CLOSE_AT, state.minute + dt);
      S.tickShip();
      if (state.minute >= CLOSE_AT) closing(true); else arrivals(dt);
    }
    S.tickCustomers(dt); S.tickTables(dt); S.tickCrew(dt); S.tickMachines(dt); S.tickPurifiers(dt);
    if ((slow += dt) >= 1) { slow = 0; S.balanceLines(); S.checkGoals(); }
  }
  sim.tick = (dt) => {
    if (!(dt > 0)) return;
    for (let left = Math.min(dt, 5); left > 1e-9; left -= MAX_STEP) { const d = Math.min(left, MAX_STEP); S.tickBoxes(d); if (state.phase !== 'report') step(d); }
    if (state.phase === 'report') return;
    state.rngState = rng.state;
  };

  function morning() {
    state.minute = OPEN_AT; state.phase = 'prep'; state.open = false;
    nextVisitor = 0.4; nextShip = 0.5;
    S.newDay();
    if (state.event?.day === state.day && state.event.prepaid) S.today().running.hosting += state.event.prepaid;
    S.collectBills(); S.marketDay(); S.applyRules(); S.planShips(); S.contractMorning(); S.gradeMorning(); S.relief();
    for (const e of state.crew) S.spawnCrew(e, false);
    S.gatherOutside();
    S.checkGoals();
  }

  Object.assign(sim, {
    setOpen(open) {
      if (open) {
        if (state.phase === 'open') return no('The shop is already open');
        if (state.phase === 'report') return no('Start the next day first');
        if (state.minute >= CLOSE_AT) return no('It is too late to open today');
        if (!S.counters().length) return no('You need a counter first');
        state.open = true; state.phase = 'open';
        S.stat('opened');
        S.startEvent();
        bus.emit('day:open');
        return yes();
      }
      if (state.phase !== 'open') return no('The shop is already closed');
      closing(false);
      return yes();
    },
    finishDay() {
      if (state.phase === 'report') return no('Today is already done');
      if (state.phase === 'open') return no('Close the shop first');
      const n = visitors().length;
      if (n) return no(n === 1 ? 'One visitor is still inside' : `${n} visitors are still inside`);
      for (const p of [...run.customers]) { S.freeSeat(p); S.leaveLine(p); if (p.bag.length) S.emptyBag(p); }
      run.customers.length = 0;
      for (const k of Object.keys(run.offers)) delete run.offers[k];
      for (const p of run.crew) S.crewDrop(p);
      run.crew.length = 0;
      for (const c of Object.values(run.counters)) if (!S.isPlayer(c.operator)) c.operator = null;
      state.phase = 'report'; state.open = false;
      S.stat('days');
      const report = S.closeBooks();
      S.endEvent();
      S.checkGoals();
      state.rngState = rng.state;
      bus.emit('day:end', {report});
      return yes({report});
    },
    startNextDay() {
      if (state.phase !== 'report') return no('Finish today first');
      state.day++;
      morning();
      state.rngState = rng.state;
      bus.emit('day:start');
      return yes({day: state.day});
    },

    canRelocate() {
      const bonus = {footfall: 12, xp: 10, start: 60000 * (state.moves + 1), text: 'For good: 12% more visitors, 10% more XP and a bigger starting fund'};
      const why = state.level < MOVE_RANK ? `Busier stations want a shop of level ${MOVE_RANK}` : state.loan > 0 ? 'Pay off your loan first' : state.bills.rent + state.bills.power + state.bills.wages > 0 ? 'Pay your bills first' : state.phase === 'open' || state.phase === 'closing' ? 'Finish the day first' : null;
      return why ? {ok: false, reason: why, bonus} : {ok: true, reason: '', bonus};
    },
    // Start again on a busier station. Cards, slabs, crew, styles and records come along; the shop itself does not.
    relocate() {
      const can = sim.canRelocate();
      if (!can.ok) return no(can.reason);
      for (const f of state.furniture) for (const c of f.cards) if (c) S.returnRef(c);
      for (const f of state.furniture) for (const k of f.extra?.out || []) S.gainCard(k);
      for (const c of state.cartons) { for (const k of c.contents?.cards || []) if (k) S.returnRef(k); for (const k of c.contents?.extra?.out || []) S.gainCard(k); }
      for (const p of run.crew) S.crewDrop(p);
      run.crew.length = 0; run.customers.length = 0;
      const oldF = state.furniture.map((f) => f.uid), oldC = state.cartons.map((c) => c.uid);
      const fresh = newGame({shopName: state.shopName, seed: state.seed}), shift = state.uid;
      for (const o of [...fresh.furniture, ...fresh.cartons]) o.uid += shift;
      state.moves++;
      for (const k of ['minute', 'open', 'phase', 'xp', 'level', 'cleanliness', 'modules', 'licenses', 'prices', 'furniture', 'cartons', 'orders', 'event', 'bills', 'loan', 'dust', 'reviews']) state[k] = fresh[k];
      Object.assign(state, {uid: shift + fresh.uid, money: fresh.money + can.bonus.start, rules: {}, fee: 300, contracts: [], ships: [], bags: {}, carry: {}, buzz: 1, day: state.day + 1});
      for (const e of state.crew) { e.task = 'rest'; e.worked = false; }
      for (const uid of oldF) bus.emit('furniture:remove', {uid});
      for (const uid of oldC) bus.emit('carton:remove', {uid});
      for (const f of state.furniture) S.normalise(f);
      S.nav.rebuild(); S.syncFurniture(); S.layLines(); S.refreshAppeal();
      bus.emit('module', {cx: 0, cz: 0, kind: 'shop'});
      for (const f of state.furniture) bus.emit('furniture:add', {uid: f.uid});
      for (const c of state.cartons) bus.emit('carton:add', {uid: c.uid});
      morning();
      bus.emit('day:start');
      return yes({bonus: can.bonus});
    },
    nav: {path: (a, b) => S.nav.path(a, b), blocked: (x, z, r) => S.nav.blocked(x, z, r)},
    clockInfo: () => ({opens: OPEN_AT, closes: CLOSE_AT, inside: visitors().length, capacity: S.capacity(), visitorsToday: Math.round(S.dayVisitors()) + S.earlyBirds()}),
    topRank: TOP_RANK,
  });
  Object.defineProperty(sim, '_test', {value: S, enumerable: false});    // the test suite looks inside; nothing else should
  if (S.copy) S.nav.rebuild(); else wake();
  return sim;
}
