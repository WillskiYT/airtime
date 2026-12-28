// Duel table on its own, for browser checks. Uses the real cards when they exist (build fails otherwise).
import * as cards from '../src/data/cards.js';
import {drawCard} from '../src/cards/index.js';
import {createDuelScreen} from '../src/duel/screen.js';
import {createBus} from '../src/core/bus.js';
import {createRng} from '../src/core/rng.js';
import {newGame} from '../src/core/state.js';
const state = newGame({seed: 4}), rng = createRng(9);
for (const k of cards.allKeys().filter((_, i) => i % 5 === 0)) state.cards[k] = 1 + (k.length % 3);
const sim = {setDeck: (d) => { state.duel.deck = d; return {ok: true}; }};
window.duel = createDuelScreen({root: document.getElementById('ui'), cards: {...cards, drawCard}, audio: {play() {}}, bus: createBus(), settings: {fastRip: true}, rng});
window.go = (what) => window.duel[what]({state, sim}).then((r) => { window.result = r; });
window.state = state;
