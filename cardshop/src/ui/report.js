// The evening report, printed on one long receipt: what the day earned, how it compares, and why people left with empty hands.
import {h, plural, signed} from './dom.js';
import {btn, fmt, fmtShort, ic, meter} from './kit.js';
import {SHIP} from '../data/events.js';

// One useful thing to try tomorrow, picked from the most common reason people left.
const ADVICE = {
  price: ['Ease a few prices. The console shows how many shoppers accept each one.', 'prices'], budget: ['Add something cheap near the door, like sleeves or dice.', 'licences'], stock: ['Order a little more. "Fill the gaps" at the console does the counting.', 'orders'],
  range: ['A new licence would cover what people asked for.', 'licences'], queue: ['Serve sooner, or put someone on the counter.', 'crew'], nopay: ['Someone has to stand at the counter while you do other jobs.', 'crew'], crowd: ['The shop was full. Another module makes room.', 'shop'], dust: ['Clear moondust sooner, or place a purifier.', 'furniture'],
  seat: ['More seats would keep players around.', 'furniture'], fee: ['Lower the table fee a little.', 'events'], offer: ['Talk to people who bring a deal before they give up.', null], card: ['Put more single cards on show.', null],
};
const SOURCE = {sale: 'Counter sales', tip: 'Tips', table: 'Table fees', tables: 'Table fees', offer: 'Cards sold in deals', contract: 'Contracts', prize: 'Tournament prizes'};
export function createReport(env) {
  const {state, sim} = env;
  const delta = (now, before) => { if (before == null) return null; const d = now - before, p = before ? d / Math.abs(before) * 100 : 0; return h('small', {class: d > 0 ? 'good' : d < 0 ? 'loss' : 'mut'}, ic(d > 0 ? 'up' : d < 0 ? 'down' : 'flat', 0.85), before ? `${signed(p)} on yesterday` : 'Same as yesterday'); };
  function view(r) {
    const past = state.history.filter((x) => x.day < r.day), y = past.at(-1), week = [...past.slice(-6), r], top = Math.max(1, ...week.map((x) => x.revenue)), left = r.walkouts.filter((w) => w.code !== 'look'), gone = left.reduce((n, w) => n + w.count, 0), worst = left.find((w) => ADVICE[w.code]), tip = worst && ADVICE[worst.code];
    const row = (k, a, b, cls) => [h('span', {key: `${k}a`}, a), h('span', {key: `${k}b`, class: cls}, b)];
    const costs = [['goods', 'Cost of goods sold', r.goods], ['rent', 'Rent', r.running.rent], ['levy', 'Dock levy', r.running.levy], ['power', 'Power', r.running.power], ['wages', 'Wages', r.running.wages], ['hosting', 'Hosting', r.running.hosting]].filter((c) => c[2]);
    const next = () => { env.shut('report'); if (state.phase === 'report' && !sim.remote) env.run(sim.startNextDay()); };
    return h('section.hh-receipt.paper', {tabindex: -1},
      h('div.shop', null, h('b', null, state.shopName), h('span.sm', null, `Day ${r.day}, closing receipt`), r.ship !== 'none' && h('span.sm.mut', null, `${SHIP[r.ship]?.name} was in port`)),
      h('section', {key: 'money'}, h('div.kv', null, Object.entries(r.sources).sort((a, b) => b[1] - a[1]).map(([k, v]) => row(k, SOURCE[k] || k, fmt(v)))), h('div.kv', null, h('b', {key: 'a'}, 'Takings'), h('b', {key: 'b'}, fmt(r.revenue))), h('div.end', null, delta(r.revenue, y?.revenue))),
      h('section', {key: 'costs'}, h('div.kv', null, costs.map(([k, n, v]) => row(k, n, `-${fmt(v)}`))), h('div.kv.total', null, h('b', {key: 'a'}, 'Profit'), h('b', {key: 'b', class: r.profit < 0 ? 'loss' : 'good'}, fmt(r.profit))), h('div.end', null, delta(r.profit, y?.profit))),
      h('section', {key: 'people'}, h('div.kv', null, row('v', 'Visitors', String(r.customers)), row('s', 'Served', String(r.served)), row('g', 'Left without buying', String(gone)), r.best && row('b', `Best seller, ${r.best.name}`, String(r.best.qty)))),
      left.length > 0 && h('section', {key: 'why'}, h('h4', null, 'Why people left without buying'), h('div.reasons.sm', null, left.slice(0, 5).map((w) => h('div.r', {key: w.code}, h('span', null, w.reason), meter(w.count / left[0].count, 'var(--red)'), h('b.num', null, String(w.count)))))),
      r.missed.length > 0 && h('section', {key: 'miss'}, h('h4', null, 'Sales you missed'), r.missed.slice(0, 3).map((m) => h('div.row.sm', {key: `${m.code}${m.what}`}, h('span.grow', null, `${m.name}: ${m.reason.toLowerCase()}`), h('b', null, m.value ? fmtShort(m.value) : `${m.count}x`)))),
      week.length > 1 && h('section', {key: 'week'}, h('h4', null, 'Takings this week'), h('div.chart', {role: 'img', 'aria-label': week.map((x) => `Day ${x.day} ${fmt(x.revenue)}`).join(', ')}, week.map((x) => h('div', {key: String(x.day), class: x === r ? 'now' : ''}, h('span', null, fmtShort(x.revenue)), h('i', {style: {'--v': `${Math.round(x.revenue / top * 72)}%`}})))), h('div.row', {style: {gap: '.35rem'}}, week.map((x) => h('span.sm.mut', {key: String(x.day), style: {flex: 1, 'text-align': 'center'}}, x === r ? 'Today' : `Day ${x.day}`)))),
      tip && h('section', {key: 'tip'}, h('h4', null, 'For tomorrow'), h('span', null, tip[0]), tip[1] && h('div', null, btn('Show me', () => env.ui.openTablet(tip[1]), {cls: 'small'}))),
      h('section.sm', {key: 'rest'}, h('span', null, `${r.xp} XP earned${r.ranks.length ? `, reached level ${r.ranks.at(-1)}` : ''}`), r.ripped > 0 && h('span', null, `${plural(r.ripped, 'pack')} ripped`), r.loanRepaid > 0 && h('span', null, `${fmt(r.loanRepaid)} went toward your loan`), r.billsOwed > 0 && h('span', null, `Bills: ${fmt(r.billsOwed)} due by day ${r.billsDue}`)),
      h('div.hh-foot', {key: 'foot'}, btn(state.phase === 'report' && !sim.remote ? `Start day ${state.day + 1}` : 'Close', next, {cls: 'go', focus: true}), state.phase === 'report' && btn('Plan first', () => env.ui.openTablet('orders'), {title: 'Order and set prices before the new day starts'}), h('span.grow'), state.phase === 'report' && h('button.x', {type: 'button', onclick: () => env.shut('report')}, 'Put away', h('span.key', null, 'Esc'))));
  }
  // The arrow keys roll the paper, because the focus rests on the button at its end.
  function key(e) {
    const by = {ArrowDown: 80, ArrowUp: -80, PageDown: 400, PageUp: -400}[e.code], el = by && env.layer.querySelector('.hh-receipt');
    if (el) el.scrollTop += by;
    return !!el;
  }
  return {open(r) { if (r) env.open('report', {label: `Report for day ${r.day}`, on: 'receipt', prop: true, min: [22, 26], pause: true, solid: true, key, view: () => view(r), sound: false}); }};
}
