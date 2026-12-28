# 003 Economy research (Ledger)

Checked 28 Dec 2026. Mostly fan guides and datamines, not official; version noted where it matters. "Derived" = my arithmetic.

## 1. Features

- **Day:** opening hours, then new arrivals stop, the clock freezes and stragglers finish. Restocking and pack opening can continue.
- **Progress:** XP raises shop level; level gates licences, furniture, staff and expansions, each then bought with cash. Licences come as small-box then large-box versions of the same item.
- **Pricing:** wholesale cost and market price move separately. Player sets each price; buying chance falls in steps with markup.
- **Customers:** random wallet, some carry a target list, most browse. They leave after failed attempts, a full bag or bad smell. Lines: one player says shoppers [never quit a queue](https://steamcommunity.com/app/3070070/discussions/0/4700161192389924600/); queue patience otherwise unconfirmed.
- **Checkout:** scan items, then [return change or key the total into a card terminal](https://www.gametruth.com/guides/tcg-card-shop-simulator-walkthrough/). [Too much change blocks the sale](https://steamcommunity.com/app/3070070/discussions/0/4849903998511944541/) until corrected.
- **Staff:** nine hires, set to register, shelves, pricing, scent refill or pack machines; [skills level to 10, plus three daily pay boosts](https://gameplay.tips/guides/tcg-card-shop-simulator-employee-stats-leveling-and-usage-guide.html).
- **Reviews (v1.07):** price, stockouts, smell, fiddly change and darkness move stars. Stars affect tables and tournaments, [not sales or footfall](https://deilru.com/tcg-card-shop-simulator-customer-review-guide/). Older guides disagree.
- **Tables:** seated pairs pay by time; the chosen format nudges single-card prices.

## 2. Numbers

| Item | Value | Source |
|---|---|---|
| Starting money | unconfirmed | none found |
| Day | 8:00–21:00, 13 real minutes | [visits](https://gameplay.tips/guides/tcg-card-shop-simulator-overall-visits-per-day.html) |
| Arrivals | every 8s, falling to 4s; about 221/day maximum | [visits](https://gameplay.tips/guides/tcg-card-shop-simulator-overall-visits-per-day.html) |
| Customers at once | 3 at start | [count](https://deilru.com/tcg-card-shop-simulator-customer-count-guide/) |
| Late cap | 28 before decor | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| XP to next level | 250 + 200(L−1) + 10(L−1)²; L30 = 14,460 | [levels](https://tcgcardshop.wiki/levels/) |
| Sale XP | 4/item + bulk + level bonus; 10/single | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Licences | $50 (L2), $300 (L5), $2,000 (L20), $7,500 (L50), $10,000 (L70), $20,000 (L80) | [1.0 list](https://www.treyexgaming.com/?p=17335) |
| Starter pack | cost $1.50–1.95, market $2.25–3.90 | [market](https://steamcommunity.com/sharedfiles/filedetails/?id=3342675597) |
| Daily price move | 40% chance, up to ±2%; limits −80%/+200%; crash or spike possible past ±25% | [market](https://steamcommunity.com/sharedfiles/filedetails/?id=3342675597) |
| Buy chance by markup | −20%: 100; 0: 90; +10: 75; +20: 60; +30: 45; +40: 15; +50: 5; above +60: 0 | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Wallet | $20 to 100 + 100×level + 250×expansions; 4.7% carry up to 2×, 0.3% up to 4× | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Target-list shoppers | 5% early, 60% at L70+ | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Smelly arrivals | 2% + level/2, cap 17%, +5% at night; each adds 15% leave chance nearby | [customers](https://steamcommunity.com/sharedfiles/filedetails/?id=3338043205) |
| First hire | L10, $500, $50/day, 3.8s scan, 2.45s restock | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Best cashier | L25, $2,400, $400/day, 1.2s scan | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| Last hire | L45, $10,000, $700/day, 1.3s scan, 0.5s restock | [formulas](https://tcgcardshopsimulator.wiki.gg/wiki/Mechanics_and_Formulas) |
| All nine | $3,400/day | [staff](https://www.simmaven.com/tcg-card-shop/guides/employee-automation/) |
| Rent | $50/day; +$20 to +$100 per expansion; back lot +$150, then +$60 each; $2,760 maximum | [bills](https://tcgcardshopsimulator.wiki.gg/wiki/Bills) |
| Electricity | $1/real minute lit, +$0.25 per expansion, $4 per till | [bills](https://tcgcardshopsimulator.wiki.gg/wiki/Bills) |
| Unpaid bills | auto-deducted after 14 days, even into debt | [bills](https://tcgcardshopsimulator.wiki.gg/wiki/Bills) |
| Shop expansions | 30, $300 (L2) to $26,400 (L73) | [1.0 list](https://www.treyexgaming.com/?p=17335) |
| Warehouse lot | $5,000 (L15), then 14 at $1,000–34,150 | [1.0 list](https://www.treyexgaming.com/?p=17335) |
| Table events | 12 formats; host $0–700/day, fee $7–45, unlocked by 0–5,000 games played | [events](https://tcgcardshop.wiki/tournaments/) |
| Income, L27, day 74 | $4,200 revenue, $900 bills | [thread](https://steamcommunity.com/app/3070070/discussions/0/6757179594729379718) |
| Income, L42 onward | $10–16k revenue, $4–8k profit | [thread](https://steamcommunity.com/app/3070070/discussions/0/4700161643034775412) |
| Early pace (1.0) | L7 day 3, L13 day 7 | [progress](https://www.whisperofthehouse.com/tcg-card-shop-simulator/progression-guide) |
| Late pace (2024) | L46 day 91 (40–50h); L55 day 205 (108h); L108 day 495 | [thread](https://steamcommunity.com/app/3070070/discussions/0/6757179594730664550) |

Conflict: full-size electricity is $8.50/min ([bills](https://tcgcardshopsimulator.wiki.gg/wiki/Bills)) or $12.50/min ([guide](https://gameplay.tips/guides/tcg-card-shop-simulator-electricity-bills-guide.html), derived).

## 3. What players love

- [96% positive (English Steam reviews)](https://store.steampowered.com/app/3070070/TCG_Card_Shop_Simulator/): the early-to-mid climb, where [each licence and expansion feels earned](https://www.lowyat.net/2026/407354/tcg-card-shop-simulator-review/).
- Pack opening and collecting ([37% of review mentions](https://vaporlens.app/app/3070070/tcg_card_shop_simulator.md)); cosy pace.
- Juggling till, shelves and crowd before hiring.
- Open-or-sell-sealed as a real choice.

## 4. What players dislike

- **Grind:** length comes from [rising XP needs, not deeper systems](https://player.gg/curators/gamingsanctum/posts/tcg-card-shop-simulator-review-bigger-better-but-still-too-grind-heavy); [5+ days per level in the late 40s](https://steamcommunity.com/app/3070070/discussions/0/4849903793440986431/?l=english).
- **Empty late game:** staff run everything, money piles up, [only reordering remains](https://steamcommunity.com/app/3070070/discussions/0/581680338186705622/).
- **Costs bite early, vanish later** ([thread](https://steamcommunity.com/app/3070070/discussions/0/6757179594729379718)).
- **Staff:** slow walkers, one box at a time, [ignore part-used boxes; seven stockers still fall behind](https://steamcommunity.com/app/3070070/discussions/0/603044859897881391/).
- **Repricing:** [20–30 clicks every morning](https://steamcommunity.com/app/3070070/discussions/0/4849903793442153277).
- **Smell:** funny once, then [constant interruption](https://steamcommunity.com/app/3070070/discussions/0/4852154959745490456); some find it insulting.
- **Lag** [as shops grow](https://vaporlens.app/app/3070070/tcg_card_shop_simulator.md); customers stuck on pathing.

Reddit blocks automated access, so it is not covered.

## 5. Recommendations for Holo Harbor

1. **Short, dense ladder.** About 30 ranks, none over 25 minutes, each adding a new decision. First hire by rank 4. No duplicate "bigger box" licences.
2. **Price by rule.** From day one: category rules (market + X%, auto-round), with buy chance shown live on a smooth curve. Sealed stock moves weekly; singles move daily with announced causes such as ship arrivals.
3. **Staff that think.** Carry several boxes, empty part-used ones first, serve the emptiest shelf first, show why they are idle. Make each tier visibly faster. Test: three staff keep a mid-size shop stocked.
4. **Late game with stakes.** Different ships bring different crowds; add timed contracts, a rival, and a prestige move to a new station. Scale costs to hold bills near 35–50% of gross profit.
5. **Readable customers, fair failure.** Visible patience (about 60s, slower when the line moves), a stated reason for every walkout, and a nightly lost-sales report. Replace smell with air quality, fixed for good by ventilation. Offer a loan before debt can lock a save.
