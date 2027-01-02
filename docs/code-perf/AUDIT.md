# The audit: what the code is made of, and where it costs

Taken at `1c7bdae` (`claude/ground-3d`), 2027-01-01. Two sources: a count of
the whole repository (`npm run code-perf:scan`) and a measurement of the game
(`npm run test:alloc3d`, seed 9, Chromium, a frame of 16 ms by a held clock).
A count says where to look; only a measurement says what costs.

## How it is written today

The surface is already of one piece: 8163 `var` and no `let` or `const`; 1117
prototype methods and 3 classes; 118 arrow functions, 79 of them in `ground`
and `terragen`. Nothing to unify there but those.

What differs, file by file and function by function, is how memory is used.
Inside functions, over 376 files (3.4 MB):

|                                                                   |                |
| ----------------------------------------------------------------- | -------------- |
| functions made inside functions                                   | 2991 (of 7006) |
| loops by a callback (`forEach`, `map`, `filter`...)               | 1567           |
| arrays handed back by a method (`map`, `slice`, `Object.keys`...) | 1256           |
| array literals / object literals                                  | 3347 / 1959    |
| `new` of something not a typed array                              | 810            |
| strings put together                                              | 1130           |
| typed arrays made                                                 | 682            |
| bit operations                                                    | 1344           |

By area (`code-perf:scan`; inner = functions in functions):

| area                    |  KB | inner | callbacks | makers | literals | typed | reading                                                                   |
| ----------------------- | --: | ----: | --------: | -----: | -------: | ----: | ------------------------------------------------------------------------- |
| isometrica/shared (gen) | 944 |   834 |       601 |    402 |     2430 |   140 | written as lists of boxes; runs when a model is first wanted              |
| isometrica-view/view3d  | 471 |   276 |       166 |    130 |      445 |   159 | two styles side by side: typed writers and pools, and closures round them |
| isometrica/core         | 431 |   285 |       208 |    184 |      458 |     9 | objects and Maps; almost no typed data                                    |
| shared                  | 216 |   162 |        25 |     34 |       98 |   176 | the model: typed, bitwise                                                 |
| isometrica-view/view    | 211 |   239 |       113 |     79 |      253 |    24 | tools and marks by callbacks; herds and fells are records                 |
| isometrica/traffic      | 197 |    69 |        38 |     46 |      194 |    13 | cars are records; the driving still hands back arrays                     |
| apps/city-sim           | 172 |   256 |        28 |     50 |      222 |     2 | React: its own way, cold but for a frame's hooks                          |
| city-sim-rules          | 140 |    50 |         6 |     11 |      163 |     0 | objects; a tick's work                                                    |
| ground                  | 105 |   169 |        92 |     71 |      184 |    23 | the store by callbacks, the mesher half typed                             |
| isometrica/citygen      |  91 |   151 |       116 |     59 |      264 |     7 | once a city: cold                                                         |
| terragen                |  84 |    55 |        12 |     27 |       80 |    32 | typed fields; glue by arrays                                              |
| world-sync              |  36 |    68 |         2 |      3 |       36 |    41 | typed; functions made for each replica                                    |
| engine                  |  42 |    21 |         1 |      9 |       28 |     8 | small, near the standard                                                  |

## What a frame allocates (the page's thread)

Bytes a frame, and the young collections in the phase (32-60 frames):

| phase                       | at `1c7bdae` | cold code counted out (warmed) |        now | collections then -> now |
| --------------------------- | -----------: | -----------------------------: | ---------: | ----------------------- |
| at rest                     |      345,952 |                        112,502 |     65,762 | 40 -> 1                 |
| panned slowly, ground there |      486,737 |                        102,540 |     93,722 | - -> 0                  |
| panned over new ground      |      686,188 |                        250,620 | to measure | - -> 134                |
| turned                      |      551,557 |                         88,701 | to measure | - -> 1                  |
| zoomed out and in           |    1,921,155 |                        605,457 | to measure | - -> 362                |
| panned far off              |    1,100,915 |                        637,768 | to measure | - -> 210                |

(The collections of the last column are the page's and its worker's
together, as the tool counted then: the page's alone are in the ledger.)

(The first column has what the later ones leave out: a farm's house painted
anew every 700 ms, 12 MB a time, and code not yet compiled boxing its
numbers. The tool has warmed each phase up since `692faf5`.)

Whose it is, bytes a frame, warmed, before the phases below:

|                                                                                     | at rest | new ground (pan near / zoom / pan far) |
| ----------------------------------------------------------------------------------- | ------: | -------------------------------------: |
| three.js `render` (its own)                                                         |  28,000 |                          28,000-39,000 |
| traffic and the roads' rules                                                        |  25,000 |                          18,000-49,000 |
| the view's frame (`view3d`, `engine`, `view`)                                       |  12,000 |                         66,000-207,000 |
| the world's ground read for a chunk (`core/terrain`, `woods`, `ambient`, `climate`) |     500 |                         85,000-407,000 |
| `shared/mesh` and the rest of a chunk's build                                       |       0 |                           8,000-24,000 |
| the game's screens (React)                                                          |   5,000 |                                  4,000 |

Not measured yet: the worker's thread (the ground and trees meshed there,
Terragen's blocks, the relief's shadow), the world's tick on a big city, a
model's first build, the tools under a drag, the server.

## Read with the review

`REVIEW.md` checked each of these (its section 3). They describe the code
truly; what they cost is another matter: the long frames are made of a
chunk's arrival and the start, which this audit - ordered by bytes a frame -
did not look at, and 1, 4 and 5 are not shown to cost what is said here.

## The main problems

Each is a class, with the place it was first seen.

1. **A result is a fresh array or object.** About 690 `return [...]` and `return {`
   in the game's code. `roadrules.edge()` a pair, `back()` a triple, a
   `SIDE_OF[dx + "," + dy]` looked up by a string made for it - for every car,
   every frame. `terrain.gridCorners`, `ambient.treeAt`, `woods.kindAt` the
   same for every tile of a chunk built: the 85-407 KB a frame over new
   ground is this.
2. **A function made where it is used.** 2991 inner functions; `forEach`
   with one written in place is the house's loop. A frame made five in
   `view3d` alone (the cast map's pass, the buildings' three, the felling's
   two) with nothing to go over.
3. **A cache that thrashes is worse than none.** `shared/gen/houses.js`
   kept 6 whole houses and `oldtown.js` keeps 4: with seven farms in sight
   each read painted a house anew - 12 MB every 700 ms, the one thing in the
   game that was a freeze by itself. What is read every frame must be kept by
   key for good.
4. **The world's data is objects.** `isometrica/core` makes 9 typed arrays
   in 431 KB; buildings, sites, works, responders, networks are objects in
   Maps and lists, gone over by callbacks, keyed here and there by strings
   (`JSON.stringify` 15 times in `core`; none in what `city-sim-rules` ships - its 19 are its tests'). The
   traffic's cars show the other way in the same package (records by
   region). It costs little at a town's size; it is what a tick is made of
   at a city's.
5. **Scratch made a call.** 107 typed arrays made inside functions in
   `shared/gen`, 164 in `view3d`: some are the model itself, made once;
   some are working room made again for every chunk or model (writers,
   corner lists, masks).
6. **Work done again though nothing changed.** The shadow pass's program
   looked up twice a frame (9 KB); a timer made and dropped for every frame
   the camera moves; the HUD's strings formatted every tick to find they are
   the same; `herds.penned` a `JSON.stringify` a farm a read.
7. **Fractions boxed between functions.** Small numeric helpers
   (`topAt`, `toSegment`, `heightAt`) called with fractions and giving one
   back: 12 bytes each way when not put inline. A few KB a frame each; worth
   it only where measured.
8. **A class's fields set late.** `CarAgent` had fields added after its
   constructor, over defaults on the prototype: its shape was many, and every
   fraction read from or written to it was boxed - 17 KB a frame for 106
   cars, gone by setting every field in the constructor in one order (rule
   9). Way points are still made as two different literals
   (`traffic.js`), and `Driver.step` falls out of compiled code for it.
   The same is to be looked for wherever an object is made in two places.
9. **A tile's number is boxed in Chrome by what keeps it.** A tile is
   `(y << 16) ^ x` (`Terrain.convertToIndex`): for y of 16384 and more -
   three quarters of the world - it is past the 31 bits Chrome keeps a whole
   number in without the heap. Measured by the review (REVIEW.md, 2): 12
   bytes when handed to a function not put inline, asked of a Set, used as a
   plain object's key (36 past row 32767: a string too) or kept in a field
   that has held a `null`; nothing asked of a Map, in a typed array, or in a
   field of numbers alone. Node boxes none of it: a headless measurement
   does not see it. `chunkmesh.touched`'s 200 KB a frame panned far is this:
   half of it `terrain.anyBare`'s own loop, `bare[row ^ x]` on a plain
   object for each of a chunk's 3,136 tiles, the rest a box a tile for
   `byTile[idx]` and `Set.has`. (`byTile` as a Map alone moved nothing for
   that reason; this audit first said a Map boxed too, and held `anyBare`
   up as the model - both wrong.)
10. **The tile's number stays; the stores that box it go** (phase A3):
    `buildings.byTile`, `ambient._usedTiles`, `terrain.bareSince`,
    `clearedTiles` as typed grids by chunk with a count each. An int32 is
    the right key for a Map and an `Int32Array`; numbering tiles another
    way would touch about 370 places in 40 files for nothing measured, and
    `>>> 0` on a tile makes it worse.
11. **One stream of chance for everything.** The traffic draws from
    `Math.random` (21 places in `traffic/cars.js`), and so does three.js for
    every object's id: a mesh more or less made moves every car after it.
    Harmless to a player; it is why `test:same3d` gives three a stream of its
    own, and a thing to put right where the world's chance is seeded (the
    core's one clock and seeded chance: skill `buildings`).

12. **Nothing holds the line.** Lint kept who may import whom and nothing of
    how a function is written; no test said what a frame allocates. Each
    refactor could - and did - bring a closure or a literal back.

## What follows

The order of the phases is not this audit's any more: `STATE.md` has it, by
what the review measured the long frames to be made of.
