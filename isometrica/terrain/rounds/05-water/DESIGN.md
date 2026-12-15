# Round 05 - inland water (design, the owner's steer 2026-12-15)

- Brooks and streams: drawn like roads - a strip on the ground tiles in
  the 16 joining shapes - but unlike roads they may run down slopes of up
  to 3 steps a tile.
- Rivers: water tiles at a level; the water's own surface may slope 1
  step over 3 tiles (a level finer than the ground's step), so a plains
  river falls smoothly, not in single-tile ramps.
- Waterfalls: where a stream or river crosses a wall of 2+ steps, the
  wall face drawn as falling water, a pool at its foot.
- Lakes: the drainage's filled pits, flat at their spill level; outlets
  start rivers.
- First: a concept sheet from the terrain tool on the massif, foothills,
  fjord and a lake; the game's water model after.
- The generator is point-evaluable after a coarse global setup (macro
  fields + drainage on a 64-tile grid, ~9 s, ~110 MB in node), ~28 us a
  tile; shape.mjs's relax/clamp need a margin round a chunk.

## Concept (gate 16: tools/water.mjs, iso --water 1)

- One water system for the world, the same for every chunk (two windows
  100 tiles apart: 726 wet tiles shared, 0 differ):
  - Streams follow the drainage's channels (src.channel: drainage.mjs routed
    once on 64-tile cells, curved, warped at 120 and 40 tiles), a stream
    where a channel of 1 cell's flow passes (x6 desert, x3 savannah, x2
    steppe), wider as it gathers; drawn as their course, 4 x 4 a tile.
  - Rivers: src.water (the valleys' and the troughs'; none on a mesa).
  - Falls: a course stepping down 2+ steps to its next tile.
  - Lakes: fixed blocks of 256 tiles (a margin of 128) at 2 tiles a cell,
    a priority flood; only basins 3+ steps deep, 80+ tiles, within 12
    tiles of a stream's course hold water, half a step under the spill
    (6.5 over the floor at most); the shore along the contour.
- Sheets: water-massif (36000,30000), water-fjord (30780,18290, both
  shores high), water-mesas (35950,33150); 200-220 tiles.
