// Far Survey card sets. IDs are frozen: saves and product IDs use them.
export const SETS = [
  {id: 'dawn',  name: 'First Light',   colors: ['#ff7a3d', '#ffc845', '#7a1f3d'], blurb: 'The first animals logged near the harbor.'},
  {id: 'rings', name: 'Ring Runners',  colors: ['#58d6b0', '#e8f7c8', '#14505c'], blurb: 'Fast, icy and hard to catch. They live in the ring debris.'},
  {id: 'abyss', name: 'Quiet Abyss',   colors: ['#3f6fd8', '#b7e3ff', '#0f1b4d'], blurb: 'Things that drift where no beacon reaches.'},
  {id: 'fall',  name: 'Starfall',      colors: ['#e2447c', '#ffd9a0', '#3c0f3a'], blurb: 'Old stars, older creatures. The rarest set in print.'},
];
export const SET = Object.fromEntries(SETS.map((s) => [s.id, s]));
