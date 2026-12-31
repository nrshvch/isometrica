# isometrica-view - the world drawn and heard

The 3D view that draws the world of `packages/isometrica`, what stands between
a view and the world (picking, the player's tools, where the world runs, the
weather and the wind as numbers), the map of the world, and sound. No game and
no screens. Imports isometrica (`isometrica/<path>`), the engine, three and the
packages below them, each by its name; no package imports it, apps do, as
`isometrica-view/<path under src>`, e.g. `isometrica-view/view/host`. The world
runs without it.

`core/`, `data/`, `land/`, `traffic/`, `citygen/` and `shared/gen/` here and in
the comments are isometrica's (`packages/isometrica/src`).

## Where things are (`src/`)

`view/` - the view contract (`docs/view.md`): `contract.js` (what a view
is, its units), and what is not the view's own - `pick.js` (a screen point to a
cell: the view's ray cast over the ground, `shared/tileray`), `walker.js` (who
the camera looks at, on foot: which floor they are on), `level.js` (the floor a
tool works on, a wall tapped the rock behind it), `solids.js`
(a tap on what stands: the ray against the buildings' boxes,
`shared/raybox`; `stands.js` which are drawn as models, their looks, a
stand-in's storeys - the view's and the pick's), `feed.js`
(the tiles whose buildings, ground or scenery changed, rows a frame),
`selection.js` (a selection of footprints, its handles and drags; unit
tests `selection.test.js`, `npm test`), `relief.js` (marks lying on the
ground's relief as numbers: a tile's top, a shape draped over it, a
handle's arrow and square, a planned road's sides), `frame.js` (2D's
frame pixels as shares of a tile: a line's width, a dash, words' size),
`outline.js` (a set of tiles' border on the relief), `hidden.js` (the tap
that puts the overlays away), `labels.js` (the words over the buildings),
`fade.js` (the buildings round a selection see-through), `grid.js` (the grid's
line as numbers: its one width, cover, fade), `orders.js` (what a tool sends the
world: quotes, commands, error words), `roadplan.js` (a dragged run of
road's surfaces: level across a slope, ramped up one - 2D's Road.plan), `herds.js` (the
farms' cows and sheep and the wild bears as records: pens, ranges, grazing,
walking - 2D's client/herds), `fells.js` (what stands till a bulldozer comes,
trees going over), `puffs.js` (dust, 2D's client/smoke), `shaping.js` (clearing the
ground, pulling it up and down), `plane.js` (the plane that is done on, cliffs' rock left out),
`handles.js` (a selection's handles, each on its tile's plane), `tools.js` (the player's tools over the contract),
`weather.js` and `wind.js` (the weather and the wind as numbers by the
clock: skill `rendering`), `host.js` + `server.worker.js` (where the world runs: in the
page, on a worker - city-sim's `?worker=on` - or a share on a server,
`?server=on`). No view in it: imports neither `view3d/`, three nor the
engine.

`view3d/` - the view behind the contract (go3d; `docs/view.md`):
`view3d.js` (an engine/three Stage and Orbit, drawn on a change),
`cutaway.js` (the world cut open round a walker under the ground),
`fieldmesh.js` (a chunk with walls, corners of its own or anything dug, out of
`ground/mesh`),
`space.js` (the one mapping from the world's x, y, h to three's space:
the world's axes are left-handed, 2D's, and hang under one mirror at the
scene's root - `stage.world`; read it before adding anything to the scene),
`ground.js` (the world's ground in chunks of 48, smooth, its kinds - grass,
sand, snow, rock, shore, ice - mixed in the shader from a map of the tiles,
the grid drawn there too, water's surface, streamed to the fog, re-meshed
from the Feed), `chunkmesh.js` (a chunk's ground as numbers, whether
the player touched it, and its stand-in from the Earth's unshaped heights,
shown until the ground comes), `world.worker.js` + `remote.js` (the world as made
on a worker: untouched chunks' ground and trees meshed there, the relief's
shadow worked out there, Terragen's
blocks handed to the page, what came kept by bytes; touched chunks are
meshed on the page), `sky.js` (2D's light by the hour and the north, the hours - the day
going by or held, night by a moon's light - the
clouds' shadows by the wind and where the sun puts them, taking the sun's direct light by their thickness, the fog, the small noise texture the
shaders read: on every material), `shade.js` + `shadefield.js` (the
relief's shadow: fields of it from the heights - shared/sunshade - worked
out on the worker, two textures the shaders go between; `castmap.js`, a
cliff's own cast shadow, the walled ground chunks in a depth map of their
own; skill `rendering`, weather.md), `buildings.js` (converted models where `MODELS` has the code - the
village's six farms, each in the look the core keeps or one by its tile,
and going up - stand-ins - `standin.js` - for the rest, at
three levels by `ChunkLod`, rubble), `models.js` (shared/gen boxes through
shared/boxmodel, three levels, what lies on a wall paint in its plane, the
detail atlas; skill `generators`, models.md), `detail.js` (the painted
detail and bump on a material), `roads.js` (a road tile as the
generator's piece for its kind and joins, on the road's surface, through
shared/layers), `trees.js` + `treemesh.js` + `plantmodels.js` (every plant
and stone where core/ambient says, planted or knocked down, four levels
to the fog, snow by the climate in the shader; skill `generators`,
models.md, Nature), `felling.js` (`view/fells.js` and the dust drawn), `carmodels.js` (a street type's model: one
body lofted from `shared/gen/vehicleshapes.js`'s sections, its glass,
lamps and liveries an atlas, wheels geometry, three levels; no three),
`cars.js` (the traffic, a pool a type, paint and livery by instance, one
scale, in the sun's shadows, one leaving dissolved), `animalmodels.js` +
`animals.js` (the farms' animals and the wild bears: a pool a herd,
posed and coloured in the shader, near only),
`words.js` (words over the city, a 2D canvas over it, as 2D drew them),
`thumbnail.js`, `marks.js` (highlights: 2D's lines and fills on the
relief), `ghost.js` (what is being placed, see-through), `fade.js`,
`input.js`.

`worldmap/` - the map of the world, seen from above, on a GPU canvas of
its own: tiles of numbers, some made ahead for a seed's world
(`worlds/`), some worked out on workers (skill `worldmap`).

`audio/` - sound: `soundman.js` (what the game plays when: music, places,
the town's hum, thunder, blasts, fire, the cars' engines and horns -
written against 2D's camera and lighting, not yet on 3D: the sound skill),
`distance.js`, `music.js`, `maker.js` + `audio.worker.js`,
`motor.worklet.js`, `wake.js`.

## Commands (here, or `-w isometrica-view` at the root)

- `npm test` - `src/view`'s, `src/view3d`'s and `src/worldmap`'s unit tests
  (Vitest); `view3d/pins.test.js` holds what the models come to by value.
- `npm run map:world` - the world's map made ahead, after the generator
  changed (`tools/worldmap.mjs`; `-- --check` whether it is due).
- The 3D view's tests drive the pages of `apps/lab` and are its own:
  `npm run test:3d`, `test:contract` at the root (`apps/lab/tools`).
- `npm run sound:audition -- <round>`, `sound:measure`, `sound:live`
  (Web Audio rendered in a browser), `sound:texture` (likeness to a
  recording): the sound-design program's tools (`sound-design/tools/`;
  its `bench.mjs` drove the deleted fire bench).

## Skills (`.claude/skills/`)

- `rendering` - the weather and the wind as numbers by the clock
  (`view/weather.js`, `view/wind.js`), and where the drawing is now: the
  3D view (`view3d/`, `docs/view.md`, go3d).
- `sound` - sounds and music made from numbers (`shared/gen` sounds, music,
  dsp...), and what the game plays when (`src/audio`). New sounds and
  reworking how the game sounds go through the root `sound-design` program
  (state in `sound-design/`).
- `worldmap` - the map of the world: its tiles, levels, files, shader.
- `modelling` - checklists for making anything the 3D view draws
  (buildings, vehicles, animals, nature, ground, light, overlays): what
  the reviews and the owner taught.

Of the world's (`packages/isometrica/.claude/skills`), for work here:
`generators` (models.md: from boxes to a 3D model), `traffic`, `buildings` (server.md: `view/host`).

## Docs

`docs/view.md` - the view contract: what the world and a game ask of a
view, its units, picking, the world's feed, what is left out.

## 3D

The world redrawn in 3D on three.js, the only view since step 08: a program,
run as the root skill `go3d` (`/go3d`). Its state, roadmap and tests plan
are in `go3d/` here (`STATE.md` first); its lab page `apps/lab/3d`, its
picture tests and their goldens `apps/lab/tools` (`npm run test:3d`); the view contract
(`docs/view.md`, `src/view/`) and its tests (`apps/lab/contract`,
`npm run test:contract`).
