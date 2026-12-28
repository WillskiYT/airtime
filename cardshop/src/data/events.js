// Scheduled events, visiting ships, market news, grading services and contracts. Node-safe data only.

// Event nights. cost = hosting fee per day, fee = what players expect to pay per match, seats = chairs needed to host.
//   play     how much more people want to sit down      cats   what sells better      offers/cards   multipliers for deals and singles
export const EVENTS = [
  {id: 'open',      name: 'Open tables',      level: 1,  cost: 0,     fee: 300,  seats: 0, play: 1,    cats: {}, text: 'Anyone can sit down and play.'},
  {id: 'learn',     name: 'Learn to Drift',   level: 5,  cost: 2500,  fee: 350,  seats: 2, play: 1.4,  cats: {deck: 2.2, sleeves: 1.4}, text: 'A friendly night for new players. Starter decks sell well.'},
  {id: 'swap',      name: 'Swap Meet',        level: 8,  cost: 4500,  fee: 350,  seats: 0, play: 0.9,  cats: {binder: 2}, offers: 2.6, cards: 1.5, text: 'More people come to sell, trade and buy single cards.'},
  {id: 'packrush',  name: 'Pack Rush',        level: 10, cost: 7000,  fee: 450,  seats: 4, play: 1.2,  cats: {pack: 1.6, boosterbox: 1.5}, text: 'Everyone rips a pack before they play.'},
  {id: 'cup',       name: 'Dockside Cup',     level: 11, cost: 9000,  fee: 600,  seats: 4, play: 1.7,  cats: {deck: 1.4, playmat: 1.5}, tournament: {entry: 3000, prize: 20000}, text: 'A three-round tournament. You can enter too.'},
  {id: 'collector', name: 'Collector Hours',  level: 14, cost: 12000, fee: 450,  seats: 0, play: 0.7,  cats: {binder: 1.8, figure: 1.8}, cards: 2.2, text: 'Quiet, careful visitors with money for singles.'},
  {id: 'familyday', name: 'Family Day',       level: 17, cost: 14000, fee: 500,  seats: 4, play: 1.2,  cats: {plush: 2.4, game: 2.2, comic: 1.8}, text: 'Plush, comics and board games fly off the shelf.'},
  {id: 'league',    name: 'Long Orbit League', level: 21, cost: 24000, fee: 900, seats: 6, play: 2,    cats: {deck: 1.5, sleeves: 1.8, dice: 1.8}, tournament: {entry: 9000, prize: 70000}, text: 'Serious players, serious fees, a proper prize.'},
  {id: 'starlight', name: 'Starlight Gala',   level: 26, cost: 45000, fee: 1200, seats: 8, play: 1.6,  cats: {figure: 2, boosterbox: 1.7, pack: 1.3}, cards: 1.8, tournament: {entry: 18000, prize: 160000}, text: 'The night the whole harbor dresses up for.'},
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
export const RIVAL = {name: 'Cassian Wick', shop: 'Wick & Daughters', look: {seed: 777, species: 'finfolk', colors: ['#3c0f3a', '#ffc845', '#d6336c'], scale: 1.04}};
export const TOURNAMENT_ROUNDS = 3;

// Visiting ships. crowd = extra visitors as a share of a normal day; kinds = how the crowd leans.
export const SHIPS = [
  {id: 'none',     name: 'No arrivals',        level: 1,  crowd: 0,    wants: [], kinds: {}, text: 'A quiet dock. Locals only.'},
  {id: 'ferry',    name: 'Ringway Ferry',      level: 1,  crowd: 0.15, wants: ['pack'], kinds: {cadet: 2}, text: 'Commuters with a little time to kill.'},
  {id: 'ore',      name: 'Heavy Molly',        level: 2,  crowd: 0.2,  wants: ['pack', 'comic', 'dice'], kinds: {hauler: 6}, dust: 2.5, text: 'Ore miners. Good customers, terrible boots.'},
  {id: 'school',   name: 'Academy Skiff',      level: 3,  crowd: 0.3,  wants: ['pack', 'sleeves', 'deck'], kinds: {cadet: 7}, text: 'Forty cadets on a day pass.'},
  {id: 'cruise',   name: 'The Slow Parade',    level: 6,  crowd: 0.35, wants: ['plush', 'comic', 'figure', 'game'], kinds: {tourist: 8}, text: 'A cruise liner. They want things to take home.'},
  {id: 'league',   name: 'League Shuttle',     level: 8,  crowd: 0.3,  wants: ['deck', 'sleeves', 'playmat', 'dice'], kinds: {duelist: 8}, text: 'Travelling players looking for a table.'},
  {id: 'auction',  name: 'Velvet Gavel',       level: 12, crowd: 0.2,  wants: ['binder', 'boosterbox'], kinds: {collector: 6, broker: 5}, text: 'Dealers and collectors. Bring your best singles.'},
  {id: 'garden',   name: 'Greenhouse Nine',    level: 15, crowd: 0.3,  wants: ['plush', 'game', 'playmat'], kinds: {tourist: 4, drifter: 3}, dust: 0.3, text: 'Growers from the orchard ring. Tidy, cheerful, generous.'},
  {id: 'yacht',    name: 'Quiet Money',        level: 20, crowd: 0.15, wants: ['boosterbox', 'figure', 'game'], kinds: {captain: 7}, text: 'A private yacht. Few people, deep pockets.'},
];
export const SHIP = Object.fromEntries(SHIPS.map((s) => [s.id, s]));

// Market news. Each moves one set, element or category for a few days, always with a cause the player can read.
export const NEWS = [
  {id: 'champ',     kind: 'element', effect: 0.22,  days: 4, title: '{name} deck wins the ring finals', text: 'Players want {name} creatures.'},
  {id: 'flop',      kind: 'element', effect: -0.15, days: 4, title: '{name} knocked out early', text: '{name} creatures are out of favour.'},
  {id: 'documentary', kind: 'set',   effect: 0.16,  days: 5, title: 'A film about {name} is everywhere', text: 'Demand for {name} cards is up.'},
  {id: 'reprint',   kind: 'set',     effect: -0.14, days: 5, title: 'Extra {name} print run announced', text: '{name} singles soften while supply catches up.'},
  {id: 'shortage',  kind: 'cat',     effect: 0.14,  days: 5, title: 'Shipping delay: {name}', text: '{name} cost more everywhere this week.'},
  {id: 'surplus',   kind: 'cat',     effect: -0.12, days: 5, title: 'Warehouse clearance: {name}', text: '{name} are cheap for a few days.'},
];

// Grading labs. The true grade never depends on the lab, only the wait and the bill do.
//   fee = flat cents per card, share = part of the card's raw value added to the bill
export const GRADE_SERVICES = [
  {id: 'dock',    name: 'Dockside Desk',   level: 4,  days: 3, fee: 250,  share: 0.16, text: 'Slow and cheap. Three days.'},
  {id: 'lantern', name: 'Lantern Lab',     level: 9,  days: 2, fee: 450,  share: 0.19, text: 'Two days, properly boxed.'},
  {id: 'meridian', name: 'Meridian Express', level: 16, days: 1, fee: 900,  share: 0.22, text: 'Back tomorrow morning.'},
];

// Who writes to the shop asking for things. {n} is filled with what they need.
export const CLIENTS = [
  {name: 'Harbor Academy',      wants: ['pack', 'deck', 'sleeves'],            line: 'for the after-class club'},
  {name: 'Deck Nine Canteen',   wants: ['game', 'comic', 'dice'],              line: 'for the break room'},
  {name: 'The Slow Parade',     wants: ['plush', 'figure', 'comic'],           line: 'for the gift stand on board'},
  {name: 'Tidewater Hospital',  wants: ['plush', 'comic', 'game'],             line: 'for the children on ward three'},
  {name: 'Orbital Players Union', wants: ['deck', 'playmat', 'sleeves', 'dice'], line: 'for the winter meet'},
  {name: 'Beacon Radio',        wants: ['pack', 'boosterbox'],                 line: 'for a live giveaway'},
  {name: 'Lighthouse Museum',   wants: ['binder', 'figure'],                   line: 'for a small exhibition'},
  {name: 'Salvage Crew Eleven', wants: ['pack', 'deckbox', 'dice'],            line: 'for a very long shift'},
];
export const CARD_CLIENTS = [
  {name: 'Doctor Amaranth Pell', line: 'for a study of drifting habits'},
  {name: 'The Bracket Twins',    line: 'to finish a page before the other one does'},
  {name: 'Curator Osk',          line: 'for the lobby display'},
];
