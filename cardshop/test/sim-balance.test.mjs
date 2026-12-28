// Forty days of sensible play. SIM_TABLE=1 prints the table.
import {test, assert, real, boot, ledger, crowdWatch, createPlayer} from './sim-kit.mjs';

test('forty days of sensible play meet the design targets', () => {
  const g = boot({seed: 7, cards: real}), {state} = g, me = createPlayer(g), check = ledger(g), watch = crowdWatch(g), rows = [], minutes = {}, usd = (c) => String(Math.round(c / 100)).padStart(6);
  let at = 0, hired = null;
  g.look = watch.look;
  g.bus.on('level', ({level}) => { minutes[level - 1] = (state.playSeconds - at) / 60; at = state.playSeconds; });
  g.bus.on('crew:hire', () => { hired ??= state.level; });
  for (let d = 0; d < 40; d++) { const r = me.day(); check(); rows.push(r); assert.ok(r.walkouts.every((w) => w.reason)); }
  if (process.env.SIM_TABLE) {
    console.log('day rank visitors served  sales  goods running profit  money cost/gross');
    for (const r of rows) if (r.day < 6 || r.day % 3 === 0 || r.day === 40) console.log(`${String(r.day).padStart(3)} ${String(r.rank).padStart(4)} ${String(r.customers).padStart(8)} ${String(r.served).padStart(6)} ${usd(r.revenue)} ${usd(r.goods)} ${usd(r.runningTotal)} ${usd(r.profit)} ${usd(r.money)} ${String(Math.round(100 * r.runningTotal / Math.max(1, r.gross))).padStart(9)}%`);
    console.log('minutes per rank', Object.entries(minutes).map(([k, v]) => `${k}:${v.toFixed(0)}`).join(' '), '| rescued', g.S.rescued || 0);
  }
  assert.ok(hired <= 4, `first hire at rank ${hired}`);
  assert.equal(state.level, 30);
  for (const [rank, m] of Object.entries(minutes)) assert.ok(m < 27, `rank ${rank} took ${m.toFixed(1)} minutes`);
  const share = (from, to) => { const l = rows.filter((r) => r.rank >= from && r.rank <= to); return l.reduce((n, r) => n + r.runningTotal, 0) / l.reduce((n, r) => n + r.gross, 0); };
  for (const [a, b] of [[4, 9], [10, 19], [20, 29], [30, 30]]) assert.ok(share(a, b) > 0.26 && share(a, b) < 0.52, `running costs are ${Math.round(share(a, b) * 100)}% of gross at ranks ${a} to ${b}`);
  assert.ok(rows.slice(3).every((r) => r.money > 0) && rows.at(-1).profit > rows[9].profit);
});
