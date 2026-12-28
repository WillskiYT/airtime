// Awkward shops, rearranged while full.
import {test, assert, L, real, createRng, PRODUCTS, FURN, CREW, boot, rich, good, kit, box, ledger, crowdWatch, linesClear} from './sim-kit.mjs';

test('random shops, moved around while full: nobody stuck, nobody inside a solid', () => {
  let peak = 0, days = 0, moves = 0, rescued = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = rich(boot({seed, cards: real}), 28), {sim, state, S} = g, dice = createRng(seed * 31), watch = crowdWatch(g);
    for (const p of PRODUCTS) if (p.license && p.license.level <= 28) sim.buyLicense(p.id);
    for (let i = 0; i < 2 + seed % 5; i++) { const q = dice.pick(sim.moduleQuote().spots); sim.buyModule(q.cx, q.cz, dice.chance(0.2) ? 'storage' : 'shop'); }
    const spot = () => { const m = dice.pick(state.modules); return [m.cx * 6 + dice.range(-2.9, 2.9), -m.cz * 6 - dice.range(0.1, 5.9), dice.int(0, 3)]; };
    for (let i = 0; i < 24 * state.modules.length; i++) {
      const id = dice.pick(['shelf_wall', 'shelf_double', 'shelf_tall', 'case_table', 'case_glass', 'play_small', 'play_big', 'counter', 'rack_small', 'plant_fern', 'purifier', 'case_wall', 'statue_drift', 'pod_stand']);
      if (id === 'counter' && S.counters().length >= 4) continue;
      const c = S.carton(kit(g, id)), [x, z, rot] = spot(), t = FURN[id], w = t.mount === 'wall' || dice.chance(0.5) ? L.snapToWall(state, id, x, z, 3) : null;
      if (!(w ? sim.place(c.uid, w.x, w.z, w.rot) : sim.place(c.uid, x, z, rot)).ok) S.removeCarton(c);
    }
    for (const f of state.furniture) { f.slots.forEach((_, i) => { const id = dice.pick(state.licenses); if (S.slotCap(f, i, id)) sim.stockSlot(f.uid, i, box(g, id), 64); }); f.cards.forEach((c, i) => { const key = dice.pick(real.allKeys('dawn')); state.cards[key] = (state.cards[key] || 0) + 1; state.seen[key] = 1; sim.showCard(f.uid, i, {key}, 100); }); }
    for (const c of CREW.slice(0, 1 + seed % 6)) good(sim.hire(c.id));
    sim.setCardRefill({minValue: 1, maxValue: 1e7, keepOne: false, markup: 0});
    const check = ledger(g);
    for (let d = 0; d < 2; d++) {
      if (state.phase === 'report') good(sim.startNextDay());
      good(sim.setOpen(true));
      for (let k = 0; state.phase === 'open' || sim.runtime.customers.some((p) => p.entered && !p.leaving); k++) {
        if (state.phase === 'open' && sim.runtime.customers.length < 25 && k % 8 === 0) S.spawn(dice.chance(0.5));
        if (k % 90 === 89) {                                             // somebody rearranges the shop mid-day
          const f = dice.pick(state.furniture), [x, z, rot] = spot(), w = FURN[f.type].mount === 'wall' ? L.snapToWall(state, f.type, x, z, 3) : null;
          if ((w ? sim.move(f.uid, w.x, w.z, w.rot) : sim.move(f.uid, x, z, rot)).ok) moves++;
          if (dice.chance(0.15)) { const p = sim.pack(f.uid); if (p.ok) for (let i = 0; i < 30; i++) { const [a, b, r] = spot(); if (sim.place(p.uid, a, b, r).ok) break; } }
          if (state.cartons.length > 60) for (const c of state.cartons.filter((o) => o.where === 'floor' && o.kind === 'stock').slice(0, 30)) sim.recycle(c.uid);
          linesClear(g);
          check();
        }
        sim.tick(0.1); watch.look(0.1);
        assert.ok(k < 12000, `day never ends: ${sim.runtime.customers.map((p) => `${p.id} ${p.do}/${p.then}`).join(', ')}`);
      }
      good(sim.finishDay()); check(); days++;
    }
    peak = Math.max(peak, watch.stats().peak); rescued += S.rescued || 0;
  }
  assert.equal(peak, 25); assert.ok(moves > 200, `${moves} moves`);
  assert.ok(rescued < days * 3, `${rescued} people had to be helped in ${days} days`);
  if (process.env.SIM_TABLE) console.log(`layouts: ${days} full days, ${moves} mid-day moves, ${rescued} people helped out`);
});
