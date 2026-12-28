// People who can be hired, and the visitor species both crew and customers are drawn from.
//   level   shop rank that lets you hire them      hire  one-off fee in cents      wage  cents per working day
//   skills  starting stars 1..5 for each job       pace  walking speed in m/s      carry how many cartons' worth they lift per trip
export const TASKS = [
  {id: 'auto',     name: 'Use judgement', text: 'Does whatever the shop needs most.'},
  {id: 'checkout', name: 'Checkout',      text: 'Works a counter.'},
  {id: 'stock',    name: 'Stock shelves', text: 'Fills labelled shelves, then clears the delivery pad.'},
  {id: 'cards',    name: 'Card tables',   text: 'Refills card tables within your rules.'},
  {id: 'packs',    name: 'Pack machine',  text: 'Keeps the pack machine fed with the last booster you put in it.'},
  {id: 'clean',    name: 'Cleaning',      text: 'Hunts down moondust.'},
  {id: 'rest',     name: 'Day off',       text: 'No work, no wage.'},
];
export const SKILLS = ['checkout', 'stock', 'cards', 'clean'];
export const MAX_SKILL = 6;

// Body plans the renderer can build. `people` is the plain human one.
export const VISITOR_SPECIES = ['people', 'finfolk', 'mosskin', 'tinhead', 'glimmer', 'pebbler'];

const C = [];
const add = (id, name, level, hire, wage, pace, carry, skills, look, blurb) =>
  C.push({id, name, level, hire, wage, pace, carry, skills: {checkout: skills[0], stock: skills[1], cards: skills[2], clean: skills[3]}, look: {seed: 100 + C.length * 17, scale: 1, ...look}, blurb});

add('pim',     'Pim Harrow',      3,  9000,   1900, 1.5, 2, [2, 2, 1, 2], {species: 'people',  colors: ['#ff7a3d', '#7a4a2b', '#1d3557'], scale: 0.94}, 'First job. Very keen. Owns one good pair of boots.');
add('bosk',    'Bosk Tallow',     6,  21000,  3200, 1.4, 4, [1, 3, 1, 2], {species: 'pebbler', colors: ['#8fa3b0', '#58d6b0', '#0d1b2a'], scale: 1.1},  'Stacked cargo for twenty years and still likes boxes.');
add('ilsabet', 'Ilsabet Crane',   9,  38000,  4600, 1.5, 2, [4, 1, 2, 1], {species: 'people',  colors: ['#d6336c', '#2b1a14', '#f6efe2']}, 'Counts chips faster than the till does.');
add('fennimo', 'Fennimo',         12, 56000,  5600, 1.6, 2, [2, 2, 4, 2], {species: 'mosskin', colors: ['#5f9a86', '#ffc845', '#3b2a4a'], scale: 0.9}, 'Knows every Far Survey card by its number.');
add('dot7',    'Dot Seven',       15, 78000,  6600, 1.8, 3, [1, 3, 1, 5], {species: 'tinhead', colors: ['#ffc845', '#8fa3b0', '#ff7a3d'], scale: 0.86}, 'Retired hull scrubber. Dust fears it.');
add('oriel',   'Oriel Vance',     19, 120000, 9200, 1.6, 4, [3, 4, 3, 2], {species: 'finfolk', colors: ['#2f8fb0', '#96e8cf', '#1d3557']}, 'Ran a bigger shop once. Will mention it.');
add('sunniva', 'Sunniva Kett',    23, 170000, 11500, 1.7, 3, [5, 3, 4, 2], {species: 'glimmer', colors: ['#9a63c9', '#ffde8f', '#ec7aa1']}, 'Regulars come back just to be served by Sunniva.');
add('marrow',  'Old Marrow',      27, 240000, 15000, 1.5, 6, [4, 5, 5, 4], {species: 'pebbler', colors: ['#3b4a5a', '#ff7a3d', '#cfc4b0'], scale: 1.14}, 'Built half this station. Lifts like a crane.');

export const CREW = C;
export const CREW_BY_ID = Object.fromEntries(C.map((c) => [c.id, c]));
export const MAX_CREW = 6;
