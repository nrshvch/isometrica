# 17-ground, part 2 - the library, `packages/ground/`

The core keeps its ground in the store (part 5: `Terrain#store`), the view draws by the mesh (part 6: `view3d/fieldmesh.js`). Imports `shared` and `terragen/cliffs` only (lint); no core, view or three.
New in `shared`: `rows` (sparse rows by key, laid over another, a digest); `voxel` `surface` takes a `pick` (leave a quad out, tag it).

## API (`ground`; the mesh: `ground/mesh`)

- `new Ground(base, {slope})`: `base(x, y)` the generator's height at a grid point, steps. Tiles and points go by the core's number.
- Shapes: `box(x0, x1, y0, y1, from, to)`, `ball(x, y, h, r)` (h in steps, r in tiles, on a grid point), `slab(x, y, lo4, hi4)`; null when not whole numbers.
- `plan([[DIG | HEAP | FILL, shape], ...])` -> `{tiles, spans, sides}` or null; `after(plan)` an overlay; `apply(plan)` -> tiles touched.
  Both also take the core's plans as they are: `{points, own, lean, tiles}`. FILL gives rock back up to the top as shaped, HEAP goes over it.
- `surfacesOf(tile)` / `columnAt(x, y)`: from below; `cornersAt`, `ownAt`, `heightAt`, `plain()`, `isDug(x0, y0, x1, y1)`.
- `save()` / `load(rows)`: `points, own, lean, spans, sides`, each `[tile, ...]`, undefined when none; `digest()` kept as it changes; `isBare()`.
- `meshOf(ground, x0, y0, w, h, {seed, colours, stands, day, always})`: today's arrays, `cast`, `hem`, and `marks` where anything is dug; null: the tiles' mesh.
  `stands(x, y, floor)`: floor null for the ground, else the four corners. `daylight(ground)` makes a `day`. Inside: `broken` says if a chunk needs it; `crownAt`: how low a skirt may hang over a hollow.
- Rows: a span is `[kind 0 dug | 1 heaped, lower 4 corners, middle, upper 4, middle]`: a bound of 32767 is the top itself, a middle is in half steps, -32768 the split's own.
  A side is `[step, x, y in quarters, how far out in 1/16 tile]`; the last settles two balls over one line in any order.

## Measured (vitest bench, shared 4 cores, chunk 35136, 32880, mean ms)

| chunk, 48 x 48              | today | library |     | store                             | ms      |
| --------------------------- | ----- | ------- | --- | --------------------------------- | ------- |
| untouched, a cliff          | 16.3  | 11.4    |     | a tile planned among 300 dug      | 0.03    |
| a tunnel of 40 tiles        | -     | 14.8    |     | after a plan, a tile asked        | 0.02    |
| 300 tiles dug               | -     | 16.1    |     | a chunk's 2304 tiles asked, 0/300 | 0.8/1.3 |
| 500 tiles on corners of own | 50    | 37      |     | a ball planned, radius 3 / 8      | 1.6/20  |

## Not as today

- Untouched and shaped ground: nothing, array for array (13 real chunks on two Earths; 120 chunks the core's `planMoves` + `weather` pulled).
- Dug rock is lit flat, true to its slope, marked `[255, daylight, floor, dry]`; its walls carved, no straight mouths (`mouthsOf`, `cutOut` have no part here).
- A grid point set back to the generator's height is dropped (`gridPoints` keeps it).

## Not as the prototype

`wall`, `ceiling`, `pits`, `untouched`: every chunk's hash. `place`: 7 of 9; in two chunks 68 triangles for
its 84, each by a spot that `fixtures/prototype.json` names with its reason (`why`; `make.mjs` stops at one that has none):

- where a ceiling, or a floor, has one vertex with the ground's top beside it, the top has its height (its: the flat one's): six spots, the notch
  in the grass at 35138, 32888 among them;
- a cliff's wall is carved as if nothing were dug behind it; a tunnel's wall a tile behind that not at all; ground nobody dug open is not moved to a
  ball's round;
- where balls overlap a corner is the further of the two (its: the first written), or a dig would depend on order and raise a corner;
- a wall's foot goes in under rock only where that rock itself is a storey high (its: anything over it);
- one rectangle is cut along the other diagonal, the same surface.
- A brow is of the ground under the air there, not of the column's top (`browOf`): a cliff under a slab stays as it was untouched.
- Not in any scene of its: heaping lowers no corner; a ceiling's middle is rounded down (B2); sideways points are whole steps kept, not worked out;
  balls off the grid are refused.

## The integration must know

- **A lowered top and one dug open are two forms of one look**: `own`/`points` are what is shaped, a span what is dug. Shaping a tile that is
  dug open moves the ground that was there, not the floor one sees: the core has to say which is meant (the game digs none open today).
- `apply` checks nothing: sea level, overlaps, `ROOM`, what stands there are the core's. A top lowered into a hollow opens it.
- After an edit chunks within 3 tiles are stale, by daylight 6. `ledge` is drawn where the top is `own`; tiles next to spans have it in the field too.
- `marks` are an attribute (`chunkbatch.js` `geometryOf`); a chunk without them reads 0, 0, 0, 1 there. A mark is on the facet, not the tile.
- A ball by a tile on corners of its own: its walls stand straight on the lines the ledges draw to, and go 3/4 of a tile at most one line past them.
  Such a tile is read three tiles off then, else two.

## Ground nobody dug open

- **It is drawn as it was**: every top's triangle, its normals and colours, is the untouched mesh's. Random tunnels the core's check allows, tops not so
  before / now: rolling 88 of 200 scenes / 0 of 300, pulled by hand 92 of 200 / 0 of 300, by a cliff 84 of 200 / 0 of 300 (at mouths too: only walls differ), level and pulled 2 of 200 / 0 of 300. `dug.test.js` has 24 of each and the place it was found at.
- How: the field has one vertex a cell, and a tunnel's flat ceiling won it from ground that leans (up to 2.9 steps, not one: heights further apart met in
  a cell too). Now the tops in a cell alone say where it is, and it is moved sideways and lit as if nothing were under it (`mesh.js` `wholeAt`). The
  ceiling goes along: up or down to the top beside it, its own roof thinner by that, to nothing at the least.
- One vertex for other pairs: **a heap's top and a ceiling** - the heap's, the same way; **the floor of a pit and the ground beside it** - the ground's;
  **a floor and a ceiling of two hollows** - what stands on it, then the flat one, then the most of a height; flat blocks in one cell are at one height, so
  only floors that were moved to a slope are off, by under a step; **two tops** - as untouched. A ceiling is never over its own rock.
- Normals: of the tops alone (a tunnel close under slanting ground turned some upside down); beside something dug at the same height that is not level
  with all four tiles the ground is lit flat, as before. Colours go by place, not by height: nothing under the ground is in them.
- A wall between two tops nobody dug is not marked as dug any more, whatever its height.

## Closed, and what goes through what

- **No hole** in 16,000 random scenes (pulls, boxes, balls, `fixtures/random.js`) and 11,000 more of another make, nor in 4,000 of tunnels; 100 and 60 of them,
  and each kind found open once, are tests. How: where two surfaces cross on a side by a tunnel its ends stand straight and all triangles along it are
  cut there; whoever goes up a line goes by all its points; a wall whose bounds are the other way round at the corners than in the middles goes to one pass.
- Left: 17 of those 16,000 have a point in the middle of an edge, no gap: the tops of two pulled tiles crossing, nothing dug - today's own triangles
  (17 of 17 the same without the digging). Closing it would change shaped ground. After the tops were put right: some 8,800 scenes, 11 of these and no other;
  2,900 of tunnels, none open, none gone through.
- **Tunnels go through nothing**: 0 of 4,000 of the game's (flat, 6 or 14 high, crossing, a step of rock over the middle), 0 of 750 boxes on rolling ground.
  A thin roof did (up to 0.08 tile): its ceiling is now cut the way the ground over it is where the other would come through, and is no lower than ground beside it.
- Balls do, by the prototype's rules; how far the nearer end sticks out, tiles, median / most: dug in a slope 0.12 / 0.34 (1 of 3 scenes), heaped on rolling
  ground 0.09 / 0.57 (2 of 5), two into one another 0.07 / 0.24 (1 of 9). The prototype's own scenes, by its session: 0.06-0.09 / 0.20. Not touched.
- Costs: some 2 ms a chunk with anything dug; an untouched one nothing measurable. (The table's last run was beside other work.)
- A ball of 8 keeps 3,008 side rows: pack them before a brush is offered.
- Dead once it is in: `view3d/{solidmesh,ledge,carve,hollowmesh}.js`, `terragen/solid.js`; `Terrain`'s `own`, `lean`, `after`, `plain`, `gridCorners` can go by it.
