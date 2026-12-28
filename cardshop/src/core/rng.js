// Seeded random generator (mulberry32) with helpers. `rng.state` can be saved and restored.
export function createRng(seed = 1) {
  const r = () => {
    r.state = (r.state + 0x6d2b79f5) | 0;
    let t = Math.imul(r.state ^ (r.state >>> 15), 1 | r.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.state = seed | 0;
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));            // inclusive
  r.chance = (p) => r() < p;
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.weighted = (entries) => {                                 // [[value, weight], ...]
    let total = 0;
    for (const e of entries) total += e[1];
    let roll = r() * total;
    for (const e of entries) if ((roll -= e[1]) < 0) return e[0];
    return entries[entries.length - 1][0];
  };
  r.normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  r.shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  return r;
}
export const hash = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};
