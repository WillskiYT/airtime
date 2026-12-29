// Reloading at any moment, repeatability and speed.
import {test, assert, real, createRng, PRODUCTS, CREW, boot, reload, run, rich, good, census, ledger, sound, createPlayer} from './sim-kit.mjs';

test('saves load from any moment and lose nothing', () => {
  let g = boot({seed: 21, cards: real}); const dice = createRng(4), phases = new Set();
  rich(g, 14, 2e6); for (const p of PRODUCTS) if (p.license && p.license.level <= 9) g.sim.buyLicense(p.id);
  createPlayer(g).day(); let reloads = 0;
  for (let round = 0; round < 60; round++) {
    const {state, sim} = g;
    if (state.phase === 'report') sim.startNextDay();
    if (state.phase === 'prep') { if (!state.crew.length) { sim.hire('pim'); sim.hire('bosk'); sim.assign('bosk', 'stock'); } sim.order([{product: dice.pick(state.licenses), cartons: 3}]); const c = state.cartons.find((o) => o.where === 'floor' && o.product); if (c && dice.chance(0.5)) sim.pickUp(c.uid); if (dice.chance(0.6)) sim.setOpen(true); }
    run(g, dice.range(3, 260)); if (dice.chance(0.3)) sim.finishDay();
    phases.add(state.phase); const before = census(g), money = state.money; g = reload(g); reloads++;
    assert.deepEqual(census(g), before); assert.equal(g.state.money, money); assert.equal(g.state.phase, state.phase); sound(g); const check = ledger(g); run(g, 20, 0.1, check);
  }
  assert.deepEqual([...phases].sort(), ['closing', 'open', 'prep', 'report'], 'saved in every phase'); assert.equal(reloads, 60);
});

test('the same seed plays out the same way', () => {
  const play = () => { const g = boot({seed: 99, cards: real}), me = createPlayer(g); for (let d = 0; d < 4; d++) me.day(); const {createdAt, ...rest} = g.state; return JSON.stringify(rest); };
  assert.equal(play(), play());
});

test('twenty-five customers and six crew stay under 2 ms a tick', () => {
  const g = rich(boot({seed: 5, cards: real}), 28), {sim, state, S} = g;
  for (const p of PRODUCTS) if (p.license && p.license.level <= 28) sim.buyLicense(p.id);
  for (const [cx, cz] of [[-1, 0], [-1, 1], [0, 2]]) good(sim.buyModule(cx, cz, 'shop'));
  good(sim.leaseLot()); for (const cz of [0, 1]) good(sim.setModuleKind(1, cz, 'shop'));
  const me = createPlayer(g); for (let d = 0; d < 3; d++) me.day(); good(sim.startNextDay()); for (const c of CREW) sim.hire(c.id); good(sim.setOpen(true));
  while (sim.runtime.customers.length < 25) { S.spawn(); run(g, 1); }
  let ms = 0, n = 0, worst = 0;
  for (let i = 0; i < 6000; i++) { while (sim.runtime.customers.length < 25) S.spawn(); const t = performance.now(); sim.tick(1 / 60); const took = performance.now() - t; ms += took; worst = Math.max(worst, took); n++; }
  assert.equal(sim.runtime.crew.length, 6);
  if (process.env.SIM_TABLE) console.log(`tick: ${(ms / n).toFixed(3)} ms average, ${worst.toFixed(1)} ms worst`);
  assert.ok(ms / n < 2, `${(ms / n).toFixed(2)} ms`);
});
