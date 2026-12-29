# Holo Harbor: build contract

An original first-person card shop simulator. You run a card shop docked to a space station and sell Far Survey, a creature card game that exists only here.

## Originality

Genre mechanics are fair to build. Expression is ours alone: names, creatures, card frames, furniture shapes, characters, layouts, text, icons, music and sounds are designed from scratch. No existing game, card game, film or brand is a visual or written source. Creatures, cards, packs, sounds and writing are made in code by us; people and surface textures come from the free libraries named under Look. Fonts are the two open-licensed families in `package.json`.

## Look (second pass: replaces the first, softer look)

Grounded and realistic. A real card shop that happens to be a rented unit on an orbital station: sealed concrete, dark painted walls, oak and black steel fixtures, glass cases with their own lighting, warm track spots over product, cool light from the concourse, night outside the windows. Slightly worn and lived in. No toy proportions, no puffy bevels, no pastel or candy colour, no cartoon characters. Colour comes from the products and the lighting; the room itself stays neutral.

- Materials are physically based with real texture detail. Contact shadows and baked or cheap ambient occlusion everywhere; nothing floats.
- People are realistic adults from the Microsoft Rocketbox library (MIT; keep its notice in `assets/LICENSES.md`). Everyday clothes, adults only, no uniforms of real services.
- Textures may come from Poly Haven or ambientCG (both CC0). List every asset and its license in `assets/LICENSES.md`. Nothing with a real brand, logo or trademark.
- The shop, its layout, fixtures, signs and brand are our own design. Do not reproduce the store, fixtures, characters or interface of any existing game.
- Assets live in `assets/` next to `index.html` and load by relative URL with a real progress bar. First load under 25 MB in total. The game must still start, with simple stand-ins, if a file fails to load.
- Interface: dark, flat, tight and quiet in the shop, on the wall console and the notice board. The phone's own apps and its websites are bright, rounded and coloured instead (see The phone's websites). Near-black panels, thin lines, small radii (4 px at most), white text, one amber accent `#e8a33d`, green `#5fb878` for money in, red `#d9534f` for money out. Condensed, businesslike type hierarchy. No bubbles, no thick coloured borders, no bouncing.

## Building B

The unit right of the shop, seen from the concourse: one column, 4 m wide instead of 6 (`layout.room(m)` gives the floor of any module, `len` the length of a wall run). `leaseLot()` adds modules (1,0) and (1,1) with `b: true`, both as stock room. `layout.LOT` holds its street door and the inner door, near the back of the shop's right wall, behind the counter. Runs between the two buildings are `divider` with `party: true`; only the one at `LOT.link.cz` has a gap. Its street door (`LOT.front`) and the inner door are hinged and open by themselves for anyone near. The street door costs extra in the path grid, so visitors use the main entrance. Every gap can sit off centre, so read `run.gap` instead of assuming the middle. Saves from before building B that already grew right keep those modules without `b`, and `lotTaken` is true.

## The phone's websites

`ui/web/index.js` is a browser that fills the screen (panel `web`): a strip with the day, level and money, an address bar that doubles as the search, back and forward, and one dialog at a time. Sites: `supply.js` (page `orders`, and `licences`), `furniture.js`, `works.js` (page `shop`) and `guide.js` (page `market`). Closing it returns to the phone; Tab puts both away. `env.web.has(id)` says whether a page is a website, and `ui.openTablet(id)` picks the right place. `ui/apps.js` holds the apps with a page of their own on the phone: reviews, hiring and bills. Colours come from the same variables as the rest, set again on `.hh-web` in `web.css`. `state.reviews` (newest first, at most 40) is written by the sim as visitors leave.

## The sky

`assets/sky/milkyway.webp` and `stars.bin` are made from NASA's Deep Star Maps by `tools/sky.py`. `world/sky.js` draws the picture as a dome and the 9000 brightest stars as points in their true places. Without the files it falls back to a drawn sky.

## Boxes

`sim/boxes.js` gives every carton on the floor a rigid body (cannon-es) and runs only on the host, only while something moves. A carton has `x`, `z`, `y` (height of its underside while upright) and, once it has moved, `q`; `layout.cartonPose(c)` turns that into a centre and a quaternion for everyone who draws or picks it. Code that sets a carton down by hand sets `x` and `z` and calls `S.perch(c)`. `sim.throwBox(uid, [x, y, z], [vx, vy, vz])` lets go of a held one. Events: `box:bump` {uid, x, z, v}, `box:hit` {uid, id, v}. Boxes nobody could reach go back to the delivery pad.

## Goods on the counter

`world/goods.js` gives what a visitor sets down on a counter bodies of its own (one small cannon-es world per till; packs go down on edge like books, dropped a little carelessly so some fall). It is only for the eye: each player's browser works it out alone, nothing of it is saved or sent, and `sim.scan(uid, i)` still names an item by its place in `items`. `contents.tills.get(uid).rows[i]` holds the size and matrix that picking and highlighting use. Emits `goods:bump` {uid, v}.

## The till

`register.js` keeps `taken`: a payment is first taken from the customer's hand (`press('hand')`, Space, or simply typing), and only then does `till.js` raise the card reader from its shelf or slide the chip drawer out. Parts can be picked once they have arrived. `TILL` in `furniture.js` holds every position.

## Rules for every module

- ES modules, no TypeScript, no new dependencies without 001. Comments explain why, not what.
- Money is an integer number of cents. Use `core/money.js` to print it.
- `state` is plain JSON and is what gets saved. Only `src/sim/` changes it (001's player and duel code go through `sim` commands).
- Coordinates: metres, +y up, shop at z < 0, concourse at z > 0. `rot` is 0..3 quarter turns; local +z is the front. Use `core/layout.js` for all geometry so everyone agrees.
- Product stacking uses `slotGrid`. Card slots use `CARD_SIZE`.
- `src/sim/`, `src/data/` and `src/core/` (except `player.js`) must run in Node with no DOM.
- Nothing may throw on missing audio, missing storage or refused pointer lock. The game also runs inside a sandboxed frame.
- Do not commit; 001 commits. Edit only files your seat owns.

## State shapes (see `core/state.js` for the full list)

```
furniture  {uid, type, x, z, rot, slots: [{product, qty} | null], cards: [CardRef+price | null], extra?: {}}
carton     {uid, kind: 'stock'|'furniture', product, qty, furn, x, z, rot, where: 'floor'|'held'|'rack', rack: {uid, slot} | null, open?: flaps up, loose?: a handful of packs, only ever held}
CardRef    {key, grade: null | 1..10, uid: null | gradedUid}         price is cents when for sale
card key   "<setId>-<num>-<finish>"   num 01..36   finish 0..5
A slot keeps its product at qty 0: that is the shelf label. Crew only fill labelled slots; clearSlot removes the label.
A furniture carton may carry `contents: {slots, cards}`: boxing up a shelf keeps its stock and prices.
Empty stock cartons vanish when put down. Cartons never use physics; deliveries stack on the pad grid.
state.cards[key] = loose copies owned (cards on display are removed from this count)
state.graded = [{uid, key, grade, day}]                              slabs not on display
```

## Cards: `src/data/cards.js` (002, Node-safe, delivered first)

```
ELEMENTS   6 entries {id, name, color}: flare, frost, void, bloom, pulse, ore
FINISHES   6 entries {id: 0..5, name}: Standard, Holo, Nebula, Solar, Eclipse, Supernova (full art)
RARITIES   {id, name}: common, uncommon, rare, mythic
SPECIES    144 entries {id, set, num, name, element, rarity, phase 1..3, line, power, guard, text, look:{...}}
cardInfo(key)          -> {key, set, num, species, finish, name, rarity, element}
allKeys(setId?)        -> every collectable key (864 total)
rollPack(productId, rng, {pity}) -> {keys: [key x 7], kind: 'normal'|'drift'|'supernova', pity}
                       keys sorted least to most exciting; tier 'prism' has better odds; the returned pity is stored by sim
latentGrade(key, seed, n) -> {grade: 1..10, clues: [{part: 'corners'|'edges'|'surface'|'centring', wear: 0..3}]}   fixed for the nth copy
baseValue(key)         -> cents, fixed per card
gradeMultiplier(grade) -> number
excitement(key)        -> 0..5 for reveal effects and sound
duelStats(key)         -> {element, power, guard, phase, ability: {id, name, text}}
```

Target: average pack value is 0.85 to 0.95 of the pack's market price, with a long tail. About 1 pack in 2,000 is a "Supernova pack" where every card is finish 3 or better. About 1 in 40 is a "Drift pack" where all seven share one finish (1 or 2). Pity: a finish 3 or better is guaranteed within 30 packs. All odds are our own design and are shown to the player in the binder.

Duel numbers (rules in `src/duel/rules.js`): a creature costs its phase in fuel. Phase 1 power 1-3, guard 2-4. Phase 2 power 3-5, guard 4-6. Phase 3 power 5-7, guard 6-8. Stronger stats go with weaker abilities. Ability ids come from `ABILITIES` there: none, swift, shell, pierce, mend, burst, drain, rally. Finish never changes duel strength, so rare finishes are for collecting and money only.

## Card visuals: `src/cards/` (002)

```
drawCard(key, {w = 512, grade = null}) -> HTMLCanvasElement (cached, LRU)
cardBack(w) -> canvas            packArt(productId, w, h) -> canvas      setMark(ctx, setId, x, y, size)
cardAtlas.uv(key, grade)         -> {texture, offset:[u,v], scale:[u,v]}   small shared atlas pages for in-world cards
makeCardMesh(key, {grade})       -> THREE.Mesh with animated foil material; mesh.userData.setTilt(x, y)
class PackOpening {constructor({renderer, bus, settings})
  open({productId, keys, isNew: [bool], values: [cents], kind, packsLeft}) -> Promise<'next'|'done'|'all'>   'all' = rip the rest of the carton
  openMany({productId, packs}) -> Promise<'done'>   fast results grid that stops only for highlights, then a summary
  update(dt); render(); resize(w, h); handle(event); active }
```

Opening is the signature moment: hold and drag to tear, cards fan out, flip one at a time or skip, builds anticipation before a big card, foil responds to pointer movement. `settings.fastRip` shortens everything. **It happens where the player is standing.** No cut to another place, no separate table: the pack comes up in the player's hands with the live shop still visible and running behind it, slightly out of focus and dimmed at most. `PackOpening.overlay = true` tells main.js to draw the world first and then call `render()` on top with a cleared depth buffer, so `render()` must not clear colour, must leave the background empty and must restore any renderer state it changes. Any blur or dimming has to be cheap. Skip and next stay one key press.

## Simulation: `src/sim/index.js` (003, no DOM, no three.js)

```
createSim({state, bus, rng, cards}) -> sim            cards = the data/cards.js module (injected so tests can stub it)
sim.tick(dt)                                          real seconds; 1 real second = 1 game minute while open
sim.runtime = {customers: [], crew: [], counters: {[uid]: Counter}, offers: {[customerId]: Offer}, tables: {[uid]: {...}}}
```

Person (customer or crew), read by the renderer:
```
{id, kind, look: {seed, species, colors, scale}, x, z, heading, anim, speed, bag: [Item], dusty: 0..1,
 bubble: {icon, text} | null, seated: null | {uid, seat}, patience: 0..1}
anim: idle walk browse reach queue pay sit play cheer sad scan carry clean
Item {type: 'product', id, price} | {type: 'card', ref, price}
```

Counter:
```
{customerId, operator: 'player'|crewId|null, phase: 'empty'|'scan'|'pay', items: [Item + {scanned}], total,
 method: 'chips'|'tap', tendered, changeDue, queue: [customerId]}
```

Offer: `{customerId, kind: 'sell'|'trade'|'buy', gives: [CardRef], wants: [CardRef], ask: cents, mood: 0..1, rounds}`

Commands. Each returns `{ok: true, ...data}` or `{ok: false, reason: 'short sentence for a toast'}`:
```
Day        setOpen(bool)  finishDay() -> {report}  startNextDay()
Orders     order(lines: [{product, cartons} | {furn, qty}])  (always lands on the delivery pad)  quote(lines)  buyLicense(productId)  buyModule(cx, cz, kind)  setModuleKind(cx, cz, kind)  leaseLot()
           buyStyle(id)  setStyle(slot, id)  payBills('rent' | 'power' | 'wages' | nothing for all)  takeLoan(cents)  repayLoan(cents)
Prices     setPrice(productId, cents)  setCardPrice(furnUid, slot, cents)  suggest(productId)  marketPrice(productId)  cardValue(ref)
           setPriceRule(category, {markup: percent, round: 'none'|'quarter'|'whole'} | null)   rules reprice automatically each morning
           buyChance(productId, cents) -> 0..1   (shown live while the player drags a price)
Stock      stockSlot(furnUid, slot, cartonUid, n = 1)  unstockSlot(furnUid, slot, cartonUid, n = 1)  clearSlot(furnUid, slot)  takePacks(furnUid, slot): one more pack into the hand, 8 at most
Cartons    pickUp(cartonUid)  putDown(cartonUid, x, z, rot)  toRack(cartonUid, furnUid, slot)  fromRack(furnUid, slot)  recycle(cartonUid)  openBox(cartonUid, open)  sellKit(cartonUid)
Furniture  place(cartonUid, x, z, rot)  move(uid, x, z, rot)  pack(uid) -> carton  sell(uid)
Cards      ripFrom({carton} | {furn, slot}) -> {productId, keys, isNew, values, kind}   showCard(furnUid, slot, ref, price)  takeCard(furnUid, slot)
           sellBulk(keys) (sorting bench: makes a bulk product carton)  loadBot(furnUid, cartonUid)  collectBot(furnUid) -> {keys}
           ripCarton(cartonUid, max) -> {productId, packs: [{keys, isNew, values, kind}]}
           fuse(keys x 5) -> {key}   five spare cards of one finish become one random card of the next finish from the same set
Grading    inspect(key) -> {clues, range: [low, high]}   what the loupe shows for the next copy; the range always contains the true grade
           gradeSend(keys, serviceId)  gradeCollect() -> [{key, grade}]   GRADE_SERVICES
Checkout   manCounter(uid, 'player'|null)  scan(uid, itemIndex)  charge(uid, cents) (tap)  giveChange(uid, cents) (chips)
People     hire(crewId)  fire(crewId)  assign(crewId, task)  setCardRefill({minValue, maxValue, keepOne, markup})  (what crew may put on card tables)  train(crewId)  clean(x, z, dt)
Offers     respond(customerId, {accept: true} | {counter: cents} | {accept: false})
Events     setEvent(id)  tableFee(cents)
Duels      setDeck(keys)   canDuel(customerId | 'tournament') -> {ok, opponent: {name, skill: 0..1, deck: [key x 12], look}}  duelResult(customerId | 'tournament', {won, draw?, left?})  enterTournament()
Ships      forecast() -> [{day, shipId, name, crowd, wants}]   today's and the next two days' visiting ships
Contracts  contracts() -> [{id, title, needs, dueDay, reward}]   acceptContract(id)   fillContract(id)
Prestige   canRelocate() -> {ok, reason, bonus}   relocate()     move to a busier station: keep cards, slabs and crew, gain a lasting bonus
Goals      goals() -> [{id, title, progress, target, reward, done}]  claimGoal(id)
Quotes and info: unitCost cardHistory cardBuyChance moduleQuote lotQuote gradeQuote spare xpNeed topRank unlocksAt billsInfo crewList eventList clockInfo
runtime.player = {x, z} is set by main.js each frame. state.xp counts within the current rank. Crew expose `status` and `idle`.
Cheat-free helpers: nav.path(from, to), nav.blocked(x, z, r), reachable()
```

Design targets, chosen for this game: about 30 ranks with none over 25 minutes, first hire by rank 4, running costs near 35 to 50% of gross profit at every stage, visible patience, and a stated reason for every walkout that also appears in the nightly report. Moondust is an occasional chore that purifiers solve for good. A save can never be locked by debt.

Placing or moving furniture fails with a reason if it would cut the entrance off from the counter or trap someone.

## World: `src/world/index.js` (004)

```
createWorld({renderer, state, sim, bus, cards, settings}) -> world       cards = {drawCard, packArt, cardAtlas, cardBack}
world.scene  world.camera  world.update(dt)  world.resize(w, h)  world.setQuality('low'|'medium'|'high')
world.pick(raycaster, maxDist) -> null | {kind, uid, slot, point, distance}
  kind: slot cardSlot rackSlot carton furniture customer crew checkoutItem openSign dust wall floor
world.highlight(hit | null)
world.ghost({type, x, z, rot, ok} | null)                 furniture placement preview
world.hold(null | {type: 'carton', uid} | {type: 'vac'} | {type: 'pack', product})
world.counterView(furnUid) -> {position, target}          camera pose behind a counter
world.productIcon(id, size) / world.furnitureIcon(id, size) -> canvas    rendered once, cached, used by the tablet
```

While a stock carton is held, slots labelled for that product glow and empty labelled slots show a faint product outline.
Lamps and signs are emissive with glow quads, never real lights, so placing one does not recompile shaders.

Notes from 004: `look.colors` is [outfit, skin, pants, accent]. A card slot's `y` is the card's bottom edge. `cardAtlas.uv` is read once per cardslot event, so atlas pages must stay stable. `setQuality` never changes pixel ratio. The renderer uses NoToneMapping and sRGB output, and `world.resize` runs after `setSize`. `pick` returns a customer only when they are dusty, have an offer or want a duel.

Budget: at most 150 draw calls and 400k triangles in a fully built shop with 25 people. Repeated stock uses `InstancedMesh`. Rebuild only what an event names.

## Interface: `src/ui/index.js` (005)

```
createUI({root, state, sim, bus, cards, world, audio, settings, actions}) -> ui
ui.update(dt)  ui.blocking() -> bool (pointer should be free and movement off)
ui.prompt({title, detail, price, charge: 0..1, keys: [{key, label}]} | null)      crosshair context, called every frame
ui.held({title, detail, keys} | null)     ui.toast(text, tone)      ui.crosshair(bool)
ui.openTablet(tab)  ui.openBinder({pick: true, filter}) -> Promise<CardRef|null>  ui.openPrice({product} | {furn, slot})
ui.openCounter(uid)  ui.openOffer(customerId)  ui.openBench(uid)  ui.openBot(uid)  ui.openReport(report)  ui.openMenu()  ui.close()
createUI.title({root, slots, settings}) -> Promise<{slot, action: 'new'|'load', shopName, state?}>   static: runs before a game exists; `state` only for an imported save
ui.paused() -> bool (menu, tutorial card or day report open: the shop clock stops)
actions = {save(slot), quit(), startDuel(customerId | 'tournament'), practiceDuel(), editDeck(), placeFurniture(cartonUid), applySettings()}   supplied by 001
```

Tablet tabs: Orders, Furniture, Prices, Licences, Shop (modules and styles), Crew, Events (tables, tournaments, ship forecast), Contracts, Grading, Market, Goals, Bills.

## Things instead of menus (001 owns the input, 004 the objects, 005 what is written on them)

The player works with objects, not floating windows. All designs are our own. Only the title, the pause menu with settings, and short prompts stay as overlays.

| Job | Object | How |
|---|---|---|
| Prices | Tag on the shelf or beside the card | Mouse wheel while looking at it; the tag changes live |
| Checkout | Till on the counter: items, scanner, chip drawer, card reader with keys and a small screen | Click the real parts. No side panel |
| Orders, furniture, licences, shop, market, bills, price rules | Station console on the inner front wall | Lean in; the screen is the interface |
| Goals, contracts, events, ship forecast, crew | Notice board on the inner front wall | Lean in; pinned papers and photo cards |
| Grading | Drop box outside the entrance | Lean in; loupe and form |
| Card album | Ring binder held in both hands (R) | Pages turn with A and D, ten at a time with Q and E; click a pocket |
| Everything on the move | Phone (Tab) | A home screen of apps: the console and notice board pages, the album, friends, settings and saving. The pointer is free to tap and the player keeps walking. It is always 21 rem wide and scaled to the screen, so pages keep their narrow layout. The wall stations stay as the big-screen version |
| Offers | The customer lays cards or money on the nearest surface or holds them out | Small prompt with accept, counter by wheel, refuse |
| Day report | Printed receipt held in the hand | Scroll it |

```
004  world.pick kinds: 'fixture' {id}   'counterPart' {uid, part}   part: 'key:0'..'key:9' 'key:back' 'key:ok' 'chip:VALUE' 'tray' 'tray:VALUE' 'hand'
     world.fixtureView(id) -> {position, target}   camera pose; places come from FIXTURES in core/layout.js, which must be solid wall
     world.setRegister(view)   every frame at the counter; view = register.view() from core/register.js; shows screen text, chips laid out, hint glow
     world.prop('binder'|'phone'|'receipt' | null)   raises or lowers the held object
     world.screenQuad(name) -> [4 x {x, y}] | null   screen-space corners, clockwise from top left, in CSS pixels
                                 name: 'console' 'board' 'gradebox' 'phone' 'binder' 'receipt'
005  ui.openStation(id)   shows that station's content fitted onto world.screenQuad(id) with a CSS matrix3d transform, so it sits on the object
     The same fitting is used for the phone, binder and receipt. Text must stay sharp and readable at 1280x720.
     When a quad is null, fall back to a centred panel so nothing is ever unreachable.
     ui.openCounter(uid) becomes a one-line hint, not a panel.
```

## Audio: `src/audio/index.js` (005)

`createAudio({bus, settings}) -> {unlock(), play(name, opts), setVolumes(), music(mood), update(dt)}`. All sound is synthesised. It listens to the bus; other modules may call `play`.

## Playing together: `src/net/` and `src/sim/friends.js`

Up to four people share one shop. The host's browser runs the only real simulation and keeps the only save. A friend's browser runs the same game over a copy.

- `rules.js`: `COMMANDS` lists every command a friend may send, the switch it needs (`rip`, `money`, `prices`, `layout`, `host`) and how it travels: `now` plays on the copy at once and again at the host, `tell` runs at the host and only reports refusals, `ask` returns a promise with the answer. A new `sim` command must be added here, or friends cannot use it. Both ends check the switches; only the host's check counts.
- `sim/friends.js`: `sim.as(id, fn)` runs `fn` as a friend by swapping the personal fields in `BINDER`. `S.actor` is the current player (null: host), `S.me()` the operator name, `S.elsewhere(carton)` true when another player holds it, `S.returnRef(ref)` sends a card on show home to its `owner`. Never compare an operator with `'player'` directly; use `sim.me()` or `sim.isPlayer()`.
- `host.js`: checks and runs commands, and ten times a second sends each friend what changed. New private state must be added to `PRIVATE`. Fields of a person that the screen needs belong in `PERSON`.
- `guest.js`: replaces the listed commands on the friend's `sim`, applies updates, and turns differences into the usual `furniture`, `carton`, `slot`, `cardslot`, `module`, `style` and `price` events.
- `link.js`: finds the other browser. A direct WebRTC line through PeerJS and its free public introduction service gets a six second head start, then `relay.js` is tried too and the first line wins. PeerJS's own TURN relays no longer exist, so without the second way two strict home networks never meet. `?signal=PORT` and `?relay=PORT` on localhost use local services, which `test/e2e/coop.cjs` does.
- `relay.js`, `mqtt.js`: the same kind of line through public MQTT brokers. Packets are sealed with a key made from the invite code (PBKDF2, AES-GCM), split at 30 KB because the brokers drop bigger ones, and numbered. The broker sees sizes, times and addresses, never content or code.
- The invite code is kept in the host's browser (`room:NETID`), so a link works again whenever that shop is open. Stop or Remove ends it.
- In the interface, use `env.ask(() => sim.command(), (result) => ...)` for `ask` commands, so the same code works alone and in a friend's shop. `sim.remote` is true for a friend.
- With friends in the shop time never stops, including for menus and hidden tabs.

## Bus events

```
day:open day:closing day:end{report} day:start        money{delta, reason, x?, z?}   xp{amount}   level{level, unlocks}
order:placed order:arrived{cartons}   license{product}   module{cx, cz, kind}   style   price{product|furn,slot}
furniture:add{uid} furniture:move{uid} furniture:remove{uid}   carton:add{uid} carton:change{uid} carton:remove{uid}
slot{uid, slot, delta}   cardslot{uid, slot}
customer:enter{id} customer:leave{id, mood} customer:say{id, icon, text} customer:pick{id, item}
counter:arrive{uid} counter:scan{uid, index} counter:pay{uid} counter:done{uid, total, tip} counter:wrong{uid}
rip:start{product} rip:tear rip:flip{key, excitement} rip:done{keys, total}   card:new{key}
contract:new contract:done{id} contract:late{id}   ship:dock{shipId}   grade:sent grade:back   offer:new{customerId} offer:done{customerId, accepted}
crew:hire{id} crew:level{id}   dust:add{id} dust:remove{id}   event:start{id} event:end{id}
duel:start duel:play{key} duel:hit{amount} duel:end{won}   goal{id}   save   toast{text, tone}
friend:join{id, name} friend:leave{id, name, text} friend:refused{command, reason}
```

## Feature checklist

Ordering and delivery, cartons, shelves, storage racks, stock room, licences, levels, player pricing, moving market, customers with budgets and tastes, manual checkout with chips and tap, queue patience, pack opening, seven-card packs, prism packs, Supernova packs, 864-card binder with sorting, loose card sales, card displays, grading with wear inspection, slabs, duplicate fusing, whole-carton ripping, bad-luck protection, customer offers and haggling, sorting bench bulk, pack machine, play tables, scheduled events, playable card duels, tournaments, moondust and cleaning, purifiers, crew with tasks, wages and training, bills, loan, dockable modules, decor and appeal, wall and floor styles, visiting ships, contracts, relocation, price rules, goals, tutorial, day reports, three save slots, save export, comfort settings.
