// Boot, main loop, and the wiring between simulation, world, interface, audio, pack opening and duels.
import * as THREE from 'three';
import {createBus} from './core/bus.js';
import {createRng} from './core/rng.js';
import {newGame, loadGame, saveGame, saveInfo, loadSettings, saveSettings} from './core/state.js';
import {createPlayer} from './core/player.js';
import * as cards from './data/cards.js';
import {drawCard, cardBack, packArt, cardAtlas, makeCardMesh, setMark, PackOpening} from './cards/index.js';
import {createSim} from './sim/index.js';
import {createWorld} from './world/index.js';
import {preload} from './world/assets.js';
import {createUI} from './ui/index.js';
import {createAudio} from './audio/index.js';
import {createDuelScreen} from './duel/screen.js';
import {createHost} from './net/host.js';
import {createGuest, enter} from './net/guest.js';
import {openRoom, joinRoom, readCode} from './net/link.js';
import {store} from './core/state.js';
import {fullscreenKey} from './ui/fullscreen.js';

const AUTOSAVE = 'auto', AUTOSAVE_SECONDS = 90, MAX_DT = 0.05, CATCH_UP = 5;
const art = {drawCard, cardBack, packArt, cardAtlas, makeCardMesh, setMark};
const canvas = document.getElementById('stage'), root = document.getElementById('ui');
const settings = loadSettings();

fullscreenKey();

function makeRenderer() {
  const r = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

// joined: set when this is a friend's shop. Its host owns the save and the clock; see src/net.
function startGame(state, slot, renderer, joined = null) {
  const bus = createBus(), rng = createRng(state.rngState), audio = createAudio({bus, settings});
  const sim = createSim({state, bus, rng, cards, me: joined?.id ?? null});
  const world = createWorld({renderer, state, sim, bus, cards: art, settings});
  const opening = new PackOpening({renderer, bus, settings});
  let player = null, busy = false, sinceSave = 0, over = false;

  const save = (to = slot) => { if (joined) return true; state.rngState = rng.state; const ok = saveGame(state, to); if (ok && to !== AUTOSAVE) bus.emit('save'); return ok; };
  const refOf = (ref) => cards.cardInfo(ref.key);

  // Keep ripping from the same carton or shelf until it runs out or the player stops.
  async function rip(source) {
    if (busy) return;
    busy = true; player.freeze(true); ui.crosshair(false);
    try {
      for (;;) {
        const r = await sim.ripFrom(source);                          // in a friend's shop the host rolls the pack
        if (!r.ok) { ui.toast(r.reason, 'warn'); break; }
        const left = r.left;
        const next = await opening.open({...r, packsLeft: left});
        if (next === 'all' && left) {
          const many = source.carton ? await sim.ripCarton(source.carton, left)
            : {ok: true, productId: r.productId, packs: (await Promise.all(Array.from({length: left}, () => sim.ripFrom(source)))).filter((one) => one.ok)};
          if (many.ok && many.packs.length) await opening.openMany(many); else ui.toast(many.reason || 'No packs left there', 'warn');
          break;
        }
        if (next !== 'next' || !left) break;
      }
    } finally { busy = false; player.freeze(false); ui.crosshair(true); player.lock(); }
  }
  async function away(fn) {                                          // hand the screen to a duel or the deck editor
    if (busy) return null;
    busy = true; player.freeze(true); ui.crosshair(false);
    try { return await fn(); } finally { busy = false; player.freeze(false); ui.crosshair(true); }
  }
  async function startDuel(id) {
    if (busy) return;
    const match = await sim.startDuel(id);
    if (!match.ok) return ui.toast(match.reason, 'warn');
    const result = await away(() => duel.play({state, sim, opponent: match.opponent}));
    if (result) sim.duelResult(id, result); else if (id !== 'tournament') sim.endDuel(id);
  }

  // Playing together. `net` is the host or the friend end, or null while the shop is just yours.
  const coop = {net: null, link: '', trouble: '', error: '', busy: false, start: openShop, stop: closeShop, kick};
  const rooms = [];
  const myPose = () => {
    const p = player.pose(), c = player.held();
    return {kind: 'mate', look: {seed: state.createdAt % 60000 || 1, species: 'people', colors: null, scale: 1}, x: p.x, z: p.z, heading: p.h, anim: p.a, speed: 0, bag: [], dusty: 0, bubble: opening.active ? {icon: 'cards', text: ''} : null, seated: null, patience: 1, hauls: c ? [c.uid] : []};
  };
  // The link stays the same for as long as the shop takes friends, also after a refresh or the next day. It is kept in this
  // browser and not in the save, because saves are copied and handed on.
  const roomKey = () => `room:${state.netId}`;
  async function room(code) {
    const r = await openRoom((line) => coop.net?.open(line), (text) => { coop.trouble = text; ui.refresh(); }, code || undefined);
    rooms.push(r); coop.link = r.link; store.set(roomKey(), r.code);
  }
  async function openShop(code) {
    if (coop.busy || coop.net) return;
    coop.busy = true; coop.error = ''; ui.refresh();
    try { coop.net = createHost({state, sim, bus, name: settings.playerName || 'Host', me: myPose, onChange: () => ui.refresh()}); await room(typeof code === 'string' ? code : ''); }
    catch (err) { coop.net?.close(); coop.net = null; coop.error = err.message; }
    coop.busy = false; ui.refresh();
  }
  function closeShop() {
    coop.net?.close(); coop.net = null; coop.link = coop.trouble = ''; store.del(roomKey());
    setTimeout((all) => { for (const r of all) r.close(); }, 600, rooms.splice(0));      // long enough for the goodbye to arrive
    ui.refresh();
  }
  // Someone who was removed must not walk back in under a new name, so the old link stops working too.
  async function kick(id) {
    coop.net.kick(id); rooms.at(-1)?.retire(); coop.link = ''; store.del(roomKey());
    try { await room(); } catch (err) { coop.link = 'No link right now'; coop.trouble = err.message; }
    ui.refresh();
  }

  const actions = {
    coop, save, rip, startDuel,
    leaveCounter: () => player.leaveCounter(),
    taken: () => !!player.register.view()?.taken,
    leaveStation: () => player.leaveStation(),
    resume: () => player.resume(),
    practiceDuel: () => away(() => duel.practice({state, sim})),
    editDeck: () => away(() => duel.editDeck({state, sim})),
    placeFurniture: (cartonUid) => player.startPlacing({cartonUid}),
    cardName: (ref) => { const i = refOf(ref); return `${i.name}, ${cards.FINISHES[i.finish].name}${ref.grade ? `, grade ${ref.grade}` : ''}`; },
    crewName: (id) => sim.runtime.crew.find((c) => c.id === id)?.name || 'Crew',
    applySettings: () => { saveSettings(settings); audio.setVolumes(); world.setQuality(settings.quality); resize(); },
    quit: () => { save(AUTOSAVE); over = true; coop.net?.close(); history.replaceState(null, '', location.pathname + location.search); setTimeout(() => location.reload(), coop.net ? 400 : 0); },
  };
  const ui = createUI({root, state, sim, bus, cards: {...cards, ...art}, world, audio, settings, actions});
  const duel = createDuelScreen({root, cards: {...cards, ...art}, audio, bus, settings, rng});
  player = createPlayer({canvas, state, sim, bus, world, ui, audio, settings, actions});

  if (joined) {
    // Everyone starts at the front door. Step to a free spot beside whoever stands there already.
    const near = (joined.first.m || []).filter((m) => m.id !== `mate:${joined.id}`); for (const dx of [0, 1.3, -1.3, 2.6, -2.6]) if (!near.some((m) => Math.hypot(m.x - player.me.x - dx, m.z - player.me.z) < 1)) { player.me.x += dx; break; }
    const said = {x: 0, z: 0, h: 0, a: 'idle'};
    coop.net = createGuest({joined, state, sim, bus, onEnd: (reason) => { if (over) return; coop.net.live = false; player.freeze(true); ui.ended(reason); },
      me: () => { const p = player.pose(); return Object.assign(said, {x: +p.x.toFixed(3), z: +p.z.toFixed(3), h: +p.h.toFixed(3), a: p.a, b: opening.active ? 'cards' : undefined}); }});
    coop.net.changed = () => ui.refresh();
  } else if (state.netId && store.get(roomKey())) {
    openShop(store.get(roomKey())).then(() => { if (coop.link) ui.toast('Your invite link works again. Friends can join', 'info'); else ui.toast('Your invite link is not working right now. Open Play with friends to try again', 'warn'); });
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, settings.quality === 'low' ? 1 : 2));
    renderer.setSize(w, h, false);
    world.camera.fov = settings.fov;
    world.resize(w, h); opening.resize(w, h);
  }
  addEventListener('resize', resize);
  resize();
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel']) {
    addEventListener(t, (e) => { if (opening.active) opening.handle(e); }, {passive: true});
  }
  addEventListener('pointerdown', () => audio.unlock(), {once: true});
  addEventListener('visibilitychange', () => { if (document.hidden && !over) save(AUTOSAVE); });
  bus.on('day:start', () => save(AUTOSAVE));

  const tools = {draw: true};
  let last = performance.now();
  // With friends in the shop time never stops, not even for menus, slow frames or a tab in the background.
  function together(seconds) {
    sim.runtime.player = {x: player.me.x, z: player.me.z};
    for (let left = Math.min(CATCH_UP, seconds); left > 0; left -= MAX_DT) sim.tick(Math.min(MAX_DT, left));
    state.playSeconds += seconds;
    if ((sinceSave += seconds) > AUTOSAVE_SECONDS) { sinceSave = 0; save(AUTOSAVE); }
    coop.net.update(Math.min(CATCH_UP, seconds));
  }
  // Browsers stop drawing hidden tabs and slow their timers down, but not a worker's.
  const pulse = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100)'])));
  pulse.onmessage = () => { if (over || !document.hidden || !coop.net?.live) return; const now = performance.now(), gone = (now - last) / 1000; last = now; if (gone > 0) together(gone); };
  renderer.setAnimationLoop((now) => {
    const gone = Math.max(0, (now - last) / 1000), dt = Math.min(MAX_DT, gone), live = !!coop.net?.live;
    last = now;
    if (over) return;
    const inHands = opening.active && opening.overlay;                 // packs open in your hands while the shop carries on
    const paused = !live && ((opening.active && !inHands) || duel.active || !!ui.paused?.());     // menus and close-ups stop the shop clock
    if (live) together(gone);
    else if (!paused) {
      sim.runtime.player = {x: player.me.x, z: player.me.z};           // so furniture can't trap you
      sim.tick(dt);
      state.playSeconds += dt;
      if ((sinceSave += dt) > AUTOSAVE_SECONDS) { sinceSave = 0; save(AUTOSAVE); }
    }
    ui.update(dt); audio.update(dt); duel.update(dt);
    if (opening.active) opening.update(dt);
    if (tools.draw === false) { world.update(paused ? 0 : dt); player.update(dt); world.scene.updateMatrixWorld(); return; }   // tests on machines without a graphics card
    if (opening.active && !inHands) { opening.render(); return; }
    player.update(dt);
    world.update(paused ? 0 : dt);
    renderer.render(world.scene, world.camera);
    if (inHands && opening.active) {                                   // hands and cards sit in front of everything
      renderer.autoClear = false; renderer.clearDepth();
      try { opening.render(); } finally { renderer.autoClear = true; }
    }
  });
  return {state, sim, world, ui, audio, player, bus, opening, duel, cards, save, actions, tools};
}

// Connect to a friend's shop. A key kept in this browser finds your binder again next time.
const join = async (code, name) => enter(await joinRoom(code), {name, tokenFor: (shop) => store.get(`friend:${shop}`), keepToken: (shop, key) => store.set(`friend:${shop}`, key)});

// An invite link opened in a tab that already shows the game changes only the part behind the #, which loads nothing by itself.
addEventListener('hashchange', () => { if (readCode(location.hash)) location.reload(); });

async function boot() {
  let renderer;
  try { renderer = makeRenderer(); }
  catch {
    root.innerHTML = '<p class="fatal">Holo Harbor needs WebGL. Turn on hardware acceleration in your browser, then reload.</p>';
    return;
  }
  let loadedPart = 0;
  const assets = preload((v) => { loadedPart = v; }).catch(() => null);      // people and surfaces arrive while the title is up
  const slots = [1, 2, 3, AUTOSAVE].map((s) => saveInfo(s) || {slot: s, empty: true});
  const pick = await createUI.title({root, slots, settings, invite: readCode(location.hash), join});
  if (pick.action === 'join') history.replaceState(null, '', `#join=${pick.code}`);      // a refresh finds the way back in
  const state = pick.joined?.state || (pick.action === 'load' && (pick.state || loadGame(pick.slot))) || newGame({shopName: pick.shopName});
  if (loadedPart < 1) {
    const note = document.createElement('div');
    note.className = 'boot-load'; note.setAttribute('role', 'status');
    note.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;gap:10px;background:#0a0b0d;color:#e9e9e6;font:500 14px "Red Hat Text",sans-serif;z-index:99';
    note.innerHTML = '<span>Loading the shop</span><i style="display:block;width:240px;height:2px;background:#2a2c30"><b style="display:block;height:100%;width:0;background:#e8a33d"></b></i>';
    document.body.append(note);
    const bar = note.querySelector('b'), timer = setInterval(() => { bar.style.width = `${Math.round(loadedPart * 100)}%`; }, 80);
    await assets; clearInterval(timer); note.remove();
  }
  const game = startGame(state, pick.slot === AUTOSAVE ? 1 : pick.slot, renderer, pick.joined);
  if (new URLSearchParams(location.search).has('dev')) window.harbor = game;       // test hook
}
boot();
