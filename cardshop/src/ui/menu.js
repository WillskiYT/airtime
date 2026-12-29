// The pause menu: settings, saves, a copyable save code, the controls, and the way out.
import {h, plural, pct} from './dom.js';
import {btn, fmtShort, ic, keycap, range, seg, toggle} from './kit.js';
import {isFull, toggleFull} from './fullscreen.js';
import {exportSave, saveInfo, deleteSave} from '../core/state.js';

// Text size and comfort switches act on the page itself, so the title screen shares them.
export function applyLook(settings, layer) {
  const fit = Math.max(14.5, Math.min(20, Math.min(innerWidth / 88, innerHeight / 50)));
  document.documentElement.style.fontSize = `${(fit * (settings.textScale || 1)).toFixed(2)}px`;
  layer.classList.toggle('safe', !!settings.colorSafe);
  layer.classList.toggle('still', !!settings.reducedMotion);
}
const pc = (v) => pct(v);
export function settingsView(s, change) {
  const slide = (id, label, min, max, step, text) => h('div.set', {key: id}, h('span', null, h('b', null, label), h('small', null, text(s[id]))), range(s[id], (v) => change(id, v), {min, max, step, label, text: text(s[id])}));
  const flip = (id, label, detail) => h('div', {key: id}, toggle(label, s[id], (v) => change(id, v), detail));
  const group = (name, ...kids) => h('div.stack.tight.group', {key: name}, h('h3', null, name), ...kids);
  return h('div.stack', null,
    group('Sound', slide('master', 'Everything', 0, 1, 0.05, pc), slide('music', 'Music', 0, 1, 0.05, pc), slide('sfx', 'Effects', 0, 1, 0.05, pc)),
    group('Looking around', slide('sensitivity', 'Look speed', 0.2, 3, 0.1, (v) => `${v.toFixed(1)}x`), slide('fov', 'Field of view', 55, 100, 1, (v) => `${Math.round(v)} degrees`), flip('invertY', 'Flip up and down'), flip('calmSky', 'Slow ring spin', 'Turn this on if the moving sky makes you dizzy'), flip('bob', 'Head sway while walking')),
    group('Reading', h('div.set', {key: 'size'}, h('b', null, 'Text size'), seg([[1, 'Normal'], [1.15, 'Large'], [1.3, 'Largest']], s.textScale || 1, (v) => change('textScale', v), 'Text size')),
      flip('colorSafe', 'Colour-safe markers', 'Blue and orange in place of green and red'), flip('reducedMotion', 'Less motion', 'Panels and pages change without moving')),
    group('Play', flip('fastRip', 'Quick rip', 'Shorter pack openings'),
      flip('autoNext', 'Keep ripping', 'Opens the next pack by itself. Any key stops it'),
      h('div.set', {key: 'q'}, h('span', null, h('b', null, 'Picture quality'), h('small', null, 'Lower it if the shop feels slow')), seg([['auto', 'Auto'], ['low', 'Low'], ['medium', 'Mid'], ['high', 'High']], s.quality, (v) => change('quality', v), 'Picture quality'))));
}
export const slotText = (i) => `Day ${i.day}, level ${i.level}, ${fmtShort(i.money)}`;
export const when = (t) => { if (!t) return ''; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${plural(m, 'minute')} ago` : m < 1440 ? `${plural(Math.round(m / 60), 'hour')} ago` : `${plural(Math.round(m / 1440), 'day')} ago`; };

const KEYS = [['Move', 'W', 'A', 'S', 'D'], ['Sprint, hold', 'Shift'], ['Jump', 'Space'], ['Crouch, hold', 'Ctrl', 'C'],
  ['Pick up, place, stock, use. Hold to keep stocking', 'LMB'], ['Take from a shelf, open a box. Hold for up to 8 packs', 'RMB'], ['Open or close the box you hold', 'R'], ['Put the box down', 'Q'], ['Throw the box. Hold for a harder throw', 'F'], ['Rip a pack', 'E'],
  ['Move furniture you look at', 'Q'], ['Turn it while moving', 'R'], ['Box it up, and again to sell it', 'C'], ['Nudge a price on the shelf', 'Wheel'], ['Dust vac', 'V'],
  ['Phone', 'Tab'], ['Its first nine apps', '1', '9'], ['Card album', 'R'], ['Album: one page', 'A', 'D'], ['Album: ten pages', 'Q', 'E'],
  ['Counter: next step, complete the sale', 'Space'], ['Counter: take change back', 'RMB'], ['Finish the day', 'Enter'], ['Menu', 'Esc'], ['Full screen', 'Alt', 'Enter']];

export function createMenu(env) {
  const {state, settings, actions, layer} = env, remote = env.sim.remote;
  let view = 'main', code = '', copied = '', sure = null, late = 0;
  addEventListener('resize', () => applyLook(settings, layer));

  function change(id, v) {
    settings[id] = v;
    applyLook(settings, layer);
    // Sliders fire many times a second; saving once at the end of a drag is enough.
    clearTimeout(late); late = setTimeout(() => actions.applySettings(), 120);
    env.audio.setVolumes();
    if (id === 'sfx' || id === 'master') env.audio.play('tap');
    env.redraw();
  }
  async function copy() {
    const box = layer.querySelector('textarea.code');
    try { await navigator.clipboard.writeText(code); copied = 'Copied'; }
    catch {
      // Sandboxed frames may refuse the clipboard. Selecting the text leaves one keystroke to do by hand.
      box?.focus(); box?.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      copied = ok ? 'Copied' : 'Press Ctrl+C or Cmd+C to copy the marked text';
    }
    env.redraw();
  }
  function save(n) { sure = null; const ok = actions.save(n); if (ok === false) env.toast('This browser is not keeping saves. Use "Copy your save" instead.', 'warn'); else env.audio.play('save'); env.redraw(); }

  const go = (v) => () => { view = v; copied = ''; sure = null; env.friends.reset(); if (v === 'export') code = exportSave(state); env.redraw(); layer.querySelector('.hh-body')?.scrollTo?.(0, 0); };
  const VIEWS = {
    main: () => h('div.stack.tight.menu', {key: 'main'}, h('p.mut', null, `Day ${state.day}, level ${state.level}. ${actions.coop.net?.live ? 'The shop carries on while others are here.' : 'The shop is paused.'}`),
      btn('Back to the shop', () => env.shut('menu'), {cls: 'go', focus: true}), btn(remote ? 'Who is here' : 'Play with friends', go('friends'), {ic: 'people'}), !remote && btn('Save', go('save'), {ic: 'save'}), btn('Settings', go('settings'), {ic: 'gear'}), btn('Controls', go('keys'), {ic: 'info'}), btn(isFull() ? 'Leave full screen' : 'Full screen', async () => { if (!await toggleFull()) env.toast('This browser did not allow full screen here', 'warn'); env.redraw(); }, {ic: 'tap'}), !remote && btn('Copy your save', go('export'), {ic: 'copy'}),
      !remote && btn(env.tutorial.running() ? 'Turn the guide off' : 'Start the guide again', () => { if (env.tutorial.running()) env.tutorial.stop(); else env.tutorial.restart(); env.redraw(); }, {ic: 'goals'}),
      sure === 'quit' ? h('div.box.stack.tight', {key: 'q'}, h('span', null, remote ? 'You go back to the title screen. Your cards are kept here for next time.' : actions.coop.net?.live ? 'Your shop is saved first. Everyone else is sent home.' : 'Your shop is saved first, then you return to the title screen.'), h('div.row', null, btn(remote ? 'Leave' : 'Save and leave', () => actions.quit(), {cls: 'go small'}), btn('Stay', go('main'), {cls: 'small'})))
        : btn('Leave to the title screen', () => { sure = 'quit'; env.redraw(); }, {key: 'q0', ic: 'door'})),
    save: () => h('div.stack', {key: 'save'}, h('p.mut', null, 'The shop also saves itself every 90 seconds and every morning.'), [1, 2, 3].map((n) => {
      const i = saveInfo(n), other = i && i.shopName !== state.shopName;
      return h('div.box.row', {key: String(n)}, h('b.badge', null, `${n}`), h('span.grow', null, h('b.cut', {style: {display: 'block'}}, i ? i.shopName : 'Empty slot'), h('small', null, i ? `${slotText(i)}, saved ${when(i.savedAt)}` : 'Nothing saved here yet')),
        sure === n ? [btn('Replace it', () => save(n), {key: 'y', cls: 'bad small'}), btn('Keep it', () => { sure = null; env.redraw(); }, {key: 'n', cls: 'small'})] : btn('Save here', () => { if (other) { sure = n; env.redraw(); } else save(n); }, {key: 's', cls: 'small go', snd: 'none'}));
    })),
    friends: () => env.friends.page(),
    settings: () => h('div', {key: 'settings'}, settingsView(settings, change)),
    keys: () => h('div.kv', {key: 'keys', style: {gap: '.55rem 1rem', 'align-items': 'center'}}, KEYS.flatMap(([n, ...k]) => [h('span', {key: n}, n), h('span.row', {key: `${n}k`, style: {gap: '.3rem', 'justify-content': 'flex-end'}}, k.map((x) => keycap(x)))])),
    export: () => h('div.stack', {key: 'export'}, h('p', null, 'This code is your whole shop. Keep it somewhere safe, then paste it on the title screen to carry on, here or on another computer.'),
      h('textarea.code', {readonly: true, rows: 6, spellcheck: 'false', 'aria-label': 'Save code', value: code, onfocus: (e) => e.target.select(), style: {width: '100%', 'word-break': 'break-all', resize: 'none'}}), h('div.row.wrap', null, btn('Copy', copy, {cls: 'go', ic: 'copy'}), h('b', {role: 'status'}, copied))),
  };
  const NAMES = {main: state.shopName, save: 'Save', friends: env.sim.remote ? 'Who is here' : 'Play with friends', settings: 'Settings', keys: 'Controls', export: 'Copy your save'};
  return {
    open(v = 'main') {
      view = v; sure = null; copied = '';
      env.open('menu', {label: 'Menu', pause: true, close: () => { actions.applySettings?.(); },
        view: () => env.panel(view === 'main' ? '27rem' : '38rem', env.head(NAMES[view], 'menu', view === 'main' ? 'menu' : view === 'friends' ? 'people' : 'gear', view !== 'main' && btn('Back', go('main'), {cls: 'small', ic: 'left'})), VIEWS[view]()),
        key: (e) => { if (e.code === 'Escape' && view !== 'main') { go('main')(); return true; } return false; }});
    },
    deleteSave,
  };
}
