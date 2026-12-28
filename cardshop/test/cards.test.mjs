import test from 'node:test';
import assert from 'node:assert/strict';
import {createRng} from '../src/core/rng.js';
import {PRODUCTS, PRODUCT} from '../src/data/products.js';
import {ABILITIES, createDuel, resolve, think, RING} from '../src/duel/rules.js';
import * as C from '../src/data/cards.js';

const PACKS = 200000;
const boosters = PRODUCTS.filter((p) => p.cat === 'pack');

test('144 species in 48 lines, unique names, full text and looks', () => {
  assert.equal(C.SPECIES.length, 144);
  assert.equal(new Set(C.SPECIES.map((s) => s.name.toLowerCase())).size, 144);
  assert.equal(new Set(C.SPECIES.map((s) => s.text)).size, 144);
  const lines = new Map();
  for (const s of C.SPECIES) lines.set(s.line, [...(lines.get(s.line) || []), s]);
  assert.equal(lines.size, 48);
  for (const [id, forms] of lines) {
    assert.deepEqual(forms.map((s) => s.phase), [1, 2, 3], id);
    assert.equal(new Set(forms.map((s) => s.set + s.element)).size, 1, `${id} keeps one set and element`);
  }
  for (const set of ['dawn', 'rings', 'abyss', 'fall']) {
    const own = C.SPECIES.filter((s) => s.set === set);
    assert.deepEqual(own.map((s) => s.num), Array.from({length: 36}, (_, i) => String(i + 1).padStart(2, '0')));
    for (const e of C.ELEMENTS) assert.equal(own.filter((s) => s.element === e.id).length, 6, `${set} ${e.id}`);
    assert.equal(own.filter((s) => s.rarity === 'mythic').length, 3);
  }
  for (const s of C.SPECIES) assert.ok(s.text.length <= 72 && s.look.art === s.line, s.name);
});
test('864 keys, all readable', () => {
  const keys = C.allKeys();
  assert.equal(new Set(keys).size, 864);
  assert.equal(C.allKeys('abyss').length, 216);
  for (const k of keys) {
    assert.match(k, /^(dawn|rings|abyss|fall)-\d\d-[0-5]$/);
    const i = C.cardInfo(k), e = C.excitement(k), v = C.baseValue(k);
    assert.equal(`${i.set}-${i.num}-${i.finish}`, k);
    assert.ok(Number.isInteger(e) && e >= 0 && e <= 5); assert.ok(Number.isInteger(v) && v > 0);
    if (i.finish) assert.ok(v > C.baseValue(k.replace(/\d$/, i.finish - 1)), `${k} beats the finish below`);
  }
  assert.throws(() => C.cardInfo('dawn-99-0')); assert.throws(() => C.cardInfo('dawn-01-6'));
});
test('duel stats stay in range and ignore the finish', () => {
  const lim = {1: [1, 3, 2, 4], 2: [3, 5, 4, 6], 3: [5, 7, 6, 8]};
  for (const k of C.allKeys()) {
    const s = C.duelStats(k), [p0, p1, g0, g1] = lim[s.phase];
    assert.ok(s.power >= p0 && s.power <= p1 && s.guard >= g0 && s.guard <= g1, `${k} ${s.power}/${s.guard}`);
    assert.ok(s.ability.id in ABILITIES && s.ability.name && s.ability.text); assert.ok(RING.includes(s.element));
    assert.deepEqual(s, C.duelStats(k.replace(/\d$/, '0')));
  }
});
test('no ability is a clear trap or a clear winner', () => {
  const by = {1: [], 2: [], 3: []}, won = {}, seen = {};
  for (const s of C.SPECIES) by[s.phase].push(`${s.id}-0`);
  for (let i = 0; i < 8000; i++) {
    const rng = createRng(i * 97 + 5), deck = () => [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3].map((p) => rng.pick(by[p]));
    const decks = [deck(), deck()], d = createDuel({decks, rng, stats: C.duelStats});
    while (d.winner === null) resolve(d, think(d, 0, 0.8), think(d, 1, 0.8));
    decks.forEach((cards, who) => cards.forEach((k) => { const a = C.duelStats(k).ability.id; seen[a] = (seen[a] || 0) + 1; won[a] = (won[a] || 0) + (d.winner === -1 ? 0.5 : +(d.winner === who)); }));
  }
  const rate = Object.fromEntries(Object.keys(seen).map((a) => [a, +(100 * won[a] / seen[a]).toFixed(1)]));
  console.log('win rate by ability', rate);
  for (const a of Object.keys(rate)) assert.ok(rate[a] > 45 && rate[a] < 55, `${a} ${rate[a]}`);
});

for (const p of boosters) test(`${p.id}: ${PACKS} packs`, () => {
  const rng = createRng(20260 + p.market), finishes = Array(6).fill(0), hold = Array(6).fill(0), kinds = {normal: 0, drift: 0, supernova: 0}, rar = {};
  const must = (ok, why) => { if (!ok) assert.fail(why); };                  // cheap enough for the hot loop
  let pity = 0, value = 0, worst = 0, dry = 0, longest = 0, forced = 0, profit = 0, best = 0, mythicPacks = 0;
  for (let i = 0; i < PACKS; i++) {
    const before = pity, r = C.rollPack(p.id, rng, {pity});
    pity = r.pity; kinds[r.kind]++;
    must(r.keys.length === 7, 'seven cards');
    const infos = r.keys.map(C.cardInfo), f = infos.map((x) => x.finish), big = f.some((x) => x >= 3);
    must(new Set(infos.map((x) => x.species.id)).size === 7, 'no creature twice');
    for (let j = 1; j < 7; j++) must(C.excitement(r.keys[j]) >= C.excitement(r.keys[j - 1]), 'sorted');
    must(infos.some((x) => x.rarity === 'rare' || x.rarity === 'mythic'), 'a rare in every pack');
    if (r.kind === 'supernova') must(f.every((x) => x >= 3), 'supernova pack');
    if (r.kind === 'drift') must(f.every((x) => x === f[0]) && (f[0] === 1 || f[0] === 2), 'drift pack');
    must(pity === (big ? 0 : before + 1), 'pity count');
    if (before === C.PITY - 1) { must(big, 'promise kept'); forced++; }
    dry = big ? 0 : dry + 1; longest = Math.max(longest, dry); worst = Math.max(worst, pity);
    for (const x of f) finishes[x]++;
    for (const x of new Set(f)) hold[x]++;
    for (const x of infos) rar[x.rarity] = (rar[x.rarity] || 0) + 1;
    if (infos.some((x) => x.rarity === 'mythic')) mythicPacks++;
    const v = r.keys.reduce((t, k) => t + C.baseValue(k), 0);
    value += v; profit += v > p.market; best = Math.max(best, v);
  }
  const mean = value / PACKS / p.market, odds = Object.fromEntries(C.packOdds(p.id).map((o) => [o.id, o.chance])), pct = (n) => `${(100 * n / PACKS).toFixed(3)}%`;
  console.log(`${p.id} market ${(p.market / 100).toFixed(2)} average ${mean.toFixed(3)}x | packs holding holo ${pct(hold[1])} nebula ${pct(hold[2])} solar ${pct(hold[3])} eclipse ${pct(hold[4])} supernova ${pct(hold[5])} mythic ${pct(mythicPacks)}`
    + ` | drift 1 in ${(PACKS / kinds.drift).toFixed(1)}, supernova pack 1 in ${Math.round(PACKS / kinds.supernova)} | longest dry run ${longest}, promise used 1 in ${Math.round(PACKS / forced)} | above market ${pct(profit)} best $${(best / 100).toFixed(2)}`);
  assert.ok(mean >= 0.85 && mean <= 0.95, `average ${mean}`);
  assert.ok(longest <= C.PITY - 1 && worst <= C.PITY - 1);
  const near = (got, want, slack) => assert.ok(Math.abs(got / PACKS - want) < 4 * Math.sqrt(want / PACKS) + want * slack, `${got / PACKS} against ${want}`);
  near(kinds.supernova, odds.supernova, 0); near(kinds.drift, odds.drift, 0.02); near(mythicPacks, odds.mythic, 0.02);
  near(hold[1], odds.finish1, 0.02); near(hold[2], odds.finish2, 0.02);
  for (const x of [3, 4, 5]) assert.ok(hold[x] / PACKS > odds[`finish${x}`] * 0.9, 'never worse than printed');     // the promise only adds
});
test('every creature can be pulled, boosters only', () => {
  const rng = createRng(4), seen = new Set();
  for (const p of boosters) for (let i = 0; i < 4000; i++) for (const k of C.rollPack(p.id, rng).keys) seen.add(k.slice(0, -2));
  assert.equal(seen.size, 144);
  assert.equal(C.rollPack('bbox_dawn', rng).keys.length, 7);
  assert.throws(() => C.rollPack('dice_moon', rng));
  assert.ok(PRODUCT.pack_dawn);
});
test('grades are fixed per copy, clues fit the grade, and the range always holds it', () => {
  const count = Array(11).fill(0), keys = C.allKeys(); let width = 0, n = 0, value = 0, clean = [0, 0];
  for (const k of keys) for (let i = 0; i < 40; i++) {
    const a = C.latentGrade(k, 77, i), [lo, hi] = C.gradeRange(a.clues), wear = a.clues.reduce((t, c) => t + c.wear, 0);
    if (i < 3) assert.deepEqual(a, C.latentGrade(k, 77, i));
    assert.ok(a.grade >= 1 && a.grade <= 10 && lo <= a.grade && hi >= a.grade, `${k} ${i}`);
    assert.deepEqual(a.clues.map((c) => c.part), ['corners', 'edges', 'surface', 'centring']);
    assert.ok(a.clues.every((c) => c.wear >= 0 && c.wear <= 3));
    if (a.grade === 10) assert.ok(wear <= 1); if (a.grade <= 3) assert.ok(wear >= 6);
    if (!wear) { clean[0]++; clean[1] += C.gradeMultiplier(a.grade); }
    count[a.grade]++; width += hi - lo + 1; n++; value += C.gradeMultiplier(a.grade);
  }
  for (let g = 1; g <= 10; g++) assert.ok(Math.abs(count[g] / n - C.GRADE_ODDS[g]) < 0.01, `grade ${g} ${count[g] / n}`);
  for (let g = 2; g <= 10; g++) assert.ok(C.gradeMultiplier(g) > C.gradeMultiplier(g - 1));
  assert.notDeepEqual(Array.from({length: 12}, (_, i) => C.latentGrade('dawn-01-3', 1, i).grade), Array.from({length: 12}, (_, i) => C.latentGrade('dawn-01-3', 2, i).grade));
  console.log(`grades 1 to 10: ${count.slice(1).map((c) => (100 * c / n).toFixed(1)).join(' ')} | loupe range ${(width / n).toFixed(1)} grades wide | average return ${(value / n).toFixed(2)}x, spotless cards ${(clean[1] / clean[0]).toFixed(2)}x`);
});
