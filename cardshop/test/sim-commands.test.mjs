// Stock, furniture, prices, cards and grading: every command, allowed and refused.
import {test, assert, real, createRng, PRODUCTS, boot, run, rich, good, bad, kit, box, ledger, sound, stub} from './sim-kit.mjs';
import {LOT} from '../src/core/layout.js';

test('orders, delivery and racks', () => {
  const g = boot(), {sim, state} = g;
  bad(sim.quote([])); bad(sim.quote([{product: 'nope', cartons: 1}])); bad(sim.quote([{product: 'bbox_dawn', cartons: 1}]), /licence/);
  bad(sim.quote([{product: 'pack_dawn', cartons: 0}])); bad(sim.quote([{product: 'pack_dawn', cartons: 1.5}])); bad(sim.quote([{furn: 'statue_drift', qty: 1}]), /rank 20/); bad(sim.quote([{product: 'bulk_s', cartons: 1}]));
  const money = state.money, q = good(sim.quote([{product: 'pack_dawn', cartons: 2}]));
  good(sim.order([{product: 'pack_dawn', cartons: 2}]));
  assert.equal(state.money, money - q.total);
  bad(sim.order([{product: 'pack_dawn', cartons: 40}]), /costs/);
  run(g, 5); assert.equal(state.orders.length, 1); run(g, 8); assert.equal(state.orders.length, 0);
  assert.equal(g.events['order:arrived'], 1);
  assert.equal(state.cartons.length, 4);
  rich(g);
  bad(sim.order([{product: 'pack_dawn', cartons: 1}], {toRacks: true}), /rack/);
  const rack = good(sim.place(kit(g, 'rack_small'), 2.6, -9, 3)).uid;
  assert.equal(good(sim.quote([{product: 'pack_dawn', cartons: 2}], {toRacks: true})).fee > 0, true);
  good(sim.order([{product: 'pack_dawn', cartons: 6}], {toRacks: true}));
  bad(sim.order([{product: 'pack_dawn', cartons: 1}], {toRacks: true}), /rack/);
  run(g, 13);
  assert.equal(state.cartons.filter((c) => c.where === 'rack').length, 6);
  bad(sim.fromRack(rack, 99)); const c = good(sim.fromRack(rack, 0)).uid; bad(sim.fromRack(rack, 1), /full/);
  bad(sim.toRack(c, rack, 1), /taken/); bad(sim.toRack(c, 1, 0), /rack/); good(sim.toRack(c, rack, 0)); bad(sim.toRack(c, rack, 0));
  good(sim.order([{product: 'pack_dawn', cartons: 40}])); bad(sim.order([{product: 'pack_dawn', cartons: 40}]), /pad/);
  bad(sim.order([{furn: 'counter', qty: 4}]), /at most/);
  sound(g);
});

test('cartons, shelves and labels', () => {
  const g = boot(), {sim, state} = g, check = ledger(g), shelf = state.furniture.find((f) => f.type === 'shelf_wall'), c = state.cartons[0].uid;
  bad(sim.pickUp(9999)); good(sim.pickUp(c)); bad(sim.pickUp(state.cartons[1].uid), /full/);
  bad(sim.stockSlot(9999, 0, c)); bad(sim.stockSlot(shelf.uid, 99, c)); bad(sim.stockSlot(shelf.uid, 0, 9999)); bad(sim.stockSlot(shelf.uid, 0, c, 0));
  assert.equal(good(sim.stockSlot(shelf.uid, 0, c)).moved, 1);
  good(sim.stockSlot(shelf.uid, 0, c, 10)); assert.equal(shelf.slots[0].qty, 11); assert.ok(state.prices.pack_dawn > 0);
  bad(sim.clearSlot(shelf.uid, 0), /out first/); good(sim.unstockSlot(shelf.uid, 0, c, 11)); bad(sim.unstockSlot(shelf.uid, 0, c, 1));
  assert.deepEqual(shelf.slots[0], {product: 'pack_dawn', qty: 0});
  good(sim.clearSlot(shelf.uid, 0)); bad(sim.clearSlot(shelf.uid, 0));
  good(sim.putDown(c, 0, 4, 0)); bad(sim.putDown(c, 0, 4, 0)); check();
  const d = g.S.addCarton({product: 'sleeves_plain', qty: 0}, 1, 4); good(sim.pickUp(d.uid));
  const c2 = state.cartons.find((o) => o.product === 'pack_dawn' && o.uid !== c).uid, cap = g.S.slotCap(shelf, 0, 'pack_dawn');
  assert.equal(cap > 32 && cap < 64, true, 'one carton fits, two do not');
  assert.equal(good(sim.stockSlot(shelf.uid, 0, c, 64)).moved, 32); assert.equal(g.S.carton(c), undefined, 'an emptied floor carton vanishes'); bad(sim.stockSlot(shelf.uid, 0, c, 64), /stock carton/);
  assert.equal(good(sim.stockSlot(shelf.uid, 0, c2, 64)).moved, cap - 32); bad(sim.stockSlot(shelf.uid, 0, c2, 64), /full/); check();
  assert.ok(good(sim.unstockSlot(shelf.uid, 0, d.uid, 5)).moved === 5); bad(sim.stockSlot(shelf.uid, 0, box(g, 'sleeves_plain', 0)), /empty/);
  sim.putDown(d.uid, 1, 4, 0); check();
  const e = g.S.addCarton({product: 'pack_dawn', qty: 0}, 1, 4); good(sim.pickUp(e.uid)); good(sim.putDown(e.uid, 1, 4, 0)); assert.equal(g.S.carton(e.uid), undefined, 'empty cartons vanish');
  const money = state.money; good(sim.recycle(c2)); assert.ok(state.money > money); bad(sim.recycle(c2)); check();
  bad(sim.recycle(kit(g, 'counter') && 9999));
});

test('furniture: placing, moving, packing with contents, selling', () => {
  const g = rich(boot()), {sim, state} = g, counter = state.furniture.find((f) => f.type === 'counter'), shelf = state.furniture.find((f) => f.type === 'shelf_wall');
  const check = ledger(g);
  bad(sim.place(state.cartons[0].uid, 0, -3, 0), /kit/); bad(sim.place(kit(g, 'plant_fern'), 0, -0.6, 0)); bad(sim.place(kit(g, 'plant_fern'), 50, -3, 0)); bad(sim.place(kit(g, 'plant_fern'), 0, NaN, 0)); bad(sim.place(kit(g, 'plant_fern'), 0, -3, 7));
  good(sim.stockSlot(shelf.uid, 0, state.cartons[0].uid, 9)); good(sim.setPrice('pack_dawn', 400));
  const p = good(sim.pack(shelf.uid)); check(); bad(sim.recycle(p.uid), /Unpack/);
  const again = good(sim.place(p.uid, -2.65, -3.4, 1)); check();
  assert.equal(state.furniture.find((f) => f.uid === again.uid).slots[0].qty, 9);
  bad(sim.sell(again.uid), /Empty/); bad(sim.sell(counter.uid), /counter/); bad(sim.sell(9999)); bad(sim.move(9999, 0, 0, 0)); bad(sim.pack(9999));
  bad(sim.move(counter.uid, 0, -0.9, 0)); assert.equal(counter.x, 1.7, 'a refused move changes nothing');
  good(sim.move(counter.uid, 1.7, -3.2, 3));
  good(sim.manCounter(counter.uid, 'player')); bad(sim.move(counter.uid, 1.7, -2.6, 3), /Step away/); bad(sim.pack(counter.uid)); good(sim.manCounter(counter.uid, null));
  const fern = state.furniture.find((f) => f.type === 'plant_fern'); const m = state.money; good(sim.sell(fern.uid)); assert.ok(state.money > m);
  assert.deepEqual(sim.reachable().ok, true);
  // A wall of shelves across the room must be refused before it cuts the counter off.
  let refused = 0;
  for (let i = 0; i < 6; i++) if (!sim.place(kit(g, 'shelf_double'), -2.1 + i * 0.86, -1.95, 1).ok) refused++;
  assert.ok(refused > 0 && g.S.nav.path({x: 0, z: 3}, g.S.line(counter.uid)[0]), 'the counter can still be reached');
  check();
});

test('modules, styles and appeal', () => {
  const g = boot(), {sim, state} = g;
  bad(sim.buyModule(0, 2, 'shop'), /rank/); rich(g, 2, 100); bad(sim.buyModule(0, 2, 'shop'), /costs/); rich(g);
  bad(sim.buyModule(-2, 3, 'shop'), /dock/); bad(sim.buyModule(0, 2, 'disco')); good(sim.buyModule(0, 2, 'storage')); bad(sim.buyModule(0, 2, 'shop'));
  bad(sim.setModuleKind(0, 0, 'storage'), /front/); bad(sim.setModuleKind(2, 2, 'shop')); bad(sim.setModuleKind(0, 2, 'storage'), /already/); good(sim.setModuleKind(0, 2, 'shop'));
  bad(sim.setStyle('wall', 'dusk'), /Buy/); bad(sim.setStyle('floor', 'dusk')); bad(sim.buyStyle('nope')); const was = state.appeal; good(sim.buyStyle('dusk')); bad(sim.buyStyle('dusk'), /own/); good(sim.setStyle('wall', 'dusk')); assert.ok(state.appeal > was);
  state.level = 1; bad(sim.buyStyle('starmap'), /rank/); state.level = 30; state.money = 0; bad(sim.buyStyle('starmap'), /costs/);
  assert.ok(sim.moduleQuote().cost > 0);
});

test('building B', () => {
  const g = boot(), {sim, state} = g, D = LOT.door;
  bad(sim.leaseLot(), /rank/); rich(g, 3, 100); bad(sim.leaseLot(), /costs/); rich(g, 3); bad(sim.buyModule(1, 0, 'shop'), /building B/i);
  const far = g.S.nav.path({x: 0, z: 3}, {x: 5, z: -9}); assert.ok(!far, 'closed before the lease');
  const block = good(sim.place(kit(g, 'case_table'), 2.5, D.z, 3)); bad(sim.leaseLot(), /Move .* door/); assert.equal(state.modules.length, 2); assert.ok(block);
  const f = state.furniture.at(-1); good(sim.pack(f.uid));
  const m = state.money, q = sim.lotQuote(), next = sim.moduleQuote().cost; good(sim.leaseLot()); assert.equal(state.money, m - q.cost); assert.equal(sim.moduleQuote().cost, next, 'the next module costs the same');
  bad(sim.leaseLot(), /already/); assert.deepEqual(state.modules.filter((x) => x.b).map((x) => x.kind), ['storage', 'storage']);
  const len = (a, b) => { const p = g.S.nav.path(a, b); assert.ok(p, 'a way in'); let n = 0, at = a; for (const c of p) { n += Math.hypot(c.x - at.x, c.z - at.z); at = c; } return n; };
  assert.ok(len({x: 1.5, z: D.z}, {x: 4.5, z: D.z}) < 4, 'straight through the inner door'); assert.ok(len({x: LOT.front.x, z: 1}, {x: LOT.front.x, z: -1.5}) < 30, 'in from the concourse');
  good(sim.setModuleKind(1, 0, 'shop')); good(sim.setModuleKind(1, 0, 'storage')); good(sim.buyModule(1, 2, 'storage')); assert.equal(state.modules.at(-1).b, true);
  g.S.nav.rebuild?.(); sound?.(g);
});

test('prices, rules, licences and the market', () => {
  const g = boot(), {sim, state} = g;
  bad(sim.setPrice('nope', 100)); bad(sim.setPrice('pack_dawn', 0)); bad(sim.setPrice('pack_dawn', 12.5)); bad(sim.setPrice('pack_dawn', 1e9)); good(sim.setPrice('pack_dawn', 400));
  const m = sim.marketPrice('pack_dawn');
  let last = 1.1;
  for (let r = 0.5; r < 2; r += 0.05) { const c = sim.buyChance('pack_dawn', Math.round(m * r)); assert.ok(c >= 0 && c <= 1 && c <= last); last = c; }
  assert.ok(sim.buyChance('pack_dawn', m) > 0.85 && sim.buyChance('pack_dawn', m * 1.5) < 0.05);
  assert.ok(sim.suggest('pack_dawn') > sim.unitCost('pack_dawn'));
  bad(sim.buyLicense('nope')); bad(sim.buyLicense('pack_dawn'), /already/); bad(sim.buyLicense('bbox_dawn'), /rank/); rich(g, 30, 0); bad(sim.buyLicense('bbox_dawn'), /costs/); rich(g); good(sim.buyLicense('bbox_dawn'));
  bad(sim.setPriceRule('nope', {markup: 1})); bad(sim.setPriceRule('pack', {markup: 900})); bad(sim.setPriceRule('pack', {markup: 5, round: 'odd'}));
  good(sim.setPriceRule('pack', {markup: 10, round: 'quarter'})); assert.equal(state.prices.pack_dawn % 25, 0); assert.equal(state.prices.pack_dawn, Math.round(m * 1.1 / 25) * 25);
  good(sim.finishDay()); good(sim.startNextDay());
  for (let i = 0; i < 40; i++) { sim.finishDay(); sim.startNextDay(); assert.equal(state.prices.pack_dawn, Math.max(25, Math.round(sim.marketPrice('pack_dawn') * 1.1 / 25) * 25)); }
  assert.ok(state.market.products.pack_dawn.hist.length <= 30);
  for (const p of PRODUCTS) { const r = sim.marketPrice(p.id) / p.market; assert.ok(r > 0.7 && r < 1.45, `${p.id} drifted to ${r}`); if (p.cost) assert.ok(sim.unitCost(p.id) < sim.marketPrice(p.id), `${p.id} costs more than it sells for`); }
  good(sim.setPriceRule('pack', null)); assert.equal(sim.cardHistory({key: 'dawn-01-3'}).length, 30);
  assert.ok(Math.max(...PRODUCTS.filter((p) => p.license).map((p) => p.license.level)) <= sim.topRank, 'every licence can be reached');
});

test('ripping, fusing, displays, deck, bulk, pack machine', () => {
  const g = rich(boot()), {sim, state} = g, check = ledger(g), c = state.cartons[0].uid;
  bad(sim.ripFrom({carton: 9999})); bad(sim.ripFrom({furn: 9999, slot: 0})); bad(sim.ripFrom({carton: box(g, 'sleeves_plain', 0)})); state.cartons.pop();
  const r = good(sim.ripFrom({carton: c})); assert.equal(r.keys.length, 7); assert.equal(r.isNew.length, 7); assert.equal(r.values.length, 7); assert.equal(r.kind, 'normal'); check();
  const many = good(sim.ripCarton(c, 10)); assert.equal(many.packs.length, 10); assert.equal(good(sim.ripCarton(c)).packs.length, 21); assert.equal(g.S.carton(c), undefined); bad(sim.ripCarton(c, 3)); assert.equal(state.pity, 32); check();
  const give = (key, n) => { state.cards[key] = (state.cards[key] || 0) + n; state.seen[key] = 1; };
  give('dawn-01-1', 6); give('rings-01-1', 1); give('dawn-02-5', 5);
  const check2 = ledger(g);
  bad(sim.fuse(['dawn-01-1'])); bad(sim.fuse(Array(5).fill('nope-1'))); bad(sim.fuse([...Array(4).fill('dawn-01-1'), 'rings-01-1']), /same set/); bad(sim.fuse(Array(5).fill('dawn-02-5'))); bad(sim.fuse(Array(5).fill('abyss-01-0')), /do not have/);
  assert.equal(good(sim.fuse(Array(5).fill('dawn-01-1'))).key.slice(-1), '2'); check2();
  const table = state.furniture.find((f) => f.type === 'case_table');
  bad(sim.showCard(table.uid, 99, {key: 'dawn-01-1'}, 100)); bad(sim.showCard(table.uid, 0, {key: 'dawn-01-1'}, 0)); bad(sim.showCard(table.uid, 0, {key: 'fall-36-5'}, 100), /do not have/); bad(sim.showCard(table.uid, 0, null, 5));
  good(sim.showCard(table.uid, 0, {key: 'dawn-02-5', grade: null, uid: null}, 900)); bad(sim.showCard(table.uid, 0, {key: 'dawn-02-5'}, 900), /already/); check2();
  good(sim.setCardPrice(table.uid, 0, 1000)); bad(sim.setCardPrice(table.uid, 1, 1000)); bad(sim.setCardPrice(table.uid, 0, -1)); good(sim.takeCard(table.uid, 0)); bad(sim.takeCard(table.uid, 0)); check2();
  const vault = good(sim.place(kit(g, 'case_vault'), 2.6, -8, 3)).uid; bad(sim.showCard(vault, 0, {key: 'dawn-02-5'}, 900), /graded/);
  bad(sim.setDeck(['dawn-01-0'])); bad(sim.setDeck('x'));
  const deck = []; for (let i = 1; i <= 12; i++) { const k = `dawn-${String(i).padStart(2, '0')}-0`; if (!state.cards[k]) give(k, 1); deck.push(k); }
  good(sim.setDeck(deck)); const check3 = ledger(g);
  while (sim.spare(deck[0])) state.cards[deck[0]]--;
  bad(sim.showCard(table.uid, 0, {key: deck[0]}, 100), /duel deck/);
  bad(sim.sellBulk([]), /bench/); good(sim.place(kit(g, 'bench'), -0.5, -11.5, 0)); bad(sim.sellBulk(['dawn-02-5']), /takes/);
  give('dawn-20-0', 400); const check4 = ledger(g), bulk = good(sim.sellBulk(Array(370).fill('dawn-20-0'))); assert.equal(bulk.crates, 2); assert.equal(bulk.tins, 1); assert.equal(bulk.used, 350); check4(); bad(sim.sellBulk(Array(300).fill('dawn-20-0')), /do not have/);
  const bot = good(sim.place(kit(g, 'packbot'), 0, -7, 0)).uid; bad(sim.loadBot(bot, 9999)); bad(sim.loadBot(1, box(g, 'pack_dawn'))); bad(sim.collectBot(bot), /yet/); bad(sim.loadBot(bot, g.S.carton(bulk.cartons[0]).uid), /booster/);
  const check5 = ledger(g); good(sim.loadBot(bot, state.cartons.find((o) => o.product === 'pack_dawn').uid)); check5(); run(g, 40); check5(); assert.equal(good(sim.collectBot(bot)).keys.length, 42); check5(); bad(sim.sell(bot), /Empty/); void check3;
});

test('grading agrees with the loupe', () => {
  for (const cards of [stub, real]) {
    const g = rich(boot({cards}), 3), {sim, state} = g, key = 'dawn-03-3';
    bad(sim.inspect(key), /do not have/); state.cards[key] = 6; state.seen[key] = 1;
    bad(sim.gradeSend([key], 'dock'), /rank/); state.level = 20; bad(sim.gradeSend([key], 'nope')); bad(sim.gradeSend([], 'dock')); bad(sim.gradeSend(Array(7).fill(key), 'dock')); bad(sim.gradeCollect(), /Nothing/);
    const check = ledger(g), ranges = [];
    for (let i = 0; i < 6; i++) { const a = good(sim.inspect(key)), b = good(sim.inspect(key)); assert.deepEqual(a, b, 'looking twice changes nothing'); ranges.push(a.range); assert.equal(good(sim.gradeQuote([key], 'dock')).fee, good(sim.gradeSend([key], 'dock')).fee); }
    check(); bad(sim.gradeCollect(), /lab/);
    for (let i = 0; i < 3; i++) { good(sim.finishDay()); good(sim.startNextDay()); }
    const back = sim.gradeCollect(); assert.equal(back.length, 6); check();
    back.forEach((b, i) => assert.ok(b.grade >= ranges[i][0] && b.grade <= ranges[i][1], `${b.grade} outside ${ranges[i]}`));
    const slab = state.graded[0], vault = good(sim.place(kit(g, 'case_vault'), 2.6, -8, 3)).uid; good(sim.showCard(vault, 0, slab, 5000)); assert.equal(state.graded.length, 5); good(sim.takeCard(vault, 0)); assert.equal(state.graded.length, 6); check();
  }
  // Sending cards blind should come out about even.
  const rng = createRng(5);
  for (const s of boot({cards: real}).sim.GRADE_SERVICES) {
    let paid = 0, gain = 0;
    for (let i = 0; i < 6000; i++) { const raw = 1000 * (1 + rng() * 9), {grade} = real.latentGrade(`dawn-${String(1 + i % 36).padStart(2, '0')}-3`, 11, i); paid += s.fee + raw * s.share; gain += raw * (real.gradeMultiplier(grade) - 1); }
    assert.ok(gain / paid > 0.6 && gain / paid < 1.5, `${s.id} returns ${(gain / paid).toFixed(2)} per dollar of fees`);
  }
});

test('a handful of packs, box flaps and selling a boxed piece', () => {
  const g = boot(), {sim, state, S} = g, check = ledger(g), shelf = state.furniture.find((f) => f.type === 'shelf_wall'), box1 = state.cartons[0].uid, qty = () => shelf.slots[0].qty;
  const inHand = () => state.cartons.find((c) => c.where === 'held');
  bad(sim.takePacks(shelf.uid, 0), /Nothing/); bad(sim.openBox(box1, true), /not holding/);
  good(sim.pickUp(box1)); good(sim.openBox(box1, true)); assert.equal(S.carton(box1).open, true); good(sim.openBox(box1, false)); assert.equal(S.carton(box1).open, false);
  good(sim.stockSlot(shelf.uid, 0, box1, 20)); assert.equal(S.carton(box1).open, true, 'stocking opens the flaps'); bad(sim.takePacks(shelf.uid, 0), /full/);
  good(sim.putDown(box1, 0, 4, 0)); check();
  for (let i = 0; i < 8; i++) assert.equal(good(sim.takePacks(shelf.uid, 0)).qty, i + 1);
  assert.equal(good(sim.takePacks(shelf.uid, 0)).full, true); assert.equal(inHand().qty, 8); assert.equal(qty(), 12); check();
  bad(sim.pickUp(box1), /full/); bad(sim.openBox(inHand().uid, true), /nothing to open/);
  good(sim.stockSlot(shelf.uid, 0, inHand().uid, 3)); assert.equal(qty(), 15); check();
  good(sim.ripFrom({carton: inHand().uid})); assert.equal(inHand().qty, 4);
  assert.equal(good(sim.putDown(inHand().uid, 1, 4, 0)).stowed, true); assert.equal(inHand(), undefined); assert.equal(qty(), 19, 'the rest goes back on its shelf');
  good(sim.takePacks(shelf.uid, 0)); good(sim.stockSlot(shelf.uid, 0, inHand().uid)); assert.equal(inHand(), undefined, 'an empty hand holds nothing');
  // A save made with packs in hand puts them back when it is opened again.
  good(sim.takePacks(shelf.uid, 0)); good(sim.takePacks(shelf.uid, 0));
  const back = boot({state: structuredClone(state)}).state; assert.equal(back.cartons.some((c) => c.loose), false); assert.equal(back.furniture.find((f) => f.uid === shelf.uid).slots[0].qty, 19);
  good(sim.putDown(inHand().uid, 1, 4, 0));
  // Furniture: boxed with its stock it cannot be sold, with only a label left on it it can.
  const packed = good(sim.pack(shelf.uid)).uid; bad(sim.sellKit(packed), /Unpack/); bad(sim.sellKit(box1), /kit/);
  S.carton(packed).contents.slots[0].qty = 0; const money = state.money, r = good(sim.sellKit(packed)); assert.equal(state.money, money + r.refund); assert.ok(r.refund > 0); assert.equal(S.carton(packed), undefined);
  const counter = state.furniture.find((f) => f.type === 'counter'); bad(sim.sellKit(good(sim.pack(counter.uid)).uid), /counter/);
});
