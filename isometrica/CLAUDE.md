# isometrica - the world

Terrain and climate, buildings and roads, cities, traffic, weather and wind
as numbers, sound and music, the generators (the box models buildings,
roads and vehicles are made of), and the 3D view that draws it all. No
game and no screens: a game starts it and hands it a `ui` to talk to.
Nothing here may know about a particular game. Games import it as
`isometrica/<path under src>`, e.g. `isometrica/core/terrain`.

## Where things are (`src/`)

`core/` - the world's state and rules, headless - nothing of a view nor
a browser (`npm run test:core` plays it in node; skill `buildings`, core.md):

- `city.js` + `city/` (buildings, roads, population, jobs, water, stats):
  a city and every change made to it - build, clear, explode, replace. Hub,
  read in ranges.
- A building's life: `building.js`, `buildings.js`, `construction.js`,
  `levels.js` (upgrades), `burning.js`, `replacement.js`, `buildingstate.js`.
- Ground: `terrain.js` (tile index, heights; a cell - a tile and a floor),
  `scree.js` (what a wall made by hand gets once done),
  `hollows.js` (tunnels and caves: the names of the floors dug, their rules),
  `surface.js`, `climate.js`,
  `woods.js`, `ambient.js`. Also `rotation.js`, `roadrules.js`.
- `works.js` - the bulldozers as records: clearing, sweeping, demolishing a
  tile at a time; stepped by any stretch at once, saved with the city.
- Called out to a fire or a blast (skill `traffic`, cars.md): `responders.js`
  (the fire engines and police as the world's agents, records like the
  bulldozers), `fire.js` (a fire to fight, whoever fights it),
  `closures.js` (roads shut), `congestion.js` (how busy the roads are where
  nobody drives them), `roadgraph.js` (the roads as cars read them);
  `data/responders.js` the kinds.
- `logic.js` (the world's clock - `advance`, ticks, catching up - seeded
  chance, names that last), `commands.js` (what the player does, as plain
  objects: `Logic#command`), `vtime.js` (the game's time of day),
  `persistence/` (saves: by region - `regions.js` - in localStorage, a
  whole save for the server sync; skill `buildings`, saves.md).
- The world as a local server (skill `buildings`, server.md): `server.js`
  (moves it on by real time in fixed steps, takes commands, writes frames:
  shared/replica), `mirror.js` (a copy playing them), `serve.js` (the
  server on a worker).
- The world in shares, a server each (skill `buildings`, shares.md):
  `share.js` (a share's world, its commands and frames, bulldozers handed
  over), `sharehub.js` (shares in one thread), `shareclient.js` (copies of
  the shares a client's rings cover, a little behind).

`audio/` - sound: `soundman.js` (what the game plays when: music, places,
the town's hum, thunder, blasts, fire, the cars' engines and horns -
written against 2D's camera and lighting, not yet on 3D: the sound skill),
`distance.js`, `music.js`, `maker.js` + `audio.worker.js`,
`motor.worklet.js`, `wake.js`.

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
`worth.js` (what a building is worth, in words, for the screens),
`weather.js` and `wind.js` (the weather and the wind as numbers by the
clock: skill `rendering`), `traffic/` (`traffic.js` driving, 91 KB;
`cars.js` the records by region and tier, 100 KB; `coreroads.js`;
`regions.js`, `start.js` the traffic started round the view; skill
`traffic`), `host.js` + `server.worker.js` (where the world runs: in the
page, on a worker - city-sim's `?worker=on` - or a share on a server,
`?server=on`). No view in it: imports neither `view3d/`, three nor the
engine (but `events`).

`ground/` - the ground in three axes as a library (go3d step 17,
`go3d/steps/17-ground/LIBRARY.md`; the core keeps its ground in the store,
`Terrain#store`, the view draws by its mesh): `store.js`
(every edit over the generator's heights, sparse; plan, after, apply, saves, a
digest), `spans.js` (a tile's column as sums on heights), `shapes.js` (box,
ball, slab), `field.js`, `mesh.js`, `ledge.js`, `light.js`. Imports only
`shared` and terragen's cliffs and shape (lint).

`view3d/` - the view behind the contract (go3d; `docs/view.md`):
`view3d.js` (an engine-three Stage and Orbit, drawn on a change),
`cutaway.js` (the world cut open round a walker under the ground),
`fieldmesh.js` (a chunk with walls, corners of its own or anything dug, out of
`src/ground`; `?ground=old` draws it by `solidmesh.js`, `ledge.js`, `carve.js`,
`hollowmesh.js` and `terragen/solid.js`, as before go3d step 17),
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

`shared/gen/` - the generators: every building, road, vehicle, tree and
stone as boxes, cuts and materials (and, for 2D, how they were painted
into sprites - their next use is to be converted to 3D models, go3d step
09); every sound and piece of music:

- Out of boxes: `isobox.js` (the core), `blocks.js`,
  `stacking.js`, `compose.js`, `foundations.js`.
- Buildings: `houses.js`, `flats.js`, `offices.js`, `shops.js`, `civic.js`,
  `oldtown.js`, `parks.js`, `utilities.js`, `sites.js`, `brands.js`.
- The rest: `roads.js`, `terrain.js`, `trees.js`, `stones.js`,
  `vehicles.js` (+ `vehicleshapes.js`, the street types' bodies as
  sections for 3D), `animals.js`, `smoke.js`, `looks.js`.
- `catalog.js` - every picture and how to make it; `pack.js`.
- Sound: `sounds.js`, `music.js`, `dsp.js`, `skyline.js`, `country.js`,
  `bells.js`, `blast.js`, `fire.js`, `wind.js`, `whistle.js` (the far
  north's storm), `calls.js` (the animals), `motors.js`, `horns.js` (the
  cars'), `siren.js` (the police's).

`worldmap/` - the map of the world, seen from above, on a GPU canvas of
its own: tiles of numbers, some made ahead for a seed's world
(`worlds/`), some worked out on workers (skill `worldmap`).

`data/` - what can stand in the world (`buildings.js`, `houses.js`,
`shops.js`, ...).
`initialcity.js` is Peepstown's save (179 KB, denied).

`citygen/` - cities generated from a seed: skill `citygen`.

## lab/

React + Tailwind pages, one bench each: sounds, music, doppler, woods,
traffic, 3d, models (every 3D model on a turntable, by level, with
counts; `tools/go3d/turntable.mjs` its sheets), contract (the view
contract's test page, its world `contract/world.js`), ground (places on the
real ground, for `test:3d`). `cities/check.js` is `test:cities`'s check. Shared:
`lab/ui` (`lab.css`, `kit.jsx`, `pages.js` lists the pages). A new page is
an HTML file, its folder, and an entry in `lab/ui/pages.js`.

## Commands (here, or `-w isometrica` at the root)

- `npm run dev` - the lab. `npm run build:lab` - into `lab/dist`.
- `npm run test:traffic`, `npm run test:cities`, `npm run test:core`,
  `npm run test:shares` - headless tests (`test:core`: a town played in
  node, twice the same, saved by region and put together the world to the
  byte, and over the local server's protocol, on a worker thread too;
  `test:shares`: the town in shares, two clients' copies the shares' to
  the byte, bulldozers handed over an edge).
- `npm run bench` - the ground library's benchmark beside today's mesh.
- `npm run test` - `src/view`'s, `src/worldmap`'s, `src/terragen`'s and `src/ground`'s unit tests
  (Vitest).
- `npm run map:world` - the world's map made ahead, after the generator
  changed (`tools/worldmap.mjs`; `-- --check` whether it is due).
- `npm run generate:sounds`, `generate:music` - every sound and piece out
  as WAV files (`tools/gen*.js`); `npm run map:climate`
  (`tools/climatemap.mjs`).
- `npm run test:3d`, `test:contract` - the 3D view's tests (`tools/go3d`;
  root CLAUDE.md).
- `npm run sound:audition -- <round>`, `sound:measure`, `sound:live`
  (Web Audio rendered in a browser), `sound:texture` (likeness to a
  recording): the sound-design program's tools (`sound-design/tools/`;
  its `bench.mjs` drove the deleted fire bench).
- `npm run terrain:measure` - a world's shape in pictures and numbers:
  the terrain program's tool (`terrain/tools/`; root skill `terrain`).

## Skills (`.claude/skills/`)

- `buildings` - buildings and roads going up and coming down (sites,
  clearing, roadworks, demolition, blasts, fire, ruins), and the city: area,
  road network, people, jobs, water; the core's clock, chance, names and
  commands (core.md); the world as a local server (server.md); saves a
  region at a time (saves.md); the world in shares on servers (shares.md).
- `citygen` - city generation: `src/citygen`, its check (`lab/cities`),
  `test:cities`.
- `traffic` - how the traffic drives: Driver, junctions, lanes, routes,
  roundabouts, buses, how many cars and why; the cars by region and tier;
  road speeds and costs; the testbed and `test:traffic`.
- `rendering` - the weather and the wind as numbers by the clock
  (`view/weather.js`, `view/wind.js`), and where the drawing is now: the
  3D view (`view3d/`, `docs/view.md`, go3d).
- `generators` - buildings, roads, vehicles, trees and stones out of boxes
  (what go3d converts to models), ground and climate, the farms' animals,
  smoke; `src/data` catalogue rows.
- `sound` - sounds and music made from numbers (`shared/gen` sounds, music,
  dsp...), and what the game plays when (`src/audio`). New sounds and
  reworking how the game sounds go through the root `sound-design` program
  (state in `sound-design/`).
- `modelling` - checklists for making anything the 3D view draws
  (buildings, vehicles, animals, nature, ground, light, overlays): what
  the reviews and the owner taught.
- `worldmap` - the map of the world: its tiles, levels, files, shader.
- `lab` - the lab's pages, adding a page, building and deploying the lab.

## Docs

`README.md` - the overview and the index of the skills.
`docs/decisions.md` - the owner's general decisions on how the world's
agents, the traffic and features like them are built.
`docs/view.md` - the view contract: what the world and a game ask of a
view, its units, picking, the world's feed, what is left out.
`docs/world.md` - the design for a world far bigger than the screen: what
isometrica puts into the engine's (`engine/docs/world.md`); its steps are
built, and it keeps what is still to come.

## Multiplayer

One shared world for many players - profiles, cities' owners - built on the
engine's generic, transport-agnostic multiplayer, with games on top: a
program, run as the root skill `multiplayer` (`/multiplayer`). Its intent,
state, roadmap, open questions and findings are in `multiplayer/` here
(`STATE.md` first); its designs, once written, `docs/multiplayer.md` here
and the engine's. `tools/multiplayerstatus.mjs` prints the board.

## Terrain

A world shaped like the real one - continents, relief, slopes and
cliffs, 3D ground - is a program, the root skill `terrain` (`/terrain`);
its concept, state, rounds and knowledge in `terrain/` here (`STATE.md`
first, `CONCEPT.md` the direction).

## 3D

The world redrawn in 3D on three.js, the only view since step 08: a program,
run as the root skill `go3d` (`/go3d`). Its state, roadmap, tests plan and
goldens are in `go3d/` here (`STATE.md` first); its lab page `lab/3d`, its
picture tests `tools/go3d` (`npm run test:3d`); the view contract
(`docs/view.md`, `src/view/`) and its tests (`lab/contract`,
`npm run test:contract`).
