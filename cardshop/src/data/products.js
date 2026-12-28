// Everything the shop can stock. IDs, categories and sizes are frozen; money and level numbers are tunable.
//   size  [w, h, d] metres of one unit as it sits on a shelf (front faces +z)
//   cost  wholesale cents per unit; market = starting market price in cents
//   carton units per delivery carton
//   license {level, cost} needed before the product can be ordered (null = owned from the start)
import {SETS} from './sets.js';

const P = [];
const add = (id, name, cat, size, carton, cost, market, license, extra = {}) =>
  P.push({id, name, cat, size, carton, cost, market, license, xp: Math.max(1, Math.round(Math.sqrt(market / 100) * 2)), stack: false, ...extra});

// First booster licence [level, cost] and the level of the box; prism boosters and prism boxes follow 2 and 4 levels later.
const boost = {dawn: [null, 3], rings: [[9, 60000], 12], abyss: [[17, 170000], 20], fall: [[24, 380000], 26]};
const packPrice = {dawn: 343, rings: 713, abyss: 1518, fall: 3168};
for (const s of SETS) {
  const [lic, boxLevel] = boost[s.id], m = packPrice[s.id], short = s.name;
  const line = (id, label, cat, size, carton, market, margin, license, extra) => add(id, `${short} ${label}`, cat, size, carton, Math.round(market / margin), market, license, {set: s.id, ...extra});
  const prism = Math.round(m * 2.66), box = [0.24, 0.17, 0.15], pack = [0.11, 0.17, 0.035];
  line(`pack_${s.id}`, 'Booster', 'pack', pack, 32, m, 1.45, lic && {level: lic[0], cost: lic[1]}, {tier: 'std'});
  line(`bbox_${s.id}`, 'Booster Box', 'boosterbox', box, 6, Math.round(m * 10.34), 1.35, {level: boxLevel, cost: m * 52}, {tier: 'std', packs: 12, stack: true});
  line(`prism_${s.id}`, 'Prism Booster', 'pack', pack, 32, prism, 1.42, {level: boxLevel + 2, cost: m * 78}, {tier: 'prism'});
  line(`pbox_${s.id}`, 'Prism Box', 'boosterbox', box, 6, Math.round(prism * 10.4), 1.33, {level: boxLevel + 4, cost: m * 135}, {tier: 'prism', packs: 12, stack: true});
}

add('sleeves_plain', 'Orbit Sleeves',         'sleeves', [0.1, 0.14, 0.05],  24,  170,  260, {level: 2, cost: 4000});
add('sleeves_star',  'Starmap Sleeves',       'sleeves', [0.1, 0.14, 0.05],  24,  310,  480, {level: 7, cost: 16000});
add('sleeves_holo',  'Hologrid Sleeves',      'sleeves', [0.1, 0.14, 0.05],  24,  570,  860, {level: 16, cost: 54000});
add('deck_dawn',     'Starter Deck: Flare',   'deck',    [0.12, 0.18, 0.07], 12,  830, 1240, {level: 4, cost: 14000});
add('deck_rings',    'Starter Deck: Frost',   'deck',    [0.12, 0.18, 0.07], 12, 1150, 1700, {level: 11, cost: 36000});
add('deck_abyss',    'Starter Deck: Void',    'deck',    [0.12, 0.18, 0.07], 12, 1750, 2550, {level: 20, cost: 96000});
add('case_shell',    'Shell Deck Case',       'deckbox', [0.12, 0.13, 0.09], 12,  350,  540, {level: 3, cost: 9000}, {stack: true});
add('case_hull',     'Hull-Plate Deck Case',  'deckbox', [0.12, 0.13, 0.09], 12,  900, 1330, {level: 13, cost: 43000}, {stack: true});
add('dice_moon',     'Moonrock Dice',         'dice',    [0.11, 0.09, 0.09], 16,  390,  600, {level: 5, cost: 12000}, {stack: true});
add('dice_plasma',   'Plasma Dice',           'dice',    [0.11, 0.09, 0.09], 16, 1060, 1560, {level: 17, cost: 59000}, {stack: true});
add('mat_harbor',    'Harbor Playmat',        'playmat', [0.09, 0.32, 0.09], 8,  1010, 1520, {level: 6, cost: 14000});
add('mat_nebula',    'Drift Cloud Playmat',   'playmat', [0.09, 0.32, 0.09], 8,  1930, 2820, {level: 15, cost: 57000});
add('binder_crew',   'Crew Binder',           'binder',  [0.22, 0.28, 0.06], 8,  1200, 1780, {level: 8, cost: 23000});
add('binder_captain','Captain Binder',        'binder',  [0.22, 0.28, 0.06], 8,  2940, 4250, {level: 22, cost: 126000});
add('comic_drift',   'Drift Log, Vol. 1',     'comic',   [0.15, 0.22, 0.025], 16, 480,  740, {level: 6, cost: 12000});
add('comic_tide',    'Tidebreaker, Vol. 1',   'comic',   [0.15, 0.22, 0.025], 16, 700, 1060, {level: 14, cost: 41000});
add('game_dock',     'Dock & Dash',           'game',    [0.27, 0.27, 0.08], 6,  1750, 2600, {level: 10, cost: 39000});
add('game_salvage',  'Salvage Rights',        'game',    [0.27, 0.27, 0.08], 6,  3040, 4400, {level: 19, cost: 105000});
add('game_council',  'Orbital Council',       'game',    [0.27, 0.27, 0.08], 6,  5150, 7300, {level: 27, cost: 252000});
add('plush_a',       'Specimen Plush: Small','plush',   [0.2, 0.2, 0.18],   8,  1330, 2000, {level: 9, cost: 25000});
add('plush_b',       'Specimen Plush: Large',  'plush',   [0.3, 0.32, 0.26],  4,  3130, 4600, {level: 21, cost: 114000});
add('fig_a',         'Figure: Drift Series',  'figure',  [0.15, 0.22, 0.12], 8,  2390, 3500, {level: 12, cost: 49000});
add('fig_b',         'Figure: Nova Series',   'figure',  [0.15, 0.22, 0.12], 8,  7180, 10200, {level: 25, cost: 228000});
// Made at the sorting bench from spare cards, never ordered.
add('bulk_s',        'Mystery Bulk Tin',      'bulk',    [0.2, 0.13, 0.14],  8,     0, 1400, null, {stack: true, crafted: true, needs: 50});
add('bulk_l',        'Mystery Bulk Crate',    'bulk',    [0.27, 0.2, 0.2],   4,     0, 6200, null, {stack: true, crafted: true, needs: 150});

export const PRODUCTS = P;
export const PRODUCT = Object.fromEntries(P.map((p) => [p.id, p]));
export const CATEGORY_NAMES = {
  pack: 'Booster packs', boosterbox: 'Booster boxes', sleeves: 'Sleeves', deck: 'Starter decks', deckbox: 'Deck cases',
  dice: 'Dice', playmat: 'Playmats', binder: 'Binders', comic: 'Comics', game: 'Board games', plush: 'Plush',
  figure: 'Figures', bulk: 'Bulk',
};
