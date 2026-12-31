# terragen - a seed in, a world's heights out

Terragen: continents, coasts, mountains, mesas, fjords, rivers' valleys and
cliffs of a world 65,536 tiles a side, as heights in steps. It knows nothing
of what stands on them - no tiles, climate, city, view - and runs anywhere:
imports only `shared`, takes no global of a browser or of node
(`npm run lint` fails otherwise). The game's world, the lab's and the
workers' is `makeEarth()`: seed 1.

How it is made and why: the root skill `terrain` (`/terrain`), its state,
concept and rounds in `packages/isometrica/terrain/`.

## Map (`src/`, imported as `terragen/<name>`, by the name only)

- `earth` - `makeEarth({seed})`: the broad shape worked out once (4 s), then
  `height(x, y)`, a point function; `water`, `channel`, `dry`, `raw`,
  `probe` for the terrain program.
- `ground` - `makeGround(earth)`: heights at grid points, a `BLOCK` (64
  tiles) at a time, kept or handed in from a worker (`put`); `workBlock`.
- `cliffs` - how the ground leans at a cliff (`leanAt`, in the heights), and
  the noise walls are carved by (`carvedAt`, `cornerAt`, `patchAt`: used by
  whoever draws the ground, in no height).
- Inside: `world` (plates, coasts, relief, escarpments: `heightOf`),
  `massif` (mountains), `gullies`, `drainage` (where water runs), `lib`
  (noise, macro maps). Exported for the terrain program's rounds alone.

`lib` reads `TERRAIN_SEED`, and `earth` `DITHER`, from the environment where
there is one (through `globalThis.process?.`), for the terrain program's
tools.

What uses it: isometrica's `src/land` (the world put on it), `src/core`,
`view3d/world.worker.js`, `worldmap/map.worker.js`; and `packages/ground`,
its `cliffs` alone.

## What it promises

The same seed, the same heights: in every engine (`shared/detmath`, no
`Math.sin`), on every thread, in whatever order they are asked, for ever -
players' cities stand on them. A change of one height is another world.

## Pinned (`pins/`)

`npm test`, about 15 s. `pins.json` holds hashes of seeds 1, 2, 3, 7, 9 and
14, no tolerance: the whole world every 128 tiles, all the points of a block
of each kind of place (sea, coast, sea cliff, fjord, plain, river, hills,
scarp, mesa, mountains, the north, the world's rim; seed 9 has no mesa),
what else an Earth answers there, the cliffs' leans and carving; and `brinks`,
tiles of a river and of its bank side by side, where each of the water's bounds
decides (a blanket sample misses a small shift of them). Each place
is checked to be of its kind. A sample: `docs/restructure/tools/terragen-print.mjs`
prints more (two minutes), compared to `docs/restructure/BASELINE.md`.

A test here red and no other world wanted: the change is wrong. Not
`npm run pins`.

## When the world is meant to change

The owner's word first (skill `terrain`): saved cities find other ground
under them. Then, in one commit:

1. `npm run pins -w terragen` writes `pins.json` anew; a place no longer of
   its kind needs another block (`[bx, by]` in `pins.json`).
2. `npm run map:world -w isometrica-view` - the map made ahead (minutes; CI
   checks it).
3. What stands on seed 1's Earth: `packages/ground/fixtures`
   (`scenes.test.js`, `untouched.test.js`), isometrica's
   `src/land/land.test.js`, the pictures and hashes of
   `npm run test:3d`, play3d's golden (`-- --update`), looked at before they
   are kept.
4. The numbers of `docs/restructure/BASELINE.md` are then of the old world.

## Commands (here, or `-w terragen`)

- `npm test`, `npm run bench` (an Earth, a block), `npm run pins`.
