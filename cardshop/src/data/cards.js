// Every Far Survey creature: 48 evolution lines of three phases, 144 creatures, six finishes each. Node-safe: no DOM, no three.js.
// Species order and ids are frozen, because saves store card keys. Odds, values and duel stats are tunable.
import {createRng, hash} from '../core/rng.js';
import {SETS, SET} from './sets.js';
import {PRODUCT} from './products.js';
import {ABILITIES} from '../duel/rules.js';

export const ELEMENTS = [
  {id: 'flare', name: 'Flare', color: '#c9562c'},
  {id: 'frost', name: 'Frost', color: '#6d9dba'},
  {id: 'void',  name: 'Void',  color: '#7d6cab'},
  {id: 'bloom', name: 'Bloom', color: '#748f4e'},
  {id: 'pulse', name: 'Pulse', color: '#c89a36'},
  {id: 'ore',   name: 'Ore',   color: '#80858d'},
];
export const FINISHES = [
  {id: 0, name: 'Standard'}, {id: 1, name: 'Holo'}, {id: 2, name: 'Nebula'},
  {id: 3, name: 'Solar'}, {id: 4, name: 'Eclipse'}, {id: 5, name: 'Supernova'},
];
export const RARITIES = [
  {id: 'common', name: 'Common'}, {id: 'uncommon', name: 'Uncommon'}, {id: 'rare', name: 'Rare'}, {id: 'mythic', name: 'Mythic'},
];
const RANK = {common: 0, uncommon: 1, rare: 2, mythic: 3};
const ABILITY_NAMES = {none: 'Steady', swift: 'Swift', shell: 'Shell', pierce: 'Pierce', mend: 'Mend', burst: 'Burst', drain: 'Drain', rally: 'Rally'};

// How rarity runs along a line.
const CURVE = {
  m: ['uncommon', 'rare', 'mythic'],
  s: ['common', 'uncommon', 'rare'],
  h: ['common', 'common', 'uncommon'],
};

// [line id, element, curve, abilities by phase, lean (+1 hits harder, -1 lasts longer), [name, field note] x 3]
const LINES = {
  dawn: [
    ['slagboar', 'flare', 's', 'none burst burst', 1, [
      ['Clinker Shoat', 'Found asleep in a cooling furnace. It did not wake when lit.'],
      ['Slag Boar', 'Roots along the hull at night. The plates are warm by morning.'],
      ['Old Foundry', 'It has worn a trench around the smelter. We have moved the fence.']]],
    ['fluemoth', 'flare', 's', 'swift none swift', 0, [
      ['Flue Grub', 'Lives in exhaust ducts. Eats soot, then the filters.'],
      ['Flue Chrysalis', 'Do not strike the casing. Something inside strikes back.'],
      ['Ember Imago', 'Flies once, toward the nearest engine burn.']]],
    ['hoarlouse', 'frost', 'h', 'shell shell shell', -1, [
      ['Hoar Louse', 'Settles on coolant lines. Forty to the metre.'],
      ['Rime Isopod', 'Shed its plates in the airlock. They have not melted.'],
      ['Glacier Isopod', 'Mistaken for wreckage until it turned over.']]],
    ['spirewhelk', 'frost', 's', 'none shell mend', -1, [
      ['Sill Whelk', 'Seen on the viewport ledge. Moves only when unobserved.'],
      ['Spire Whelk', 'The shell is old ice. The animal is older.'],
      ['Cornice Whelk', 'Three winters crossing the east wall. No one has cleared its path.']]],
    ['seamleech', 'void', 's', 'none drain drain', 0, [
      ['Seam Leech', 'Finds the smallest leak and keeps it open.'],
      ['Seam Lamprey', 'Drinks pressure. Section nine has been thin for days.'],
      ['Breach Lamprey', 'The hole in the hull was round, and the edges were chewed.']]],
    ['umbershrike', 'void', 'm', 'none swift pierce', 0, [
      ['Umber Fledgling', 'Silent in the nest. Silent out of it.'],
      ['Umber Shrike', 'Hangs what it catches from the antenna mast.'],
      ['Totality', 'All stations report the same shadow at the same minute.']]],
    ['cisternpitcher', 'bloom', 's', 'mend none mend', -1, [
      ['Drip Pitcher', 'Grew under a leaking valve. The valve has since been fixed.'],
      ['Cistern Pitcher', 'The water inside is clean. The bottom is not.'],
      ['Drowning Pitcher', 'Holds four hundred litres. We found two helmets.']]],
    ['vaultsloth', 'bloom', 'h', 'none shell mend', -1, [
      ['Lichen Cub', 'Weighs little. Grips like a clamp.'],
      ['Lichen Sloth', 'Has not moved since the last survey. The lichen has.'],
      ['Vault Sloth', 'We took it for a planted wall. It was breathing.']]],
    ['arcadder', 'pulse', 'm', 'swift none rally', 1, [
      ['Conduit Adder', 'Rests in live cable runs. Test before touching.'],
      ['Arcline Viper', 'Struck the breaker, not the electrician. This time.'],
      ['Dead Current', 'The lights went out one deck at a time, in our direction.']]],
    ['relaywasp', 'pulse', 's', 'none rally burst', 1, [
      ['Relay Midge', 'One is a nuisance. They do not come as one.'],
      ['Relay Wasp', 'The nest answers our radio. We have stopped transmitting.'],
      ['Carrier Hornet', 'Every receiver on the dock carries its wingbeat.']]],
    ['hullcrab', 'ore', 'm', 'shell none shell', -1, [
      ['Rivet Crab', 'Takes one bolt at a time. Count them nightly.'],
      ['Hullplate Crab', 'Wears a cargo door. The ship is still listed as missing.'],
      ['Drydock Crab', 'Bay four is closed until it chooses to leave.']]],
    ['ironram', 'ore', 's', 'none shell pierce', 0, [
      ['Filing Lamb', 'Its fleece draws every loose screw in the room.'],
      ['Wirewool Ewe', 'Cuts gloves, then hands. Approach from uphill.'],
      ['Bulkhead Ram', 'The blast door held. The wall around it did not.']]],
  ],
  rings: [
    ['cinderrunner', 'flare', 's', 'none swift swift', 1, [
      ['Skid Chick', 'Runs before its eyes open.'],
      ['Cinder Runner', 'Tracks are glass. They were sand an hour ago.'],
      ['Perigee Strider', 'Laps the inner ring in a day. It has never been seen to rest.']]],
    ['chartrilobite', 'flare', 'h', 'shell none burst', 0, [
      ['Char Trilobite', 'Common in fresh craters. Handle with tongs.'],
      ['Entry Trilobite', 'Falls on purpose, again and again.'],
      ['Bolide Trilobite', 'Logged as a meteor. The crater was empty when we arrived.']]],
    ['comahound', 'frost', 'm', 'swift swift pierce', 1, [
      ['Coma Whelp', 'Followed the sledge for six days without a sound.'],
      ['Coma Hound', 'Hunts in pairs. You will see one of them.'],
      ['Perihelion', 'Returns every seventy years. The outpost is always empty after.']]],
    ['shepherdray', 'frost', 's', 'none pierce mend', 0, [
      ['Skim Ray', 'Glides a hand above the ice and never touches it.'],
      ['Shepherd Ray', 'Keeps the debris in line. Do not stray from the lane.'],
      ['Ringshadow Ray', 'The dark gap in the outer ring has moved again.']]],
    ['gapmarten', 'void', 'm', 'none swift drain', 1, [
      ['Gap Kit', 'Two were counted. The cage was built for one.'],
      ['Gap Marten', 'Enters by the space between door and frame.'],
      ['Absence', 'Nothing on camera. The bed was still warm.']]],
    ['spanspider', 'void', 's', 'shell none rally', -1, [
      ['Tether Spiderling', 'Rides on loose line. Check your harness.'],
      ['Span Spider', 'A single thread held the barge for nine hours.'],
      ['Occulting Spider', 'The stars behind the web went out in rows.']]],
    ['driftbramble', 'bloom', 'h', 'swift none pierce', 1, [
      ['Drift Burr', 'Catches on suits. Remove before the thorns set.'],
      ['Bramble Drift', 'No roots, no wind, and still it comes closer.'],
      ['Razor Thicket', 'It has rolled over three camps and kept something from each.']]],
    ['reapersamara', 'bloom', 's', 'mend swift burst', 0, [
      ['Key Seed', 'Falls slowly and always lands upright.'],
      ['Spindle Samara', 'The hum is the wings. The other sound is not.'],
      ['Reaping Samara', 'It passed at waist height. The whole field is level now.']]],
    ['beaconskua', 'pulse', 's', 'none rally rally', 0, [
      ['Blind Tern', 'Hatches without eyes. Never misses the perch.'],
      ['Beacon Skua', 'Repeats our call signs, including the retired ones.'],
      ['Deadreckon Albatross', 'Pilots follow it home. The charts say not to.']]],
    ['trackcentipede', 'pulse', 'm', 'none rally pierce', 0, [
      ['Sleeper Centipede', 'Lives under the rail ties. The rails hum when it feeds.'],
      ['Haul Centipede', 'Counted eighty legs in the headlamp, then no lamp.'],
      ['Trunkline', 'What we took for the last train had no windows.']]],
    ['gravetoad', 'ore', 's', 'none burst burst', 0, [
      ['Grit Toad', 'Looks like a stone. Most of them are stones.'],
      ['Regolith Toad', 'Buries itself to the eyes and waits out the season.'],
      ['Impact Toad', 'It jumped at dusk. We felt it land in the next valley.']]],
    ['ringtortoise', 'ore', 's', 'shell swift shell', -1, [
      ['Pebble Tortoise', 'Age unknown. The rings in the shell exceed the chart.'],
      ['Keel Tortoise', 'Tows its own dust trail. Radar takes it for a barge.'],
      ['Moonlet Tortoise', 'Surveyed, named and claimed before it opened an eye.']]],
  ],
  abyss: [
    ['wickangler', 'flare', 's', 'none burst drain', 1, [
      ['Wick Fry', 'A small light below the dock. It keeps its distance.'],
      ['Candle Angler', 'The light is warm. So is the water around the teeth.'],
      ['Last Light', 'The divers reported a lamp in the wreck. We carry no lamps there.']]],
    ['smokerworm', 'flare', 's', 'shell none mend', -1, [
      ['Vent Worm', 'Retreats when touched. Remembers who touched it.'],
      ['Plume Worm', 'Feeds on black smoke and turns toward footsteps.'],
      ['Black Smoker', 'The chimney has grown nine metres. It leans toward the station.']]],
    ['shelfwhale', 'frost', 'm', 'shell mend shell', -1, [
      ['Floe Calf', 'Knocks under the ice. Do not knock back.'],
      ['Pressure Whale', 'Breathes once a year. The ice breaks for it.'],
      ['The Shelf', 'Three stations were built on it. It surfaced in spring.']]],
    ['brinejelly', 'frost', 'h', 'none mend mend', -1, [
      ['Frazil Jelly', 'Forms overnight in still water. It was not there at dusk.'],
      ['Brine Jelly', 'Everything under it is frozen and perfectly kept.'],
      ['Halocline', 'Two seas met here. This is what lives on the line between.']]],
    ['sumpgulper', 'void', 'm', 'none pierce drain', 1, [
      ['Sump Elver', 'Came up with the bilge water. Larger than the pipe.'],
      ['Sump Gulper', 'Took the sampling cage, the cable and part of the winch.'],
      ['Terminus Eel', 'The sounding line went slack at nine thousand. So did the floor.']]],
    ['fathomarm', 'void', 's', 'none drain rally', 0, [
      ['Silt Paralarva', 'Clear as glass. Look for the eyes.'],
      ['Silt Octopus', 'Opened the sample locker from the inside.'],
      ['Fathomarm', 'We counted the arms twice and wrote down neither number.']]],
    ['wrackdragon', 'bloom', 's', 'none mend rally', -1, [
      ['Wrack Fry', 'Holds to the anchor chain and copies the weed.'],
      ['Wrack Pipefish', 'The kelp bed follows the boat.'],
      ['Drowned Copse', 'An entire forest turned its head.']]],
    ['gravecap', 'bloom', 's', 'drain none burst', 0, [
      ['Pale Button', 'Grows on lost things. We found the boat by the glow.'],
      ['Weeping Cap', 'The drops burn. The crew say it sobs after dark.'],
      ['Burial Garden', 'Planted by no one. Every cap marks something underneath.']]],
    ['echosalamander', 'pulse', 's', 'none swift burst', 1, [
      ['Echo Eft', 'Answers the sonar half a second early.'],
      ['Sounding Salamander', 'Its call returns from depths we have not measured.'],
      ['Deep Echo', 'The hull rang for an hour. Nothing had struck it.']]],
    ['longreply', 'pulse', 'm', 'mend rally rally', 0, [
      ['Signal Polyp', 'Blinks in sequence. We have written the sequence down.'],
      ['Carrier Colony', 'A hundred bodies, one message, always the same.'],
      ['The Long Reply', 'It is our first transmission, returned with a correction.']]],
    ['wreckplacoderm', 'ore', 's', 'none pierce pierce', 1, [
      ['Plate Fry', 'Small fish. The bite marks are not small.'],
      ['Rivetjaw', 'Shears cable without slowing down.'],
      ['Wreckmaster', 'Lives in the hold of the ship it sank.']]],
    ['tombclam', 'ore', 'h', 'shell shell none', -1, [
      ['Sinter Clam', 'Shut when found. Shut when cut.'],
      ['Ballast Clam', 'Took four crew to lift. It settled again by morning.'],
      ['Tomb Clam', 'It opens once in a century. The last date is this week.']]],
  ],
  fall: [
    ['furnacenautilus', 'flare', 'm', 'none mend burst', 1, [
      ['Ash Nautilus', 'The first chamber is still warm.'],
      ['Furnace Nautilus', 'Each chamber holds a star it has outlived.'],
      ['Red Giant', 'It has begun to swell. The inner moons were moved in time.']]],
    ['flintmantis', 'flare', 's', 'swift pierce pierce', 1, [
      ['Tinder Nymph', 'Strikes its forelimbs together. Clear dry goods.'],
      ['Flint Mantis', 'Stands in the ash and waits for smoke to settle.'],
      ['Cremator Mantis', 'The temple was burned from the inside, very neatly.']]],
    ['morainetusker', 'frost', 's', 'none shell pierce', -1, [
      ['Moraine Calf', 'Thawed from the ice shelf. It asked for its herd.'],
      ['Moraine Tusker', 'Clears snow with its tusks. Looks for something below.'],
      ['Last Glacial', 'The cold front has a heartbeat.']]],
    ['polarstag', 'frost', 's', 'swift none rally', 0, [
      ['Rime Fawn', 'No tracks lead to it. No tracks lead away.'],
      ['Polar Stag', 'Antlers ring in the wind. The wolves will not go near.'],
      ['Crown of Winter', 'The aurora bends to it and does not bend back.']]],
    ['meridianox', 'void', 'm', 'none shell rally', 0, [
      ['Dusk Calf', 'The marks on its hide match no sky we know.'],
      ['Firmament Ox', 'Lies down at nightfall, and the night comes from it.'],
      ['Dark Meridian', 'Navigators steer by it. It has never held still.']]],
    ['shroudvulture', 'void', 's', 'none drain swift', 1, [
      ['Shroud Squab', 'Sits by the injured. It is seldom wrong.'],
      ['Shroud Vulture', 'Circled the camp a day before the accident.'],
      ['Cinerary Vulture', 'It carries the ashes somewhere. No one has followed.']]],
    ['ossuarybeast', 'bloom', 's', 'shell none mend', -1, [
      ['Marrow Fern', 'The bones were dry. The fern was not there yesterday.'],
      ['Ossuary Beast', 'Dead nine thousand years. It moved to face the sun.'],
      ['Reliquary Beast', 'The whole valley flowers when it breathes out.']]],
    ['vesperlily', 'bloom', 'm', 'mend rally mend', 0, [
      ['Vesper Bud', 'Closed since the first survey. It is warmer each year.'],
      ['Orbit Lily', 'Its seeds do not fall. They circle.'],
      ['Perennial Dark', 'It blooms where a sun went out, and only there.']]],
    ['pulsarscorpion', 'pulse', 's', 'none rally drain', 0, [
      ['Dust Scorpling', 'The sting ticks. Once a second, never late.'],
      ['Meter Scorpion', 'Sealed in the tomb for ages. The count never stopped.'],
      ['Pulsar Scorpion', 'All clocks in the camp now keep its time.']]],
    ['stormfowl', 'pulse', 's', 'swift none burst', 1, [
      ['Static Poult', 'Down stands on end before a storm. So does yours.'],
      ['Quill Pheasant', 'Lifts its train and the instruments fail.'],
      ['Corona Discharge', 'The display lasted four seconds. The burns are older than that.']]],
    ['shalepangolin', 'ore', 'h', 'shell none shell', -1, [
      ['Shale Pup', 'Curls into the cliff and is not found again.'],
      ['Shale Pangolin', 'Each scale holds a fossil. None are known.'],
      ['Stratum', 'The survey drilled for a week before the hill uncurled.']]],
    ['drossbeetle', 'ore', 's', 'none pierce shell', 0, [
      ['Dross Larva', 'Turns slag to soil. Turns soil to something else.'],
      ['Tungsten Beetle', 'Broke two drill heads and kept walking.'],
      ['Gravedigger Beetle', 'It buries things carefully. It has started on the chapel.']]],
  ],
};

// Ability upkeep in stat points, set by simulated duels: strong abilities sit on lighter bodies. [phase 1, 2, 3]
const UPKEEP = {none: [2, 2, 2], swift: [0, -1, -2], shell: [1, 0, -2], pierce: [1, 2, 2], mend: [1, 2, 2], burst: [-1, 0, 1], drain: [1, 1, 2], rally: [0, -1, -2]};
const MID = {power: [2, 4, 6], guard: [3, 5, 7]};
function stats(phase, ability, lean, mythic) {
  const t = Math.min(2, UPKEEP[ability][phase - 1] + (mythic ? 1 : 0));      // points to spread over power and guard, each within 1 of the middle
  let dp, dg;
  if (Math.abs(t) === 2) dp = dg = t / 2;
  else if (t === 0) [dp, dg] = [lean, -lean];
  else [dp, dg] = (lean > 0) === (t > 0) ? [t, 0] : [0, t];
  return {power: MID.power[phase - 1] + dp, guard: MID.guard[phase - 1] + dg};
}

export const SPECIES = [];
for (const s of SETS) LINES[s.id].forEach(([line, element, curve, abilities, lean, forms], i) => forms.forEach(([name, text], p) => {
  const phase = p + 1, rarity = CURVE[curve][p], ability = abilities.split(' ')[p], num = String(i * 3 + phase).padStart(2, '0');
  SPECIES.push({
    id: `${s.id}-${num}`, set: s.id, num, name, element, rarity, phase, line, ...stats(phase, ability, lean, rarity === 'mythic'), text, ability,
    look: {art: line, phase},
  });
}));
const BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
const POOL = {};
for (const s of SPECIES) ((POOL[s.set] ||= {})[s.rarity] ||= []).push(s);

const parse = (key) => {
  const cut = key.lastIndexOf('-'), species = BY_ID[key.slice(0, cut)], finish = +key.slice(cut + 1);
  if (!species || !FINISHES[finish]) throw new Error(`Unknown card key: ${key}`);
  return {species, finish};
};
export const speciesOf = (key) => parse(key).species;
export function cardInfo(key) {
  const {species, finish} = parse(key);
  return {key, set: species.set, num: species.num, species, finish, name: species.name, rarity: species.rarity, element: species.element};
}
export const allKeys = (setId) => SPECIES.filter((s) => !setId || s.set === setId).flatMap((s) => FINISHES.map((f) => `${s.id}-${f.id}`));

export function duelStats(key) {
  const s = parse(key).species;                                              // finish is ignored on purpose
  return {element: s.element, power: s.power, guard: s.guard, phase: s.phase, ability: {id: s.ability, name: ABILITY_NAMES[s.ability], text: ABILITIES[s.ability](s.phase)}};
}

// ---- Packs ------------------------------------------------------------------------------------------------------------
export const PITY = 30;                                                      // a finish 3 or better arrives at the latest in this many packs
export const PACK_SIZE = 7;
export const ODDS = {
  std: {
    supernova: 1 / 2000, drift: 1 / 40,
    cards: {common: 0.62, uncommon: 0.30, rare: 0.07, mythic: 0.01},         // first six cards
    last:  {common: 0, uncommon: 0, rare: 0.88, mythic: 0.12},               // last card: always rare or better
    finish: [0.8472, 0.10, 0.04, 0.009, 0.003, 0.0008],
    driftFinish: [0, 0.7, 0.3, 0, 0, 0],
    novaFinish: [0, 0, 0, 0.72, 0.21, 0.07],
  },
  prism: {
    supernova: 1 / 2000, drift: 1 / 40,
    cards: {common: 0.42, uncommon: 0.36, rare: 0.18, mythic: 0.04},
    last:  {common: 0, uncommon: 0, rare: 0.72, mythic: 0.28},
    finish: [0.7, 0.17, 0.09, 0.027, 0.0095, 0.0035],
    driftFinish: [0, 0.5, 0.5, 0, 0, 0],
    novaFinish: [0, 0, 0, 0.72, 0.21, 0.07],
  },
};
const tierOf = (productId) => {
  const p = PRODUCT[productId];
  if (!p?.set || !ODDS[p.tier]) throw new Error(`Not a booster: ${productId}`);
  return p;
};
const pick = (rng, weights) => rng.weighted(Array.isArray(weights) ? weights.map((w, i) => [i, w]) : Object.entries(weights));

export function rollPack(productId, rng, {pity = 0} = {}) {
  const {set, tier} = tierOf(productId), odds = ODDS[tier], due = pity >= PITY - 1;
  const roll = rng();
  let kind = roll < odds.supernova ? 'supernova' : roll < odds.supernova + odds.drift ? 'drift' : 'normal';
  if (kind === 'drift' && due) kind = 'normal';                              // a Drift pack cannot hold the promised hit
  const drift = kind === 'drift' ? pick(rng, odds.driftFinish) : 0;
  const cards = [], used = new Set();
  for (let i = 0; i < PACK_SIZE; i++) {
    let free;
    do {                                                                     // no creature twice in one pack; a set has only three mythics, so a pack can run out
      const pool = POOL[set][pick(rng, i === PACK_SIZE - 1 ? odds.last : odds.cards)];
      free = pool.filter((c) => !used.has(c.id));
    } while (!free.length);
    const s = rng.pick(free);
    used.add(s.id);
    cards.push({s, finish: kind === 'drift' ? drift : pick(rng, kind === 'supernova' ? odds.novaFinish : odds.finish)});
  }
  if (due && !cards.some((c) => c.finish >= 3)) rng.pick(cards).finish = 3 + pick(rng, odds.finish.slice(3));
  const keys = cards.map((c) => `${c.s.id}-${c.finish}`).sort((a, b) => excitement(a) - excitement(b) || baseValue(a) - baseValue(b));
  return {keys, kind, pity: cards.some((c) => c.finish >= 3) ? 0 : pity + 1};
}

// The table the binder prints. Chances are "at least one in a pack", worked out from ODDS, before bad-luck protection.
export function packOdds(productId) {
  const o = ODDS[tierOf(productId).tier], plain = 1 - o.supernova - o.drift;
  const any = (f) => 1 - (plain * (1 - f(o.finish)) ** PACK_SIZE + o.drift * (1 - f(o.driftFinish)) + o.supernova * (1 - f(o.novaFinish)) ** PACK_SIZE);
  return [
    {id: 'rare', label: 'Rare or better creature', chance: 1},
    {id: 'mythic', label: 'Mythic creature', chance: 1 - (1 - o.cards.mythic) ** (PACK_SIZE - 1) * (1 - o.last.mythic)},
    ...FINISHES.slice(1).map((f) => ({id: `finish${f.id}`, label: `${f.name} finish`, chance: any((w) => w[f.id])})),
    {id: 'drift', label: 'Drift pack', chance: o.drift},
    {id: 'supernova', label: 'Supernova pack', chance: o.supernova},
  ];
}

// ---- Values -----------------------------------------------------------------------------------------------------------
// value = (rarity base * finish factor + finish floor) * creature popularity * set scale. The floor keeps a Solar common worth a pack.
const SET_SCALE = {dawn: 1, rings: 540 / 260, abyss: 1150 / 260, fall: 2400 / 260};
const RARITY_BASE = {common: 6, uncommon: 13, rare: 46, mythic: 190};
const FINISH_FACTOR = [1, 2, 4, 10, 28, 150], FINISH_FLOOR = [0, 6, 25, 300, 1100, 4500];
function worth({species: s, finish}) {
  const popularity = 0.82 + 0.4 * ((hash(`${s.id}:fans`) % 1000) / 1000);
  return Math.max(2, Math.round((RARITY_BASE[s.rarity] * FINISH_FACTOR[finish] + FINISH_FLOOR[finish]) * popularity * SET_SCALE[s.set]));
}

function thrill({species, finish}) {
  const r = RANK[species.rarity];
  if (finish >= 3) return Math.min(5, finish + (r === 3 ? 1 : 0));
  return Math.min(3, [0, 0, 1, 2][r] + [0, 0, 1][finish] + (finish && r === 3 ? 1 : 0));
}

// Both are fixed per card and read constantly (sorting packs and binders), so they are worked out once.
const FIXED = new Map(allKeys().map((k) => [k, {value: worth(parse(k)), thrill: thrill(parse(k))}]));
const fixed = (key) => FIXED.get(key) || parse(key);                         // parse throws on a bad key
export const baseValue = (key) => fixed(key).value;
export const excitement = (key) => fixed(key).thrill;

// ---- Grading ----------------------------------------------------------------------------------------------------------
export const GRADE_ODDS = [0, 0.007, 0.013, 0.03, 0.05, 0.10, 0.16, 0.22, 0.22, 0.14, 0.06];
const GRADE_MULT = [0, 0.4, 0.45, 0.5, 0.58, 0.68, 0.82, 1, 1.3, 1.9, 3.8];
export const gradeMultiplier = (grade) => GRADE_MULT[grade] ?? 1;

export const WEAR_PARTS = ['corners', 'edges', 'surface', 'centring'];
// Total visible wear (0 to 12) each grade can show. The bands overlap, so a loupe narrows the grade without giving it away.
const WEAR_BAND = [null, [9, 12], [7, 10], [6, 8], [5, 7], [4, 6], [3, 5], [2, 4], [1, 3], [0, 2], [0, 1]];
export function latentGrade(key, seed, n) {
  const rng = createRng(hash(`${key}|${seed}|${n}`));
  for (let i = 0; i < 3; i++) rng();                                         // neighbouring hashes start out alike
  const grade = pick(rng, GRADE_ODDS), wear = [0, 0, 0, 0];
  for (let left = rng.int(...WEAR_BAND[grade]); left > 0;) { const i = rng.int(0, 3); if (wear[i] < 3) { wear[i]++; left--; } }
  return {grade, clues: WEAR_PARTS.map((part, i) => ({part, wear: wear[i]}))};
}
// What the clues prove: the lowest and highest grade that can show this much wear.
export function gradeRange(clues) {
  const total = clues.reduce((t, c) => t + c.wear, 0), fits = [];
  for (let g = 1; g <= 10; g++) if (total >= WEAR_BAND[g][0] && total <= WEAR_BAND[g][1]) fits.push(g);
  return [fits[0], fits[fits.length - 1]];
}

export const setName = (setId) => SET[setId].name;
