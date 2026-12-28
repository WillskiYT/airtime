# 006 How the genre leader plays and feels, and where we differ

Researched 2026-12-28 by seat 003. Mechanics, pacing and player opinion in our own words. 002 to 005 are not repeated.
"Fan" marks unofficial guides and forum posts. **Unverified** marks what no source confirmed. "Ours" was read in the code or measured with the test bot; its clicking speed is an estimate, not a person.

## 1. The first 30 minutes, in order

Tutorial order from a [prologue player's list](https://steamcommunity.com/app/3103840/discussions/0/6149188575102918745) (fan, 2024), matched by a [walkthrough](https://www.gametruth.com/guides/tcg-card-shop-simulator-walkthrough/) (fan). Later versions may differ.

| Step | They do | Ours |
|---|---|---|
| 1 | Phone out, order packs, pay | Two cartons already wait outside |
| 2 | Fetch the box, open it, fill a shelf | Same, but cartons need no opening |
| 3 | Click the price tag, set a price | Wheel at the tag |
| 4 | Turn the sign. Time stands still until then ([fan](https://steamcommunity.com/app/3070070/discussions/0/4852154959744106280)) | Same |
| 5 | Stand at the register, serve 5 | Guide asks for 1 |
| 6 | Buy a play table, then get [10 visitors to play](https://www.whisperofthehouse.com/tcg-card-shop-simulator/progression-guide) (fan) | Goals now ask for one, and it opens at rank 2; the guide does not mention it |
| 7 | Sell 10 cards, then 100 checkouts | Guide goes on to rules, licence, duel, hire, grading |

- Guidance then [ends abruptly](https://www.stackup.org/post/review-tcg-card-shop-simulator), and stocking from a closed box is never taught. Ours goes on for 16 steps.
- Unlocks: hand spray at level 2 ([guide](https://dotesports.com/indies/news/how-to-clean-smelly-customers-in-tcg-card-shop-simulator), search excerpt only); several licences and fixtures around 4, workbench 7 ([fan](https://www.whisperofthehouse.com/tcg-card-shop-simulator/progression-guide)); first employee 10 ([fan](https://www.gametruth.com/guides/tcg-card-shop-simulator-walkthrough/)).

## 2. Every activity as a loop

**Ordering.** Phone, app, product, quantity, pay; boxes appear outside ([review](https://www.cgmagonline.com/review/game/tcg-card-shop-simulator-pc/)). It is a phone, so no walk (our inference). Delivery time: unverified. Upgrades: typed amounts, a 500-box limit, a stock scanner ([patch posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements)).
Ours: walk to the wall console, or Tab for a scanner that only reorders low stock. Delivery takes 12 s.

**Boxes and stocking.** Lift, carry in, hold to place units one by one, set down, bin the empty box by hand ([fan](https://progameguide.pages.dev/posts/tcg-card-shop-simulator-guide-controls-prices-events)). Seconds per box: unverified. Upgrades: warehouse shelves, storage for empty boxes, staff. Shoppers wait about 3 s before touching new stock and leave a shelf alone during pricing ([patch posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements), Nov 2025).
Ours: first unit after 0.26 s, then one every 0.07 s, about 2.4 s for a 32-pack carton. Empty cartons vanish. Good; no chore to add.

**Pricing.** Click the tag; compare cost and market; market, plus 10% and rounding shortcuts. Shoppers comment as they browse, which is the feedback. Rounding is widely advised to [avoid coins](https://roonby.com/2024/09/20/tcg-card-shop-simulator-tips-for-beginners-guide/) (fan). Upgrade: staff reprice once a day.
Prices by click and staff repricing: [patch posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements) and 005.
Ours: wheel, match market, live share of buyers, price rules. No plus-10% or rounding key.

**Checkout.** Click each item, bag it, then count change or type the total ([review](https://www.thexboxhub.com/tcg-card-shop-simulator-review/)). A coin is taken back by [right-clicking it](https://progameguide.pages.dev/posts/tcg-card-shop-simulator-guide-controls-prices-events) (fan). Seconds per customer: unverified. Upgrade: a second counter, a cashier.
Ours: same steps, Space does the next one. The bot needs about 0.55 s an item, 2.2 s for tap, 3.2 s for chips. The tray only takes back the last chip.

**Opening packs.** Take up to [8 packs](https://steamcommunity.com/app/3070070/discussions/0/4849904828216599548) from a shelf, one key, hold the button to peel, cards turn over, pack total shows. About 10 s a pack, 2 to 2.5 s with the slider and auto-next on; auto-next [stops for a good card](https://steamcommunity.com/app/3070070/discussions/0/4849903998513269234) (fan). It happens where you stand and the [shop runs on](https://steamcommunity.com/app/3070070/discussions/0/4849903793442413219) (fan). Walking meanwhile: unverified. Upgrade: machines, which give under half the experience ([fan](https://gameplay.tips/guides/tcg-card-shop-simulator-getting-started-guide.html)).
Ours: straight from shelf, carton or hands. From the timing constants about 7 s, or 1.5 s with quick rip. Whole cartons at once. Every pack needs a key press.

**Collecting and singles.** Cards go to an album; pick one, put it on a table, price it. Upgrades: storage shelf that staff refill from, wall cases, projector, grading. Staff put out cards by price limits ([patch posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements), Jan 2026).
Ours: same loop from the first day, with refill rules for crew.

**Smelly visitors.** A green cloud; take out the spray and hold it on them for about 1.5 s ([fan, from game code](https://steamcommunity.com/sharedfiles/filedetails/?id=3338043205)). Nearby shoppers may leave. Upgrade: sprayers at the door, needing refills. Split opinion: some laugh, others are [tired of the chase](https://steamcommunity.com/app/3070070/discussions/0/4852154959745490456) by level 14.
Ours: the visitor also sheds dust on the floor, which means a second chore. Purifiers never need refills and now open at rank 5; a visitor now leaves two patches at most.

**Furniture.** Order a kit, carry it in, ghost, turn, place; later move or box up. [Snapping can be held off](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements). Ours: same, and shelves keep stock when boxed.

**Play tables.** Place, set format and fee; two people sit and play by themselves. [More experience](https://steamcommunity.com/sharedfiles/filedetails/?id=3338043205) (fan) as the shop's name grows. Upgrades: hosted tournaments with your own prizes, playing yourself in [3 to 5 minute matches](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=12&maxlength=6000&feeds=steam_community_announcements), after which visitors may give packs. Ours: matches of 45 to 85 s, duels, three-round cups; no hosted prizes.

**Buying from visitors.** They come to the counter and wait an hour of game time; paused while you talk. Offer, or let them think ([patch posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements), 2024). Ours: near the counter, 75 s of patience, haggling by wheel.

**Staff.** Hire by phone, pick a main and a second task: counter, restock, prices, cards, scent, pack machine. Skill grows with use; a cash bonus lifts one day ([fan](https://gameplay.tips/guides/tcg-card-shop-simulator-employee-stats-leveling-and-usage-guide.html)). First ones are [too slow](https://steamcommunity.com/app/3070070/discussions/0/4849904631719164591) (fan). Ours: hire on the board at rank 3; second task, bonus and machine duty now exist in the sim.

**End of day.** Doors shut, stragglers finish, one key, report, next day (005). A reviewer dislikes [people lingering](https://www.thexboxhub.com/tcg-card-shop-simulator-review/). Ours: same; the bot waited 0 to 19 s over 30 days.

**By hand, by phone, meanwhile.** Hands: boxes, shelves, tags, till, packs, spray, furniture. Phone: orders, licences, hiring, expansion, bills ([fan](https://progameguide.pages.dev/posts/tcg-card-shop-simulator-guide-controls-prices-events)). The shop keeps running during packs; whether it does under the phone is **unverified**.

## 3. Why it satisfies, what annoys

- Each job is short, visible and ends with a full shelf, a paid customer or a turned card. A critic calls the [routine itself](https://www.vice.com/en/article/help-i-cant-stop-playing-a-game-where-i-have-to-spray-stinky-customers-while-selling-trading-cards) the exciting part; others name the shop [growing out of your own work](https://www.gosugamers.net/entertainment/news/79177-review-tcg-card-shop-simulator-is-easy-to-get-into-and-dangerously-hard-to-put-down).
- Tension comes from [juggling](https://www.lowyat.net/2026/407354/tcg-card-shop-simulator-review/) shelf, till and door; that review finds the middle game best and the first 20 days slow.
- Annoying: counting [coins](https://steamcommunity.com/app/3070070/discussions/0/4849904427678484021), slow first staff, slow pack opening, chasing smells, little guidance after the start, [no big milestones](https://nintendoworldreport.com/review/77361), slower levels late on.

## 4. Pacing

- A day is 13 real minutes. A crowd of about half the shop's capacity [waits at opening](https://gameplay.tips/guides/tcg-card-shop-simulator-overall-visits-per-day.html) and thins out if you dawdle; then one visitor every 4 to 10 s while there is room (fan).
- Level 7 on day 3 and 13 on day 7 in one [1.0 run](https://www.whisperofthehouse.com/tcg-card-shop-simulator/progression-guide); 21 after about [11 hours](https://steamcommunity.com/app/3070070/discussions/0/4852154959744106280) (fan). Expansion: early, one at $400 (same guide). First staff at level 10.
- Ours: 12-minute day; bot (3 seeds) at rank 5 or 6 on day 3, 10 to 12 on day 7; 42 to 63 visitors on days 1 and 2, of whom 4 to 7 come in the first hour, up from 0 to 3; first hire by rank 4; first module at rank 2 for $380.

## 5. Recent additions missing from our checklist

Hosted tournaments with a prize shelf (0.70); in-game camera; a second task, bonuses, empty-box storage and quick fill (0.65 to 0.66); give-away card box (0.65); wealthy buyers for graded cards and crouch (0.61); joining your own tournament and gift packs (1.0). All from the [patch](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=40&maxlength=0&feeds=steam_community_announcements) [posts](https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=3070070&count=12&maxlength=6000&feeds=steam_community_announcements). Nothing newer than 1.03 (28 Oct 2026) and its fixes was found.

## 6. Ranked gaps, by what a player notices in the first two hours

| # | Gap | File | Size |
|---|---|---|---|
| 1 | Handheld only reorders; let it open every console page anywhere | core/player.js, ui/stations.js, CONTRACT.md | Medium |
| 2 | Packs must open over the live shop. main.js expects `overlay`; opening.js did not have it on 28 Dec | cards/opening.js | Medium |
| 3 | Dead first hour | src/sim | **Done** |
| 4 | Loose change at the till | src/sim/market.js | **Done** |
| 5 | Keys for plus 10% and rounding at the tag; `sim.tidyPrice` and `sim.tidyCardPrice` are ready | core/player.js | Small |
| 6 | Duel table late: now rank 2 and in the goals (**done**). The guide still needs a step for it | ui/tutorial.js | Small |
| 7 | Too much floor dust | src/sim/customers.js | **Done** |
| 8 | Purifier too late: rank 8 and $480, now rank 5 and $300 | data/furniture.js | **Done** |
| 9 | Shoppers grab while you stock or reprice | src/sim | **Done** |
| 10 | First goals stopped early and had to be claimed | src/sim/goals.js | **Done** |
| 11 | Auto-next for packs, pausing on a good card | cards/opening.js, ui/menu.js | Small |
| 12 | A handful of up to 8 packs taken from a shelf | core/player.js, main.js, world/hand.js | Medium |
| 13 | Crew second task, day bonus, pack machine duty; needs buttons | src/sim/crew.js **done**; ui/tabs/place.js | Small |
| 14 | Take back one chosen chip | core/register.js, world | Small |
| 15 | Decor makes room for more visitors; duel winners get a pack | src/sim | **Done** |
| 16 | Hosted tournaments with your own prizes | src/sim, data/furniture.js, ui | Large |
| 17 | Toggle sprint and crouch; rename shop; camera; give-away box; light switch | several | Small each |

Chores to leave out: binning boxes by hand, sprayer refills, switching lights, storage for empty boxes.
