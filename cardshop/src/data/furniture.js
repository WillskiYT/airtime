// Furniture catalogue. Sizes in metres. Local space: origin at floor centre, front faces +z, +x to the right.
//   size [w, h, d]      footprint is w x d
//   slots               product compartments {x, y, z, w, h, d, face} (x,z centre; y = bottom; face 1 front, -1 back)
//   cardSlots           single-card positions {x, y, z, tilt, face}; tilt in radians from upright (0 upright, PI/2 flat)
//   rackSlots           delivery-carton positions {x, y, z}
//   seats               {x, z, face} chair positions (face = heading index of the seated person)
//   use                 {x, z} where a customer or crew member stands to use it
//   mount               'floor' or 'wall' (wall pieces hang at `y` and do not block the floor)
const range = (n) => [...Array(n).keys()];

function shelfSlots({w, d, tiers, cols, y0, step, h, faces = [1]}) {
  const out = [];
  for (const face of faces) for (const t of range(tiers)) for (const c of range(cols)) {
    const sw = (w - 0.1) / cols, depth = faces.length === 2 ? d / 2 - 0.05 : d - 0.08;
    out.push({x: (-w / 2 + 0.05 + sw * (c + 0.5)) * face, y: y0 + t * step, z: faces.length === 2 ? face * (depth / 2 + 0.03) : 0.02, w: sw - 0.04, h, d: depth, face});
  }
  return out;
}
const cardGrid = ({cols, rows, dx, dy, y, z, tilt, dz = 0, face = 1}) => {
  const out = [];
  for (const r of range(rows)) for (const c of range(cols))
    out.push({x: (c - (cols - 1) / 2) * dx, y: y + (rows - 1 - r) * dy, z: z - (rows - 1 - r) * dz, tilt, face});
  return out;
};
const rackGrid = (cols, tiers, w, y0, step) => {
  const out = [];
  for (const t of range(tiers)) for (const c of range(cols)) out.push({x: (c - (cols - 1) / 2) * w, y: y0 + t * step, z: 0});
  return out;
};

const F = [];
const add = (id, name, group, size, cost, level, extra = {}) =>
  F.push({id, name, group, size, cost, level, mount: 'floor', slots: [], cardSlots: [], rackSlots: [], seats: [], appeal: 0, use: {x: 0, z: size[2] / 2 + 0.45}, ...extra});

// Checkout and stock
add('counter', 'Checkout Counter', 'service', [1.8, 1.0, 0.8], 45000, 1, {staff: {x: 0, z: -0.75}, max: 4});
add('shelf_wall', 'Hull Shelf', 'shelf', [1.7, 1.6, 0.5], 16000, 1, {slots: shelfSlots({w: 1.7, d: 0.5, tiers: 3, cols: 2, y0: 0.18, step: 0.46, h: 0.38})});
add('shelf_double', 'Double Dock Shelf', 'shelf', [1.7, 1.6, 0.95], 32000, 4, {slots: shelfSlots({w: 1.7, d: 0.95, tiers: 3, cols: 2, y0: 0.18, step: 0.46, h: 0.38, faces: [1, -1]})});
add('shelf_tall', 'Tall Hull Shelf', 'shelf', [1.7, 2.1, 0.5], 42000, 11, {slots: shelfSlots({w: 1.7, d: 0.5, tiers: 4, cols: 2, y0: 0.18, step: 0.46, h: 0.38})});
add('pod_stand', 'Pod Stand', 'shelf', [0.7, 1.2, 0.5], 9000, 2, {slots: shelfSlots({w: 0.7, d: 0.5, tiers: 2, cols: 1, y0: 0.28, step: 0.46, h: 0.38})});
add('rack_small', 'Cargo Rack', 'storage', [1.4, 1.8, 0.6], 14000, 3, {rackSlots: rackGrid(2, 3, 0.62, 0.12, 0.58), use: {x: 0, z: 0.75}});
add('rack_large', 'Heavy Cargo Rack', 'storage', [2.6, 2.35, 0.6], 34000, 10, {rackSlots: rackGrid(4, 4, 0.62, 0.12, 0.56), use: {x: 0, z: 0.75}});

// Single cards
add('case_table', 'Card Table', 'cards', [1.4, 0.95, 0.7], 20000, 2, {cardSlots: cardGrid({cols: 5, rows: 2, dx: 0.24, dy: 0.05, dz: 0.24, y: 0.93, z: 0.17, tilt: 1.35})});
add('case_glass', 'Glass Display Case', 'cards', [1.7, 1.15, 0.65], 55000, 9, {appeal: 2, cardSlots: cardGrid({cols: 7, rows: 2, dx: 0.22, dy: 0.26, dz: 0.06, y: 0.55, z: 0.16, tilt: 0.45})});
add('case_wall', 'Wall Card Frame', 'cards', [1.6, 1.0, 0.1], 38000, 7, {mount: 'wall', y: 1.05, appeal: 2, cardSlots: cardGrid({cols: 6, rows: 3, dx: 0.24, dy: 0.29, y: 0.12, z: 0.07, tilt: 0}), use: {x: 0, z: 0.7}});
add('case_vault', 'Slab Vault', 'cards', [1.1, 1.9, 0.6], 140000, 16, {appeal: 5, gradedOnly: true, cardSlots: cardGrid({cols: 3, rows: 4, dx: 0.3, dy: 0.34, y: 0.5, z: 0.2, tilt: 0.12})});
add('showcase', 'Trophy Pedestal', 'cards', [0.6, 1.35, 0.6], 30000, 5, {appeal: 4, notForSale: true, cardSlots: [{x: 0, y: 1.08, z: 0, tilt: 0.15, face: 1}]});

// Play, tools and machines
add('play_small', 'Duel Table', 'play', [1.0, 0.75, 1.0], 24000, 2, {seats: [{x: 0, z: 0.85, face: 2}, {x: 0, z: -0.85, face: 0}], use: {x: 0, z: 0.85}, clear: 0.45});
add('play_big', 'League Table', 'play', [2.0, 0.75, 1.0], 52000, 12, {seats: [{x: -0.5, z: 0.85, face: 2}, {x: -0.5, z: -0.85, face: 0}, {x: 0.5, z: 0.85, face: 2}, {x: 0.5, z: -0.85, face: 0}], use: {x: 0, z: 0.85}, clear: 0.45});
add('bench', 'Sorting Bench', 'machine', [1.5, 1.0, 0.7], 36000, 6, {});
add('packbot', 'Rip-O-Matic', 'machine', [0.9, 1.5, 0.7], 160000, 14, {hopper: 64, secondsPerPack: 6});
add('purifier', 'Dust Purifier', 'machine', [0.45, 1.3, 0.45], 30000, 5, {radius: 4});
add('recycler', 'Recycler', 'machine', [0.5, 0.9, 0.5], 6000, 1, {});

// Decor: raises shop appeal
add('plant_fern', 'Hydro Fern', 'decor', [0.45, 1.2, 0.45], 5000, 1, {appeal: 1});
add('plant_coil', 'Coil Cactus', 'decor', [0.35, 0.8, 0.35], 7500, 4, {appeal: 1});
add('lamp_orb', 'Orb Lamp', 'decor', [0.4, 1.7, 0.4], 12000, 5, {appeal: 2, light: '#ffc98a'});
add('rug_orbit', 'Orbit Rug', 'decor', [2.0, 0.02, 1.4], 15000, 6, {appeal: 2, flat: true});
add('poster_dawn', 'First Light Poster', 'decor', [0.8, 1.1, 0.04], 6000, 2, {mount: 'wall', y: 1.1, appeal: 1, set: 'dawn'});
add('poster_rings', 'Ring Runners Poster', 'decor', [0.8, 1.1, 0.04], 9000, 9, {mount: 'wall', y: 1.1, appeal: 1, set: 'rings'});
add('poster_abyss', 'Quiet Abyss Poster', 'decor', [0.8, 1.1, 0.04], 14000, 18, {mount: 'wall', y: 1.1, appeal: 2, set: 'abyss'});
add('poster_fall', 'Starfall Poster', 'decor', [0.8, 1.1, 0.04], 22000, 28, {mount: 'wall', y: 1.1, appeal: 3, set: 'fall'});
add('sign_neon', 'Glow Sign', 'decor', [1.4, 0.5, 0.08], 26000, 8, {mount: 'wall', y: 1.9, appeal: 3, light: '#58d6b0'});
add('tank_jelly', 'Star Jelly Tank', 'decor', [1.2, 1.4, 0.5], 65000, 13, {appeal: 6, light: '#7fd4ff'});
add('statue_drift', 'Specimen Statue', 'decor', [0.9, 1.9, 0.9], 180000, 20, {appeal: 10});
add('arcade_pod', 'Retro Arcade Pod', 'decor', [0.75, 1.7, 0.8], 90000, 17, {appeal: 7, light: '#ff7a3d'});

export const FURNITURE = F;
export const FURN = Object.fromEntries(F.map((f) => [f.id, f]));
export const CARTON = [0.52, 0.4, 0.42];     // delivery carton size
export const CARD_SIZE = [0.13, 0.182];      // in-world card size (larger than life so it reads)
