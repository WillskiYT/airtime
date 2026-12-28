// No save can be locked.
import {test, assert, real, createRng, PRODUCTS, FURNITURE, CREW, EVENTS, STYLES, boot, run, good, ledger, crowdWatch, createPlayer} from './sim-kit.mjs';

test('a careless player can always recover', () => {
  for (const seed of [3, 4, 5]) {
    const g = boot({seed, cards: real}), {sim, state} = g, dice = createRng(seed), check = ledger(g), watch = crowdWatch(g);
    for (let d = 0; d < 30; d++) {
      if (state.phase === 'report') good(sim.startNextDay());
      sim.takeLoan(dice.int(1000, 90000)); for (const id of state.licenses) sim.setPrice(id, Math.round(sim.marketPrice(id) * dice.range(0.3, 3)));
      for (let i = 0; i < 4; i++) sim.order([dice.chance(0.5) ? {furn: dice.pick(FURNITURE).id, qty: dice.int(1, 4)} : {product: dice.pick(PRODUCTS).id, cartons: dice.int(1, 5)}]);
      sim.buyLicense(dice.pick(PRODUCTS).id); sim.buyStyle(dice.pick(STYLES).id); sim.hire(dice.pick(CREW).id); sim.setEvent(dice.pick(EVENTS).id); const q = sim.moduleQuote(); sim.buyModule(q.spots[0].cx, q.spots[0].cz, 'shop');
      run(g, 14); for (const c of [...state.cartons]) if (dice.chance(0.4) && c.kind === 'stock') { if (dice.chance(0.5)) sim.ripCarton(c.uid); else sim.recycle(c.uid); }
      for (const f of state.furniture) f.slots.forEach((_, i) => { const c = state.cartons.find((o) => o.product); if (c && dice.chance(0.3)) sim.stockSlot(f.uid, i, c.uid, 12); });
      if (dice.chance(0.8)) { good(sim.setOpen(true)); run(g, dice.range(20, 300), 0.1, () => watch.look(0.1)); if (state.phase === 'open') sim.setOpen(false); }
      for (let i = 0; i < 2500 && !sim.finishDay().ok; i++) sim.tick(0.1); assert.equal(state.phase, 'report'); check();
    }
    const low = state.money, rank = state.level, me = createPlayer(g); let r; for (let d = 0; d < 14; d++) { r = me.day(); check(); }
    assert.ok(r.profit > 0 && state.level > rank, `seed ${seed}: from ${low} cents at rank ${rank} to ${state.money} at rank ${state.level}`); assert.ok(state.loan === 0 || state.history.slice(-6).some((x) => x.loanRepaid > 0));
  }
});
