// The pace of a day: people waiting at the door, tidy prices, room to work at a shelf, less sweeping, crew with a second job.
import {test, assert, real, PRODUCT, FURN, boot, reload, run, rich, good, bad, box, kit, census, ledger, sound, openWith, createPlayer} from './sim-kit.mjs';
import {tidyPrice} from '../src/sim/market.js';

const outside = (g) => g.sim.runtime.customers.filter((p) => p.do === 'outside');

test('people wait outside in the morning, come in when the sign turns, and drift off if it does not', () => {
  const g = boot({seed: 31, cards: real}), {sim, state} = g, n = outside(g).length;
  assert.ok(n >= 3 && n <= 6, `${n} people are waiting`);
  for (const p of outside(g)) assert.ok(p.z > 0.5 && Math.hypot(p.x - 4.6, p.z - 2.6) > 2, 'they stand clear of the door and the delivery pad');
  run(g, 400); assert.equal(outside(g).length, n, 'the first morning waits for the player');
  assert.equal(outside(reload(g)).length, n, 'a reload brings them back');
  good(sim.setOpen(true)); run(g, 25);
  assert.equal(outside(g).length, 0); assert.ok(state.today.customers >= n, `${state.today.customers} came in`);
  good(sim.setOpen(false)); for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1);
  good(sim.startNextDay()); const m = outside(g).length; assert.ok(m >= 2);
  run(g, 330); assert.equal(outside(g).length, 0, 'later mornings do not wait for ever'); assert.equal(state.today.customers, 0); assert.deepEqual(state.today.walkouts, {}, 'and nobody counts as a lost sale');
  good(sim.finishDay());
});

test('automatic and suggested prices avoid loose change', () => {
  const g = boot({cards: real}), {sim, state} = g;
  assert.deepEqual([3, 98, 199, 343, 713].map(tidyPrice), [5, 100, 200, 350, 725]);
  openWith(g); assert.equal(state.prices.pack_dawn % 25, 0);
  for (const id of state.licenses) assert.equal(sim.suggest(id) % 5, 0);
  assert.equal(sim.tidyPrice('pack_dawn', 10), tidyPrice(sim.marketPrice('pack_dawn') * 1.1)); assert.equal(sim.tidyPrice('nope'), 0);
  assert.equal(sim.tidyCardPrice({key: 'dawn-01-0', grade: null}) % 5, 0);
});

test('nobody takes stock from under the player\'s hands, but they do not wait for ever', () => {
  const g = boot({seed: 8, cards: real}), {sim, state, S} = g, shelf = state.furniture.find((f) => f.type === 'shelf_wall'), c = state.cartons.find((o) => o.product === 'pack_dawn');
  good(sim.stockSlot(shelf.uid, 0, c.uid, 4));
  const p = {target: {f: shelf}}; let waits = 0;
  assert.equal(S.handsOn(p, [0]), true); assert.equal(S.handsOn({target: {f: shelf}}, [1]), false, 'the next shelf along is free');
  run(g, 3.2); assert.equal(S.handsOn(p, [0]), false);
  good(sim.setPrice('pack_dawn', 400)); assert.equal(S.handsOn(p, [0]), true, 'repricing counts too');
  while (waits < 100 && (S.touch(`${shelf.uid}:0`), S.handsOn(p, [0]))) waits++;
  assert.ok(waits > 10 && waits < 40, `${waits} short waits`);
});

test('a dusty visitor leaves two patches at most, and catching them pays', () => {
  const g = boot({seed: 5, cards: real}), {sim, state, S} = g;
  sim.runtime.customers.length = 0; good(sim.setOpen(true));
  let patches = 0; g.bus.on('dust:add', () => patches++);
  const p = S.spawn(); Object.assign(p, {dusty: 1, wantOffer: false}); run(g, 90); assert.ok(patches <= 2, `${patches} patches`);
  const q = S.spawn(); q.dusty = 0.8; const xp = state.xp, level = state.level;
  for (let i = 0; i < 8; i++) sim.clean(q.x, q.z, 0.1);
  assert.equal(q.dusty, 0); assert.ok(state.level > level || state.xp > xp);
});

test('first steps pay by themselves and lead on to a duel table', () => {
  const g = boot({seed: 7, cards: real}), {sim, state} = g, me = createPlayer(g);
  let paid = 0; g.bus.on('money', (e) => { if (e.reason === 'goal') paid += e.delta; });
  openWith(g); run(g, 2);
  const step = sim.goals().find((x) => x.id === 't_stock'); assert.ok(step.done && step.claimed && paid >= step.reward.money); bad(sim.claimGoal('t_stock'), /Already/);
  const h = boot({seed: 7, cards: real}), bot = createPlayer(h); for (let d = 0; d < 6; d++) bot.day();
  const all = h.sim.goals().filter((x) => x.tutorial); assert.ok(all.find((x) => x.id === 't_table').done && all.find((x) => x.id === 't_sales').done, all.filter((x) => !x.done).map((x) => x.id).join());
  assert.ok(me);
});

test('crew keep the pack machine fed and leave a carton for the shelves', () => {
  const g = rich(boot({seed: 3, cards: real}), 20), {sim, state} = g, check = ledger(g);
  const uid = good(sim.place(kit(g, 'packbot'), 0, -9, 0)).uid; for (let i = 0; i < 3; i++) box(g, 'pack_dawn'); const spare = ledger(g);
  good(sim.hire('bosk')); good(sim.assign('bosk', 'packs')); run(g, 20);
  const bosk = () => sim.crewList().find((c) => c.id === 'bosk'), bot = state.furniture.find((f) => f.uid === uid);
  assert.match(bosk().idle, /first/); assert.equal(bot.extra.queue.length, 0, 'nothing is ripped until the player starts the machine');
  const c = state.cartons.find((o) => o.product === 'pack_dawn'); good(sim.loadBot(uid, c.uid)); assert.equal(bot.extra.feed, 'pack_dawn');
  run(g, 1500, 0.1, () => {}); spare();
  assert.ok(state.totals.packs > 60, `${state.totals.packs} packs`); const left = state.cartons.reduce((n, o) => n + (o.product === 'pack_dawn' ? o.qty : 0), 0);
  assert.ok(left >= PRODUCT.pack_dawn.carton, `${left} packs kept back`); assert.ok(bot.extra.queue.reduce((n, q) => n + q.qty, 0) <= FURN.packbot.hopper); sound(g); assert.ok(check);
});

test('a second job fills quiet spells and a bonus lasts one day', () => {
  const g = rich(boot({seed: 12, cards: real}), 12), {sim, state, S} = g;
  good(sim.hire('pim')); bad(sim.assign('pim', 'checkout', 'auto'), /second/); bad(sim.assign('pim', 'checkout', 'nope')); good(sim.assign('pim', 'checkout', 'clean'));
  assert.equal(sim.crewList().find((c) => c.id === 'pim').second, 'clean');
  sim.runtime.customers.length = 0; for (const x of [-1.2, 0.2, 1]) S.addDust(x, -7, 0.8); run(g, 90);
  assert.equal(state.dust.length, 0, 'they swept while nobody was in line'); assert.equal(sim.runtime.crew[0].job?.type, 'till', 'and went back to the counter');
  openWith(g); const served = () => state.today.served; for (let i = 0; i < 2000 && !served(); i++) sim.tick(0.1); assert.ok(served() > 0);
  const pace = sim.runtime.crew[0].pace, money = state.money, r = good(sim.boost('pim')); assert.equal(state.money, money - r.cost); assert.ok(sim.runtime.crew[0].pace > pace); bad(sim.boost('pim'), /already/); bad(sim.boost('bosk'));
  assert.ok(reload(g).sim.runtime.crew[0].pace > pace, 'the bonus survives a reload');
  good(sim.setOpen(false)); for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1); bad(sim.boost('pim')); good(sim.startNextDay());
  assert.equal(sim.runtime.crew[0].pace, pace); assert.equal(sim.crewList().find((c) => c.id === 'pim').boosted, false);
  good(sim.assign('pim', 'clean')); assert.equal(state.crew[0].second, null, 'the same job twice makes no sense');
  delete state.crew[0].second; delete state.crew[0].boostDay; const old = reload(g); run(old, 30); sound(old);
});

test('a beaten opponent hands over a booster', () => {
  const g = rich(boot({seed: 6, cards: real}), 10), {sim} = g;
  openWith(g); let gift = null;
  for (let i = 0; i < 400 && !gift; i++) {
    run(g, 1); const p = sim.runtime.customers.find((x) => x.entered && !x.duelled && (x.willDuel = true) && sim.canDuel(x.id).ok); if (!p) continue;
    const before = census(g).units.pack_dawn; gift = good(sim.duelResult(p.id, {won: true})).gift;
    assert.equal(gift, 'pack_dawn'); assert.equal(census(g).units.pack_dawn, before + 1);
  }
  assert.ok(gift, 'somebody was up for a duel');
});
