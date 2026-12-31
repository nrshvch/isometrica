---
name: generators
description: The generators in shared/gen - every building, road, vehicle, tree and stone made out of boxes (isobox, blocks), houses, shops, flats, civic, old town, parks; ground, climate zones, woods, roads, vehicles, farm animals, smoke - what go3d converts to 3D models; and how they painted sprites for the 2D view (deleted on this branch). Load before changing shared/gen or data/.
---

# Generators

Nothing is drawn by hand. Every thing - ground, roads, buildings, cars,
trees, stones, smoke - is made by a generator in `src/shared/gen` out of
boxes, cuts and materials (`isobox.js`: boxes.md), the same seed the same
thing. On 2D each was painted into a sprite, in a web worker, the first
time it was drawn; that pipeline (the painting worker, `tools/packsprites.js`
and its manifests, the sprite cache and canvas pages, painting ahead) was
deleted with the 2D view (go3d step 08). The box models stay: go3d step
09 converts them to 3D models with levels of detail.

Where this skill's pages name `client/...` files (`compoundbuilding`,
`roadview`, `herds`, `smoke`, `siterenderer`...), they say how the 2D
client used a generator's output: that code is deleted on this branch and
kept in git history and the 2D branches; read it there. `view/` and
`view3d/` are `packages/isometrica-view/src/`'s.

- `describe()` (`shared/gen/catalog.js`) says what a generator makes -
  every picture's name and size, and what else it works out (a car's
  pivot, where its smoke comes out, which slopes have a shore) - without
  painting. The 3D view reads it today for the cars' sizes
  (`traffic/start.js`), and `view3d/standin.js` the catalogue rows.
- Painted unlit, on 2D: colours, which way each pixel faces and how high it
  stands ("deferred"), and what shines at night ("night")
  (`shared/gen/looks.js` DEFERRED, NIGHT; `isobox` setMode).

## Where

- Boxes: `isobox.js` (the core), `blocks.js`, `stacking.js`, `compose.js`,
  `foundations.js`, `sites.js` - see [boxes.md](boxes.md).
- Buildings: `houses.js`, `shops.js`, `flats.js`, `offices.js`, `civic.js`,
  `oldtown.js`, `parks.js`, `utilities.js`, `brands.js`, with their
  catalogue rows in `src/data/` - see [buildings.md](buildings.md).
- Ground: `terrain.js`, `trees.js`, `stones.js`, `names.js`; where things
  grow and lie in `core/climate.js`, `core/woods.js`, `core/ambient.js`,
  `data/trees.js`, `data/rocks.js` - see [ground.md](ground.md).
- `roads.js`, `vehicles.js`, `animals.js`, `smoke.js` - see
  [roads-vehicles-smoke.md](roads-vehicles-smoke.md).
- How the 3D view makes a model of the boxes - a car's one lofted body
  with its glass and trim as texture (`vehicleshapes.js`,
  `view3d/carmodels.js`), a building's windows and trim as paint in the
  wall's plane (`view3d/models.js`) - see [models.md](models.md).
- Sound generators (`sounds.js`, `music.js`, `dsp.js`...) are the sound
  skill's.

## Must hold

- Same seed, same picture. Everything a picture depends on is in its name.
- Keep to the pixels: boxes snapped to whole units (`isobox` snap), what is
  thinner than half a unit laid flat, poles a unit thick, roofs pitched half
  a unit up for one across.
- Units: a tile is 32 along the ground (about 10 m); heights in pixels, 12 a
  storey, 8 a step of the ground; a car 13 by 6, a road 20 across, a lane 10.
- `describe()` lists every picture with its size without painting it.
- Codes stay stable: a new rock goes on the end; a block's code comes from
  its layout and storeys; what is no longer offered stays, hidden, marked
  `deprecated` (and `replacedBy`), till saves are rid of it.
- Nothing has letters on it - at a pixel or two they read as noise.

## Testing

- `npm test` holds what is made by value: `shared/gen/pins.test.js` (boxes,
  sounds, music), `seeds.test.js`, isometrica-view's `view3d/pins.test.js`
  (models). Red and the change meant: look and listen, then put the new
  numbers in (their heads say how).
- `apps/city-sim/tools/genlogo.js` paints the logo out of the generators' boxes.
- `npm run map:climate` - `tools/climatemap.mjs` (`--png file`,
  `--temperature t`, `--at x,y`, `--size n`, `--px n`): the zones as a
  picture, and each zone's share of the land. `/woods.html` in the lab.
- The sheets of painted previews (`tools/genbuildings.js`, `genterrain`,
  `genvehicles`, `genstones`) and the sprites lab were deleted with 2D;
  the asset viewer for the 3D models is to come (go3d).
