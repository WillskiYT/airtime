// Checkout, crew, offers, duels, contracts and the calendar.
import {test, assert, real, PRODUCTS, PRODUCT, CREW, boot, reload, run, rich, good, bad, kit, census, ledger, sound, createPlayer, openWith, FURN} from './sim-kit.mjs';

test('checkout: tap, chips and every wrong amount', () => {
  const g = boot(), {sim, state} = g, check = ledger(g), {uid, c} = openWith(g), methods = new Set();
  bad(sim.manCounter(9999, 'player')); bad(sim.scan(uid, 0), /behind/); bad(sim.charge(uid, 100), /behind/); good(sim.manCounter(uid, 'player')); bad(sim.scan(uid, 99)); bad(sim.charge(uid, 100), /Scan/); bad(sim.giveChange(uid, 0), /Scan/); bad(sim.scan(9999, 0));
  for (let n = 0; n < 200 && methods.size < 2; n++) {
    while (!c.customerId) { sim.tick(0.1); assert.equal(state.phase, 'open'); }
    const p = g.S.customer(c.customerId), money = state.money;
    c.items.forEach((_, i) => { good(sim.scan(uid, i)); if (i < c.items.length - 1) bad(sim.scan(uid, i), /Already/); });
    assert.equal(c.phase, 'pay'); assert.equal(c.total, c.items.reduce((s, i) => s + i.price, 0)); bad(sim.scan(uid, 0));
    const tap = c.method === 'tap', total = c.total;
    if (!methods.has(c.method)) {
      const before = p.patience, wrong = g.events['counter:wrong'] || 0;
      if (tap) { bad(sim.giveChange(uid, 0), /tap/); bad(sim.charge(uid, 0)); bad(sim.charge(uid, 1.5)); bad(sim.charge(uid, total + 1), /too much/); bad(sim.charge(uid, total - 1), /short/); }
      else { bad(sim.charge(uid, total), /chips/); bad(sim.giveChange(uid, -5)); bad(sim.giveChange(uid, NaN)); bad(sim.giveChange(uid, c.changeDue + 5), /too much/); if (c.changeDue) bad(sim.giveChange(uid, c.changeDue - 1), /owed/); assert.equal(c.tendered - c.changeDue, total); }
      assert.equal(state.money, money, 'a wrong amount moves no money'); assert.ok(p.patience < before); assert.ok(g.events['counter:wrong'] > wrong);
    }
    methods.add(c.method);
    const r = good(tap ? sim.charge(uid, total) : sim.giveChange(uid, c.changeDue)); assert.equal(state.money, money + total + r.tip); assert.equal(c.phase, 'empty'); check();
    bad(sim.charge(uid, total), /Nobody/);
  }
  assert.equal(methods.size, 2);
});

test('a line with nobody serving runs out of patience, says why, and returns the goods', () => {
  const g = boot(), {sim, state} = g, check = ledger(g), said = [];
  g.bus.on('customer:say', (e) => said.push(e.text));
  openWith(g); run(g, 400, 0.1, check); good(sim.setOpen(false)); bad(sim.setOpen(false)); for (let i = 0; i < 2000 && !sim.finishDay().ok; i++) sim.tick(0.1);
  const r = state.history[0]; assert.equal(state.phase, 'report'); check();
  assert.ok(r.walkouts.some((w) => w.code === 'nopay' && w.count > 0 && w.reason)); assert.ok(r.missed.some((m) => m.code === 'nopay' && m.value > 0)); assert.ok(said.length > 3);
  assert.equal(r.walkouts.reduce((n, w) => n + w.count, 0) + r.served, r.customers + r.turnedAway, 'every visitor is accounted for'); assert.equal(Object.keys(state.bags).length, 0);
});

test('days, bills, loan and rescue', () => {
  const g = boot(), {sim, state} = g;
  bad(sim.startNextDay()); good(sim.setOpen(true)); bad(sim.setOpen(true)); bad(sim.finishDay(), /Close/); good(sim.setOpen(false)); good(sim.setOpen(true)); good(sim.setOpen(false)); for (let i = 0; i < 3000 && !sim.finishDay().ok; i++) sim.tick(0.1);
  bad(sim.finishDay()); bad(sim.setOpen(true)); const owed = sim.billsInfo().owed; assert.ok(owed > 0); assert.equal(state.bills.due, 4);
  const m = state.money; good(sim.payBills()); assert.equal(state.money, m - owed); bad(sim.payBills(), /Nothing/);
  bad(sim.takeLoan(5)); bad(sim.takeLoan(1e9), /up to/); bad(sim.takeLoan(NaN)); bad(sim.repayLoan(100), /no loan/); good(sim.takeLoan(50000)); assert.equal(state.loan, 54000); bad(sim.repayLoan(0)); good(sim.repayLoan(4000)); assert.equal(state.loan, 50000);
  state.money = 100; bad(sim.repayLoan(40000), /money/); state.cartons = [];
  for (let i = 0; i < 6; i++) { sim.startNextDay(); good(sim.finishDay()); sound(g); }
  bad(sim.payBills(), /You owe/); assert.ok(state.loan > 50000, 'unpaid bills join the loan'); assert.ok(state.cartons.some((c) => c.product === 'pack_dawn' && c.qty > 0), 'a crate arrives when there is nothing left');
  assert.equal(state.stats.relief, 1, 'only one crate while it is unsold');
});

test('crew: hiring, jobs, reasons, training', () => {
  const g = boot({cards: real}), {sim, state} = g, who = CREW[0].id, me = () => sim.runtime.crew[0];
  bad(sim.hire('nope')); bad(sim.hire(who), /level/); state.level = 30; state.money = 0; bad(sim.hire(who), /costs/); rich(g); good(sim.hire(who)); bad(sim.hire(who), /already/); bad(sim.assign('nope', 'stock')); bad(sim.assign(who, 'nap')); bad(sim.fire('nope')); bad(sim.train('nope'));
  const check = ledger(g), idle = {};
  for (const t of ['stock', 'cards', 'clean', 'checkout', 'rest', 'auto']) { good(sim.assign(who, t)); run(g, 6); idle[t] = me().idle; }
  assert.match(idle.stock, /label/); assert.match(idle.cards, /rules/); assert.match(idle.clean, /spotless/); assert.match(idle.checkout, /line/); assert.match(idle.rest, /off/i); assert.ok(idle.auto);
  assert.ok(sim.crewList()[0].status);
  const shelf = state.furniture.find((f) => f.type === 'shelf_wall'); state.cartons[0].qty = 5; const check2 = ledger(g);
  good(sim.pickUp(state.cartons[1].uid)); good(sim.stockSlot(shelf.uid, 0, sim.runtime && state.cartons[1].uid, 1)); good(sim.putDown(state.cartons.at(-1).uid, 3, 4, 0));
  good(sim.assign(who, 'stock')); run(g, 60, 0.1, check2);
  assert.ok(shelf.slots[0].qty > 20, `filled to ${shelf.slots[0].qty}`); assert.ok(!state.cartons.some((c) => c.qty === 5), 'the part-used carton goes first');
  good(sim.place(kit(g, 'rack_small'), 2.6, -9, 3)); const check3 = ledger(g); run(g, 60, 0.1, check3); assert.ok(state.cartons.filter((c) => c.kind === 'stock').every((c) => c.where === 'rack'), 'spare cartons go to the rack');
  bad(sim.setCardRefill({minValue: 50, maxValue: 5})); bad(sim.setCardRefill({markup: 1000})); state.cards['dawn-03-2'] = 3; state.seen['dawn-03-2'] = 1; state.cards['dawn-01-0'] = 9; state.seen['dawn-01-0'] = 1;
  good(sim.setCardRefill({minValue: 50, maxValue: 1e6, keepOne: true, markup: 10})); good(sim.assign(who, 'cards')); run(g, 40);
  assert.equal(state.cards['dawn-03-2'], 1, 'one copy is kept'); assert.equal(state.cards['dawn-01-0'], 9, 'cheap cards stay in the binder'); assert.match(me().idle, /match your rules/);
  assert.equal(good(sim.train(who, 'stock')).level, 3); bad(sim.train(who, 'stock'), /day/); g.S.addDust(0, -3, 0.5); g.S.addDust(0.5, -5, 0.5); good(sim.assign(who, 'clean')); run(g, 30); assert.equal(state.dust.length, 0);
  good(sim.finishDay()); assert.ok(state.bills.wages >= CREW[0].wage); good(sim.startNextDay()); good(sim.assign(who, 'rest')); run(g, 5); good(sim.finishDay()); assert.equal(state.history.at(-1).running.wages, 0, 'a day off costs nothing');
  for (const c of CREW.slice(1, 6)) good(sim.hire(c.id)); bad(sim.hire(CREW[6].id), /most/); good(sim.fire(who));
});

test('crew run a whole day at the counter', () => {
  const g = rich(boot(), 6), {sim, state} = g, check = ledger(g);
  good(sim.hire('pim')); good(sim.assign('pim', 'checkout')); good(sim.hire('bosk')); good(sim.assign('bosk', 'stock')); good(sim.order([{product: 'pack_dawn', cartons: 4}])); run(g, 14); openWith(g);
  const uid = state.furniture[0].uid; run(g, 100, 0.1, check); good(sim.manCounter(uid, 'player')); run(g, 5); assert.equal(sim.runtime.counters[uid].operator, 'player'); good(sim.manCounter(uid, null)); run(g, 30); assert.equal(sim.runtime.counters[uid].operator, 'pim', 'crew comes back to the counter');
  while (state.phase === 'open') sim.tick(0.1); for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1); check();
  const r = state.history[0]; assert.ok(r.served > 20 && r.revenue > 0); assert.ok(r.profit === r.gross - r.runningTotal);
});

test('events, table fees, tournaments and duels', () => {
  const g = boot({cards: real}), {sim, state} = g;
  bad(sim.setEvent('nope')); bad(sim.setEvent('cup'), /level/); rich(g); bad(sim.setEvent('cup'), /seats/); for (const [x, z] of [[-0.6, -8.4], [0.6, -10.4]]) good(sim.place(kit(g, 'play_small'), x, z, 0));
  bad(sim.enterTournament(), /no tournament/); const m = state.money; good(sim.setEvent('cup')); const spent = m - state.money; assert.ok(spent > 0); good(sim.setEvent('open')); assert.equal(state.money, m, 'changing the plan refunds it'); assert.equal(state.fee, 300); good(sim.setEvent('cup')); assert.equal(state.fee, 600);
  bad(sim.tableFee(-1)); bad(sim.tableFee(1.5)); bad(sim.tableFee(1e7)); good(sim.tableFee(500)); assert.ok(sim.tableFee().usual > 0); bad(sim.enterTournament(), /open/); bad(sim.canDuel('tournament'));
  good(sim.setOpen(true)); assert.equal(g.events['event:start'], 1); bad(sim.setEvent('learn')); good(sim.enterTournament()); bad(sim.enterTournament(), /already/);
  for (let r = 1; r <= 3; r++) { const o = good(sim.canDuel('tournament')); assert.equal(o.opponent.deck.length, 12); assert.deepEqual(sim.canDuel('tournament'), o); assert.ok(o.opponent.skill >= 0 && o.opponent.skill <= 1); if (r === 2) assert.ok(good(sim.duelResult('tournament', {draw: true})).again); const w = good(sim.duelResult('tournament', {won: true})); assert.equal(!!w.champion, r === 3); }
  bad(sim.canDuel('tournament')); bad(sim.duelResult('tournament', {won: true})); bad(sim.enterTournament(), /out/); assert.ok(state.today.sources.prize > 0);
  let list = []; while (state.phase === 'open' && list.length < 2) { sim.tick(0.1); list = sim.runtime.customers.filter((p) => sim.canDuel(p.id).ok); }
  assert.equal(list.length, 2, 'two people at once are up for a duel at some point in a cup day'); bad(sim.canDuel('c0')); bad(sim.duelResult('c0', {won: true}));
  const a = list[0], before = g.rng.state, o = sim.canDuel(a.id); assert.equal(sim.canDuel(a.id).opponent, o.opponent); assert.equal(g.rng.state, before, 'asking does not touch the dice'); assert.equal(o.opponent.deck.length, 12);
  const wins = state.duel.wins; good(sim.duelResult(a.id, {won: true})); assert.equal(state.duel.wins, wins + 1); bad(sim.duelResult(a.id, {won: true})); bad(sim.canDuel(a.id));
  { const xp = state.today.xp; sim.canDuel(list[1].id); assert.equal(good(sim.duelResult(list[1].id, {left: true})).xp, 0); assert.equal(state.today.xp, xp); }
  while (state.phase === 'open') sim.tick(0.1); for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1); assert.equal(state.event, null); assert.equal(state.fee, 250); assert.ok(state.stats.matches > 0);
  good(sim.setEvent('learn')); assert.equal(state.event.day, state.day + 1); good(sim.startNextDay()); assert.ok(state.today.running.hosting > 0);
});

test('offers and haggling', () => {
  const g = rich(boot({cards: real}), 12), {sim, state} = g, kinds = {}, results = new Set();
  for (const k of real.allKeys('dawn').filter((x) => x.endsWith('-2'))) { state.cards[k] = 4; state.seen[k] = 1; }
  const check = ledger(g); good(sim.setOpen(true)); bad(sim.respond('c0', {accept: true}));
  let n = 0;
  for (let day = 0; day < 12; day++) {
    while (state.phase === 'open') {
      sim.tick(0.1);
      if (sim.runtime.customers.length < 20 && g.rng.chance(0.02)) { const p = g.S.spawn(); if (p) p.wantOffer = true; }
      for (const o of Object.values(sim.runtime.offers)) {
        const p = g.S.customer(o.customerId), money = state.money; kinds[o.kind] = 1; n++;
        assert.ok(o.ask >= 0 && o.mood > 0);
        bad(sim.respond(o.customerId, {counter: -5})); bad(sim.respond(o.customerId, {counter: 1.5})); bad(sim.respond(o.customerId, {}));
        const deal = n % 4 === 0 ? {accept: true} : n % 4 === 1 ? {accept: false} : n % 4 === 2 ? {counter: p.limit} : {counter: o.kind === 'buy' ? o.ask * 3 : 0};
        const ask = o.ask, r = good(sim.respond(o.customerId, deal)); results.add(r.result);
        if (r.result === 'accepted') assert.equal(state.money, o.kind === 'buy' ? money + r.price : money - r.price);
        if (r.result === 'countered') assert.ok(o.kind === 'buy' ? r.ask >= ask : r.ask <= ask, 'they only ever move towards you');
      }
      check();
    }
    for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1); check(); good(sim.startNextDay()); good(sim.setOpen(true));
  }
  assert.deepEqual(Object.keys(kinds).sort(), ['buy', 'sell', 'trade']); assert.deepEqual([...results].sort(), ['accepted', 'countered', 'left', 'refused']);
});

test('contracts, goals, ships and relocation', () => {
  const g = rich(boot({cards: real}), 12), {sim, state} = g;
  for (const p of PRODUCTS) if (p.license && p.license.level <= 12) good(sim.buyLicense(p.id));
  bad(sim.acceptContract(0)); bad(sim.fillContract(0)); let done = 0, late = 0; const check = ledger(g);
  for (let d = 0; d < 60; d++) {
    good(sim.finishDay()); good(sim.startNextDay()); check();
    const f = sim.forecast(); assert.equal(f.length, 3); assert.equal(f[0].day, state.day); assert.ok(f.every((s) => s.name && s.crowd >= 0 && Array.isArray(s.wants)));
    for (const c of sim.contracts()) {
      if (!c.active) { bad(sim.fillContract(c.id), /Accept/); if (sim.acceptContract(c.id).ok) bad(sim.acceptContract(c.id)); continue; }
      if (!c.ready && d % 3) { const lines = c.needs.filter((n) => n.product).map((n) => ({product: n.product, cartons: Math.ceil(n.qty / PRODUCT[n.product].carton)})); if (lines.length && lines.length === c.needs.length) { good(sim.order(lines)); run(g, 13); } }
      const now = sim.contracts().find((x) => x.id === c.id); if (now.ready) { const m = state.money; good(sim.fillContract(c.id)); assert.equal(state.money, m + c.reward); done++; check(); } else bad(sim.fillContract(c.id), /short/);
    }
  }
  late = g.events['contract:late'] || 0; assert.ok(done > 3 && late > 0, `${done} filled, ${late} late`);
  bad(sim.claimGoal('nope')); bad(sim.claimGoal('g_rank30'), /Not/); const gl = sim.goals().find((x) => x.done && !x.claimed && x.reward.money), m = state.money; good(sim.claimGoal(gl.id)); assert.equal(state.money, m + gl.reward.money); bad(sim.claimGoal(gl.id), /Already/);
  assert.ok(sim.goals().every((x) => x.progress >= 0 && x.progress <= x.target && x.title));
  state.level = 5; bad(sim.relocate(), /level/); state.level = 28; state.loan = 5; bad(sim.relocate(), /loan/); state.loan = 0; good(sim.hire('pim')); if (sim.billsInfo().owed) good(sim.payBills());
  state.cards['dawn-01-5'] = 2; state.seen['dawn-01-5'] = 1; good(sim.showCard(state.furniture.find((f) => f.type === 'case_table').uid, 0, {key: 'dawn-01-5'}, 5000)); const cards = census(g).cards, day = state.day, seen = Object.keys(state.seen).length;
  good(sim.relocate()); assert.equal(census(g).cards, cards, 'every card comes along'); assert.equal(state.level, 1); assert.equal(state.moves, 1); assert.equal(state.crew.length, 1); assert.equal(state.day, day + 1); assert.equal(Object.keys(state.seen).length, seen); sound(g);
  createPlayer(g).day(); sound(g); const h = reload(g); createPlayer(h).day(); sound(h);
});

test('every counter and play table has a runtime entry, however it got there', () => {
  const g = rich(boot({cards: real})), {sim, state} = g, inStep = (x, what) => {
    const ids = (l) => l.map((f) => String(f.uid)).sort();
    assert.deepEqual(Object.keys(x.sim.runtime.tables).sort(), ids(x.state.furniture.filter((f) => FURN[f.type].seats.length)), `tables after ${what}`);
    assert.deepEqual(Object.keys(x.sim.runtime.counters).sort(), ids(x.state.furniture.filter((f) => f.type === 'counter')), `counters after ${what}`);
    run(x, 2);
  };
  inStep(g, 'a new game');
  const uid = good(sim.place(kit(g, 'play_big'), 0, -8.4, 0)).uid; inStep(g, 'place'); assert.equal(sim.runtime.tables[uid].seats.length, 4); assert.equal(sim.runtime.tables[uid].matches.length, 2);
  good(sim.move(uid, 0.2, -9, 0)); inStep(g, 'move');
  inStep(reload(g), 'loading a save with tables');
  const c = good(sim.pack(uid)).uid; inStep(g, 'pack'); good(sim.place(c, 0, -8.4, 0)); inStep(g, 'placing it again');
  if (sim.billsInfo().owed) good(sim.payBills()); good(sim.relocate()); inStep(g, 'relocate');
  // Furniture written straight into the save, which no command does, must not stop the clock either.
  g.S.nav.rebuild(); state.furniture.push(g.S.normalise({uid: 90001, type: 'play_small', x: 0, z: -9, rot: 0}), g.S.normalise({uid: 90002, type: 'counter', x: 0, z: -11, rot: 0}));
  good(sim.setOpen(true)); for (let i = 0; i < 8; i++) { const p = g.S.spawn(); p.wantPlay = true; } run(g, 120);
  assert.equal(sim.runtime.tables[90001].seats.length, 2); assert.ok(sim.runtime.counters[90002]); sound(g);
});

test('bills one at a time', () => {
  const g = boot(), {sim, state} = g; state.bills = {rent: 3000, power: 500, wages: 700, due: state.day + 2}; state.money = 3600;
  bad(sim.payBills('tax')); good(sim.payBills('power')); assert.equal(state.money, 3100); bad(sim.payBills('power'), /Nothing/); assert.equal(state.bills.due, state.day + 2);
  good(sim.payBills('rent')); bad(sim.payBills('wages')); state.money = 700; good(sim.payBills('wages')); assert.equal(state.money, 0); assert.equal(sim.billsInfo().owed, 0); bad(sim.payBills(), /Nothing/);
});

test('visitors leave reviews that fit their visit', () => {
  const g = boot({seed: 11}), {state} = g, me = createPlayer(g); for (let d = 0; d < 3; d++) me.day();
  const l = state.reviews; assert.ok(l.length > 8 && l.length <= 40, `${l.length} reviews`);
  assert.ok(l.every((r) => r.name && r.text && Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 5 && r.day <= state.day)); assert.equal(new Set(l.map((r) => r.id)).size, l.length);
  assert.ok(l.every((r, i) => !i || r.day < l[i - 1].day || r.day === l[i - 1].day && r.minute <= l[i - 1].minute), 'newest first');
  assert.ok(new Set(l.map((r) => r.text)).size > l.length / 3, 'they do not all say the same');
  assert.equal(reload(g).state.reviews.length, l.length);
});

test('a new shop is not a dead one: steady visitors from the first day, and a bad day does not empty it', () => {
  const counts = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
    const g = boot({seed}), {sim, state} = g; let came = 0; const spawn = g.S.spawn; g.S.spawn = (...a) => { came++; return spawn(...a); };
    assert.ok(g.S.dayVisitors() >= 75, `${g.S.dayVisitors()} on day one`); for (let i = 0; i < 40; i++) g.S.mood(-0.1); assert.ok(g.S.dayVisitors() >= 63, `${g.S.dayVisitors()} after a run of bad days`); state.buzz = 1;
    good(sim.setOpen(true)); for (let i = 0; i < 2400; i++) sim.tick(0.05); return came;
  });
  assert.ok(counts.reduce((a, b) => a + b) / 8 >= 11, `came in the first two minutes: ${counts}`);
});
