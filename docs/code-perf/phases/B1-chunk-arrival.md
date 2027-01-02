# 01 - the ground read and meshed on the page's thread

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

- `chunkmesh.touched` 27,000 / 50,000 / 200,000: a chunk's every tile asked
  of `terrain.shapedHeight`, `ownInto`, `buildings.get`, `ambient.used` by
  its number, which Chrome boxes (audit, 9). Ask the chunk once of each, as
  `terrain.anyBare` does: the buildings by their regions
  (`Buildings#inRegion`), the shaped and the used by their own lists. Same
  answer, a fraction of the work.
- `woodAt`, `kindAt` (`core/woods.js`), `rockField`, `rockAt`, `slopeRocks`
  (`core/ambient.js`), `heat` (`core/climate.js`) 18,000-90,000 each: fractions
  boxed through `simplex.noise2D` and between them (rule 11: a typed
  scratch, or the noise asked for a row of tiles at once).
- `Terrain.tileCorners` and `gridCorners` 8,000-22,000: still an array for a
  caller that hands none; find the callers (`view3d/roads.js`, the pick).
- `terrain.bareSince`, an object by tile: `anyBare` lists its names. A Map
  is a save's shape (`core/persistence/regions.js`): with phase 05.
- `packages/ground/src/mesh.js` (`place`, `into`, `cornersOf`, `surface`) and
  `field.js`: the mesher of chunks with walls, 0.3-0.6 MB a walled chunk in
  arrays and a closure a vertex. Its triangles are hashed
  (`goldens/ground.json`): a rewrite to be done against that hash.
- `plantmodels.js`: 1.9 MB a plant's model first made (phase 06's).
- `shared/lru` `get` (a Map's delete and set), `shared/jobs` `ask`.
