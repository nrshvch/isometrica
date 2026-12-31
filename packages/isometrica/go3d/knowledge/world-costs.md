<!-- as-of: fb6522f | covers: isometrica/src/terragen, isometrica/src/core/terrain.js, isometrica/src/core/woods.js, isometrica/src/core/climate.js, isometrica/src/view3d/ground.js -->

# What the big world costs today (read, not measured here)

**Step 10 changed much of this** (measured: `steps/10-world/REPORT.md`):
the ground worker and `groundahead` are gone; `view3d/world.worker.js`
holds the world as made and meshes untouched chunks' ground and trees
(`remote.js`, kept by bytes in `shared/lru`, asked by urgency through
`shared/jobs`), the page meshes only chunks the player touched. Measured
there: a block 71 ms, a chunk's ground 4.8 ms, its trees 4.6-6.6 ms a
level, `touched` 0.05 ms; the climate cache's thrash 2.5 ms a chunk on
the worker - not worth a change. What follows is the state before.

- **Terragen's ground** (`terragen/ground.js`): blocks of 64×64 grid-point
  heights (Int16), each worked out from 97×97 `earth.height` samples -
  "tens of ms" a block, `earth.height` about 99% of it. An LRU of 1,024
  blocks (about 8 MB). A point of a kept block reads in 4 ns; **a miss
  works the block out on the main thread**. `makeEarth()` takes seconds,
  once.
- **A worker exists** (`terragen/ground.worker.js`: `{bx, by}` in, the
  block's buffer transferred back; `client/groundahead.js` asks ahead, two
  in flight) - used by the 2D rings only. `view3d` does not use it.
- **`view3d/ground.js`**: chunks of 48, one level, up to about 130 chunks
  at the furthest zoom (reach 312 tiles). A chunk is 2,500 `tileCorners`
  calls (four dictionary lookups each) plus `colourOf`, whose climate
  cache (65,536 cells, cleared wholesale) thrashes at about 26 chunks.
  Unwanted chunks are dropped at once: no hold, no cache. Six meshes or
  12 ms a frame.
- **Trees**: `core/woods.js` `treeAt(x, y, low)` per tile, deterministic;
  `core/ambient.js` `getTree(tile)` (none on water, shore, used tiles,
  rocks). Density by climate zone. Feed: `CHANGE.SCENERY` when a tile is
  cleared or built on.
- **Water**: sea and lakes are corners at or under 0. Rivers exist in
  Terragen (`earth.water`) and are drawn nowhere yet.
- **Size**: 65,536² tiles; land about 29% of a disc of radius 29,000;
  starts 4,500-20,500 from the centre. The tile index `(y << 16) ^ x` goes
  negative from y 32,768.
- **Libraries that fit**: `world-sync/interest` (rings, levels, hold),
  `shared/spatial` Quadtree (chunks of several sizes), `shared/typed`
  (`NumMap`, `Heap` for an LRU, `Ring` for a worker's queue),
  `world-sync/schedule` (a frame budget). Nothing in `shared/` yet for worker
  pools or a cache on disk (IndexedDB, OPFS).
- `packages/engine/three/chunklod.js` already keeps levels to a byte budget;
  buildings use it, the ground does not.
