// What is written on the things on the wall: the console screen, the papers on the notice board, and the grading form.
// The world owns the objects; each page here is laid onto one of them. When a page is asked for from somewhere else, or the
// object cannot be seen, the same page is shown flat in the middle of the screen.
import {h, clockText, plural} from './dom.js';
import {btn, fmt, fmtShort, ic, meter} from './kit.js';
import {ordersTab, furnitureTab} from './tabs/orders.js';
import {pricesTab, licencesTab, marketTab} from './tabs/goods.js';
import {shopTab, crewTab, eventsTab} from './tabs/place.js';
import {contractsTab, gradingTab, goalsTab, billsTab} from './tabs/desk.js';
import {EVENTS} from '../data/events.js';
import {TASKS} from '../data/crew.js';

const SCREENS = [['orders', 'Orders', ordersTab], ['furniture', 'Furniture', furnitureTab], ['prices', 'Prices', pricesTab], ['licences', 'Licences', licencesTab], ['shop', 'Shop', shopTab], ['market', 'Market', marketTab], ['bills', 'Bills', billsTab]];
const PAPERS = [['goals', 'Goals', goalsTab], ['contracts', 'Contracts', contractsTab], ['events', 'Port and events', eventsTab], ['crew', 'Crew', crewTab]];

export function createStations(env) {
  const {state, sim, actions} = env;
  const pages = Object.fromEntries([...SCREENS, ...PAPERS, ['grading', '', gradingTab]].map(([id, , make]) => [id, make(env)]));
  let tab = 'orders', paper = null, solo = false;
  // here: the player leaned in at the object itself, so closing the page also steps back from it.
  const close = (here) => () => { paper = null; if (here) actions.leaveStation?.(); };
  const stepBack = (name) => h('button.x', {type: 'button', 'aria-label': 'Step back', onclick: () => env.shut(name)}, 'Step back', h('span.key', null, 'Esc'));

  // Console ----------------------------------------------------------------------------------------------------------
  function go(id) { if (id === tab) return; tab = id; pages[tab].enter?.(); env.audio.play('key', {n: 3}); env.redraw(); env.layer.querySelector('.hh-page .pad,.hh-page .scroll')?.scrollTo?.(0, 0); }
  function dayButton() {
    if (env.canFinish()) return btn('Finish the day', () => { env.shut('console'); env.finishDay(); }, {cls: 'go small'});
    if (state.phase === 'closing') return h('span.sm.mut', null, 'Last visitors are leaving');
    if (state.phase === 'open') return btn('Close up', () => env.run(sim.setOpen(false)), {cls: 'small'});
    if (state.phase === 'report' && sim.remote) return h('span.sm.mut', null, 'Waiting for the host');
    if (state.phase === 'report') return btn(`Start day ${state.day + 1}`, () => { env.ui.close(); env.nextDay(); }, {cls: 'go small'});
    if (state.phase === 'prep') return btn('Open the shop', () => env.run(sim.setOpen(true)), {cls: 'ok small'});
    return null;
  }
  const consoleView = () => h('section.hh-slate', {role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Station console'},
    h('header', null, h('h2.cut', null, state.shopName), h('span.who.grow', null, `Day ${state.day}, ${clockText(state.minute)}`), dayButton(), h('span.cash', null, fmt(state.money)), stepBack('console')),
    h('nav.hh-rail', {role: 'tablist', 'aria-label': 'Console pages'}, SCREENS.map(([id, label]) => {
      const n = pages[id].badge?.() || 0;
      return h('button', {key: id, type: 'button', role: 'tab', id: `tab-${id}`, 'aria-selected': String(id === tab), 'data-focus': id === tab, 'data-snd': 'none', onclick: () => go(id)}, label, n > 0 && h('em', {'aria-label': `${n} waiting`}, n));
    })),
    h('div.hh-page', {role: 'tabpanel', 'aria-labelledby': `tab-${tab}`}, h('div', {key: tab}, pages[tab].view())),
    env.tutorial.line(tab));
  function consoleKey(e) {
    if (pages[tab].key?.(e)) return true;
    const move = document.activeElement?.getAttribute('role') === 'tab' && {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[e.code];
    if (!move) return false;
    const i = SCREENS.findIndex((t) => t[0] === tab);
    go(SCREENS[(i + move + SCREENS.length) % SCREENS.length][0]);
    env.layer.querySelector(`#tab-${tab}`)?.focus();
    return true;
  }
  function openConsole(id, here) {
    if (id && id !== tab) tab = id;
    pages[tab].enter?.();
    if (!here && env.isOpen('console')) { env.redraw(); return; }
    env.open('console', {label: 'Station console', on: 'console', min: [47, 29], view: consoleView, key: consoleKey, rate: 2, sound: 'slate', flat: !here, close: close(here)});
  }

  // Notice board -----------------------------------------------------------------------------------------------------
  // A few papers side by side. Taking one off the board brings it close enough to read and write on.
  function take(id) { paper = id; env.audio.play('page', {dir: 1}); env.redraw(); env.layer.querySelector('.sheet-up button')?.focus({preventScroll: true}); }
  function putBack() { const id = paper; paper = null; env.audio.play('page', {dir: -1}); env.redraw(); env.layer.querySelector(`[data-paper="${id}"]`)?.focus({preventScroll: true}); }
  const more = (id, label) => h('button.link.sm', {type: 'button', 'data-paper': id, 'data-snd': 'none', onclick: () => take(id)}, label);
  const pinned = (cls, title, ...kids) => h(`section.paper.pin.${cls}`, {key: cls}, title && h('h3', null, title), ...kids);
  function goalsPaper() {
    const list = env.goals().filter((g) => !g.claimed).sort((a, b) => b.done - a.done || b.tutorial - a.tutorial || b.progress / b.target - a.progress / a.target).slice(0, 5);
    return pinned('goals', 'To do', h('div.lines', null, list.map((g) => h('div', {key: g.id}, h('div.row', null, h('span.grow', null, g.title), g.done ? btn('Claim', () => env.run(sim.claimGoal(g.id), {sound: 'claim'}), {cls: 'go small', snd: 'none', aria: `Claim the reward for ${g.title}`}) : h('span.sm.num', null, `${env.goalText(g, g.progress)} of ${env.goalText(g, g.target)}`)), !g.done && meter(g.progress / g.target, 'var(--text)')))), more('goals', 'See all goals'));
  }
  function contractPapers() {
    const all = [...sim.contracts()].sort((a, b) => b.active - a.active);
    return h('div.slips', {key: 'slips'}, all.length ? all.slice(0, 3).map((c, i) => pages.contracts.slip(c, i)) : pinned('blank', 'Contracts', h('p.sm', null, state.level < 3 ? 'Clients start to write once your shop is level 3.' : 'Nothing today. New ones arrive in the morning mail.')), h('div.tag', null, more('contracts', all.length > 3 ? `See all ${all.length} contracts` : 'Contract notes')));
  }
  function portPaper() {
    return pinned('ships', 'Ships in port', h('div.lines', null, env.forecast().slice(0, 3).map((s) => h('div.row', {key: `${s.day}`}, h('b.day', null, s.day === state.day ? 'Today' : `Day ${s.day}`), h('span.grow', null, s.name, h('small', null, s.shipId === 'none' ? 'Locals only' : s.docked ? 'In port' : `From ${clockText(s.dockAt)}`))))));
  }
  function eventPaper() {
    const e = EVENTS.find((x) => x.id === state.event?.id) || EVENTS[0], cup = state.event?.tour && !state.event.tour.over;
    return pinned('event', null, h('small', null, state.event && state.event.day > state.day ? 'Tomorrow' : 'On today'), h('b.name', null, e.name), h('p.sm', null, e.text), cup && btn(`Play round ${state.event.tour.round}`, () => { env.ui.close(); actions.startDuel?.('tournament'); }, {cls: 'go small'}), more('events', 'Events, tables and duels'));
  }
  const photo = (c) => h('button.photo', {key: c.id, type: 'button', 'data-paper': 'crew', 'data-snd': 'none', onclick: () => take('crew'), 'aria-label': `${c.name}, ${c.status || 'crew'}`}, env.portrait(c), h('b.cut', null, c.name), h('small.cut', null, TASKS.find((t) => t.id === c.task)?.name || ''));
  function crewRow() {
    const all = sim.crewList(), hired = all.filter((c) => c.hired), open = all.filter((c) => !c.hired && state.level >= c.level);
    return h('div.crew', {key: 'crew'}, hired.map(photo), h('section.paper.pin.wanted', null, h('b', null, open.length ? `${plural(open.length, 'person', 'people')} looking for work` : hired.length ? 'Nobody else is looking' : 'Help wanted'), h('small', null, open.length ? open.slice(0, 3).map((c) => c.name).join(', ') : 'People apply as your level grows.'), more('crew', hired.length ? 'Crew file' : 'See who applied')));
  }
  function boardView() {
    const name = PAPERS.find((p) => p[0] === paper)?.[1];
    return h('section.hh-board', {class: solo ? 'solo' : '', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Notice board'},
      !solo && h('div.papers', {inert: !!paper}, goalsPaper(), contractPapers(), h('div.right', {key: 'right'}, portPaper(), eventPaper()), crewRow()),
      !paper && h('div.corner', {key: 'x'}, stepBack('board')),
      paper && h('section.paper.sheet-up', {key: `up-${paper}`}, h('header', null, h('h2.grow', null, name), h('button.x', {type: 'button', 'data-snd': 'none', onclick: () => (solo ? env.shut('board') : putBack())}, 'Put it back', h('span.key', null, 'Esc'))), h('div.hh-page', null, h('div', {key: paper}, pages[paper].view()))));
  }
  function openBoard(id, here) {
    paper = id || null; solo = !here && !!id;
    if (!here && env.isOpen('board')) { env.redraw(); return; }
    // Asked for from across the shop (a crew member, a play table): only that paper, and putting it back closes it.
    env.open('board', {label: 'Notice board', on: solo ? null : 'board', min: [58, 37], view: boardView, rate: 2, sound: 'page', flat: !here, close: close(here),
      key: (e) => { if (e.code === 'Escape' && paper && !solo) { putBack(); return true; } return !!(paper && pages[paper].key?.(e)); }});
  }

  // Grading ----------------------------------------------------------------------------------------------------------
  function openGradebox(here) {
    pages.grading.enter?.();
    env.open('gradebox', {label: 'Grading drop box', on: 'gradebox', min: [40, 30], rate: 2, sound: 'page', flat: !here, close: close(here),
      view: () => h('section.hh-form.paper', {role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Grading drop box'}, h('header', null, h('h2.grow', null, 'Card grading form'), h('span.sm', null, fmt(state.money)), stepBack('gradebox')), h('div.hh-page', null, h('div', null, pages.grading.view())))});
  }
  return {
    pages,
    open(id) { if (id === 'board') openBoard(null, true); else if (id === 'gradebox') openGradebox(true); else openConsole(null, true); },
    page(id) { if (SCREENS.some((s) => s[0] === id)) openConsole(id, false); else if (id === 'grading') openGradebox(false); else if (PAPERS.some((p) => p[0] === id)) openBoard(id, false); },
    onConsole: (id) => SCREENS.some((s) => s[0] === id),
  };
}
