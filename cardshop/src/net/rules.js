// What a friend may do in someone else's shop, and how each command travels. Both ends use this one list: the friend's
// copy refuses early with a clear reason, and the host checks again, because only the host can be trusted.
//   need   null: everyone.  'rip' 'money' 'prices' 'layout': the host's switches.  'host': never for friends
//   how    'now'   runs on the friend's copy at once and again at the host
//          'tell'  runs at the host only; a refusal comes back as a message
//          'ask'   runs at the host only and its answer is needed, so the friend's call returns a promise
const c = (need, how) => ({need, how});
export const COMMANDS = {
  pickUp: c(null, 'now'), putDown: c(null, 'now'), throwBox: c(null, 'now'), toRack: c(null, 'now'), fromRack: c(null, 'now'), recycle: c(null, 'now'),
  stockSlot: c(null, 'now'), unstockSlot: c(null, 'now'), clearSlot: c(null, 'now'), clean: c(null, 'now'),
  takePacks: c(null, 'tell'), openBox: c(null, 'now'),
  manCounter: c(null, 'tell'), scan: c(null, 'tell'), charge: c(null, 'tell'), giveChange: c(null, 'tell'),
  showCard: c(null, 'now'), takeCard: c(null, 'now'), setDeck: c(null, 'now'), give: c(null, 'now'),
  fuse: c(null, 'ask'), sellBulk: c(null, 'tell'), gradeCollect: c(null, 'ask'), claimGoal: c(null, 'tell'),
  startDuel: c(null, 'ask'), endDuel: c(null, 'tell'), duelResult: c(null, 'tell'),
  ripFrom: c('rip', 'ask'), ripCarton: c('rip', 'ask'), loadBot: c('rip', 'now'), collectBot: c('rip', 'ask'),
  setPrice: c('prices', 'now'), setCardPrice: c('prices', 'now'), setPriceRule: c('prices', 'tell'), tableFee: c('prices', 'now'),
  place: c('layout', 'tell'), move: c('layout', 'tell'), pack: c('layout', 'tell'), setModuleKind: c('layout', 'tell'), setStyle: c('layout', 'tell'),
  setOpen: c('money', 'tell'), order: c('money', 'tell'), buyLicense: c('money', 'tell'), buyModule: c('money', 'tell'), leaseLot: c('money', 'tell'), buyStyle: c('money', 'tell'), sell: c('money', 'tell'),
  payBills: c('money', 'tell'), takeLoan: c('money', 'tell'), repayLoan: c('money', 'tell'), gradeSend: c('money', 'ask'), respond: c('money', 'ask'),
  hire: c('money', 'tell'), fire: c('money', 'tell'), assign: c('money', 'tell'), train: c('money', 'tell'), boost: c('money', 'tell'), setCardRefill: c('money', 'tell'),
  setEvent: c('money', 'tell'), enterTournament: c('money', 'tell'), acceptContract: c('money', 'tell'), fillContract: c('money', 'tell'),
  sellKit: c('money', 'tell'),
  finishDay: c('host', 'tell'), startNextDay: c('host', 'tell'), relocate: c('host', 'tell'),
};
export const SWITCHES = [
  ['rip', 'Rip packs', 'Opens packs from the shop. They keep the cards'],
  ['money', 'Spend money', 'Orders, hiring, licences, deals, opening and closing'],
  ['prices', 'Change prices', 'Price tags, price rules and table fees'],
  ['layout', 'Move furniture', 'Placing, moving, boxing up and wall styles'],
];
export const DEFAULTS = {rip: true, money: false, prices: false, layout: false};
const WORDS = {rip: 'rip packs', money: 'spend the shop\'s money', prices: 'change prices', layout: 'move furniture', host: 'do that'};

export const PLAYERS = 4, PROTOCOL = 5, NAME_MAX = 18;
export const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

// Why this friend may not run this command, or null when they may.
export function refusal(name, args, can, state) {
  if (!Object.hasOwn(COMMANDS, name)) return 'That is not possible here';
  const {need} = COMMANDS[name];
  if (need === 'host') return 'Only the host can do that';
  if (need && !can?.[need]) return `The host has not let you ${WORDS[need]}`;
  if (name === 'recycle' && !can?.money && state.cartons.some((x) => x.uid === args[0] && (x.kind !== 'stock' || x.qty > 0))) return 'There is still something in there';
  if (name === 'clearSlot' && !can?.prices && !can?.layout) return 'The host has not let you change shelf labels';
  return null;
}

// Everything off the wire is read here. Keys that could reach an object's prototype never get through.
const BAD = new Set(['__proto__', 'constructor', 'prototype']);
export function read(text, max) {
  if (typeof text !== 'string' || text.length > max) return null;
  try { return JSON.parse(text, (k, v) => (BAD.has(k) || (typeof v === 'string' && BAD.has(v)) ? undefined : v)); } catch { return null; }
}
export function cleanName(v) {
  const s = String(v ?? '').normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, NAME_MAX).join('').trim() || 'Friend';
}
