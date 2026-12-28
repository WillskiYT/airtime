# 004 World research (Gizmo)

Mechanics and opinion only, in our own words. Fan guides disagree with each other. "Snippet" = seen in search results, page not opened.

## 1. Feature list

- **Sales shelves:** fixed compartments, one product type each. Tiers trade variety against depth.
- **Single-card tables:** sell individual cards, priced and refilled by hand.
- **Display-only cases:** decorative, no sales.
- **Storage racks:** hold labelled cartons; one product per compartment.
- **Personal shelves:** customers and staff ignore them.
- **Play tables:** two seats, hourly fee, tournaments.
- **Machines:** odour sprayers near crowds (snippet), sorting bench, pack openers.
- **Moving:** aim at a piece, press a key, ghost preview, place. A shelf can be boxed with stock inside and set down still full ([GameRant](https://gamerant.com/how-to-manage-inventory-tcg-card-shop-simulator/)).
- **Delivery:** cartons appear outside; carry in, hold to fill shelves (snippet). Staff can restock from racks.
- **Expansion:** main shop grows in steps, each raising rent. A separate second lot is often used as a warehouse ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4852155152091803561)).
- **Decor:** wall, floor and ceiling finishes, posters, plants, statues, some outdoors.

Unconfirmed: one-carton carry limit, bin behaviour, whether customers can enter storage, whether decor affects sales.

## 2. Numbers

| Item | Value | Source |
|---|---|---|
| Starter shelf | 3 types × 48 packs, $150 | [grindnstrat](https://grindnstrat.com/tcg-card-shop-simulator-1-0-shelves-capacity-guide/) |
| Double-sided shelf | 16 × 32 = 512; $1,000 (another guide says $750) | same; [cardshopdb](https://tcgcardshopdb.wiki/guides/tcg-card-shop-simulator-layout-ideas/) |
| Biggest corner shelf | 1,776 packs | grindnstrat |
| Storage racks | 4 or 8 compartments, $500 / $1,000 | grindnstrat |
| Rack compartment | 2 large or 4 small cartons | [GameRant](https://gamerant.com/how-to-manage-inventory-tcg-card-shop-simulator/) |
| Card tables | 8 or 12 cards | grindnstrat |
| Play table | $200, $7/hour | cardshopdb |
| Aisles | 2 tiles clear | cardshopdb |
| All expansions (v0.52) | $228,250 main, $189,550 second lot; rent $1,770 + $900/day | [gameplay.tips](https://gameplay.tips/guides/tcg-card-shop-simulator-store-layout-guide-and-cost-info.html) |
| Customer cap | 28; 22 without play tables (player claim) | [Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904176634965235) |
| 1.0 content | 43 furniture types, 273 decor options | [GosuGamers](https://www.gosugamers.net/entertainment/news/79177-review-tcg-card-shop-simulator-is-easy-to-get-into-and-dangerously-hard-to-put-down) |

Second lot unlock (level 15, $5,000): unconfirmed, snippet.

## 3. What players love

- Visible growth that feels earned ([Lowyat](https://www.lowyat.net/2026/407354/tcg-card-shop-simulator-review/)).
- Decorating, posters especially ([PC Gamer](https://www.pcgamer.com/games/sim/tcg-card-shop-simulator-finally-adds-the-ability-to-decorate-our-stores-and-suddenly-all-my-profits-are-being-spent-on-adorable-pigni-posters)).
- A relaxing, compulsive loop; the stock scanner ([Vaporlens](https://vaporlens.app/app/3070070/tcg_card_shop_simulator), an automated review summary).
- Staff who later take over chores.

## 4. What players dislike

- **Placement:** wall and corner snapping turns the ghost red, no snap toggle, no cancel back to the original spot, accidental pickups, dead space behind racks ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904176636122502)).
- **Preview lies:** aligned ghosts clip or gap once placed ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904427681508027)).
- **Restocking:** hard to see what is missing, constant phone menus ([Steam](https://steamcommunity.com/app/3070070/discussions/0/595158486787202167/)). Card tables take one player five minutes each morning, with no staff help ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904427680823658)).
- **Staff:** fill unlabelled shelves unless told not to; rack labels could not be cleared in 2024 ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904176636115152/)).
- **Space:** cramped, boxy, few ways to divide rooms ([Steam](https://steamcommunity.com/app/3070070/discussions/0/4849904427680727296)).
- **Performance:** the top complaint in Vaporlens' summary. About 40 FPS with crowds on an RTX 4090; lag builds after about 300 opened boxes until reload ([Steam](https://steamcommunity.com/app/3070070/discussions/0/806845127026837101/)). Cartons are physics objects, later capped ([guide](https://tcgcardshopsimulatorguide.wiki/guides/troubleshooting/)). One player blamed glass cabinets ([Steam](https://steamcommunity.com/app/3070070/discussions/0/759554462772786722/)). Causes are player theories.

## 5. Recommendations

1. **Honest placement.** Ghost, collider and final mesh share one footprint. Soft snap with a hold-to-disable key. Invalid ghosts slide to the nearest legal spot and name the blocker.
2. **Safe moving.** Hold to lift, cancel returns the piece exactly, stock travels with it.
3. **Restock by sight.** Empty slots keep a faint product outline; low slots glow while carrying a matching carton. Crew refill card tables from a chosen binder page.
4. **No carton clutter.** Cartons stack on a fixed cargo pad grid, without physics. Empties fold away automatically. A cart moves several.
5. **Rooms with character.** Expansions are distinct station modules, including a crew-only cargo bay. Racks go flush to walls.

## 6. three.js r170 techniques

"Source" = checked in our installed 0.170.0 code. Budgets are our targets, not published figures: under 150 draw calls, no per-frame allocation, full shop as the test scene.

- **Shelf stock:** one [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) per product shape; lower `count` to hide spares. Culling uses one sphere for the whole mesh, so recompute it after edits. `addUpdateRange` limits uploads (source).
- **Atlas:** canvas-drawn product faces with a per-instance `vec4` UV rectangle ([forum](https://discourse.threejs.org/t/how-to-apply-offsets-for-texture-atlas-in-instancedmesh/33191)). Patch `<uv_vertex>` through `onBeforeCompile`; Toon and Lambert both include it (source). sRGB colour space, padded cells against [mipmap bleed](https://discourse.threejs.org/t/texture-atlas-custom-uv-mapping-causing-artifacts-bleed-at-edges/16961) (snippet).
- **Static merge:** [mergeGeometries](https://threejs.org/docs/pages/module-BufferGeometryUtils.html) with vertex colours. The [r170 manual](https://raw.githubusercontent.com/mrdoob/three.js/r170/manual/en/optimize-lots-of-objects.html) example went from under 20 to 60 FPS on its author's machine. Trap: `RoundedBoxGeometry` is non-indexed and `BoxGeometry` indexed; mixing them returns null (source).
- **Baked look:** occlusion written into vertex colours at build time. Vertex colour multiplies instance colour (source), so tinting still works.
- **Lights:** one hemisphere, one directional, no shadow maps. Changing light count [recompiles shaders](https://discourse.threejs.org/t/performance-when-handling-large-number-of-lights-in-a-city-game/11802), so lamps and signs use emissive colour plus glow quads.
- **Shadows:** instanced blob planes, `depthWrite: false` ([r170 manual](https://raw.githubusercontent.com/mrdoob/three.js/r170/manual/en/shadows.html)).
- **Shading:** [MeshToonMaterial](https://threejs.org/docs/pages/MeshToonMaterial.html) with a small nearest-filtered gradient map.
- **Characters:** rigid parts with limbs [pivoting at hip and shoulder](https://dustinpfister.github.io/2022/04/25/threejs-examples-weird-walk-two), phase driven by distance walked to stop foot sliding. One InstancedMesh per body part across the crowd. No published example found; measure early.
- **Glass:** one transparent merged mesh, no transmission.
