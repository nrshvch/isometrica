# 17-ground, part 2 - the library, `isometrica/src/ground/`

The core keeps its ground in the store (part 5: `Terrain#store`); the view does not use the mesh yet. Imports `shared` and terragen's `cliffs`, `shape` only (lint); no core, view or three.
New in `shared`: `rows` (sparse rows by key, laid over another, a digest); `voxel` `surface` takes a `pick` (leave a quad out, tag it).

## API (`index.js`)

- `new Ground(base, {slope})`: `base(x, y)` the generator's height at a grid point, steps. Tiles and points go by the core's number.
- Shapes: `box(x0, x1, y0, y1, from, to)`, `ball(x, y, h, r)` (h in steps, r in tiles, on a grid point), `slab(x, y, lo4, hi4)`; null when not whole numbers.
- `plan([[DIG | HEAP | FILL, shape], ...])` -> `{tiles, spans, sides}` or null; `after(plan)` an overlay; `apply(plan)` -> tiles touched.
  Both also take the core's plans as they are: `{points, own, lean, tiles}`. FILL gives rock back up to the top as shaped, HEAP goes over it.
- `surfacesOf(tile)` / `columnAt(x, y)`: from below; `cornersAt`, `ownAt`, `heightAt`, `plain()`, `isDug(x0, y0, x1, y1)`.
- `save()` / `load(rows)`: `points, own, lean, spans, sides`, each `[tile, ...]`, undefined when none; `digest()` kept as it changes; `isBare()`.
- `meshOf(ground, x0, y0, w, h, {seed, colours, stands, day, always})`: today's arrays, `cast`, `hem`, and `marks` where anything is dug; null: the tiles' mesh.
  `stands(x, y, floor)`: floor null for the ground, else the four corners. `daylight(ground)` makes a `day`. `broken` says if a chunk needs it; `crownAt` for the tiles' mesh's skirts.
- Rows: a span is `[kind 0 dug | 1 heaped, lower 4 corners, middle, upper 4, middle]`: a bound of 32767 is the top itself, a middle is in half steps, -32768 the split's own.
  A side is `[step, x, y in quarters, how far out in 1/16 tile]`; the last settles two balls over one line in any order.

## Measured (vitest bench, shared 4 cores, chunk 35136, 32880, mean ms)

| chunk, 48 x 48              | today | library |     | store                             | ms      |
| --------------------------- | ----- | ------- | --- | --------------------------------- | ------- |
| untouched, a cliff          | 16.3  | 11.4    |     | a tile planned among 300 dug      | 0.03    |
| a tunnel of 40 tiles        | -     | 12.4    |     | after a plan, a tile asked        | 0.02    |
| 300 tiles dug               | -     | 16.1    |     | a chunk's 2304 tiles asked, 0/300 | 0.8/1.3 |
| 500 tiles on corners of own | 47    | 31      |     | a ball planned, radius 3 / 8      | 1.6/20  |

## Not as today

- Untouched and shaped ground: nothing, array for array (13 real chunks on two Earths; 120 chunks the core's `planMoves` + `weather` pulled).
- Dug rock is lit flat, true to its slope, marked `[255, daylight, floor, dry]`; its walls carved, no straight mouths (`mouthsOf`, `cutOut` have no part here).
- A grid point set back to the generator's height is dropped (`gridPoints` keeps it).

## Not as the prototype

`wall`, `ceiling`, `pits`, `untouched`: every chunk's hash. `place`: 7 of 9; in two chunks 20 triangles for its 22 (`fixtures/prototype.json` lists them):

- where balls overlap a corner is the further of the two (its: the first written), or a dig would depend on order and raise a corner;
- a wall's foot goes in under rock only where that rock itself is a storey high (its: anything over it);
- one rectangle is cut along the other diagonal, the same surface.
- Not in any scene of its: heaping lowers no corner; a ceiling's middle is rounded down (B2); sideways points are whole steps kept, not worked out;
  balls off the grid are refused.

## The integration must know

- **A lowered top and one dug open are two forms of one look**: `own`/`points` are what is shaped, a span what is dug. Shaping a tile that is
  dug open moves the ground that was there, not the floor one sees: the core has to say which is meant (the game digs none open today).
- `apply` checks nothing: sea level, overlaps, `ROOM`, what stands there are the core's. A top lowered into a hollow opens it.
- After an edit chunks within 2 tiles are stale, by daylight 6. `ledge` is drawn where the top is `own`; tiles next to spans have it in the field too.
- `marks` needs an attribute in `chunkbatch.js` `geometryOf`; a chunk without them reads 0, 0, 0, 1 there. A mark is on the facet, not the tile.
- Loose ends: a tile on corners of its own whose edge crosses a tunnel's leaves a slit (1 of 1,600 random scenes of boxes and pulls, 4 of 1,600 with balls;
  17 and 10 more have edges met by a point between, no gap).
- Triangles go through each other (over 0.01 tile; how far not measured) where balls meet uneven ground - one dug in a steady slope 13 of 40 random
  ones, heaped on rolling ground 12 of 25 - or another ball (4 of 25), and where a roof tapers to nothing on uneven ground (2 of 40 boxes). A ball or boxes alone: none on
  level ground or by a cliff; none in the prototype's scenes, nor open edges in 60 worlds of tunnels under shaped tiles. The prototype's rules, untried there.
- A ball of 8 keeps 3,008 side rows: pack them before a brush is offered.
- Dead once it is in: `view3d/{solidmesh,ledge,carve,hollowmesh}.js`, `terragen/solid.js`; `Terrain`'s `own`, `lean`, `after`, `plain`, `gridCorners` can go by it.
