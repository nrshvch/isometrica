---
name: citygen
description: Generated cities - packages/isometrica/src/citygen (tiny town, small town, Peepstown-size city, Peepsopolis), the city-sim menu rows that start them, and their check, npm run test:cities (packages/isometrica/fixtures/cities). Load before changing or debugging city generation, its layouts, placement, water, jobs balance or save output.
---

# City generation

A seed + a spot in the world -> a save (`core/persistence` snapshot format) a
game opens a new city on. Pure core/data code: no client, runs headless.

## Where

All in `packages/isometrica/src/citygen/` unless a path says otherwise:

- `index.js` - entry, `SIZES`, pipeline; the seeded RNG is `shared/random`,
  `fork(n)` per stage
- `ground.js` - world terrain + earthworks, `Ground(flat)`; `plan.js` - the
  planning grid (window round the site); `site.js` - site search (out to
  900, 3000, 9000 tiles of `near`; `spread` tried first, if given)
- `streets.js` - city/Peepsopolis streets, boulevards, roundabouts, square;
  `village.js` - small-town layouts and build-up; `hamlet.js` - the tiny
  town's (Peepsville's size)
- `grade.js` - road surfaces that meet, levelling
- `lots.js` - zones, palettes, strips of lots, civic, farms; `catalogue.js` -
  kinds of building off `data/buildings`
- `water.js` - pumps, towers; `balance.js` - jobs vs beds swaps; `names.js`;
  `save.js` - plan to save
- `packages/city-sim-rules/src/start.js` the sizes offered, a new player's
  first town; `apps/city-sim/src/ui/world/Hud.jsx` menu rows; `apps/city-sim/src/ui/session.js`
  `startGenerated` (seed + spot in sessionStorage over the reload, generated
  in `fromInitial`)
- `packages/city-sim-rules/tools/citytest.mjs` + `fixtures/cities/check.js` -
  headless test (the lab's bench was 2D, deleted in go3d step 08)
- Player-facing write-up: `apps/city-sim/docs/cities.md#generated-cities`

## Pipeline (`generate`)

Site (skipped with `flat`), streets (`layStreets` + boulevards + roundabouts +
square, or `layVillage`, or `layHamlet`), `grade`, `buildUp` /
`buildVillage` / `buildHamlet`, `water`, `balance`, name, `saveOf`.

Each stage takes its own `random.fork(n)`, so a change in one stage does not
reshuffle the others. Same seed + spot = same city; keep it that way (no
`Math.random`, iterate in deterministic order).

## Must hold (test:cities fails otherwise)

- Every road pair side by side meets level (`grade.js`), and the road graph is
  strongly connected for traffic, one-ways included (`check.js drivable`).
- Opened in the real core, no building is `cutOff`, `road` or `water`
  (`client/worth wantOf`). Aim for no `noWorkers`/`noJobs` either.
- Only offered buildings (`catalogue.js` skips hidden/deprecated).
- Nothing crosses the y 32767/32768 seam (see engine.md).

## Not right yet

On the Earth players stand on, some roads side by side do not meet and the
traffic cannot get everywhere: 6 of 40 first towns drawn as the game draws
them, 2 of 40 cities, on the core's noise none of 48. `grade` levels the ground
under a pair that does not meet, and `Ground#level` refuses: it drags every
neighbour to within one step, which on ground steeper than that (the noise has
none) moves too much, and by a shore would make land of sea. `grade` stops at
the first round that levels nothing. Three are held as they are by
`test:earth` (`known` in `fixtures/earth.js`).

## Testing

- `npm run test:cities` (root or city-sim-rules): 12 seeds x every size, real core.
  Flags, after `--`: `--size=tiny,town,city,metropolis --seed=N --seeds=N --at=x,y --map`.
  `--map` letters: `#` asphalt `%` cobble `:` gravel, arrows one-way, `~`
  water, `+` kept; `--earth`: the cities of `fixtures/earth.js` on Terragen's
  Earth (`npm run test:earth` runs it), each save held by its hash - a change
  meant to change cities puts the new ones in; buildings by kind (`check.js LETTERS`), anchor in caps.
- In-game: city-sim menu "New tiny town", "New random town/city", "New
  Peepsopolis".

## More

- [engine.md](engine.md) - engine facts the generator relies on (tiles, seam,
  facing, surfaces, one-way rules, water reach, jobs, save format, bench perf).
- [layouts.md](layouts.md) - what each size lays out and builds, zones,
  palettes, and how to add or tune a size.
