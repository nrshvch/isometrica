# shared - generic libraries

Libraries any package can use: `engine`, `isometrica` and the apps import
them as `shared/<lib>`. Nothing here imports from any of them (`npm run lint`
fails otherwise), nor knows about a world, a city or a game.

## A library

```
packages/shared/<lib>/
  index.js          the library - shared/<lib> resolves here (package.json exports)
  <lib>.test.js     its unit tests
  <lib>.bench.js    its benchmark
```

- Plain ES modules, no dependencies but the platform (a library known to be
  right may be a development dependency, to test and measure against). Pure where it can be:
  data in, data out; no globals, no singletons.
- Data-oriented: take and give typed arrays where the data is many of a kind,
  loop over them, allocate nothing in the hot loop.
- The header says what it is in a line or two, and how it is called.
- Tests (Vitest: `import { describe, expect, it } from "vitest"`) cover what it
  promises, the edges, and any output something depends on staying the same
  (`random.test.js` pins the numbers generated cities are made from).
- Benchmarks measure the calls that matter at realistic sizes. In Vitest 5
  `bench` comes from the test's context, not from an import:

  ```js
  test("<lib>", async ({ bench }) => {
    await bench.compare(bench("a call", fn), bench("another", fn2));
  });
  ```

## Libraries

- `detmath` - sin, cos, exp, log, log2, pow, atan, atan2, tanh, hypot out
  of + - * / and sqrt: the same numbers in every engine (Terragen's world).
- `hash` - Hash: a 64-bit hash fed a piece at a time (u32, f64, str, the
  bytes of a typed array); the same pieces, the same digest.
- `events` - the emitter the world fires: `Events.on`, `once`, `off`, `fire` on
  any object, `Events.event(name)` as a method of a class. An old library kept
  as it was; the bare `events` is node's own, never this one.
- `random` - a seeded random stream (mulberry32): next, int, range, chance,
  pick, weighted, shuffle, fork(salt) for a stream of its own; and
  toss(seed, region, record, step) - a chance that does not depend on order.
- `pixels` - pictures as RGBA pixels ({width, height, data}), put together
  the way a 2D canvas would, without one: over, silhouette, lighten,
  fromImage.
- `raster` - pack, unpack: a grid of bytes, a few channels each, as a
  small lossless file (predicted, deflated by the platform).
- `typed` - the containers: Store (records as typed columns, handles that
  tell a removed record from its slot's next one), List, Heap, BitSet,
  NumMap (numbers to numbers, no objects), RadixSort, Ring (two threads),
  grow.
- `rows` - Rows: a few rows of whole numbers by key, sparse, in one typed
  array; laid over another without a copy (a plan before it is done), and a
  digest kept as it changes, the same in any order.
- `spatial` - space cut up: Grid and Quadtree (implicit, Morton keys that
  never change: keyOf, bounds, within, neighbours, parent, children), and
  indexes: GridIndex (a hashed grid of points that move), PackedTree (a
  static R-tree of boxes that stay put).
- `schedule` - Clock (fixed steps, alpha between) and Scheduler (systems
  over regions by tier: full every step, coarse nearest first within a
  budget, counted by system and tier).
- `interest` - observers and their rings: a level a region (view, near,
  coarse, keep, unloaded), up at once, down after a while, what changed.
- `skin` - a low-poly skin over anything given by its distance (a crown of
  leaves out of lobes): felt once by rays, then meshes of it at any detail,
  each as big and as tall as the shape.
- `draw` - Pictures (a table by number), DrawList (rows a system writes),
  Visible (culled by a world-to-screen matrix, sorted by layer then depth).
- `integral` - Integral: a function of time held a step at a time and
  summed as it goes, its integral and first two moments over any stretch of
  the last while in a few sums (a puff of smoke and the wind).
- `replica` - a copy kept equal from another thread or a server: Writer and
  Reader (frames of records, numbers and bytes, in one ArrayBuffer),
  Replica (versions: a frame on top of the one a copy has, or a snapshot),
  Table (rows whose changes go into frames), Published (the last whole copy,
  through a SharedArrayBuffer and Atomics).
- `records` - Records: versioned records kept somewhere slow by key, the
  set of keys marked changed, written only when they came out different;
  toText / fromText (base64, for a Storage of strings).
- `shares` - a world cut into shares for servers: Shares (a quadtree node
  over the regions), Cover (an observer's shares from its rings), Feed (a
  base and the frames since), Follower (frames played a little behind),
  Owners (an agent handed over, owned by exactly one).
- `lru` - Lru: values kept to a budget of bytes, the least lately used
  dropped first (a callback told), for caches of meshes and the like.
- `jobs` - Jobs: asks to workers by urgency - a few in flight, the most
  urgent next, an ask raised, dropped or pruned while it waits; the
  transport is the caller's (a post callback, done when the answer came).
- `outline` - trace: the border of a set of grid tiles as closed rings
  along their edges (the tiles on the left, holes the other way round),
  each edge with its tile and way; inward, the way into the set at a
  corner.
- `raybox` - a ray against axis-aligned boxes (six numbers each in a
  typed array): the first met and how far along, the face's axis; a tap
  on what stands (isometrica `view/solids.js`).
- `strokes` - lines with a width as ribbons in typed arrays for a GL
  layer: two vertices a point, the way across lying in the line's surface
  (mitred, capped), that surface's normal, how far along (a dash), width
  and colour a vertex;
  many lines a batch (engine-three `Lines` draws one).
- `mesh` - geometry as typed arrays, y up, for a GL layer to upload:
  ground (tiles owning four corner heights: flat-shaded tops - or smooth,
  vertices shared and normals the mean of the tiles round, the same either
  side of a chunk's edge - walls where neighbours' corners disagree, a
  colour a tile) and boxes merged into one
  (20 vertices a box, setBox rewrites one in place); a writer that grows -
  quads, triangles, boxes, gable roofs, cones, a geometry placed turned and
  sized (InstancePool's matrix), Int8 normals - finished to exact arrays;
  edges, the creases and open edges an ink line follows.
- `boxmodel` - a generator's boxes (with their cuts and round blobs)
  turned into one closed, faceted model: faces hidden inside or coincident
  dropped, vertex colours, a detail cell per vertex for a painted texture
  (a top's period its own where `tops` says);
  seen picks the boxes that still show at so many pixels a unit (a
  further level's) and says what each is on, tinted mixes the dropped
  ones' colours into those, model's least and fine drop faces too small
  to see; bySize, largest, clusters, hulls others;
  pressed moves what lies thin on a wall into the wall's plane, paint on it.
- `loft` - a closed, flat-shaded surface through rings of points (a car's
  body from its sections): planar quads, capped ends, wound outward;
  volume, openEdges, merge.
- `layers` - flat rectangles laid over each other on a grid of cells (paint
  on asphalt, a pavement beside it) as the fewest rectangles that show
  (rects; `ring`: edges split by their own cells alone) and the walls
  between cells of different heights (walls).
- `voxel` - solid ground as a field in three axes: noise3; surface (naive
  surface nets: the skin between rock and air, caves and arches too).
- `texel` - pixel textures at one texel density, painted by code: a small
  palette (some colours glow), tiles painted by fill, rect, speckle and
  courses (bricks, boards, shingles), one atlas whose alpha is the glow,
  each cell's mean colour; planarUV, UVs a face projected at one density;
  shelves, rectangles packed into an atlas of one width.
- `tileray` - a ray cast over tiles that own four corner heights (mesh's
  ground: split tops, walls to the higher tile): the first tile it meets.
- `sunshade` - sweep: over a grid of heights and a light far off, how
  high the shadow of higher ground stands over every point, in one pass
  along lines towards the light (a mountain's shadow, no march a point);
  what is thrown at a point apart from its own height; neighbours far
  apart in height a cliff's step, not a slope.
- `route` - Router: ways over a graph known only through callbacks - the
  cheapest from one node to another (A*), and, no way known, the next node
  to try toward a goal, for whatever finds its way as it goes.

How `typed`, `spatial`, `schedule`, `interest`, `draw`, `integral`, `replica`, `records` and `shares` work, and the rules they keep:
skill `world` (`.claude/skills/world/`).

## Commands (here, or at the root)

- `npm test` - the unit tests.
- `npm run bench` - the benchmarks, with their table.
