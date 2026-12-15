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

## First concept (tools/water.mjs, iso --water 1)

- A priority flood on the window plus a margin of n/2, routed over the
  ground with 0.7-step jitter so streams wander; flow accumulation.
- Lakes: filled pits of 15+ cells at their spill level; a basin deeper
  than 6 steps or wider than 3000 cells is a tarn (3 steps over its floor).
  Shore corners take the water's level, so banks slope into it (no walls).
- Streams at 150 cells (x6 desert, x3 savannah, x2 steppe), rivers at
  6000 (x the root): a river's level only falls, 1 step over 3 tiles at
  most, carved 1.5 steps; a drop of 2+ is a fall, drawn on the wall face.
- Sheets: water-massif (36000,30000), water-fjord (30360,19144),
  water-fjord-arctic (31912,15224), water-mesas (35950,33150); 200 tiles.
