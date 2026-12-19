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

After the review (owner, 2026-12-15): rivers flow, so their water is not
the sea's shimmering ripples but a streaming animation down the river's
course; a step down in a river is a rocky step, a small waterfall, drawn
streaming too. Bridges and rail are set aside, for later. Next: Terragen
into city-sim (round 06).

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
   - rivers: the point function the sheets draw (riverAt, the troughs')
     says where; the direction a tile flows (one of four axes) comes from
     the drainage's segment it lies on (drainage.mjs), not from riverAt;
     the level is the river's own (2.);
   - lakes: worked out on fixed blocks of 256 tiles with a margin of 128
     (as the sheets), at 2 tiles a cell for the game. A lake is the block's
     whose core holds its floor, so one block alone decides it; a lake
     whose water would reach the block's outer edge takes the highest
     level that stays inside (bounded, never cut). Lakes wider than the
     margin come later from the world's 64-tile drainage, if wanted.
   - where: on the region's server, sent with the ground (shares and
     clients then agree to the bit whatever the arithmetic); in a single
     player game, the painting worker. Never saved. The flood is integer
     and comparison work over the height; it is as deterministic as the
     height itself. Cost (~2 s a block in node) measured for a whole
     region, in the browser, before (b).
2. **The ground under water.** A water tile's corners are the water's
   surface, not its bed. The river's level is taken from its banks: across
   a section of the channel (the tiles side by side across the flow), the
   lowest bank corner; then made monotone downstream and limited to a fall
   of 1 step a tile. So the water is level across the flow by construction
   and never over a bank (no levees, no road's ground moved); where the
   floor is above that level the bed is carved down to it. Lakes flat at
   their level. A river runs in the four axis directions - a diagonal
   course as a staircase of tiles - and slopes only where it runs
   straight; a bend or a junction is flat.
   Measured (river tiles side by side, rounded ground, 200-tile windows):
   lowlands and desert no pair 2+ apart; hills at 39000,31500 4 of 2,944; the uplands at
   33000,33000 (levels 26-49) 84 of 12,103 (0.7 %). There the floor falls
   faster than 1 a tile: the level holds and the bed is carved, unless the
   drop runs on for 3+ tiles - then it is a fall (one tile, a cascade
   picture), rare and where the ground is steep: the rivers' only steps.
3. **One question: is it water.** Terrain gets `isWater(tile)` and
   `waterLevel(tile)` (the sea's 0 or the river's or lake's level), and
   every reader that tests the height against 0 moves onto them:
   Surface.fits (surface.js:76), ambient's rocks (ambient.js:191),
   waterDepth and the ice edge (client/terrain.js:76-90, 248, from the
   level, not 0), and an audit of the TerrainType.water/.shore readers
   (building, buildings, city, works, buildman, buildingview, roadview,
   areaselector, soundman's sea count - a lake isn't the sea's sound,
   citygen's ground). Harbours: on any water wide and deep enough (the sea,
   big lakes, wide river mouths), tested on waterLevel, not on 0.
4. **Drawing.** Lakes on the flat water tiles there are. Rivers on the
   one-step edge slopes along the flow only (2211, 1122, 2112, 1221):
   four new pictures, water_shallow with ripples down the slope, and a
   cascade picture for the rare fall; no new
   tile shapes, no corner slopes under water. The sea's 0 in the client
   (the turner, lighting's water, the shore pictures) checked for water at
   a level.
5. **Crossing.** Rivers run through the lowlands where towns go (drawn
   1 + 1.6 L tiles wide, 5-15 on the lowland sheets): a river with no
   crossing would cut a region's roads for good. So crossings ship with
   rivers: fords where a river is up to 6 tiles wide, flat and shallow
   (roads only, slow, the road's look over the water), and one plain road
   bridge - a flat deck at the banks' level, 3-12 tiles - for the wider
   ones. Designed bridges, rail and long spans are their own design after.
   Citygen takes a river as a site's edge and links banks by a ford or the
   plain bridge; traffic routes over them.
6. **Order.** (a) The height model into the game (round 06's own work);
   (b) waterAt, the water API and its audit, fords and the plain bridge,
   the sloped water and cascade pictures, together - rivers never in the
   world without their pictures; (c) designed bridges and rail over
   rivers. Until (c), rail stops at a river: a known limit, the owner's
   to weigh.
   Open: the owner's choice of fords and a plain bridge as the first
   crossings; ice on lakes
   in the north (as the sea's: ice closes over open water).
