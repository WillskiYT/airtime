// What visitors write about the shop on the way out. `why` is the reason they left without buying, or what they enjoyed.
//   stars  lowest and highest score that goes with these words
export const REVIEWS = {
  paid:    {stars: [4, 5], text: ['Came in for one pack and left with a bag. No regrets.', 'Good light, tidy shelves, honest prices.', 'Paid, packed and out before my shuttle boarded.', 'Told my whole bunk row about this place.',
    'Ripped it right outside the door. Worth it.', 'The one shop on the ring that treats packs like more than souvenirs.', 'Bought sleeves first this time. I am learning.', 'Staff left me alone to browse. Perfect.', 'Second visit this week. Send help.', 'Exact change, a smile, and a prism. What a day.', 'Everything has a price tag and the till is quick.', 'Good stock, short walk from the dock. I will be back.', 'Found what I wanted in about a minute.', 'My new regular stop between shifts.', 'Pulled something shiny from the first pack. Great shop.']},
  played:  {stars: [4, 5], text: ['Sat down for one match and stayed for the evening.', 'Tables are clean and there is always someone to play.', 'Lost badly, had a lovely time.']},
  dealt:   {stars: [4, 5], text: ['Fair deal on my spare cards. Nobody tried to be clever.', 'Brought in a card and we settled on a price in no time.']},
  duelled: {stars: [4, 5], text: ['The owner plays too, and plays well.', 'Got a duel in with the owner. Highlight of my layover.']},
  mixed:   {stars: [3, 4], text: ['Got what I came for, though it could have gone smoother.', 'Good stock. Not everything about the visit was good.', 'Left with cards and one or two notes for the owner.', 'Nice shop, small gripes. I would still come again.']},
  look:    {stars: [3, 4], text: ['Only had a look around. Pleasant enough.', 'Nice window view while you browse.', 'Did not buy today, but I like the place.']},
  price:   {stars: [2, 3], text: ['The same pack is cheaper two stations over.', 'Great shop to look at. Less great to pay in.', 'Nice shop, but those prices hurt.', 'I put it back when I saw the tag.']},
  budget:  {stars: [3, 3], text: ['Lovely things, none of them for my wallet.', 'Could use something small and cheap by the door.']},
  stock:   {stars: [2, 3], text: ['Label on the shelf, nothing behind it.', 'Sold out of the one thing I wanted.']},
  range:   {stars: [2, 3], text: ['They do not carry what I collect. Maybe one day.', 'Small range for now.']},
  queue:   {stars: [1, 2], text: ['Stood in line until my ship was called.', 'One till, and a line out the door.']},
  nopay:   {stars: [1, 2], text: ['I had the money out. There was nobody to take it.', 'Waited at an empty counter, then left.']},
  crowd:   {stars: [2, 3], text: ['Could not get past the door. Popular, I suppose.', 'Too many elbows in there today.']},
  dust:    {stars: [1, 2], text: ['Moondust everywhere. Somebody buy them a broom.', 'My boots left cleaner than the floor.']},
  seat:    {stars: [2, 3], text: ['Wanted a match and found no free seat.', 'Needs more tables.']},
  fee:     {stars: [2, 3], text: ['Steep fee for one match.', 'Tables are nice. The table price is not.']},
  offer:   {stars: [2, 3], text: ['Tried to sell a card and nobody looked up.', 'Brought cards to trade and carried them home again.']},
  card:    {stars: [3, 3], text: ['Looked through the singles. Not the one I need.', 'Decent card table, still missing mine.']},
  closing: {stars: [3, 3], text: ['Got there as the lights went out.', 'They close earlier than I would like.']},
};
export const REVIEWERS = ['tidewalker', 'Renn_9', 'moonrock mel', 'Osha V.', 'dockside dan', 'kestrel77', 'Bram', 'yuna.vey', 'foil_fever', 'Corvin', 'late shift lu', 'Junia', 'larkspur', 'Teodor', 'Wren B.', 'ibbo', 'saffi_x', 'cargo carl', 'Noor', 'quill', 'hester h', 'pack ripper pip', 'Ansel', 'Third Moon', 'voidkid', 'Mirre', 'orbit otto', 'Pell', 'sleeve steve', 'Juno R.', 'Hal', 'binder brin', 'Tamsin', 'ringside', 'Odd', 'Vesper', 'nine lives', 'gantry gus', 'Ilka', 'Bo'];
export const REVIEWS_KEPT = 40;
