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

const AUTOSAVE = 'auto', AUTOSAVE_SECONDS = 90, MAX_DT = 0.05;
const art = {drawCard, cardBack, packArt, cardAtlas, makeCardMesh, setMark};
const canvas = document.getElementById('stage'), root = document.getElementById('ui');
const settings = loadSettings();

function makeRenderer() {
  const r = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  r.outputColorSpace = THREE.SRGBColorSpace;
  return r;
}

function startGame(state, slot, renderer) {
  const bus = createBus(), rng = createRng(state.rngState), audio = createAudio({bus, settings});
  const sim = createSim({state, bus, rng, cards});
  const world = createWorld({renderer, state, sim, bus, cards: art, settings});
  const opening = new PackOpening({renderer, bus, settings});
  let player = null, busy = false, sinceSave = 0, over = false;

  const save = (to = slot) => { state.rngState = rng.state; const ok = saveGame(state, to); if (ok && to !== AUTOSAVE) bus.emit('save'); return ok; };
  const refOf = (ref) => cards.cardInfo(ref.key);

  // Keep ripping from the same carton or shelf until it runs out or the player stops.
  async function rip(source) {
    if (busy) return;
    busy = true; player.freeze(true); ui.crosshair(false);
    try {
      for (;;) {
        const r = sim.ripFrom(source);
        if (!r.ok) { ui.toast(r.reason, 'warn'); break; }
        const left = source.carton ? state.cartons.find((c) => c.uid === source.carton)?.qty ?? 0
          : state.furniture.find((f) => f.uid === source.furn)?.slots[source.slot]?.qty ?? 0;
        const next = await opening.open({...r, packsLeft: left});
        if (next === 'all' && left) {
          let many = source.carton ? sim.ripCarton(source.carton, left) : {ok: true, productId: r.productId, packs: []};
          if (!source.carton) for (let i = 0; i < left; i++) { const one = sim.ripFrom(source); if (!one.ok) break; many.packs.push(one); }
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
    const match = sim.canDuel(id);
    if (!match.ok) return ui.toast(match.reason, 'warn');
    const result = await away(() => duel.play({state, sim, opponent: match.opponent}));
    if (result) sim.duelResult(id, result);
  }

  const actions = {
    save, rip, startDuel,
    leaveCounter: () => player.leaveCounter(),
    leaveStation: () => player.leaveStation(),
    resume: () => player.resume(),
    practiceDuel: () => away(() => duel.practice({state, sim})),
    editDeck: () => away(() => duel.editDeck({state, sim})),
    placeFurniture: (cartonUid) => player.startPlacing({cartonUid}),
    cardName: (ref) => { const i = refOf(ref); return `${i.name}, ${cards.FINISHES[i.finish].name}${ref.grade ? `, grade ${ref.grade}` : ''}`; },
    crewName: (id) => sim.runtime.crew.find((c) => c.id === id)?.name || 'Crew',
    applySettings: () => { saveSettings(settings); audio.setVolumes(); world.setQuality(settings.quality); resize(); },
    quit: () => { save(AUTOSAVE); over = true; location.reload(); },
  };
  const ui = createUI({root, state, sim, bus, cards: {...cards, ...art}, world, audio, settings, actions});
  const duel = createDuelScreen({root, cards: {...cards, ...art}, audio, bus, settings, rng});
  player = createPlayer({canvas, state, sim, bus, world, ui, audio, settings, actions});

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
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(MAX_DT, Math.max(0, (now - last) / 1000));
    last = now;
    if (over) return;
    const inHands = opening.active && opening.overlay;                 // packs open in your hands while the shop carries on
    const paused = (opening.active && !inHands) || duel.active || ui.paused?.();     // menus and close-ups stop the shop clock
    if (!paused) {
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
  const pick = await createUI.title({root, slots, settings});
  const state = (pick.action === 'load' && (pick.state || loadGame(pick.slot))) || newGame({shopName: pick.shopName});
  if (loadedPart < 1) {
    const note = document.createElement('div');
    note.className = 'boot-load'; note.setAttribute('role', 'status');
    note.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;gap:10px;background:#0a0b0d;color:#e9e9e6;font:500 14px "Red Hat Text",sans-serif;z-index:99';
    note.innerHTML = '<span>Loading the shop</span><i style="display:block;width:240px;height:2px;background:#2a2c30"><b style="display:block;height:100%;width:0;background:#e8a33d"></b></i>';
    document.body.append(note);
    const bar = note.querySelector('b'), timer = setInterval(() => { bar.style.width = `${Math.round(loadedPart * 100)}%`; }, 80);
    await assets; clearInterval(timer); note.remove();
  }
  const game = startGame(state, pick.slot === AUTOSAVE ? 1 : pick.slot, renderer);
  if (new URLSearchParams(location.search).has('dev')) window.harbor = game;       // test hook
}
boot();
