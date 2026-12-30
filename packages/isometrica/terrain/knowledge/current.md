# The ground as it is (round 00, 2026-12-14)

What the game's terrain is today, for the program to start from. _sourced_
= read in the code; _measured_ = `terrain:measure` (round 00).

## Heights (`src/core/terrain.js`)

- The world is 65,536 x 65,536 tiles; a tile index packs x | y << 16.
  Heights live at grid points (a tile's four corners), in integer steps;
  `<= 0` is water (all four corners: water, some: shore). _sourced_
- `calcZ`: one sum of 2D simplex octaves (512, 256, 128 ... 8 tiles) and
  a finer "island" sum, `floor((0.8 land + 0.2 island) * 16)`, the same
  noise everywhere - no continent mask, no relief regions. One fixed
  permutation table, no seed. _sourced_
- Kept in a 512x512 wrap-round window of Int8 (`noiseHeight`); shaped
  ground (`src/ground/store.js`, saved by tile) overrides it. _sourced_
- Neighbouring grid points differ by at most 1 step (`neighbourPoints`;
  `planLevel` drags the land along, up to 4,096 points). 19 tile shapes
  (`SlopeType`: flat, 4 corners, 4 sides, 2 diagonals, 4 three-corner, 4
  steep). _sourced_ The noise keeps to it by itself: 92% of neighbour
  pairs equal, 8% one step, none two. _measured_
- A step is `Config.tileZStep` 9.238 px on screen. _sourced_

## Ground on screen

- Tilesets painted at start (`shared/gen/terrain.js`, 58 KB): base tiles
  in the 19 shapes, diffuse spills between grounds, shores per shape,
  water, ice, snow, sand; grids laid over. Skill `generators` ground.md.
- A chunk (24 tiles a side) is one gameObject with its tiles in typed
  arrays (`client/groundchunk.js`); rendering skill chunks.md.
- Mountain rock and other grounds are painted but not in the game.

## Climate (`core/climate.js`)

Rings from the middle (32768, 32768): desert, savannah (2,000 out), green
(4,400), arctic (18,400), north (24,800). Worked out, never saved. By
area the north is most of the world. _sourced_

## Measured (round 00, `terrain:measure`, world at 64 tiles a cell)

- Land 39%; heights -12..11; 13,286 landmasses, the largest 3.4 M tiles
  (<1% of the land), top five 1%; none of 1,000 cells (64² tiles each);
  land share by region sd 0.003 - every region alike.
- Windows (512 tiles, a tile a pixel; relief by 32-tile cells: flat <=1
  step, rolling <=3, hilly <=7, mountain more): 39-62% land; relief
  1-4% flat, 67-80% rolling, 16-31% hilly, 0% mountain.
- Looks: islands 100-400 tiles across with ragged noise coasts, the same
  texture from the middle to the rim.

## What reads heights (to change with the height model)

`core/terrain` (tileSlope, planLevel, getTerrainType), `core/surface`,
roads (`client/road*`, `core/roadrules`), foundations
(`shared/gen/foundations.js`), building placement (`client/buildman`,
`buildingview` by `tileZStep`), `client/areaselector`, citygen
(`src/citygen`), traffic, the client's ground (`client/terrain.js`,
`groundchunk.js`), persistence (the ground's rows). The hand-made cities
(`data/initialcity.js`, city-sim `peepstown.js`, food-rider's game) are
laid on today's heights.
