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

## The owner's decision (2026-12-15)

Streams left out: they read as climbing and running across the slope.
Kept: wide rivers (src.water), lakes on valley floors and mountain lakes.
`iso --streams 1` still draws them, for reference.

## Concept (gate 17: tools/water.mjs, iso --water 1)

- The owner (gate 16): streams on the coarse drainage looked like
  polylines drawn over the mountain, not in its creases. Now the water is
  routed over the ground itself:
  - Fixed blocks of the world (256 tiles, a margin of 128) over the
    unrounded ground (src.raw: no step, dither or grain; gullies kept),
    roughened +-0.4 step at 9 and 4 tiles so flats meander; a priority
    flood (pits filled with a tiny rise), each tile to its steepest lower
    neighbour, flow summed. Two windows 100 tiles apart agree (556 wet
    tiles shared, 0 differ).
  - Streams: 600 tiles gathered (x6 desert, x3 savannah, x2 steppe), none
    on a mesa top. Drawn as whole courses (gate 18): traced from each head
    or junction down its links, smoothed (Chaikin), slid up to 2 tiles
    toward the lowest unrounded ground across it (the crease), averaged
    over ~1.5 tiles; hairline at the head, wider with log(flow). Rivers:
    src.water.
  - Falls: a link down 2+ steps, drawn on each wall it crosses.
  - Lakes: filled pits 4+ steps deep, 150+ tiles, a stream through them,
    half a step under the spill; the shore along the unrounded ground's
    contour (gate 18), so it curves.
- Cost: ~8 s a block in node (the ground at 262k tiles); a game would
  route a chunk's block once, on the painting worker.
- Sheets: water-massif (36000,30000) and its close-up water-massif-close
  (36060,29960, 90 tiles; dry-massif-close the same without water), water-fjord (30780,18290), water-mesas
  (35950,33150).

## In the game (design, for the owner and the reviewer)

The game today: water only where all four corners are at or under 0 (the
sea, core/terrain.js getTerrainType), painted on flat tiles
(water_shallow/water_deep, shared/gen/terrain.js); no bridges. The
program's height model (per-tile corners, walls) is not in the game yet:
rivers and lakes come with it, not before.

1. **What the world says.** `waterAt(x, y)` -> none / river / lake, and
   the water's level, beside the height - a function of the world, the
   same for every chunk, region and share:
   - rivers: the point function the sheets draw (riverAt, the troughs'),
     their level the valley floor's;
   - lakes: worked out on fixed blocks of 256 tiles (as the sheets), at
     2 tiles a cell for the game (~2 s a block in node today, 4x less
     than the sheets' tile cells): on the painting worker or the region's
     server, once, kept with the region's ground; a save never holds it.
2. **The ground under water.** A water tile's corners are the water's
   surface, not its bed: a lake flat at its level; a river's surface
   sloping at most 1 step a tile and on average 1 step over 3 (the owner's
   rule; measured: no river link of 2+ steps). The bed is never drawn, so
   no walls under water; the banks' corners meet the water at its level.
3. **Its type.** getTerrainType: water where the four corners are under 0
   (the sea) or the tile is a river's or a lake's; shore where it touches
   one. Everything that asks "is it water" (building, roads, traffic,
   citygen, responders) keeps asking the same question.
4. **Drawing.** Lakes on the flat water tiles there are. Rivers need water
   on the gentle slopes (one step: the 2x2x1 shapes, 2112, 2122, 2211, ...):
   painted like water_shallow with the flow's ripples along the slope;
   no new tile shapes. Deep water only in big lakes, as at sea.
5. **What it changes for play.** No building on water (as now); roads and
   rails cross a river by a bridge - a new piece, its own design later;
   until then a river is a barrier like an inlet of the sea.
6. **Order.** (a) The height model into the game (round 06's own work);
   (b) waterAt and getTerrainType; (c) the sloped water tiles; (d) bridges.
   Open: lakes' cost at a region's first load; ice on lakes in the north
   (as the sea's: ice closes over open water).
