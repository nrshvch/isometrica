# B1 - a chunk arriving: its work on the page's thread

**Why first.** The long frames while the camera moves are a chunk's arrival
worked on the page's thread, not garbage collected (REVIEW.md, 1): with the
processor four times slower, panned near, 69 of 120 frames' tasks are over
16 ms and 14 over 50, the worst 135 ms; panned far 105 and 14 of 100, the
worst 268 ms. Of the time in the tasks over 16 ms:

| what                                                                      | pan near | pan far |
| ------------------------------------------------------------------------- | -------: | ------: |
| bounding volumes (`engine/three/chunkbatch.js:47`, three passes a vertex) |      27% |     20% |
| GL calls (`bufferData`, `texSubImage2D`)                                  |      13% |     13% |
| `view3d`'s own (`lot`, `celled`, `touched`, `apply`)                      |      14% |     11% |
| a stand-in's heights on the page (`stand` -> `roughOf` -> terragen)       |       1% |     14% |
| collections                                                               |       6% |      2% |

**To do, in this order** (each measured before and after by T1's tool):

1. Bounds handed over with the vertices: worked out where the chunk is
   meshed (the worker, or the page for a touched chunk) in one typed pass,
   set on the geometry, three's two calls gone. Held: the same box and
   sphere as three's to the bit (a unit test on a chunk's numbers), since a
   different one is another thing culled.
2. A stand-in's heights off the page's thread (the worker has the Earth), or
   under a budget of ms a frame.
3. A touched chunk's trees and a plant's model first built - the worst
   frames (31 ms here, 135 at four times slower): B2.
4. `touched` asked of a chunk's counts, not of each tile: A3.
5. `celled`'s copy of the indices.
6. What is left of the first pass, below.

**Done when.** At four times slower no task over 50 ms panned near or far,
and the count over 16 ms halved; `test:same3d` the same bytes.

## The brief as first written (2027-01-01)

**Why first.** Over new ground a frame allocates 250-640 KB, the most there
is: it is what is felt while panning and zooming. At rest the same code
allocates nothing. (The 130-360 collections a phase first written here were
the page's and the worker's together: the ledger.)

**Whose.** `packages/isometrica/src/core/{terrain,woods,ambient,climate}.js`,
`packages/isometrica-view/src/view3d/{chunkmesh,fieldmesh,ground,treemesh,
plantmodels,trees,standin,shade,shadefield,remote}.js`, `packages/shared/mesh`,
`packages/shared/detmath`, `packages/ground`, `packages/terragen/src`.

**What was measured** (bytes a frame, pan near / zoom / pan far, by the
function that allocated): `woodAt` and `kindAt` (`core/woods.js`),
`rockField`, `rockAt`, `treeAt` (`core/ambient.js`), `gridCorners`,
`getResource`, `getGridPointHeight` (`core/terrain.js`), `heat`, `zoneAt`,
`patch` (`core/climate.js`), `touched`, `roughOf`, `put`
(`view3d/chunkmesh.js`), `put`, `find` (`view3d/treemesh.js`), `addTurned`,
`addBox` (`shared/mesh`), `apply` (`view3d/ground.js`).

**What to do.** Problem 1 of the audit, a tile at a time: what a tile is
asked (its corners, its tree, its stone, its kind) written into what the
caller hands over, keys whole numbers, the chunk's working room made once and
grown. Mark `@hot` what runs a tile or a vertex.

**Held by.** `terragen`'s pins and `npm run test:earth` (the heights and
what stands on them by value), `npm test`, `npm run test:3d` (the ground's
triangles counted and hashed), `test:same3d`, `test:pan3d -- --brief` (chunks
and triangles at rest the same). A pin, a hash or a golden is never written
again to pass.

**Done when.** pan near, zoom and pan far are measured again and the
functions above are gone from the first screen of `test:alloc3d`; what is
left is named in the ledger with why.

**State.** The first pass is in (2027-01-01, ten commits from `e2c1308`'s
pick on): results by hash the same as before, old code against new, for a
chunk's ground, its stand-in, its trees at four levels, the Earth's heights
and all 58 plant models. Over new ground: pan near 251 -> 204 KB a frame, zoom 605 -> 470, pan far
638 -> 617.

**Left, by what it costs now** (bytes a frame, pan near / zoom / pan far):

- `chunkmesh.touched` 27,000 / 50,000 / 200,000: half `terrain.anyBare`'s
  loop over a plain object, half a boxed tile for `byTile` and a Set
  (REVIEW.md, 2). It is phase A3's: the stores as typed grids with a count.
- `woodAt`, `kindAt` (`core/woods.js`), `rockField`, `rockAt`, `slopeRocks`
  (`core/ambient.js`), `heat` (`core/climate.js`) 18,000-90,000 each: fractions
  boxed through `simplex.noise2D` and between them (rule 11: a typed
  scratch, or the noise asked for a row of tiles at once).
- `Terrain.tileCorners` and `gridCorners` 8,000-22,000: still an array for a
  caller that hands none; find the callers (`view3d/roads.js`, the pick).
- `terrain.bareSince`, an object by tile: `anyBare` lists its names. A Map
  is a save's shape (`core/persistence/regions.js`): with phase A3.
- `packages/ground/src/mesh.js` (`place`, `into`, `cornersOf`, `surface`) and
  `field.js`: the mesher of chunks with walls, 0.3-0.6 MB a walled chunk in
  arrays and a closure a vertex. Its triangles are hashed
  (`goldens/ground.json`): a rewrite to be done against that hash.
- `plantmodels.js`: 1.9 MB a plant's model first made (phase B2's).
- `shared/lru` `get` (a Map's delete and set), `shared/jobs` `ask`.
