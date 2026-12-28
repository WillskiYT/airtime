// First-person controller: movement, looking, picking, and turning what you look at into prompts and actions.
// All rules live in sim; this file only decides which command a key press means right now.
import * as THREE from 'three';
import * as L from './layout.js';
import {fmt} from './money.js';
import {createRegister} from './register.js';
import {FURN} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';

const EYE = 1.62, RADIUS = 0.27, REACH = 3.4, WALK = 3.3, RUN = 5.4;
const REPEAT_FIRST = 0.26, REPEAT_NEXT = 0.07;

export function createPlayer({canvas, state, sim, bus, world, ui, audio, settings, actions}) {
  const cam = world.camera, ray = new THREE.Raycaster(), centre = new THREE.Vector2(0, 0), mouse = new THREE.Vector2();
  const down = new Set();
  const me = {x: L.SPAWN.x, z: L.SPAWN.z, yaw: L.SPAWN.yaw, pitch: 0, vx: 0, vz: 0, bob: 0, mode: 'walk', hand: null, frozen: false};
  let boxes = null, context = null, hit = null, placing = null, counterUid = null, camBlend = 1, repeat = null, charge = null, drag = null, stepAt = 0, since = 0;
  const from = {p: new THREE.Vector3(), q: new THREE.Quaternion()};
  const register = createRegister({sim, audio, toast: (t, tone) => ui.toast(t, tone)});
  let station = null;
  const dirty = () => { boxes = null; };
  for (const e of ['furniture:add', 'furniture:move', 'furniture:remove', 'module']) bus.on(e, dirty);
  bus.on('module', () => {                                            // moving to a new station can remove the floor under you
    if (!L.zoneAt(state, me.x, me.z)) Object.assign(me, {x: L.SPAWN.x, z: L.SPAWN.z, yaw: L.SPAWN.yaw, pitch: 0, vx: 0, vz: 0});
  });

  bus.on('friend:refused', ({command}) => { if (command === 'manCounter' && me.mode === 'counter') leaveCounter(); });

  const say = (r) => { if (r && !r.ok && r.reason) { ui.toast(r.reason, 'warn'); audio.play('deny'); } return r; };
  const free = () => !me.frozen && !ui.blocking() && me.mode !== 'counter' && me.mode !== 'station';
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => {
    // Refused in some embedded frames; dragging still looks around there.
    try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* drag to look instead */ }
  };
  const unlock = () => { try { if (locked()) document.exitPointerLock(); } catch { /* nothing to release */ } };

  const cartonOf = (uid) => state.cartons.find((c) => c.uid === uid);
  const furnOf = (uid) => state.furniture.find((f) => f.uid === uid);
  const held = () => { const c = me.hand?.type === 'carton' ? cartonOf(me.hand.uid) : null; return c && sim.holds(c) ? c : null; };
  const cartonName = (c) => (c.kind === 'furniture' ? FURN[c.furn].name : PRODUCT[c.product].name);
  const dropPoint = () => {
    const d = 0.95, p = L.pushOut(solids(), me.x - Math.sin(me.yaw) * d, me.z - Math.cos(me.yaw) * d, 0.3);
    return p;
  };
  const solids = () => (boxes ||= L.solids(state));

  function setHand(h) { me.hand = h; world.hold(h); }
  function drop() {
    const c = held();
    if (!c) { if (me.hand) setHand(null); return; }
    const p = dropPoint();
    if (say(sim.putDown(c.uid, p.x, p.z, Math.round(me.yaw / L.TURN) & 3)).ok) { setHand(null); audio.play('drop'); }
  }
  function lift(uid, fromRack) {
    const r = say(fromRack ? sim.fromRack(fromRack.uid, fromRack.slot) : sim.pickUp(uid));
    if (r.ok) { setHand({type: 'carton', uid: r.uid ?? uid}); audio.play('lift'); }
  }
  function toggleVac() {
    if (held()) return ui.toast('Put the carton down first', 'warn');
    setHand(me.hand?.type === 'vac' ? null : {type: 'vac'});
    audio.play('lift');
  }

  // Placement ------------------------------------------------------------------------------------
  function startPlacing({cartonUid = null, uid = null}) {
    const type = cartonUid ? cartonOf(cartonUid).furn : furnOf(uid).type;
    const rot = uid ? furnOf(uid).rot : (Math.round(me.yaw / L.TURN) + 4) & 3;
    placing = {type, rot, cartonUid, uid, ok: false, reason: '', x: 0, z: 0};
    me.mode = 'place';
    ui.close();
  }
  function stopPlacing() { placing = null; me.mode = 'walk'; world.ghost(null); }
  function updatePlacing() {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    let dist = dir.y < -0.05 ? -EYE / dir.y : 5;
    const flat = Math.hypot(dir.x, dir.z) || 1, reach = Math.min(4.6, Math.max(1.1, dist * flat));
    const x = me.x + dir.x / flat * reach, z = me.z + dir.z / flat * reach;
    const p = placing;
    if (FURN[p.type].mount === 'wall') {
      const s = L.snapToWall(state, p.type, x, z);
      if (s) Object.assign(p, s); else { p.x = x; p.z = z; }
    } else {
      const grid = down.has('AltLeft') ? 0.02 : 0.1;
      p.x = Math.round(x / grid) * grid; p.z = Math.round(z / grid) * grid;
    }
    let check = L.canPlace(state, p.type, p.x, p.z, p.rot, p.uid);
    if (!check.ok && FURN[p.type].mount !== 'wall' && !down.has('AltLeft')) {
      const s = nearestLegal(p);
      if (s) { p.x = s.x; p.z = s.z; check = {ok: true}; }
    }
    p.ok = check.ok; p.reason = check.reason || '';
    world.ghost(p);
  }
  // A blocked ghost slides to the closest legal spot within half a metre, so walls and corners are easy to use.
  function nearestLegal(p) {
    for (let r = 0.1; r <= 0.5; r += 0.1) for (let a = 0; a < 8; a++) {
      const x = Math.round((p.x + Math.sin(a * Math.PI / 4) * r) * 20) / 20, z = Math.round((p.z + Math.cos(a * Math.PI / 4) * r) * 20) / 20;
      if (L.canPlace(state, p.type, x, z, p.rot, p.uid).ok) return {x, z};
    }
    return null;
  }
  function confirmPlacing() {
    const p = placing;
    if (!p.ok) return say({ok: false, reason: p.reason});
    const r = say(p.cartonUid ? sim.place(p.cartonUid, p.x, p.z, p.rot) : sim.move(p.uid, p.x, p.z, p.rot));
    if (!r.ok) return;
    if (!r.pending && (p.cartonUid && held()?.uid === p.cartonUid || !held())) setHand(null);      // in a friend's shop the kit goes once the host agrees
    audio.play('place');
    stopPlacing();
  }

  // Counter --------------------------------------------------------------------------------------
  function enterCounter(uid) {
    if (me.hand) return ui.toast('Put down what you are holding first', 'warn');
    if (!say(sim.manCounter(uid, 'player')).ok) return;
    from.p.copy(cam.position); from.q.copy(cam.quaternion);
    counterUid = uid; since = 0; me.mode = 'counter'; camBlend = 0; register.open(uid);
    down.clear(); unlock();
    ui.openCounter(uid);
    ui.prompt(null);
  }
  // While we stood there doing nothing, someone else may have taken over the till.
  function relieved(dt) {
    const op = sim.runtime.counters[counterUid]?.operator;
    if ((since += dt) > 3 && op && op !== sim.me()) { ui.toast('Someone took over the counter', 'info'); leaveCounter(); return true; }
    return false;
  }
  function leaveCounter() {
    if (me.mode !== 'counter') return;
    sim.manCounter(counterUid, null); register.close();
    const f = furnOf(counterUid);
    if (f) {
      const p = L.localToWorld(f, 0, -0.78), q = L.pushOut(solids(), p.x, p.z, RADIUS);
      me.x = q.x; me.z = q.z; me.yaw = f.rot * L.TURN + Math.PI; me.pitch = 0;
    }
    counterUid = null; me.mode = 'walk'; camBlend = 1;
    ui.close(); lock();
  }
  function scanAt(e) {
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
    ray.setFromCamera(mouse, cam);
    const h = world.pick(ray, 6);
    if (h?.kind === 'checkoutItem') register.press(`item:${h.slot}`);
    else if (h?.kind === 'counterPart') register.press(h.part);
  }

  // Stations: walk up, lean in, use the thing itself ------------------------------------------------
  function enterStation(id) {
    if (me.hand) return ui.toast('Put down what you are holding first', 'warn');
    from.p.copy(cam.position); from.q.copy(cam.quaternion);
    station = id; me.mode = 'station'; camBlend = 0;
    down.clear(); unlock(); ui.prompt(null); world.highlight(null); audio.play('lift');
    ui.openStation(id);
  }
  function leaveStation() {
    if (me.mode !== 'station') return;
    station = null; me.mode = 'walk'; camBlend = 1;
    ui.close(); lock();
  }

  // The price tag is the price menu: look at stock, roll the wheel.
  function onWheel(e) {
    if (!free() || me.mode !== 'walk' || !hit || held() || !e.deltaY) return;
    const f = furnOf(hit.uid), up = e.deltaY < 0 ? 1 : -1;
    const step = (v) => (e.shiftKey ? 100 : v < 500 ? 5 : v < 2000 ? 25 : v < 10000 ? 100 : 500);
    const bump = (v) => { const s = step(v); return Math.max(s, (up > 0 ? Math.floor(v / s) + 1 : Math.ceil(v / s) - 1) * s); };
    if (hit.kind === 'slot' && f?.slots[hit.slot]?.product) {
      const id = f.slots[hit.slot].product;
      if (say(sim.setPrice(id, bump(state.prices[id] || sim.marketPrice(id)))).ok) audio.play('tick');
    } else if (hit.kind === 'cardSlot' && f?.cards[hit.slot] && !FURN[f.type].notForSale) {
      if (say(sim.setCardPrice(f.uid, hit.slot, bump(f.cards[hit.slot].price))).ok) audio.play('tick');
    }
  }
  const chanceText = (p) => `${Math.round(p * 100)}% would pay this`;

  // What can I do with this? -----------------------------------------------------------------------
  const K = (key, label, run, hold = false) => ({key, label, run, hold});
  const shelfInfo = (f, i) => {
    const s = f.slots[i], def = FURN[f.type].slots[i];
    return s?.product && s.qty > 0 ? {s, p: PRODUCT[s.product], cap: L.slotGrid(def, PRODUCT[s.product]).cap} : null;
  };
  const priceLine = (id) => {
    const price = state.prices[id];
    return `${price ? `Your price ${fmt(price)}` : 'No price set'}, market ${fmt(sim.marketPrice(id))}`;
  };

  function furnitureKeys(f) {
    const t = FURN[f.type], keys = [];
    const go = (label, run) => keys.unshift(K('E', label, run));
    if (f.type === 'counter') go('Work the counter', () => enterCounter(f.uid));
    if (f.type === 'bench') go('Sort bulk cards', () => ui.openBench(f.uid));
    if (f.type === 'packbot') go('Open machine', () => ui.openBot(f.uid));
    if (t.group === 'play') go('Events and table fee', () => ui.openTablet('events'));
    keys.push(K('G', 'Move', () => startPlacing({uid: f.uid})));
    keys.push({...K('X', 'Hold to box up', () => { const r = say(sim.pack(f.uid)); if (r.ok) audio.play('drop'); }), charge: 0.6});
    return keys;
  }

  function contextFor(h) {
    if (!h) return null;
    const c = held(), f = h.uid != null && !['carton', 'customer', 'crew', 'dust'].includes(h.kind) ? furnOf(h.uid) : null;
    const isPack = (id) => PRODUCT[id]?.cat === 'pack';

    if (me.hand?.type === 'vac') {
      if (h.kind === 'dust' || h.kind === 'floor') return {title: h.kind === 'dust' ? 'Moondust' : 'Dust vac', keys: [K('LMB', 'Hold to clean', () => {}, true)]};
      if (h.kind === 'customer') {
        const p = sim.runtime.customers.find((x) => x.id === h.uid);
        if (p?.dusty > 0) return {title: 'Dusty visitor', keys: [K('LMB', 'Hold to clean', () => {}, true)]};
      }
      return null;
    }

    switch (h.kind) {
      case 'openSign': return {
        title: state.open ? 'Shop is open' : 'Shop is closed',
        keys: [K('E', state.open ? 'Close up' : 'Open the shop', () => say(sim.setOpen(!state.open)))],
      };
      case 'carton': {
        const o = cartonOf(h.uid);
        if (!o || c) return null;
        const keys = [K('E', 'Pick up', () => lift(o.uid))];
        if (o.kind === 'stock' && isPack(o.product) && o.qty > 0) keys.push(K('F', 'Rip a pack', () => actions.rip({carton: o.uid})));
        return {title: cartonName(o), detail: o.kind === 'stock' ? (o.qty ? `${o.qty} left` : 'Empty carton') : 'Furniture kit', keys};
      }
      case 'slot': {
        if (!f) return null;
        const def = FURN[f.type].slots[h.slot], info = shelfInfo(f, h.slot);
        if (c?.kind === 'stock') {
          const p = PRODUCT[c.product], cap = L.slotGrid(def, p).cap, same = !info || info.p.id === c.product;
          const keys = [];
          if (same && c.qty > 0) keys.push(K('LMB', 'Stock', () => { const r = sim.stockSlot(f.uid, h.slot, c.uid); if (r.ok) audio.play('stock'); else if (!repeat?.count) say(r); return r.ok; }, true));
          if (info && (same || c.qty === 0)) keys.push(K('RMB', 'Take back', () => { const r = sim.unstockSlot(f.uid, h.slot, c.uid); if (r.ok) audio.play('unstock'); else if (!repeat?.count) say(r); return r.ok; }, true));
          return {title: info ? info.p.name : 'Empty shelf', detail: info ? `${info.s.qty} of ${info.cap}` : `Holds ${cap}`, price: info ? priceLine(info.p.id) : null, keys};
        }
        if (c) return null;
        const label = f.slots[h.slot]?.product;                        // shelves remember what belongs on them
        if (!info) return {
          title: label ? PRODUCT[label].name : FURN[f.type].name, detail: label ? 'Sold out' : 'Empty shelf',
          keys: [...(label ? [K('RMB', 'Clear label', () => say(sim.clearSlot(f.uid, h.slot)))] : []), ...furnitureKeys(f)],
        };
        const id = info.p.id, keys = [K('Wheel', 'Change price', () => {}), K('E', 'Market price', () => { if (say(sim.setPrice(id, sim.tidyPrice(id, 0))).ok) audio.play('tick'); }), K('C', 'Market +10%', () => { if (say(sim.setPrice(id, sim.tidyPrice(id, 10))).ok) audio.play('tick'); })];
        if (isPack(info.p.id)) keys.push(K('F', 'Rip a pack', () => actions.rip({furn: f.uid, slot: h.slot})));
        return {title: info.p.name, detail: `${info.s.qty} of ${info.cap}, ${chanceText(sim.buyChance(id, state.prices[id] || sim.marketPrice(id)))}`, price: priceLine(id), keys: [...keys, ...furnitureKeys(f)]};
      }
      case 'cardSlot': {
        if (!f || c) return null;
        const card = f.cards[h.slot], keep = FURN[f.type].notForSale;
        if (!card) return {title: FURN[f.type].name, detail: 'Empty card spot', keys: [K('E', keep ? 'Show off a card' : 'Put a card up', () => showCard(f, h.slot)), ...furnitureKeys(f)]};
        const keys = [K('RMB', 'Take back', () => { if (say(sim.takeCard(f.uid, h.slot)).ok) audio.play('card'); })];
        if (!keep) keys.unshift(K('Wheel', 'Change price', () => {}), K('E', 'Market value', () => { if (say(sim.setCardPrice(f.uid, h.slot, sim.tidyCardPrice(card, 0))).ok) audio.play('tick'); }), K('C', 'Value +10%', () => { if (say(sim.setCardPrice(f.uid, h.slot, sim.tidyCardPrice(card, 10))).ok) audio.play('tick'); }));
        return {title: actions.cardName(card), detail: keep ? 'Not for sale' : `Worth ${fmt(sim.cardValue(card))}, ${chanceText(sim.cardBuyChance(card, card.price))}`, price: keep ? null : `Your price ${fmt(card.price)}`, keys: [...keys, ...furnitureKeys(f)]};
      }
      case 'rackSlot': {
        if (!f) return null;
        const stored = state.cartons.find((x) => x.where === 'rack' && x.rack.uid === f.uid && x.rack.slot === h.slot);
        if (c) return stored ? null : {title: FURN[f.type].name, detail: 'Free space', keys: [K('E', 'Store carton', () => { if (say(sim.toRack(c.uid, f.uid, h.slot)).ok) { setHand(null); audio.play('drop'); } })]};
        if (stored) return {title: cartonName(stored), detail: stored.kind === 'stock' ? `${stored.qty} left` : 'Furniture kit', keys: [K('E', 'Take carton', () => lift(stored.uid, {uid: f.uid, slot: h.slot})), ...furnitureKeys(f)]};
        return {title: FURN[f.type].name, detail: 'Free space', keys: furnitureKeys(f)};
      }
      case 'furniture': {
        if (!f) return null;
        if (c) {
          if (f.type === 'recycler') return {title: 'Recycler', detail: c.qty ? 'Still has stock inside' : null, keys: [K('E', 'Recycle carton', () => { if (say(sim.recycle(c.uid)).ok) { setHand(null); audio.play('recycle'); } })]};
          if (f.type === 'packbot' && isPack(c.product)) return {title: FURN.packbot.name, keys: [K('E', 'Load packs', () => { if (say(sim.loadBot(f.uid, c.uid)).ok) audio.play('stock'); })]};
          return null;
        }
        return {title: FURN[f.type].name, keys: furnitureKeys(f)};
      }
      case 'customer': {
        const p = sim.runtime.customers.find((x) => x.id === h.uid);
        if (!p) return null;
        if (sim.runtime.offers[p.id]) return {title: 'Someone wants to deal', keys: [K('E', 'Hear the offer', () => ui.openOffer(p.id))]};
        if (sim.canDuel(p.id).ok) return {title: 'Up for a duel', keys: [K('E', 'Challenge', () => actions.startDuel(p.id))]};
        return p.dusty > 0.3 ? {title: 'Dusty visitor', detail: 'Use the dust vac', keys: [K('V', 'Dust vac', toggleVac)]} : null;
      }
      case 'crew': return {title: actions.crewName(h.uid), keys: [K('E', 'Give a job', () => ui.openTablet('crew'))]};
      case 'fixture': return c ? null : {title: L.FIXTURE[h.id].name, keys: [K('E', 'Use', () => enterStation(h.id))]};
      case 'dust': return {title: 'Moondust', keys: [K('V', 'Get the dust vac', toggleVac)]};
      default: return null;
    }
  }
  async function showCard(f, slot) {
    unlock();
    const ref = await ui.openBinder({pick: true, filter: FURN[f.type].gradedOnly ? 'graded' : null});
    if (!ref) return resume();
    const r = say(sim.showCard(f.uid, slot, ref, sim.cardValue(ref)));
    if (!r.ok) return resume();
    audio.play('card');
    resume();
  }
  const resume = () => { if (!ui.blocking() && me.mode !== 'counter') lock(); };

  // Input ------------------------------------------------------------------------------------------
  function press(key) {
    const k = context?.keys.find((x) => x.key === key);
    if (!k) return false;
    if (k.charge) { charge = {key, title: context.title, t: 0, need: k.charge}; return true; }
    const more = k.run();
    repeat = k.hold && more !== false ? {key, at: REPEAT_FIRST, count: 1} : null;
    return true;
  }
  const NAMES = {KeyE: 'E', KeyF: 'F', KeyG: 'G', KeyX: 'X', KeyV: 'V', KeyC: 'C'};

  function onKey(e) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || me.frozen) return;
    if (me.mode === 'counter') {
      if (e.code === 'KeyE' || e.code === 'Escape') { e.preventDefault(); leaveCounter(); }
      else if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) register.next(); }
      else if (/^(Digit|Numpad)\d$/.test(e.code)) register.press(`key:${e.code.slice(-1)}`);
      else if (e.code === 'Backspace') { e.preventDefault(); register.press('key:back'); }
      else if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); register.next(); }
      return;
    }
    if (me.mode === 'station') { if (e.code === 'Escape') { e.preventDefault(); leaveStation(); } return; }
    if (ui.blocking()) return;                                       // panels handle their own keys
    if (['Tab', 'Space', 'AltLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    down.add(e.code);
    if (NAMES[e.code]) e.preventDefault();                           // a panel opened by this key must not receive the letter
    if (me.mode === 'place') {
      if (e.code === 'KeyR') { placing.rot = (placing.rot + (e.shiftKey ? 3 : 1)) & 3; audio.play('tick'); }
      else if (e.code === 'KeyE') confirmPlacing();
      else if (e.code === 'Escape' || e.code === 'KeyQ') stopPlacing();
      return;
    }
    if (e.code === 'Tab') { open(() => ui.openTablet()); return; }
    if (e.code === 'KeyB') { open(() => ui.openBinder({})); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { open(() => ui.openMenu()); return; }
    if (e.code === 'KeyQ') { drop(); return; }
    if (e.code === 'KeyR' && held()?.kind === 'furniture') { startPlacing({cartonUid: held().uid}); return; }
    if (NAMES[e.code] && press(NAMES[e.code])) return;
    if (e.code === 'KeyE' && held()?.kind === 'furniture') { startPlacing({cartonUid: held().uid}); return; }
    if (e.code === 'KeyF' && held()?.kind === 'stock' && PRODUCT[held().product].cat === 'pack' && held().qty > 0) { actions.rip({carton: held().uid}); return; }
    if (e.code === 'KeyV') toggleVac();
  }
  function open(fn) { down.clear(); repeat = null; unlock(); fn(); }

  function onMouseDown(e) {
    canvas.focus?.();
    if (me.frozen) return;
    if (me.mode === 'counter') { if (e.button === 0) scanAt(e); return; }
    if (ui.blocking()) return;
    if (!locked()) {
      drag = {x: e.clientX, y: e.clientY, moved: 0, button: e.button};
      lock();
      // The first click only grabs the pointer, unless the frame refuses pointer lock.
      if (!me.noLock) return;
    }
    primary(e.button);
  }
  function primary(button) {
    if (me.mode === 'place') return button === 0 ? confirmPlacing() : button === 2 ? stopPlacing() : null;
    press(button === 0 ? 'LMB' : button === 2 ? 'RMB' : '');
  }
  function onMouseUp() { drag = null; if (repeat && /MB$/.test(repeat.key)) repeat = null; me.cleaning = false; }
  function onMouseMove(e) {
    if (!free() || !(locked() || drag)) return;
    const s = 0.0022 * settings.sensitivity * (locked() ? 1 : 1.6), cap = 180;   // clamp spikes some browsers send
    me.yaw -= Math.max(-cap, Math.min(cap, e.movementX || 0)) * s;
    me.pitch -= Math.max(-cap, Math.min(cap, e.movementY || 0)) * s * (settings.invertY ? -1 : 1);
    me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch));
  }
  function onLockChange() {
    if (locked()) { me.noLock = false; return; }
    down.clear(); repeat = null;
  }
  const listeners = [
    [window, 'keydown', onKey], [window, 'keyup', (e) => { down.delete(e.code); if (charge && NAMES[e.code] === charge.key) charge = null; if (repeat && NAMES[e.code] === repeat.key) repeat = null; }],
    [window, 'blur', () => { down.clear(); repeat = null; drag = null; }],
    [canvas, 'mousedown', onMouseDown], [window, 'mouseup', onMouseUp], [window, 'mousemove', onMouseMove],
    [canvas, 'wheel', onWheel, {passive: true}], [canvas, 'contextmenu', (e) => e.preventDefault()],
    [document, 'pointerlockchange', onLockChange], [document, 'pointerlockerror', () => { me.noLock = true; }],
  ];
  for (const [t, n, f, o] of listeners) t.addEventListener(n, f, o);

  // Frame ------------------------------------------------------------------------------------------
  function moveStep(dt) {
    let fx = 0, fz = 0;
    if (free()) {
      if (down.has('KeyW') || down.has('ArrowUp')) fz -= 1;
      if (down.has('KeyS') || down.has('ArrowDown')) fz += 1;
      if (down.has('KeyA') || down.has('ArrowLeft')) fx -= 1;
      if (down.has('KeyD') || down.has('ArrowRight')) fx += 1;
    }
    const n = Math.hypot(fx, fz) || 1, speed = down.has('ShiftLeft') || down.has('ShiftRight') ? RUN : WALK;
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
    const tx = (fx * c + fz * s) / n * speed, tz = (-fx * s + fz * c) / n * speed, k = 1 - Math.exp(-14 * dt);
    me.vx += (tx - me.vx) * k; me.vz += (tz - me.vz) * k;
    const ox = me.x, oz = me.z;
    let p = L.pushOut(solids(), me.x + me.vx * dt, me.z + me.vz * dt, RADIUS);
    p.x = Math.max(L.CONCOURSE.x0 + 0.5, Math.min(L.CONCOURSE.x1 - 0.5, p.x));
    p.z = Math.min(L.CONCOURSE.z1 - 0.5, p.z);
    if (p.z < RADIUS && !L.zoneAt(state, p.x, Math.min(p.z, -0.01))) p.z = oz >= RADIUS ? RADIUS : oz;   // hull between front modules
    me.x = p.x; me.z = p.z;
    const moved = Math.hypot(me.x - ox, me.z - oz) / Math.max(dt, 1e-4);
    me.speed = moved;
    me.bob += moved * dt * 2.1;
    stepAt += moved * dt;
    if (stepAt > 1.55) { stepAt = 0; audio.play('step'); }
  }

  function update(dt) {
    if (me.frozen) return;
    if (me.mode === 'counter' || me.mode === 'station') {
      const atCounter = me.mode === 'counter', v = atCounter ? world.counterView(counterUid) : world.fixtureView?.(station);
      if (!v) { if (atCounter) leaveCounter(); else leaveStation(); return; }
      if (atCounter) { register.sync(); world.setRegister?.(register.view()); if (relieved(dt)) return; }
      camBlend = Math.min(1, camBlend + dt * 3.2);
      const e = camBlend * camBlend * (3 - 2 * camBlend), m = new THREE.Matrix4().lookAt(v.position, v.target, cam.up);
      cam.position.lerpVectors(from.p, v.position, e);
      cam.quaternion.slerpQuaternions(from.q, new THREE.Quaternion().setFromRotationMatrix(m), e);
      return;
    }
    moveStep(dt);
    const sway = settings.bob ? Math.min(1, me.speed / WALK) : 0;
    cam.position.set(me.x + Math.cos(me.bob) * 0.012 * sway, EYE + Math.abs(Math.sin(me.bob)) * 0.028 * sway, me.z);
    cam.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();

    if (me.hand?.type === 'carton' && !held()) setHand(null);        // recycled or used up elsewhere
    if (sim.remote && !me.hand) { const c = state.cartons.find(sim.holds); if (c) setHand({type: 'carton', uid: c.uid}); }      // the host knows best what we carry
    if (!free()) { ui.prompt(null); world.highlight(null); return; }

    if (me.mode === 'place') {
      updatePlacing();
      context = null;
      ui.prompt({title: FURN[placing.type].name, detail: placing.ok ? null : placing.reason, keys: [{key: 'LMB', label: 'Place'}, {key: 'R', label: 'Turn'}, {key: 'RMB', label: 'Cancel'}]});
      return;
    }
    ray.setFromCamera(centre, cam);
    hit = world.pick(ray, REACH);
    context = contextFor(hit);
    world.highlight(context ? hit : null);
    if (charge) {
      const k = context?.title === charge.title && context.keys.find((x) => x.key === charge.key);
      if (!k) charge = null;
      else if ((charge.t += dt) >= charge.need) { charge = null; k.run(); return; }
      else context.charge = charge.t / charge.need;
    }
    ui.prompt(context);
    const c = held();
    ui.held(c ? {
      title: cartonName(c), detail: c.kind === 'stock' ? `${c.qty} left` : 'Furniture kit',
      keys: [...(c.kind === 'furniture' ? [{key: 'E', label: 'Place'}] : PRODUCT[c.product].cat === 'pack' && c.qty ? [{key: 'F', label: 'Rip a pack'}] : []), {key: 'Q', label: 'Put down'}],
    } : me.hand?.type === 'vac' ? {title: 'Dust vac', keys: [{key: 'V', label: 'Put away'}]} : null);

    if (repeat) {
      const k = context?.keys.find((x) => x.key === repeat.key);
      if (me.hand?.type === 'vac') { if (hit?.point) sim.clean(hit.point.x, hit.point.z, dt); }
      else if (!k?.hold) repeat = null;
      else if ((repeat.at -= dt) <= 0) { repeat.count++; repeat.at = REPEAT_NEXT; if (k.run() === false) repeat = null; }
    }
    me.cleaning = me.hand?.type === 'vac' && !!repeat;
  }

  // Where others see me, and what I seem to be doing.
  function pose() {
    const f = me.mode === 'counter' && furnOf(counterUid);
    if (f) { const p = L.localToWorld(f, 0, -0.78); return {x: p.x, z: p.z, h: f.rot * L.TURN, a: 'scan'}; }
    return {x: me.x, z: me.z, h: Math.atan2(Math.sin(me.yaw + Math.PI), Math.cos(me.yaw + Math.PI)), a: held() ? 'carry' : me.cleaning ? 'clean' : 'idle'};
  }

  return {
    me, update, pose, held, lock, unlock, resume, leaveCounter, enterStation, leaveStation, register, startPlacing, drop,
    get counter() { return counterUid; },
    freeze(v) { me.frozen = v; down.clear(); repeat = null; if (v) { unlock(); ui.prompt(null); ui.held(null); world.highlight(null); } },
    dispose() { for (const [t, n, f] of listeners) t.removeEventListener(n, f); },
  };
}
