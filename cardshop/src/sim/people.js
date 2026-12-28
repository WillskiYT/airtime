// Who walks in, what they like, and what they say. All wording is ours.
//   weight  how common    level  shop rank before they show up    budget  cents to spend at rank 1    wait  seconds of patience in a line
//   tastes  category weights    cards / play / offer / duel  chances of looking at singles, sitting down, bringing a deal, accepting a duel
export const KINDS = {
  drifter:   {name: 'Drifter',   weight: 30, level: 1, budget: 1500,  wait: 85,  pace: 1.35, dust: 0.05, cards: 0.22, play: 0.08, offer: 0.02, duel: 0.12, skill: 0.3,
    tastes: {pack: 6, sleeves: 2, deckbox: 1.2, dice: 1, comic: 1.6, game: 0.8, plush: 0.6, bulk: 0.8, deck: 0.8}},
  cadet:     {name: 'Cadet',     weight: 22, level: 1, budget: 1050,  wait: 70,  pace: 1.5,  dust: 0.03, cards: 0.18, play: 0.25, offer: 0.02, duel: 0.4,  skill: 0.15,
    tastes: {pack: 8, sleeves: 1.6, deck: 1.6, dice: 1.2, plush: 1.2, comic: 1.6, bulk: 1.4}},
  hauler:    {name: 'Hauler',    weight: 14, level: 1, budget: 1700,  wait: 100, pace: 1.25, dust: 0.4,  cards: 0.1,  play: 0.08, offer: 0.02, duel: 0.1,  skill: 0.35,
    tastes: {pack: 5, comic: 2, dice: 1.8, deckbox: 1.4, game: 1.2, bulk: 1.2}},
  collector: {name: 'Collector', weight: 13, level: 2, budget: 3400,  wait: 90,  pace: 1.25, dust: 0.02, cards: 0.95, play: 0.04, offer: 0.08, duel: 0.12, skill: 0.5,
    tastes: {pack: 4, binder: 2.4, sleeves: 1.8, boosterbox: 2, figure: 1.4, bulk: 1}},
  duelist:   {name: 'Duelist',   weight: 13, level: 3, budget: 2200,  wait: 80,  pace: 1.45, dust: 0.03, cards: 0.45, play: 0.6,  offer: 0.03, duel: 0.75, skill: 0.6,
    tastes: {pack: 4, deck: 2.2, sleeves: 2.4, dice: 1.8, playmat: 2.2, deckbox: 2, boosterbox: 0.8}},
  broker:    {name: 'Broker',    weight: 7,  level: 3, budget: 4200,  wait: 90,  pace: 1.35, dust: 0.03, cards: 0.5,  play: 0.03, offer: 0.85, duel: 0.1,  skill: 0.55,
    tastes: {pack: 2, boosterbox: 2.4, binder: 1.6, sleeves: 1.2}},
  tourist:   {name: 'Tourist',   weight: 9,  level: 5, budget: 3000,  wait: 65,  pace: 1.2,  dust: 0.02, cards: 0.12, play: 0.04, offer: 0.01, duel: 0.05, skill: 0.1,
    tastes: {plush: 4, figure: 2.6, comic: 2.4, game: 2.2, pack: 2, playmat: 0.6}},
  captain:   {name: 'Captain',   weight: 4,  level: 9, budget: 11000, wait: 55,  pace: 1.3,  dust: 0.01, cards: 0.6,  play: 0.05, offer: 0.06, duel: 0.25, skill: 0.75,
    tastes: {boosterbox: 4, figure: 2.4, game: 1.6, binder: 1.4, plush: 0.8, pack: 1.4}},
};
export const SPECIES_WEIGHTS = [['people', 42], ['finfolk', 13], ['mosskin', 13], ['tinhead', 12], ['glimmer', 10], ['pebbler', 10]];
export const OUTFITS = ['#ff7a3d', '#58d6b0', '#ffc845', '#d6336c', '#3f6fd8', '#8b4a77', '#5f9a86', '#c9c3ea', '#e06c5c', '#2f8fb0', '#cfa06a', '#3b4a5a', '#f0ad7d', '#96e8cf'];
export const SKINS = {
  people: ['#f2cfae', '#dba77c', '#b77a4f', '#8a5434', '#5f3a24', '#f6dcc4'],
  finfolk: ['#6fb7d6', '#4f93c4', '#7fd4c4'], mosskin: ['#7fae6b', '#5f9a86', '#a9b45c'], tinhead: ['#a9b7c2', '#c9a05c', '#8fa3b0'],
  glimmer: ['#e9b8f0', '#b5ade0', '#ffd9a0'], pebbler: ['#8d8378', '#a69a8c', '#6d7480'],
};
export const DUEL_NAMES = ['Tavi', 'Renn', 'Osha', 'Milo Dray', 'Kestrel', 'Bram', 'Yuna Vey', 'Pip', 'Corvin', 'Asel', 'Junia', 'Lark', 'Teodor', 'Wren', 'Ibbo', 'Saffi', 'Dace', 'Noor', 'Quill', 'Hester'];

// Every way a visit can end without a sale. `say` goes over the person's head, `report` goes in the nightly report.
export const REASONS = {
  price:   {icon: 'price', say: ['Too pricey for me', 'I have seen it cheaper', 'That much? No thanks'], report: 'Prices were too high'},
  budget:  {icon: 'price', say: ['Nice, but over my budget', 'Maybe after payday'], report: 'Nothing fit their budget'},
  stock:   {icon: 'empty', say: ['It is sold out', 'The shelf is empty', 'None left?'], report: 'What they wanted was sold out'},
  range:   {icon: 'search', say: ['They do not have it', 'Not the shop for that'], report: 'You do not sell what they wanted'},
  queue:   {icon: 'clock', say: ['I cannot wait any longer', 'This line is not moving'], report: 'Waited too long to pay'},
  nopay:   {icon: 'clock', say: ['Where do I pay?', 'Is anyone serving?'], report: 'Nowhere to pay'},
  crowd:   {icon: 'crowd', say: ['Too packed in there', 'I will come back later'], report: 'The shop was too crowded'},
  dust:    {icon: 'dust', say: ['So much dust', 'My poor boots'], report: 'Too much moondust'},
  seat:    {icon: 'table', say: ['No free seat', 'No one to play with'], report: 'No seat or partner at a table'},
  fee:     {icon: 'price', say: ['That is a lot for one match'], report: 'Table fee was too high'},
  offer:   {icon: 'deal', say: ['No one wants to deal', 'I will try elsewhere'], report: 'Nobody answered their offer'},
  card:    {icon: 'cards', say: ['Not the card I need'], report: 'No single card they wanted'},
  closing: {icon: 'clock', say: ['Closing already?'], report: 'The shop closed first'},
  look:    {icon: 'smile', say: ['Just looking, thanks', 'Lovely place'], report: 'Only came to look'},
};
export const LINES = {
  hello:   {icon: 'smile', text: ['Oh, I like this place', 'Smells like fresh packs', 'Hello hello', 'Finally, a card shop']},
  bargain: {icon: 'heart', text: ['What a price', 'I am taking a few', 'Good deal']},
  pretty:  {icon: 'heart', text: ['Look at that one', 'It shines', 'That is going in my binder']},
  paid:    {icon: 'heart', text: ['Thank you', 'See you next docking', 'Keep the change']},
  clean:   {icon: 'smile', text: ['Oh, thank you', 'That is better']},
  noisy:   {icon: 'dust', text: ['Bit dusty in here']},
  won:     {icon: 'star', text: ['Got you', 'Best match all week']},
  lost:    {icon: 'sad', text: ['So close', 'One more round']},
  wrong:   {icon: 'price', text: ['That is not right', 'Could you check that?']},
  waiting: {icon: 'table', text: ['Anyone for a match?']},
  deal:    {icon: 'deal', text: ['Got a minute for a deal?', 'Want to see something?']},
};
