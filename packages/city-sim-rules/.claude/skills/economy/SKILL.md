---
name: economy
description: The city builder's economy - what everything costs, makes, keeps and pays (numbers.js), who lives and works where, taxes, the treasury, a tick's books, upgrades' prices, the laboratory, what a building is worth on its card. Load before changing anything of city-sim-rules' economy, books, numbers, prices, card, citypopulation, cityjobs, cityresources, citystats or laboratory, a price, a tax, an upkeep, or the pins that hold them.
---

# The economy

What things cost, who lives and works where and the treasury: the game's, handed
to every world of it as `Logic` options `rules`. What the world asks of them, call
by call, and who asks: isometrica's skill `buildings`, rules.md. What a building
holds (`citizenCapacity`, `jobs`, `needsJobs` of its data), what it wants (a road, water) and
how long it takes to go up are the world's: citygen and the traffic go by them.

## Where (`src/`)

- `numbers.js` - every number: a building's by its code (`cost`, `made`, `keep`,
  `tax`), the ground's, a road's share of asphalt, an upgrade's. Imports nothing.
- `prices.js` - them by code, as resources (`costOf`, `madeBy`, `keepOf`,
  `taxOf`, `upgradeCost`); a variant goes by its type's. A code without a row
  throws as it loads. The catalogue's entry too.
- `economy.js` - the rules themselves: the object a world is given, `open` making
  a city's services, `costOf` with a road's material.
- `books.js` - a building's tick (`tick`: what it makes paid in, its keep taken),
  `income`, `budget`.
- `citypopulation.js`, `cityjobs.js`, `cityresources.js` (the treasury; what a
  city starts with), `citystats.js`, `laboratory.js` (`researchdirection`,
  `researchstate`) - a city's services.
- `card.js` - what a building goes without (`wantOf`, `wordFor`) and what it is
  worth, for its card (`describe`): the entry `/worth`.
- `resources.js` - sums of resources. Of them there is money alone (isometrica
  `core/resourcecode`).
- Nothing asks for it: `marketsrv.js`, and what of `books.js` reads a
  `requirement` (`gatherreq.js`) - no building has one.

## A tick

In the order the city's services are told of it (`order.test.js`): the
population moves - one leaves each house over its room, of the city and of each
part cut off; then as many come as the root of the room there is, or a hundredth
leaves - and pays its taxes; then each building, as it went up, is paid for what
it makes and charged its keep.

- People: each house keeps how many live in it (saved by its tile; an old save
  with a head count only fills the oldest first). The room there is: beds, while
  the house has its road and water, and, where its people work in town, jobs for
  them, handed to the oldest first. They come only while it is pleasant enough
  (Ecology), into the oldest; they leave out of the newest. A part cut off is no
  part of it: it pays nothing and loses one a tick till empty.
- Jobs are a count, not a reach: any citizen works anywhere, the oldest
  businesses fill first. Counted once a tick, and again once people are put back
  out of a save (`recount`).
- A business makes its `made` by who turned up for work and by its storeys
  (`Levels.share`); nothing with no road, no water, or cut off.
- Keep is charged while anybody lives in the city, for what is part of it.
- Money may go under: nothing stops for it but building.

## Must hold

- The tests hold what it comes to by value (this package's `CLAUDE.md`): a number
  changed and meant to be is changed in `fixtures/` too, as the failed test says.
- No `init` in `open`: who is told of a tick first is the world's (`City`).
- `resources.sub` and `subResource` of nothing differ where a city has no money
  written down: a save without any. Each is asked where it was.
- `prices.js`, `card.js` and what they import take in nothing of the world but its
  data and small files of its core (`levels`, `servicecode`, `buildingstate`): a
  page's first load has them in it, and no core.
- The screens show a price by `/prices` with no world yet, by `world.rules` once
  there is one.

## Not right, left as it is

- `laboratory.js` `research` throws (it calls what is a record); the game never
  asks for it. What the tests see of it goes round that.
- `citystats.js` tells a building with no price the maintenance of the one
  before it (a buffer not cleared); only `City#toJSON` asks, for a console.
- `marketsrv.js` trades in `Resources.money`, which is not there.
