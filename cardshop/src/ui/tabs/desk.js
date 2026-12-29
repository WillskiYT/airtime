// Contracts, Grading, Goals and Bills: the paperwork.
import {h, clamp, plural, parseMoney} from '../dom.js';
import {btn, fmt, fmtShort, ic, seg, none, meter} from '../kit.js';
import {PRODUCT} from '../../data/products.js';
import {GRADE_SERVICES} from '../../data/events.js';

const left = (n) => (n < 0 ? 'Overdue' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : `${n} days left`);
export function contractsTab(env) {
  const {state, sim} = env;
  // The same paper pinned on the board, shortened to what fits on a slip.
  const slip = (c, i) => h('section.paper.pin.slip', {key: String(c.id), class: `s${i % 3}`}, h('div.row', null, h('b.grow.cut', null, c.client), h('small', null, c.active ? left(c.dueDay - state.day) : plural(c.days, 'day'))),
    c.needs.map((n, k) => h('div.row.sm', {key: String(k)}, h('span.grow', null, n.text), h('b', {class: n.have >= n.qty ? 'good' : ''}, `${n.have} of ${n.qty}`))),
    h('div.row', null, h('b.grow', null, fmt(c.reward)), action(c)));
  const action = (c) => (c.active ? btn(c.ready ? 'Deliver' : 'Not ready', () => env.run(sim.fillContract(c.id), {text: `Paid ${fmt(c.reward)} by ${c.client}`}), {cls: 'go small', disabled: !c.ready, snd: 'none'})
    : btn('Take it', () => env.run(sim.acceptContract(c.id), {sound: 'stamp', text: 'Contract taken'}), {cls: 'small', snd: 'none'}));
  function card(c) {
    return h('div.tile', {key: String(c.id), class: c.ready && c.active ? 'on' : ''}, h('div.row', null, h('span.grow', {style: {'min-width': 0}}, h('b', null, c.client), h('small', null, c.title)), h('span.pill', {class: c.active && c.dueDay - state.day < 1 ? 'berry' : ''}, c.active ? left(c.dueDay - state.day) : `${plural(c.days, 'day')} to fill`)),
      h('div.stack.tight', null, c.needs.map((n, i) => h('div.stack.tight', {key: String(i)}, h('div.row.sm', null, n.product ? env.porthole(n.product, 'product', '2rem') : env.element(n.element), h('span.grow', null, n.text), h('b', {class: n.have >= n.qty ? 'good' : ''}, `${n.have} of ${n.qty}`)), meter(n.have / n.qty)))),
      h('div.acts', null, h('b.grow', null, fmt(c.reward), h('small', null, `and ${c.xp} XP`)), action(c)));
  }
  return {
    slip, badge: () => sim.contracts().filter((c) => c.active ? c.ready : true).length,
    view() {
      const all = sim.contracts(), mine = all.filter((c) => c.active), offers = all.filter((c) => !c.active);
      return h('div.pad.stack', {style: {height: '100%'}}, h('p.mut', null, 'Clients take goods from your cartons first, then from your shelves. For card orders the cheapest matching spares go, never your duel deck.'),
        mine.length > 0 && h('h3', null, 'Yours'), mine.length > 0 && h('div.tiles', {style: {'--t': '18rem'}}, mine.map(card)),
        h('h3', null, 'Offers'), offers.length ? h('div.tiles', {style: {'--t': '18rem'}}, offers.map(card)) : none('contracts', 'No offers today', state.level < 3 ? 'Clients start to write once your shop is level 3.' : 'New ones arrive in the morning mail.'));
    },
  };
}

const PART = {corners: 'Corners', edges: 'Edges', surface: 'Surface', centring: 'Centring'}, WEAR = ['Clean', 'Light wear', 'Worn', 'Rough'];
export function gradingTab(env) {
  const {state, sim, cards} = env;
  let keys = [], open = 0, lab = null, back = null;
  const labOpen = (s) => state.level >= s.level;
  const range = (r) => (r[0] === r[1] ? `Grade ${r[0]}` : `Grade ${r[0]} to ${r[1]}`);
  // What the slab would sell for, across the grades the loupe still allows.
  const slab = (key, g) => sim.cardValue({key, grade: g});
  function loupe(key) {
    const r = sim.inspect(key), raw = env.worth(key);
    if (!r.ok) return h('div.box', {key: 'l'}, h('p', null, r.reason));
    const [lo, hi] = r.range;
    return h('div.box.row', {key: `l${key}`, style: {'align-items': 'flex-start', gap: '1rem', background: 'var(--bg)'}},
      h('div', {style: {width: '8.4rem', flex: 'none'}}, env.cardPic(key, {w: 320, cls: 'card'})),
      h('div.stack.tight.grow', null, h('div.row', null, ic('loupe', 1.4), h('h3.grow.cut', null, env.info(key).name)),
        r.clues.map((c) => h('div.row.sm', {key: c.part}, h('span', {style: {width: '5rem'}}, PART[c.part]), h('span.grow', {style: {display: 'flex', gap: '.25rem'}}, [0, 1, 2].map((i) => h('i', {key: String(i), style: {flex: 1, height: '4px', background: i < 3 - c.wear ? 'var(--green)' : 'var(--line2)'}}))), h('span', {style: {width: '5.2rem', 'text-align': 'right'}}, WEAR[c.wear]))),
        h('div.row', {style: {'margin-top': '.3rem'}}, h('b.grow', null, range(r.range)), h('span.sm', null, `Raw ${fmtShort(raw)}`)),
        h('div.row.sm', null, h('span.grow', null, 'As a slab'), h('b', null, `${fmtShort(slab(key, lo))} to ${fmtShort(slab(key, hi))}`))));
  }
  function send() {
    const s = lab;
    env.ask(() => sim.gradeSend(keys, s.id), (r) => { if (env.run(r, {text: `${plural(keys.length, 'card')} sent, back on day ${r.dueDay}`})) { keys = []; open = 0; env.redraw(); } });
  }
  async function choose() {
    const got = await env.ui.openBinder({select: {title: 'Cards to grade', label: 'Look at these', max: 20, keys}});
    if (got.length) { keys = got; open = 0; }
    env.redraw();
  }
  const usable = () => { const n = {}; keys = keys.filter((k) => (n[k] = (n[k] || 0) + 1) <= env.spare(k)); open = clamp(open, 0, Math.max(0, keys.length - 1)); };
  return {
    enter() { if (env.gradeDraft?.length) { keys = env.gradeDraft.slice(0, 20); env.gradeDraft = null; open = 0; } back = null; },
    badge: () => state.grading.filter((g) => g.dueDay <= state.day).reduce((n, g) => n + g.keys.length, 0),
    view() {
      usable();
      const ready = state.grading.filter((g) => g.dueDay <= state.day), out = state.grading.filter((g) => g.dueDay > state.day), labs = GRADE_SERVICES;
      if (!lab || !labOpen(lab)) lab = [...labs].reverse().find(labOpen) || labs[0];
      const q = keys.length ? sim.gradeQuote(keys, lab.id) : null, locked = !labOpen(lab);
      return h('div.pad.stack', {style: {height: '100%'}},
        ready.length > 0 && h('div.box.row', {key: 'r', style: {'border-color': 'var(--amber)'}}, ic('grading', 1.5), h('b.grow', null, `${plural(ready.reduce((n, g) => n + g.keys.length, 0), 'card')} back from the lab`), btn('Open the parcel', () => env.ask(() => sim.gradeCollect(), (r) => { if (env.run(r, {sound: 'graded'})) { back = [...r.cards].sort((a, b) => b.value - a.value); env.redraw(); } }), {cls: 'go small', snd: 'none'})),
        back && h('div.box.stack.tight', {key: 'b'}, h('div.row', null, h('h3.grow', null, 'Your results'), btn('Done', () => { back = null; env.redraw(); }, {cls: 'small'})), h('div.tiles', {style: {'--t': '9rem'}}, back.map((c) => h('div.tile', {key: String(c.uid), class: c.grade >= 9 ? 'on' : ''}, env.cardPic(c.key, {grade: c.grade, w: 260, cls: 'card'}), h('span', null, h('b', null, `Grade ${c.grade}`), h('small', null, `${fmtShort(c.raw)} to ${fmtShort(c.value)}`)))))),
        h('div.row.wrap', {key: 'h'}, h('h3.grow', null, keys.length ? `${plural(keys.length, 'card')} on the desk` : 'Choose cards to send'), btn(keys.length ? 'Change cards' : 'Choose from the album', choose, {cls: keys.length ? 'small' : 'go small', ic: 'card'})),
        keys.length ? h('div.cols', {key: 'c'}, h('div.stack.tight', null, loupe(keys[open]), h('div.minis', null, keys.map((k, i) => h('button.mini', {key: `${k}:${i}`, type: 'button', class: i === open ? 'at' : '', onclick: () => { open = i; env.redraw(); }, 'aria-label': `Inspect ${env.info(k).name}`, 'aria-pressed': String(i === open)}, env.cardPic(k, {w: 120}))))),
          h('div.stack.tight', null, h('h4', null, 'Lab'), labs.map((s) => h('button.tile', {key: s.id, type: 'button', class: `${s === lab ? 'on' : ''} ${labOpen(s) ? '' : 'dim'}`, disabled: !labOpen(s), 'aria-pressed': String(s === lab), style: {padding: '.6rem .9rem', gap: '.1rem'}, onclick: () => { lab = s; env.redraw(); }}, h('span.row', null, h('b.grow', null, s.name), h('span.sm', null, labOpen(s) ? `Back in ${plural(s.days, 'day')}` : `Level ${s.level}`)), h('small', null, `${fmt(s.fee)} plus ${Math.round(s.share * 100)}% of value, each card`))),
            q?.ok && h('div.kv', null, h('b', {key: 'a'}, 'Total fee'), h('b', {key: 'b'}, fmt(q.fee)), h('span', {key: 'c'}, 'Back on'), h('span', {key: 'd'}, `Day ${q.dueDay}`)),
            btn(locked ? `Opens at level ${lab.level}` : `Send for ${q?.ok ? fmt(q.fee) : ''}`, send, {cls: 'go', disabled: locked || !q?.ok || q.fee > state.money, snd: 'none'}), h('span.sm.mut', null, 'Every lab gives the same grade. You pay for speed.')))
          : none('loupe', 'Look before you pay', 'The loupe shows the wear on each card and the grades it could still get. Looking is free.'),
        out.length > 0 && h('div.stack.tight', {key: 'o'}, h('h3', null, 'At the lab'), out.map((g) => h('div.row.sm', {key: String(g.id)}, ic('clock', 1.1), h('span.grow', null, `${plural(g.keys.length, 'card')}, ${labs.find((s) => s.id === g.service)?.name}`), h('b', null, `Day ${g.dueDay}`)))));
    },
  };
}

const prize = (r) => [r.money && fmtShort(r.money), r.xp && `${r.xp} XP`].filter(Boolean).join(' and ');
export function goalsTab(env) {
  const {state, sim} = env;
  let show = 'open', sure = false;
  const row = (g) => h('div.item.g-row', {key: g.id}, h('span.n', null, h('b', {style: {'white-space': 'normal'}}, g.title), h('small', {style: {'white-space': 'normal'}}, g.hint || `Pays ${prize(g.reward)}`)),
    h('span', null, meter(g.progress / g.target, g.done ? 'var(--green)' : 'var(--amber)'), h('small', null, `${env.goalText(g, g.progress)} of ${env.goalText(g, g.target)}`)),
    h('span.num', null, g.claimed ? h('span.pill', null, ic('check', 0.95), 'Paid') : g.done ? btn('Claim', () => env.run(sim.claimGoal(g.id), {sound: 'claim'}), {cls: 'go small', snd: 'none', aria: `Claim ${prize(g.reward)} for ${g.title}`}) : h('span.sm.mut', null, prize(g.reward))));
  return {
    badge: () => env.goals().filter((g) => g.done && !g.claimed).length,
    view() {
      const all = env.goals(), done = all.filter((g) => g.claimed), open = all.filter((g) => !g.claimed).sort((a, b) => b.done - a.done || b.tutorial - a.tutorial || b.progress / b.target - a.progress / a.target);
      const move = sim.canRelocate(), list = show === 'open' ? open : done;
      return h('div', {style: {display: 'grid', 'grid-template-rows': 'auto minmax(0,1fr)', height: '100%'}}, h('div.tools', null, seg([['open', `To do (${open.length})`], ['done', `Done (${done.length})`], ['move', 'Relocate']], show, (v) => { show = v; sure = false; env.redraw(); }, 'Show'), h('span.grow'), h('span.sm.mut', null, `Record: ${state.duel.wins} duels won, ${state.totals.sales.toLocaleString('en-US')} items sold`)),
        show === 'move' ? h('div.pad.stack', {key: 'move'}, h('h3', null, 'Move to a busier station'), h('p', null, 'You keep your cards, slabs, crew, styles and records. The shop, its stock, furniture, licences and level start over.'), h('div.box', null, h('b', null, move.bonus.text), h('p.sm.mut', null, `You begin with ${fmt(move.bonus.start)} on top of the usual fund. Moves so far: ${state.moves}`)),
          sure ? h('div.row', null, btn('Pack up and go', () => { sure = false; if (env.run(sim.relocate(), {sound: 'dock', text: 'Welcome to your new station', tone: 'gold'})) env.ui.close(); }, {cls: 'bad', snd: 'none'}), btn('Stay here', () => { sure = false; env.redraw(); })) : btn(move.ok ? 'Relocate' : move.reason, () => { sure = true; env.redraw(); }, {cls: 'go', disabled: !move.ok}))
          : h('div.scroll.list', {key: show}, list.map(row), !list.length && none('goals', show === 'done' ? 'Nothing finished yet' : 'Every goal is done')));
    },
  };
}

export function billsTab(env) {
  const {state, sim} = env;
  let amount = '100';
  const line = (k, a, b, cls) => [h('span', {key: `${k}a`}, a), h('span', {key: `${k}b`, class: cls}, b)];
  return {
    badge: () => { const b = state.bills; return b.due && b.due - state.day <= 1 && b.rent + b.power + b.wages > 0 ? 1 : 0; },
    view() {
      const b = sim.billsInfo(), late = b.due - state.day;
      return h('div.pad.stack', {style: {height: '100%'}}, h('div.cols', null,
        h('div.box.stack.tight', null, h('h3', null, 'Owed now'), h('b.big', null, fmt(b.owed)), b.owed > 0 ? h('span.sm', {class: late <= 1 ? 'loss' : 'mut'}, late < 0 ? 'Overdue' : `${left(late)}. Unpaid bills are taken from your cash, and the rest joins your loan.`) : h('span.sm.mut', null, 'All paid up'),
          b.owed > 0 && h('div.kv.sm', null, line('r', 'Rent and dock levy', fmt(state.bills.rent)), line('p', 'Power', fmt(state.bills.power)), line('w', 'Wages', fmt(state.bills.wages))), btn(b.owed ? `Pay ${fmt(b.owed)}` : 'Nothing to pay', () => env.run(sim.payBills(), {sound: 'stamp', text: 'Bills paid'}), {cls: 'go', disabled: !b.owed || state.money < b.owed, snd: 'none'})),
        costs(b)),
      books(b));
    },
    // Everything but the bills themselves, for the phone.
    books: () => { const b = sim.billsInfo(); return h('div.stack', null, costs(b), books(b)); },
  };
  function costs(b) {
    return h('div.box.stack.tight', null, h('h3', null, 'Cost of a day'), h('div.kv.sm', null, line('r', `Rent, ${plural(state.modules.length, 'module')} at ${fmt(b.moduleRent)}`, fmt(b.rent)), line('p', 'Power', fmt(b.power)), line('w', 'Wages', fmt(b.wages)), line('l', 'Dock levy on takings', `${Math.round(b.levy * 100)}%`)), h('b', null, `${fmt(b.rent + b.power + b.wages)} before the levy`), h('span.sm.mut', null, 'Added to your bills each evening.'));
  }
  function books(b) {
    const cents = parseMoney(amount) || 0, last = state.history.slice(-7), most = Math.max(1, ...last.map((r) => Math.abs(r.profit)));
    return [h('div.box.stack.tight', null, h('div.row', null, h('h3.grow', null, 'Harbor loan'), h('b', null, b.loan ? `${fmt(b.loan)} left` : 'No loan')), h('p.sm.mut', null, `One fee of ${Math.round(b.loanFee * 100)}% when you borrow and no interest after that. A tenth of each day's takings goes toward it.`),
        h('div.row.wrap', null, h('input', {type: 'text', inputmode: 'decimal', value: amount, 'aria-label': 'Amount', style: {width: '7.5rem'}, oninput: (e) => { amount = e.target.value; env.redraw(); }}), btn(`Borrow ${fmtShort(cents)}`, () => env.run(sim.takeLoan(cents), {text: 'Loan paid out'}), {cls: 'small', disabled: cents < 1000, snd: 'none'}), b.loan > 0 && btn(`Pay back ${fmtShort(Math.min(cents, b.loan))}`, () => env.run(sim.repayLoan(cents), {sound: 'stamp'}), {cls: 'small', disabled: !cents || state.money < Math.min(cents, b.loan), snd: 'none'}),
          b.loan > 0 && btn('Pay it all', () => env.run(sim.repayLoan(b.loan), {sound: 'stamp', text: 'Loan cleared', tone: 'gold'}), {cls: 'small', disabled: state.money < b.loan, snd: 'none'}), h('span.sm.mut', null, `Limit ${fmtShort(b.loanLimit)}`))),
      last.length > 1 && h('div.stack.tight', null, h('h3', null, 'Profit, last days'), h('div.chart', null, last.map((r) => h('div', {key: String(r.day)}, h('span', null, fmtShort(r.profit)), h('i', {class: r.profit < 0 ? 'neg' : '', style: {'--v': `${Math.round(Math.abs(r.profit) / most * 78)}%`}})))), h('div.row', {style: {gap: '.35rem'}}, last.map((r) => h('span.sm.mut', {key: String(r.day), style: {flex: 1, 'text-align': 'center'}}, `Day ${r.day}`))))];
  }
}
