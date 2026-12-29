// Tutorial steps and long-term goals. Each reads a number from the save, so progress survives anything.
import {SETS} from '../data/sets.js';
import {FURN} from '../data/furniture.js';

export function installGoals(S) {
  const {state, sim, bus, cards, no, yes} = S;
  const stat = (k) => () => state.stats[k] || 0;
  let seenFor = -1, seen = {total: 0};
  const collected = (set) => () => {                                     // counted from every card ever owned
    const n = Object.keys(state.seen).length;
    if (n !== seenFor) { seenFor = n; seen = {total: n}; for (const k of Object.keys(state.seen)) { const s = k.split('-')[0]; seen[s] = (seen[s] || 0) + 1; } }
    return seen[set] || 0;
  };
  const setSize = (id) => cards.allKeys(id).length;
  const T = (id, title, hint, progress, target = 1, reward = {money: 500}) => ({id, title, hint, progress, target, reward, tutorial: true});
  const G = (id, title, progress, target, reward) => ({id, title, progress, target, reward});
  const GOALS = [
    T('t_stock',  'Stock a shelf', 'Pick up a carton outside, look at a shelf and hold the left button.', stat('stocked'), 12),
    T('t_price',  'Set a price', 'Click a stocked shelf, or roll the wheel. A little above market price works well.', stat('priced')),
    T('t_open',   'Open the shop', 'Use the sign by the door.', stat('opened')),
    T('t_serve',  'Serve three customers', 'Work the counter, scan the items and take the payment.', stat('served'), 3, {money: 1000}),
    T('t_rip',    'Rip a booster pack', 'Look at some packs and press E.', stat('ripped')),
    T('t_show',   'Put a card up for sale', 'Use the card table at the back.', stat('shown')),
    T('t_close',  'Finish your first day', 'Close up, then read the report.', stat('days'), 1, {money: 1500}),
    T('t_order',  'Order more stock', 'Use the station console, or your phone.', stat('ordered'), 1, {money: 1000}),
    T('t_table',  'Set up a duel table', `Duel tables open up at level ${FURN.play_small.level}. Order one, carry it in and leave room for the chairs.`, () => state.furniture.filter((f) => FURN[f.type].seats.length).length, 1, {money: 1500, xp: 20}),
    T('t_match',  'Host 5 matches', 'People sit down on their own once two of them want a game.', stat('matches'), 5, {money: 2000, xp: 30}),
    T('t_sales',  'Sell 100 items', 'Keep the shelves full and the line short.', () => state.totals.sales, 100, {money: 4000, xp: 40}),
    G('g_licence', 'Buy your first licence', stat('licences'), 1, {money: 2000, xp: 20}),
    G('g_hire',    'Hire someone', stat('hired'), 1, {money: 3000, xp: 40}),
    G('g_module',  'Dock a new module', stat('modules'), 1, {money: 4000, xp: 60}),
    G('g_lot',     'Rent building B', stat('lot'), 1, {money: 50000, xp: 150}),
    G('g_table',   'Host 10 matches', stat('matches'), 10, {money: 3000, xp: 50}),
    G('g_deals',   'Close 5 deals', stat('deals'), 5, {money: 4000, xp: 60}),
    G('g_contract', 'Fill 3 contracts', stat('contracts'), 3, {money: 8000, xp: 100}),
    G('g_grade',   'Send 5 cards for grading', stat('graded'), 5, {money: 5000, xp: 60}),
    G('g_ten',     'Own a perfect 10', stat('tens'), 1, {money: 10000, xp: 120}),
    G('g_fuse',    'Fuse 10 times', stat('fused'), 10, {money: 6000, xp: 80}),
    G('g_dust',    'Clear 25 patches of moondust', stat('dust'), 25, {money: 3000, xp: 40}),
    G('g_duel',    'Win 10 duels', stat('duelWins'), 10, {money: 10000, xp: 150}),
    G('g_cup',     'Win a tournament', stat('cups'), 1, {money: 20000, xp: 250}),
    G('g_event',   'Host 5 event nights', stat('events'), 5, {money: 8000, xp: 100}),
    G('g_packs',   'Rip 250 packs', () => state.totals.packs, 250, {money: 10000, xp: 150}),
    G('g_sales',   'Sell 2,000 items', () => state.totals.sales, 2000, {money: 15000, xp: 250}),
    G('g_look',    'Reach 40 appeal', () => Math.floor(state.appeal), 40, {money: 12000, xp: 150}),
    G('g_rank10',  'Reach level 10', () => state.level, 10, {money: 10000}),
    G('g_rank20',  'Reach level 20', () => state.level, 20, {money: 40000}),
    G('g_rank30',  'Reach level 30', () => state.level, 30, {money: 100000}),
    G('g_cards',   'Collect 300 different cards', collected('total'), 300, {money: 25000, xp: 300}),
    ...SETS.map((s, i) => G(`g_set_${s.id}`, `Complete ${s.name}`, collected(s.id), setSize(s.id), {money: 60000 * (i + 1), xp: 500 * (i + 1)})),
    G('g_supernova', 'Open a Supernova pack', stat('supernova'), 1, {money: 30000, xp: 300}),
    G('g_move',    'Move to a busier station', () => state.moves, 1, {money: 25000, xp: 500}),
  ];
  const byId = Object.fromEntries(GOALS.map((g) => [g.id, g]));

  const pay = (g) => {
    state.goals[g.id].claimed = true;
    if (g.reward.money) S.gain(g.reward.money, 'goal');
    if (g.reward.xp) S.addXp(g.reward.xp);
  };
  S.checkGoals = () => {
    for (const g of GOALS) {
      if (state.goals[g.id]?.done || g.progress() < g.target) continue;
      state.goals[g.id] = {done: state.day, claimed: false};
      bus.emit('goal', {id: g.id});
      if (g.tutorial) pay(g);                                            // first steps pay at once, with nothing to collect
    }
    const steps = GOALS.filter((g) => g.tutorial);
    state.tutorial = steps.findIndex((g) => !state.goals[g.id]?.done);
    if (state.tutorial < 0) state.tutorial = steps.length;
  };
  sim.goals = () => GOALS.map((g) => { const r = state.goals[g.id]; return {id: g.id, title: g.title, hint: g.hint || null, tutorial: !!g.tutorial, progress: r?.done ? g.target : Math.min(g.target, g.progress()), target: g.target, reward: g.reward, done: !!r?.done, claimed: !!r?.claimed}; });
  sim.claimGoal = (id) => {
    const g = byId[id], r = state.goals[id];
    if (!g) return no('No such goal');
    if (!r?.done) return no('Not finished yet');
    if (r.claimed) return no('Already claimed');
    pay(g);
    return yes({reward: g.reward});
  };
}
