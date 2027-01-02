# B6 - the traffic

**Where it stands.** After its first pass the traffic is 0.5 ms of a
frame's 3.1 ms of script at rest, 2-4% of the long tasks (REVIEW.md, 1):
what is left below is worth doing for the steady frame and the battery,
after B1-B5. Its headless figure (189 -> 22 KB) was node's, which does not
box what Chrome does.

## The brief as first written (2027-01-01)

**Why.** 25 KB a frame at rest and 18-49 KB moving, every frame of every
player with a town in sight: after three.js's own the largest part of a
frame at rest.

**Whose.** `packages/isometrica/src/traffic/**`,
`packages/isometrica/src/core/{roadrules,roadgraph,surface,responders,
tileiterator,construction}.js`, `packages/city-sim-rules/src/city/cityroads.js`,
`packages/shared/events`, `packages/world-sync/schedule`.

**What was measured** (bytes a frame at rest): `Traffic.tilesAlong` 6,000,
`Traffic.frame` and `index` 4,500, `CarAgent.findWay` 2,100, `Driver.scan`
1,800, `crossingAhead` 1,500, `Driver.junctionAhead` 1,200, `Driver.step`
1,100, `nextTo`/`canDrive`/`edge` (`roadrules.js`), `alongside` and `reaches`
(`cityroads.js`) 1,500.

**What to do.** `roadrules.edge()` gives a fresh pair and looks a side up by
`dx + "," + dy`, `back()` a fresh triple: results into what the caller hands,
the side by a number. `tilesAlong` and the driver's looks ahead fill a list
kept by the driver. `cityroads.alongside` an object as a set and a closure a
building a tick. Mark `@hot` what runs a car a frame.

**Held by.** `npm run test:traffic`, `test:cities`, `test:core`,
`test:shares`, `test:earth` (towns driven, by value), `npm test`,
`test:same3d` (the cars are where they were: the traffic draws from
`Math.random`, so one draw more or less moves every car after it).

**Done when.** At rest the traffic is under 5 KB a frame, or what is left is
named in the ledger with why.

**State.** The first pass is in (2027-01-01, nine commits from `4d6ef10`'s
pick on): `test:traffic --seeds=4 --verbose` and the digests of every car of
four towns the same bytes as before. Headless, 106 cars: 189,305 -> 22,696
bytes a frame, 1.70 -> 0.49 ms. In the game at rest the traffic is about 8 KB
a frame of 51 (was 25 of 81).

**Left.**

- Way points are made as two literal shapes (`traffic.js`: with and without
  `li`, `lo`), and `Driver.step` falls out of compiled code for it (139
  times in 12,000 frames), boxing its numbers till compiled again: 7 KB a
  frame headless. One shape; it is the way's data model.
- `Driver.scan`, `onWay`, `Driver.junctionAhead`, `Driver.here` 0.5-2.8 KB
  each in the game: the tile's number boxed (audit, 9).
- `core/buildings.js` `Buildings#get` behind `modelOf`: 1-1.5 KB (phase A3's
  file).
- A route planned (`pickDestination`, `route`, `tileWaypoints`, `planLanes`,
  `neighbours`): 3 KB a frame for 106 cars, a route at a time.
- `Traffic#grant`'s holder record, one a car a junction tile: a free list
  fed by `release`.
- `world-sync/interest` `settle` 0.9 KB a frame (phase B9's).
