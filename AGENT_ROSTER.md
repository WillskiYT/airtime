# Agent Roster: Holo Harbor

Original first-person card shop simulator set on a space station. Code lives in `cardshop/`. The Airtime game at the repository root is not touched.

Seats, names and roles are fixed for the whole project. Status is posted in chat, not here.

| ID | Name | Role |
|----|------|------|
| 001 | Claude | Boss. Architecture, shared core, player controls, card duel mode, integration, QA |
| 002 | xQc | Cards. Creature set, card art, foils, pack opening |
| 003 | Ledger | Simulation. Economy, customers, staff, progression, balance |
| 004 | Gizmo | World. Station, shop, furniture, products, characters, lighting |
| 005 | Pixel | Interface and audio. HUD, tablet, binder, checkout panels, menus, sound |

## Ownership

| ID | Files (all under `cardshop/`) |
|----|------|
| 001 | `CONTRACT.md`, `build.mjs`, `package.json`, `src/main.js`, `src/core/`, `src/duel/`, `src/data/sets.js`, `src/data/furniture.js`, `test/layout.test.mjs`, `test/e2e/` |
| 002 | `src/data/cards.js`, `src/cards/`, `demo/cards.js`, `test/cards.test.mjs` |
| 003 | `src/sim/`, `src/data/products.js` (numbers only, IDs and sizes frozen), `src/data/crew.js`, `src/data/events.js`, `test/sim.test.mjs` |
| 004 | `src/world/`, `src/data/styles.js`, `demo/world.js` |
| 005 | `src/ui/`, `src/audio/`, `src/index.html`, `demo/ui.js` |

A seat edits only its own files. Changes to a shared file are requested from 001.

## Dependencies

- 002, 003, 004 and 005 depend on `src/core/`, `src/data/` and `CONTRACT.md` from 001.
- 003 needs `rollPack`, `cardValue` and `cardInfo` from 002. These ship before any card art.
- 004 needs card textures from 002 and customer positions from 003. It mocks both until they land.
- 005 needs simulation commands from 003 and card images from 002. It mocks both until they land.
- 001 integrates after each seat's own checks pass.

## Tasks, deliverables and checks

| ID | Phase 1: research | Phase 2: build | Check |
|----|------|------|------|
| 001 | Merge findings into the feature checklist | Core, contract, player controls, duel mode, integration | Unit tests, full playthrough in a real browser, no console errors |
| 002 | Packs, rarity, collecting, grading, card play | 144 original creatures, card renderer, foils, pack opening | Drop-rate and value simulation, screenshots reviewed |
| 003 | Economy, customers, staff, progression, events | Full simulation with no rendering dependency | Headless multi-day runs, no stuck customers, balance curve |
| 004 | Shop building, furniture, storage, decor, performance | Station, modules, furniture, products, characters | Screenshots reviewed, draw calls and frame time measured |
| 005 | Interface, controls, tutorial, comfort settings, reviews | HUD, tablet, binder, checkout, menus, audio | Every screen opened and driven in a browser |

Research records mechanics and player opinion in our own words, with source links. It is never a source of names, creature designs, artwork, text, layouts, logos or audio.
