// Playing together: the invite page in the menu, name labels over the others, and the notice when the shop closes on you.
import {h, render} from './dom.js';
import {btn, ic, toggle} from './kit.js';
import {toScreen} from './fit.js';
import {SWITCHES, NAME_MAX, PLAYERS, cleanName} from '../net/rules.js';

const FAR = 15, HEAD = 2.02;
export function createFriends(env) {
  const {state, settings, layer, bus, sim, actions} = env, coop = actions.coop;
  const tags = document.createElement('div');
  tags.className = 'hh-names'; tags.setAttribute('aria-hidden', 'true');
  layer.prepend(tags);
  let copied = '', sure = null;
  const labels = new Map();

  // Name labels -----------------------------------------------------------------------------------------------------
  function update(dt) {
    const mates = sim.runtime.mates, cam = env.world.camera, hide = env.panelOpen() && !env.isOpen('menu');
    for (const [id, l] of labels) if (!mates.some((m) => m.id === id)) { l.el.remove(); labels.delete(id); }
    for (const m of mates) {
      let l = labels.get(m.id);
      if (!l) { l = {el: document.createElement('b'), x: m.x, z: m.z}; tags.append(l.el); labels.set(m.id, l); }
      const k = Math.min(1, dt * 10); l.x += (m.x - l.x) * k; l.z += (m.z - l.z) * k;
      if (l.el.textContent !== m.name) l.el.textContent = m.name;
      const far = Math.hypot(l.x - cam.position.x, l.z - cam.position.z), at = !hide && far < FAR && far > 0.4 ? toScreen(cam, l.x, HEAD, l.z) : null;
      l.el.style.opacity = at ? String(Math.min(1, (FAR - far) / 4)) : '0';
      if (at) l.el.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }

  // The invite page ---------------------------------------------------------------------------------------------------
  const nameBox = () => h('label.set', {key: 'name'}, h('span', null, h('b', null, 'Your name'), h('small', null, 'Shown over your head')),
    h('input', {type: 'text', maxlength: NAME_MAX, value: settings.playerName, placeholder: 'Host', 'aria-label': 'Your name', onchange: (e) => { settings.playerName = e.target.value.trim() ? cleanName(e.target.value) : ''; actions.applySettings(); coop.net?.rename?.(settings.playerName || 'Host'); }}));
  async function copy() {
    const box = layer.querySelector('input.link');
    try { await navigator.clipboard.writeText(coop.link); copied = 'Copied'; }
    catch { box?.focus(); box?.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } copied = ok ? 'Copied' : 'Press Ctrl+C or Cmd+C to copy the marked link'; }
    env.redraw();
  }
  function friend(f) {
    return h('div.box.stack.tight', {key: f.id},
      h('div.row', null, h('b.grow.cut', null, f.name), h('small', null, f.blocked ? 'Removed' : f.here ? 'In the shop' : 'Not here now'),
        f.blocked ? btn('Let back in', () => { coop.net.pardon(f.id); env.redraw(); }, {cls: 'small', key: 'p'})
          : sure === f.id ? [btn('Remove', () => { sure = null; coop.kick(f.id); }, {cls: 'bad small', key: 'y'}), btn('Keep', () => { sure = null; env.redraw(); }, {cls: 'small', key: 'n'})]
            : btn('Remove', () => { sure = f.id; env.redraw(); }, {cls: 'small', key: 'r', aria: `Remove ${f.name}`})),
      !f.blocked && SWITCHES.map(([id, label, detail]) => h('div', {key: id}, toggle(label, f.can[id], (v) => { coop.net.allow(f.id, id, v); env.redraw(); }, detail))));
  }
  function hostPage() {
    if (!coop.link) return h('div.stack', {key: 'off'},
      h('p', null, `Up to ${PLAYERS} people can run this shop together. You share the money and the stock. Everyone keeps their own card binder.`), nameBox(),
      h('p.sm.mut', null, 'Your friends connect to this computer, so the shop is open to them while you play. Free outside services introduce your browsers (PeerJS), and carry sealed messages between them when your networks refuse a direct line (shiftr.io, EMQX, HiveMQ). They and the people you invite can see your internet address.'),
      coop.error && h('p.sm.loss', {role: 'alert'}, coop.error),
      h('div.row', null, btn(coop.busy ? 'Making the link' : 'Make an invite link', () => coop.start(), {cls: 'go', ic: 'people', disabled: coop.busy, focus: true})));
    const list = coop.net.friends().sort((a, b) => b.here - a.here);
    return h('div.stack', {key: 'on'},
      h('p', null, 'Send this link to your friends. It works whenever you have this shop open, until you press Stop.'),
      h('div.row', null, h('input.link.grow', {type: 'text', readonly: true, value: coop.link, 'aria-label': 'Invite link', onfocus: (e) => e.target.select()}), btn('Copy', copy, {cls: 'go', ic: 'copy'})),
      (copied || coop.trouble) && h('b.sm', {role: 'status'}, coop.trouble || copied),
      list.length ? h('div.stack.tight', {key: 'l'}, h('p.sm.mut', null, 'Everyone can stock, serve and clean. You choose the rest for each friend.'), list.map(friend)) : h('p.sm.mut', {key: 'l0'}, 'Nobody has joined yet. Friends you let in show up here.'),
      nameBox(),
      sure === 'stop' ? h('div.box.stack.tight', {key: 's'}, h('span', null, 'Everyone is sent home and the link stops working. Their cards are kept for next time.'), h('div.row', null, btn('Stop', () => { sure = null; coop.stop(); }, {cls: 'bad small'}), btn('Keep playing', () => { sure = null; env.redraw(); }, {cls: 'small'})))
        : btn('Stop playing together', () => { sure = 'stop'; env.redraw(); }, {key: 's0'}));
  }
  function guestPage() {
    const net = coop.net;
    return h('div.stack', {key: 'guest'}, h('p', null, `You are working in ${net.host()}'s shop. The money and stock are shared, and your binder is your own.`),
      h('div.box.stack.tight', null, h('b', null, 'In the shop'), net.others().map((o) => h('span.row', {key: String(o.id)}, ic('people', 1.1), h('span.grow', null, o.name), o.id === null && h('small', null, 'Host')))),
      h('div.box.stack.tight', null, h('b', null, 'What you may do'), h('span.row', {key: 'all'}, h('span.grow', null, 'Stock, serve and clean'), h('small', null, 'Yes')), SWITCHES.map(([id, label]) => h('span.row', {key: id}, h('span.grow', null, label), h('small', null, net.can[id] ? 'Yes' : 'Ask the host')))),
      h('p.sm.mut', null, 'Your cards stay in the host\'s save. Join again from this browser to find them.'));
  }

  // The shop closed on us -----------------------------------------------------------------------------------------------
  function ended(reason) {
    try { document.exitPointerLock(); } catch { /* it was not locked */ }
    const box = document.createElement('div');
    box.className = 'hh hh-ended'; layer.parentNode.append(box);
    render(box, h('section.hh-panel', {style: {'--w': '26rem'}, role: 'alertdialog', 'aria-label': 'You are no longer in the shop'}, h('div.hh-body.stack', null, h('h2', null, 'You are no longer in the shop'), h('p', null, reason),
      h('div.row', null, btn('Try again', () => location.reload(), {cls: 'go', focus: true}), btn('Title screen', () => actions.quit())))));
    box.addEventListener('keydown', (e) => e.stopPropagation());
    box.querySelector('[data-focus]')?.focus();
  }

  bus.on('friend:join', ({name}) => { env.toast(`${name} came in to work`, 'good'); env.audio.play('door'); env.redraw(); });
  bus.on('friend:leave', ({text}) => { env.toast(text, 'info'); env.redraw(); });
  bus.on('friend:refused', ({reason}) => { env.toast(reason || 'The host said no', 'warn'); env.audio.play('deny'); });
  return {
    update, ended, reset() { copied = ''; sure = null; },
    page: () => (sim.remote ? guestPage() : hostPage()),
    // Other people a card can be handed to.
    others: () => (coop.net?.live ? coop.net.others() : []),
  };
}
