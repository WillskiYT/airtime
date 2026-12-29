// The first screen: the save slots and a name for a new shop, over a dark wall or a view of the real one.
import {render, h} from './dom.js';
import {btn, ic} from './kit.js';
import {applyLook, settingsView, slotText, when} from './menu.js';
import {injectStyle} from './index.js';
import {readCode} from '../net/link.js';
import {NAME_MAX, cleanName} from '../net/rules.js';
import {loadGame, importSave, deleteSave, saveSettings, store} from '../core/state.js';

const IDEAS = ['Holo Harbor', 'Berth Nine Cards', 'The Loose Rivet', 'Quiet Orbit Cards', 'Pier Light Cards', 'Second Moon Singles'];
// backdrop: a canvas to show behind the list, or true when the page behind already draws the shop. Left out, the wall stays dark.
// invite: the code from a link someone sent. join(code, name): connects, or throws an Error with a sentence to show.
export function title({root, slots, settings, backdrop = null, invite = null, join = null}) {
  injectStyle();
  const layer = document.createElement('div');
  layer.className = 'hh';
  const page = document.createElement('div');
  page.className = 'hh-title';
  const view0 = document.createElement('div');
  view0.className = `hh-view${backdrop ? ' live' : ''}`; view0.setAttribute('aria-hidden', 'true');
  if (backdrop instanceof Node) view0.append(backdrop);
  layer.append(view0, page); root.append(layer);
  applyLook(settings, layer);
  const list = slots.map((s) => ({...s})), keeps = store.set('probe', '1');
  store.del('probe');
  return new Promise((done) => {
    let view = invite ? 'join' : 'slots', link = invite || '', busy = false, slot = null, name = IDEAS[0], paste = '', pasted = null, error = '', sure = null;
    const own = list.filter((s) => s.slot !== 'auto'), auto = list.find((s) => s.slot === 'auto' && !s.empty);
    const draw = () => render(page, h('div.left', {key: 'l'}, h('h1', null, 'Holo Harbor'), VIEWS[view]()));
    const show = (v) => { view = v; error = ''; sure = null; draw(); page.querySelector('[data-focus]')?.focus(); };
    const finish = (r) => { removeEventListener('resize', size); removeEventListener('keydown', onKey, true); layer.remove(); done(r); };
    const free = () => own.find((s) => s.empty)?.slot;

    // An autosave belongs to the slot its shop came from, so continuing it can never write over a different shop.
    function resume() {
      const state = loadGame('auto');
      if (!state) return;
      const home = own.find((s) => !s.empty && loadGame(s.slot)?.createdAt === state.createdAt)?.slot || free();
      if (home) finish({slot: home, action: 'load', shopName: state.shopName, state});
      else { pasted = state; show('where'); }
    }
    function start() { const n = name.trim().slice(0, 28); if (!n) { error = 'Give your shop a name first.'; draw(); return; } finish({slot, action: 'new', shopName: n}); }
    function bring() { try { pasted = importSave(paste); show('where'); } catch { error = 'That does not read as a Holo Harbor save. Copy the whole code and try again.'; draw(); } }
    function change(id, v) { settings[id] = v; applyLook(settings, layer); saveSettings(settings); draw(); }
    async function enter() {
      const code = readCode(link);
      if (busy) return;
      if (!code) { error = 'That is not an invite link. Copy the whole link your friend sent.'; draw(); return; }
      settings.playerName = cleanName(settings.playerName); saveSettings(settings);
      busy = true; error = ''; draw();
      try { finish({action: 'join', code, joined: await join(code, settings.playerName)}); }
      catch (err) { busy = false; error = err.message; draw(); }
    }
    const row = (s) => h('div.row', {key: String(s.slot)}, h('button.slot.grow', {type: 'button', class: s.empty ? 'new' : '', onclick: () => { if (s.empty) { slot = s.slot; show('new'); } else finish({slot: s.slot, action: 'load', shopName: s.shopName}); }}, h('span.no', null, s.empty ? ic('plus', 1.2) : String(s.slot)),
      h('span', {style: {'min-width': 0}}, h('b.cut', {style: {display: 'block'}}, s.empty ? 'Start a new shop' : s.shopName), h('small', null, s.empty ? `Slot ${s.slot}` : slotText(s))), h('small', null, s.empty ? '' : when(s.savedAt))),
    !s.empty && btn('', () => { sure = s.slot; draw(); }, {ic: 'bin', cls: 'dark sq', aria: `Delete ${s.shopName}`}));
    const VIEWS = {
      slots: () => h('div.stack', {key: 'slots'},
        !keeps && h('p.legal', null, 'This browser is not keeping saves. Copy your save from the menu before you leave.'),
        h('div.slots', null, auto && h('button.slot', {key: 'auto', type: 'button', 'data-focus': true, onclick: resume}, h('span.no', null, ic('play', 1.2)), h('span', {style: {'min-width': 0}}, h('b.cut', {style: {display: 'block'}}, `Continue ${auto.shopName}`), h('small', null, `${slotText(auto)}, saved by itself`)), h('small', null, when(auto.savedAt))), own.map((s) => sure === s.slot
          ? h('div.sheet', {key: String(s.slot)}, h('span', null, h('b', null, s.shopName), ' will be gone for good.'), h('div.row', null, btn('Delete it', () => { deleteSave(s.slot); Object.keys(s).forEach((k) => k !== 'slot' && delete s[k]); s.empty = true; sure = null; draw(); }, {cls: 'bad small'}), btn('Keep it', () => { sure = null; draw(); }, {cls: 'small'}))) : row(s))),
        h('div.row.wrap', null, join && btn('Join a friend', () => show('join'), {cls: 'dark small', ic: 'people'}), btn('Bring in a save', () => show('import'), {cls: 'dark small', ic: 'copy'}), btn('Settings', () => show('settings'), {cls: 'dark small', ic: 'gear'}))),
      join: () => h('div.sheet', {key: 'join'}, h('h3', null, 'Join a friend\'s shop'),
        h('label.stack.tight', null, h('b.sm', null, 'Your name'), h('input', {type: 'text', maxlength: NAME_MAX, value: settings.playerName, placeholder: 'Friend', disabled: busy, 'data-focus': true, oninput: (e) => { settings.playerName = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') enter(); }})),
        h('label.stack.tight', null, h('b.sm', null, 'Invite link'), h('input', {type: 'text', value: link, disabled: busy, spellcheck: 'false', autocomplete: 'off', oninput: (e) => { link = e.target.value; error = ''; draw(); }, onkeydown: (e) => { if (e.key === 'Enter') enter(); }})),
        error && h('p.sm.loss', {role: 'alert'}, error),
        h('p.sm.mut', null, 'You share the shop and its money, and rip packs into your own album. The free services that connect your browsers (PeerJS, shiftr.io, EMQX, HiveMQ) and the others in the shop can see your internet address.'),
        h('div.row', null, btn(busy ? 'Connecting' : 'Join the shop', enter, {cls: 'go', disabled: busy || !link.trim()}), btn('Back', () => show('slots'), {disabled: busy}))),
      new: () => h('div.sheet', {key: 'new'}, h('h3', null, 'Name your shop'), h('input', {type: 'text', maxlength: 28, value: name, 'aria-label': 'Shop name', 'data-focus': true, onfocus: (e) => e.target.select(), oninput: (e) => { name = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') start(); }}), error && h('p.sm.loss', {role: 'alert'}, error),
        h('div.row.wrap', null, btn('Open the doors', start, {cls: 'go'}), btn('Another idea', () => { name = IDEAS[(IDEAS.indexOf(name) + 1) % IDEAS.length]; draw(); }), btn('Back', () => show('slots'), {cls: 'small'}))),
      import: () => h('div.sheet', {key: 'import'}, h('h3', null, 'Bring in a save'), h('p.sm', null, 'Paste the code you copied from the menu.'), h('textarea', {rows: 5, value: paste, 'aria-label': 'Save code', 'data-focus': true, spellcheck: 'false', oninput: (e) => { paste = e.target.value; error = ''; draw(); }, style: {resize: 'none', 'word-break': 'break-all'}}), error && h('p.sm.loss', {role: 'alert'}, error),
        h('div.row', null, btn('Read it', bring, {cls: 'go', disabled: !paste.trim()}), btn('Back', () => show('slots')))),
      where: () => h('div.sheet', {key: 'where'}, h('h3.cut', null, pasted.shopName), h('p.sm', null, `${slotText(pasted)}. Pick the slot it should live in.`), own.map((s) => btn(s.empty ? `Slot ${s.slot}, empty` : sure === s.slot ? `Replace ${s.shopName} for good` : `Slot ${s.slot}, ${s.shopName}`, () => { if (s.empty || sure === s.slot) finish({slot: s.slot, action: 'load', shopName: pasted.shopName, state: pasted}); else { sure = s.slot; draw(); } }, {key: String(s.slot), cls: sure === s.slot ? 'bad' : ''})), btn('Back', () => show('slots'), {cls: 'small'})),
      settings: () => h('div.sheet', {key: 'settings', style: {'max-height': '62vh', overflow: 'auto'}}, settingsView(settings, change), btn('Done', () => show('slots'), {cls: 'go'})),
    };
    const size = () => applyLook(settings, layer);
    const onKey = (e) => { if (e.code === 'Escape' && view !== 'slots' && !busy) { e.preventDefault(); show('slots'); } };
    draw();
    addEventListener('resize', size); addEventListener('keydown', onKey, true);
    page.querySelector('[data-focus]')?.focus?.({preventScroll: true});
  });
}
