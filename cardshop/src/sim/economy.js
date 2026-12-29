// Money in and out, ranks, bills, the loan, and the day report.
import {PRODUCTS, PRODUCT} from '../data/products.js';
import {FURNITURE} from '../data/furniture.js';
import {STYLES} from '../data/styles.js';
import {CREW} from '../data/crew.js';
import {EVENTS, GRADE_SERVICES} from '../data/events.js';
import * as L from '../core/layout.js';
import {fmt} from '../core/money.js';
import {REASONS} from './people.js';

export const TOP_RANK = 30;
const LEVY = 0.06, LOAN_FEE = 0.08, LOAN_SHARE = 0.1, BILL_DAYS = 3;
// XP needed to leave a rank. Steep enough to matter, flat enough that a rank never outstays its welcome.
export const xpNeed = (rank) => Math.round((40 + 95 * rank + 2.8 * rank * rank) / 10) * 10;

export function installEconomy(S) {
  const {state, sim, bus, no, yes} = S;
  const blank = () => ({
    day: state.day, revenue: 0, goods: 0, sources: {}, sales: {}, running: {rent: 0, levy: 0, power: 0, wages: 0, hosting: 0}, spent: {}, other: 0,
    customers: 0, served: 0, turnedAway: 0, walkouts: {}, missed: {}, xp: 0, ranks: [], ripped: 0, moneyStart: state.money, rankStart: state.level,
  });
  S.today = () => (state.today ||= blank());
  S.newDay = () => { state.today = blank(); };

  // Money ------------------------------------------------------------------------------------------
  const at = (o) => (o?.x !== undefined ? {x: o.x, z: o.z} : {});
  S.earn = (kind, cents, opts) => {
    if (cents <= 0) return;
    const t = S.today();
    state.money += cents; t.revenue += cents; t.sources[kind] = (t.sources[kind] || 0) + cents; state.totals.revenue += cents;
    bus.emit('money', {delta: cents, reason: kind, ...at(opts)});
  };
  S.gain = (cents, reason) => { state.money += cents; S.today().other += cents; bus.emit('money', {delta: cents, reason}); };   // not takings: refunds, rewards, loans
  S.spend = (cents, reason) => {
    if (!Number.isSafeInteger(cents) || cents < 0 || state.money < cents) return false;
    state.money -= cents;
    const t = S.today();
    t.spent[reason] = (t.spent[reason] || 0) + cents;
    if (cents) bus.emit('money', {delta: -cents, reason});
    return true;
  };
  S.recordItem = (it) => {
    const t = S.today(), id = it.type === 'card' ? 'card' : it.id, r = (t.sales[id] ||= {qty: 0, revenue: 0});
    r.qty++; r.revenue += it.price; state.totals.sales++;
    if (it.type === 'card') { S.stat('cardSales'); S.addXp(2 + Math.round(1.6 * Math.sqrt(it.worth / 100))); } else { t.goods += it.cost; S.addXp(PRODUCT[it.id].xp); }
  };
  S.logMissed = (code, what, value) => { const m = S.today().missed, k = `${code}|${what}`, r = (m[k] ||= {count: 0, value: 0}); r.count++; r.value += value; };
  S.logWalkout = (code) => { const w = S.today().walkouts; w[code] = (w[code] || 0) + 1; };
  S.logTurnedAway = () => { S.today().turnedAway++; S.logWalkout('crowd'); };
  S.logServed = () => { S.today().served++; };
  // Word of mouth: 1 is normal. It follows how many visitors leave satisfied and never falls far enough to kill a shop.
  S.mood = (d) => { state.buzz = Math.max(0.65, Math.min(1.25, state.buzz + d)); };

  // Ranks ------------------------------------------------------------------------------------------
  const unlocksAt = (n) => [
    ...PRODUCTS.filter((p) => p.license?.level === n).map((p) => ({type: 'license', id: p.id, name: p.name})),
    ...FURNITURE.filter((f) => f.level === n).map((f) => ({type: 'furniture', id: f.id, name: f.name})),
    ...CREW.filter((c) => c.level === n).map((c) => ({type: 'crew', id: c.id, name: c.name})),
    ...EVENTS.filter((e) => e.level === n && n > 1).map((e) => ({type: 'event', id: e.id, name: e.name})),
    ...GRADE_SERVICES.filter((g) => g.level === n).map((g) => ({type: 'grading', id: g.id, name: g.name})),
    ...STYLES.filter((s) => s.level === n && n > 1).map((s) => ({type: 'style', id: s.id, name: s.name})),
  ];
  S.addXp = (n, x, z) => {
    n = Math.round(n * (1 + 0.1 * state.moves));
    if (n <= 0) return;
    state.xp += n; S.today().xp += n;
    bus.emit('xp', {amount: n, ...(x !== undefined ? {x, z} : {})});
    while (state.level < TOP_RANK && state.xp >= xpNeed(state.level)) {
      state.xp -= xpNeed(state.level);
      state.level++;
      S.today().ranks.push(state.level);
      bus.emit('level', {level: state.level, unlocks: unlocksAt(state.level)});
    }
  };

  // Bills ------------------------------------------------------------------------------------------
  const POWER = {packbot: 900, purifier: 350, lamp_orb: 60, sign_neon: 90, tank_jelly: 200, arcade_pod: 260, case_glass: 60, case_vault: 160, counter: 100};
  S.moduleRent = () => Math.round((800 + 170 * (state.level - 1) ** 1.15) / 10) * 10;
  S.rentToday = () => S.moduleRent() * state.modules.length;
  S.powerToday = () => 90 * state.modules.length + state.furniture.reduce((n, f) => n + (POWER[f.type] || 0), 0);
  S.wagesToday = () => state.crew.reduce((n, e) => n + S.wageFor(e), 0);
  const owed = () => state.bills.rent + state.bills.power + state.bills.wages;
  S.billDue = () => { if (owed() > 0 && !state.bills.due) state.bills.due = state.day + BILL_DAYS; };
  const settle = () => { Object.assign(state.bills, {rent: 0, power: 0, wages: 0, due: 0}); };
  // Overdue bills are collected from cash. Whatever is missing joins the harbor loan, so cash never goes below zero.
  S.collectBills = () => {
    if (!state.bills.due || state.day <= state.bills.due) return;
    const total = owed(), paid = Math.min(total, state.money);
    if (paid) S.spend(paid, 'bills');
    if (total > paid) { state.loan += total - paid; bus.emit('toast', {text: `Bills went unpaid. ${fmt(total - paid)} was added to your loan`, tone: 'warn'}); }
    else bus.emit('toast', {text: `Overdue bills collected: ${fmt(total)}`, tone: 'warn'});
    settle();
  };
  const loanLimit = () => 60000 + 32000 * state.level;

  // Closing the books --------------------------------------------------------------------------------
  S.closeBooks = () => {
    const t = S.today(), levy = Math.round(t.revenue * LEVY);
    t.running.rent = S.rentToday(); t.running.levy = levy; t.running.power = S.powerToday(); t.running.wages += S.wagesToday();
    state.bills.rent += t.running.rent + levy; state.bills.power += t.running.power; state.bills.wages += S.wagesToday();
    for (const e of state.crew) e.worked = false;
    S.billDue();
    let repaid = 0;
    if (state.loan > 0) { repaid = Math.min(state.loan, state.money, Math.round(t.revenue * LOAN_SHARE)); if (repaid && S.spend(repaid, 'loan')) state.loan -= repaid; }
    const bad = Object.entries(t.walkouts).reduce((n, [k, v]) => n + (k === 'look' ? 0 : v), 0);
    if (t.served + bad > 0) S.mood((0.62 + 0.62 * (t.served / (t.served + bad)) - state.buzz) * 0.35);
    const running = Object.values(t.running).reduce((a, b) => a + b, 0), gross = t.revenue - t.goods;
    const best = Object.entries(t.sales).sort((a, b) => b[1].revenue - a[1].revenue)[0];
    const report = {
      ...t, gross, runningTotal: running, profit: gross - running, loanRepaid: repaid, money: state.money, rank: state.level, buzz: Math.round(state.buzz * 100) / 100, billsOwed: owed(), billsDue: state.bills.due,
      best: best ? {id: best[0], name: S.catName(best[0]), ...best[1]} : null,
      walkouts: Object.entries(t.walkouts).map(([code, count]) => ({code, reason: REASONS[code].report, count})).sort((a, b) => b.count - a.count),
      missed: Object.entries(t.missed).map(([k, v]) => { const [code, what] = k.split('|'); return {code, what, name: what === 'basket' ? 'Full baskets' : S.catName(what), reason: REASONS[code].report, ...v}; }).sort((a, b) => b.value - a.value || b.count - a.count).slice(0, 8),
      event: S.eventNow().id, ship: S.shipOn(state.day).id,
    };
    state.history.push(report);
    if (state.history.length > 60) state.history.shift();
    return report;
  };
  // A shop with nothing to sell and nothing to spend gets a crate on the house, so no save is ever stuck.
  S.relief = () => {
    if (state.orders.length) return;
    const worth = state.cartons.reduce((n, c) => n + (c.kind === 'stock' ? S.marketPrice(c.product) * c.qty : 0), 0)
      + state.furniture.reduce((n, f) => n + f.slots.reduce((k, s) => k + (s?.qty ? S.marketPrice(s.product) * s.qty : 0), 0) + f.cards.reduce((k, c) => k + (c && !S.FURN[f.type].notForSale ? S.cardValue(c) : 0), 0), 0);
    if (state.money + worth >= 14000) return;
    S.addCarton({product: 'pack_dawn', qty: 32}, L.PAD.x - 0.6, 2.4);
    S.addCarton({product: 'pack_dawn', qty: 32}, L.PAD.x + 0.3, 2.4);
    if (!state.furniture.some((f) => f.type.startsWith('shelf')) && !state.cartons.some((c) => c.furn?.startsWith('shelf'))) S.addCarton({kind: 'furniture', furn: 'shelf_wall', qty: 1}, L.PAD.x + 1.1, 2.4);
    if (!S.counters().length && !state.cartons.some((c) => c.furn === 'counter')) S.addCarton({kind: 'furniture', furn: 'counter', qty: 1}, L.PAD.x + 1.1, 2.9);
    S.stat('relief');
    bus.emit('toast', {text: 'The Harbor Guild sent two cartons to get you going again', tone: 'good'});
  };

  Object.assign(sim, {
    xpNeed: (rank = state.level) => xpNeed(rank),
    topRank: TOP_RANK,
    unlocksAt,
    billsInfo: () => ({owed: owed(), due: state.bills.due, levy: LEVY, moduleRent: S.moduleRent(), rent: S.rentToday(), power: S.powerToday(), wages: state.crew.reduce((n, e) => n + (e.task === 'rest' ? 0 : S.wageFor(e)), 0), loan: state.loan, loanLimit: Math.max(0, loanLimit() - state.loan), loanFee: LOAN_FEE, loanShare: LOAN_SHARE}),
    // One bill by name, or all of them.
    payBills(which = null) {
      if (which !== null && !['rent', 'power', 'wages'].includes(which)) return no('There is no such bill');
      const total = which ? state.bills[which] : owed();
      if (!total) return no('Nothing to pay');
      if (!S.spend(total, 'bills')) return no(`You owe ${fmt(total)} and have ${fmt(state.money)}`);
      if (which) state.bills[which] = 0;
      if (!which || !owed()) settle();
      return yes({paid: total});
    },
    // One fee up front and no interest: the balance can only shrink.
    takeLoan(cents) {
      if (!Number.isSafeInteger(cents) || cents < 1000) return no('Borrow at least $10.00');
      const room = Math.floor((loanLimit() - state.loan) / (1 + LOAN_FEE));
      if (cents > room) return no(room >= 1000 ? `You can borrow up to ${fmt(room)}` : 'Pay some of your loan back first');
      state.loan += Math.round(cents * (1 + LOAN_FEE));
      S.gain(cents, 'loan');
      return yes({owed: state.loan});
    },
    repayLoan(cents) {
      if (!state.loan) return no('You have no loan');
      if (!Number.isSafeInteger(cents) || cents < 1) return no('Enter an amount');
      const n = Math.min(cents, state.loan);
      if (!S.spend(n, 'loan')) return no('Not enough money');
      state.loan -= n;
      return yes({owed: state.loan});
    },
  });
}
