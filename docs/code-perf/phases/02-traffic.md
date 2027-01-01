# 02 - the traffic and the roads' rules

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

**State.** In hand since 2027-01-01 (an agent on a worktree): see STATE.md.
