# A4 - the world's things in columns

**Not shown to pay yet.** All the world's objects are 1.4 MB and the tick
0.1-0.5 ms a frame at a town (REVIEW.md, 1 and 5); buildings, sites, works
and responders are 437 KB of code where a column's silent zero would stand
for a loud `undefined`. Old saves are not to be kept (STATE.md), so the
shape is free - but measure a city's size first (the tool this brief asks
for), and put in columns what is gone over in thousands. The stores by tile
are A3, and are worth it now.

## The brief as first written (2027-01-01)

**Why.** The tick and what is due by the clock (sites going up, works,
responders, fire, the economy, a save) run on the page's thread at a town's
size for nothing - 2 KB a frame measured - and at a city's size unmeasured.
`isometrica/core` is 431 KB with 9 typed arrays: the audit's problem 4.
The same code is the server's.

**Whose.** `packages/isometrica/src/core/{logic,buildings,building,sites,
works,responders,fire,burning,blast,clearing,networks,congestion,
persistence/**}.js`, `packages/city-sim-rules/src/**` (the tick, the
economy).

**First: measure.** Headless, no browser: a tool beside `test:cities` that
makes Peepsopolis (`citygen`), runs so many ticks and a save, and tells ms
and bytes a tick by who allocated (node's `--heap-prof` or the inspector's
sampling profiler), and the longest single call. Towns of three sizes, so
what grows with the city shows.

**What to look for.** Work for every building a tick where only some
changed; lists made by `filter`/`map` a tick; `JSON.stringify` to compare or
to key (15 in `core`, 25 in `city-sim-rules`); a save that writes the whole
city at once on the page's thread.

**What to do.** Only what the measurement names. Where a thing is many and
gone over every tick, columns (rule 4; `shared/typed`, `shared/records`) with
the object a view; where it is few, leave it.

**Held by.** `npm run test:core`, `test:cities`, `test:shares`, `test:earth`,
`npm test` (a game played by value, saves read back), `test:server`.

**Done when.** A tick's ms and bytes at three sizes are in the ledger before
and after, and the tick grows with what changed, not with the city.
