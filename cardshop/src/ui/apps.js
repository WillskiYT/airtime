// Three apps that exist only on the phone: what visitors wrote, who is looking for work, and the bills one by one.
// Each gives {hero(), view(), foot?()}: the coloured top of the app, its page, and buttons that sit beside the closing one.
import {h, clockText, plural} from './dom.js';
import {btn, fmt, fmtShort, ic, seg} from './kit.js';
import {MAX_CREW} from '../data/crew.js';

const STAR = '<path d="M12 2.300l2.900 6.300 6.800.700-5.100 4.600 1.500 6.800L12 17.200l-6.100 3.500 1.500-6.800L2.300 9.300l6.800-.700z"/>';
let uid = 0;
// Stars filled from the left: 4.58 fills four and a bit.
export const stars = (n, size = 1.1) => h('span.stars', {role: 'img', 'aria-label': `${n} of 5 stars`}, [0, 1, 2, 3, 4].map((i) => {
  const t = Math.max(0, Math.min(1, n - i)), id = t > 0 && t < 1 ? `st${uid = (uid + 1) % 1000}` : '';
  return h('i', {key: String(i), style: {width: `${size}em`, height: `${size}em`}, html: `<svg viewBox="0 0 24 24" aria-hidden="true">${id ? `<defs><linearGradient id="${id}"><stop offset="${t.toFixed(2)}" stop-color="#ffc62e"/><stop offset="${t.toFixed(2)}" stop-color="#4a4a58"/></linearGradient></defs>` : ''}<g fill="${id ? `url(#${id})` : t ? '#ffc62e' : '#4a4a58'}">${STAR}</g></svg>`});
}));

export function createApps(env) {
  const {state, sim} = env;
  let hire = 'new';
  const reviews = {
    hero() {
      const l = state.reviews, n = l.reduce((a, r) => a + r.stars, 0) / (l.length || 1);
      return h('div.hero', null, h('b.title.cut', null, state.shopName), l.length ? h('div.row.rate', null, h('b', null, n.toFixed(2)), stars(+n.toFixed(2), 1.35)) : h('div.row.rate', null, h('span', null, 'No ratings yet')), h('small', null, l.length ? `Last ${plural(l.length, 'review')}` : 'Reviews show up as visitors leave'));
    },
    view: () => h('div.pad.cards-list', null, state.reviews.map((r) => h('article.rev', {key: r.id}, h('div.row', null, h('b.grow.cut', null, r.name), h('small', null, `Day ${r.day}, ${clockText(r.minute)}`)), stars(r.stars), h('p', null, r.text))),
      !state.reviews.length && h('div.none', null, ic('star', 2.2), h('b', null, 'Nobody has written yet'), h('span.sm', null, 'Open the shop, keep it clean and stocked, and the stars follow.'))),
  };
  const PACE = ['', 'Very slow', 'Slow', 'Normal', 'Quick', 'Fast', 'Very fast'];
  const applicant = (c) => h('article.job', {key: c.id, class: c.hired ? 'ours' : state.level < c.level ? 'far' : ''},
    h('div.who', null, env.portrait(c), h('div.facts', null, [['Name', c.name], ['Restock speed', PACE[c.skills.stock]], ['Checkout speed', PACE[c.skills.checkout]], ['Salary cost', `${fmt(c.wage)} / day`]].map(([k, v]) => h('div', {key: k}, h('small', null, k), h('b', null, v))))),
    h('q', null, c.blurb),
    h('div.row.end-line', null, h('span.grow', null, c.hired ? 'On your crew' : `Processing Fee : ${fmt(c.hire)}`), c.hired ? h('b.hired', null, 'Hired!') : state.level < c.level ? h('span.lock', null, ic('lock', 1), `Level ${c.level}`)
      : btn('Hire', () => env.run(sim.hire(c.id), {text: `${c.name} is on the crew`}), {cls: 'go', snd: 'none', aria: `Hire ${c.name} for ${fmt(c.hire)}`, disabled: state.money < c.hire})));
  const crew = {
    hero: () => { const n = state.crew.length; return h('div.hero', null, h('div.row', null, h('span.board', null, ic('contracts', 1.7)), h('span.grow', null, h('b.title', null, 'Hire a worker'), h('small', null, `${n} of ${MAX_CREW} on your crew`))), seg([['new', 'Applicants'], ['mine', `My crew (${n})`]], hire, (v) => { hire = v; env.redraw(); }, 'Show')); },
    view: () => (hire === 'mine' ? env.stations.pages.crew.mine() : h('div.pad.cards-list', null, sim.crewList().map(applicant))),
    enter() { hire = 'new'; },
  };
  const when = (d) => (d < 0 ? 'Overdue' : d === 0 ? 'Due today' : `Due in : ${plural(d, 'day')}`);
  function bill(id, name, icon, text) {
    const v = state.bills[id], late = state.bills.due - state.day;
    return h('article.bill', {key: id}, h('div.tag', null, ic(icon, 2), h('b', null, name)), h('div.grow', null, h('p', null, text), h('div.row', null, h('span.grow', null, h('small', {class: v && late <= 1 ? 'soon' : ''}, v ? when(late) : 'Nothing due'), h('b', null, `Total due : ${fmt(v)}`)),
      btn('Pay', () => env.run(sim.payBills(id), {sound: 'stamp', text: `${name} paid`}), {cls: 'go', snd: 'none', disabled: !v || state.money < v, aria: `Pay ${name.toLowerCase()}, ${fmt(v)}`}))));
  }
  const bills = {
    hero: () => { const owed = sim.billsInfo().owed; return h('div.hero', null, h('b.title', null, 'Bill Payment'), h('span.due', null, `Total Amount Due : ${fmt(owed)}`)); },
    view: () => h('div.pad.cards-list', null, bill('rent', 'Rent', 'shop', 'Rent for every room, and the harbor\'s share of your takings.'), bill('power', 'Electric', 'bolt', 'Lights, tills and machines.'), bill('wages', 'Salary', 'crew', 'Wages for everyone who worked.'),
      h('small.note', {key: 'note'}, 'Unpaid bills are taken from your cash, and the rest joins your loan.'), h('div.books', {key: 'books'}, env.stations.pages.bills.books())),
    foot() { const owed = sim.billsInfo().owed; return btn(owed ? `Pay All, ${fmtShort(owed)}` : 'All paid up', () => env.run(sim.payBills(), {sound: 'stamp', text: 'Bills paid'}), {key: 'all', cls: 'go', snd: 'none', disabled: !owed || state.money < owed}); },
  };
  return {reviews, crew, bills};
}
