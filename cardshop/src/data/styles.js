// Shop finishes: wall coverings, floors and metalwork. Node-safe data; src/world/station.js builds each one.
// The ids are older than the finishes they now name. They stay as they are so existing saves keep loading.
//   slot     'wall' | 'floor' | 'trim'
//   colors   wall/floor: [main, second, joint or accent]; trim: [main, light]
//   pattern  how it is built: wall 'paint' 'twotone' 'concrete' 'tile' 'slat' 'felt' 'panel' 'inlay'; floor 'slab' 'carpet' 'checker'
//            'planks' 'terrazzo' 'rubber' 'parquet' 'inlay' 'marble'; trim 'steel' 'raw' 'metal' 'enamel' 'oak'
//   cost     cents, level = shop level that unlocks it, appeal = small one-off bonus while in use
const S = [];
const add = (slot) => (id, name, cost, level, colors, pattern, appeal = 0) => S.push({id, slot, name, cost, level, colors, pattern, appeal});
const wall = add('wall'), floor = add('floor'), trim = add('trim');

wall('cream',      'Charcoal paint',   0,       1, ['#4a4a49', '#3a3a3a', '#262626'], 'paint');
wall('seafoam',    'Deep green paint', 24000,   3, ['#3b4a41', '#2c3932', '#1d2521'], 'twotone', 1);
wall('apricot',    'Bare concrete',    36000,   6, ['#87847d', '#7a7770', '#4b4945'], 'concrete', 1);
wall('dusk',       'Ink blue paint',   58000,   9, ['#36424f', '#28323d', '#1a2129'], 'twotone', 2);
wall('tideglass',  'Glazed tile',      82000,  12, ['#54686b', '#465a5e', '#23292b'], 'tile', 2);
wall('kelp',       'Oak slats',        110000, 15, ['#93704b', '#7f5f3e', '#1c1a18'], 'slat', 2);
wall('plumfelt',   'Acoustic felt',    150000, 19, ['#4a3a42', '#41333a', '#241c20'], 'felt', 3);
wall('starmap',    'Walnut panels',    230000, 24, ['#5a402e', '#4e3727', '#1d1511'], 'panel', 4);
wall('goldleaf',   'Black and brass',  420000, 30, ['#222325', '#1c1d1f', '#a8874e'], 'inlay', 5);

floor('dockplate', 'Sealed concrete',  0,       1, ['#75736e', '#6d6b66', '#3f3e3b'], 'slab');
floor('corkdeck',  'Carpet tile',      22000,   3, ['#4a4c50', '#424448', '#333538'], 'carpet', 1);
floor('mintcheck', 'Checker tile',     38000,   6, ['#8d8a83', '#2a2a2a', '#1b1b1b'], 'checker', 1);
floor('planks',    'Oak planks',       60000,   9, ['#97714a', '#8a6641', '#4b3724'], 'planks', 2);
floor('terrazzo',  'Pale terrazzo',    90000,  12, ['#b5b0a6', '#a8a398', '#8c7a55'], 'terrazzo', 2);
floor('hextile',   'Studded rubber',   125000, 16, ['#3a3c3f', '#333538', '#222325'], 'rubber', 2);
floor('sunburst',  'Walnut parquet',   185000, 21, ['#6d4e37', '#5e4330', '#2f2119'], 'parquet', 3);
floor('nightdeck', 'Slate and brass',  260000, 26, ['#3d3f42', '#36383b', '#a8874e'], 'inlay', 4);
floor('coral',     'Black marble',     380000, 30, ['#2a2b2d', '#222325', '#4b4c4e'], 'marble', 5);

trim('tangerine',  'Black steel',      0,       1, ['#1d1e20', '#3a3c3f'], 'steel');
trim('mint',       'Brushed steel',    12000,   2, ['#a5a8ab', '#c4c7ca'], 'raw');
trim('sun',        'Aged brass',       16000,   5, ['#9d7f4b', '#c2a266'], 'metal');
trim('berry',      'Oxblood enamel',   22000,   8, ['#54211d', '#7a3730'], 'enamel');
trim('lagoon',     'Navy enamel',      30000,  11, ['#22344a', '#3b5270'], 'enamel', 1);
trim('orchid',     'Dark bronze',      42000,  14, ['#5a4632', '#7d6549'], 'metal', 1);
trim('graphite',   'Graphite',         60000,  18, ['#4a4c50', '#6a6d72'], 'raw', 1);
trim('pearl',      'Solid oak',        90000,  23, ['#8d6a45', '#ab8860'], 'oak', 2);

export const STYLES = S;
export const STYLE = Object.fromEntries(S.map((s) => [s.id, s]));
export const STYLE_SLOTS = ['wall', 'floor', 'trim'];
