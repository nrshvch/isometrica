# isometrica - the world

Terrain and climate, buildings and roads, cities, traffic, the world's
lights and weather (drawn by the engine's renderer), sound and music, and the generators that paint
every picture. No game and no screens: a game starts it and hands it a `ui`
to talk to. Nothing here may know about a particular game. Games import it as
`isometrica/<path under src>`, e.g. `isometrica/core/terrain`.

## Where things are (`src/`)

`core/` - the world's state and rules, headless - nothing of the client nor
a browser (`npm run test:core` plays it in node; skill `buildings`, core.md):

- `city.js` + `city/` (buildings, roads, population, jobs, water, stats):
  a city and every change made to it - build, clear, explode, replace. Hub,
  read in ranges.
- A building's life: `building.js`, `buildings.js`, `construction.js`,
  `levels.js` (upgrades), `burning.js`, `replacement.js`, `buildingstate.js`.
- Ground: `terrain.js` (tile index, heights), `surface.js`, `climate.js`,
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

`client/` - the world on screen:

- Buildings: `buildman.js` (hub, 68 KB), `buildingview.js`,
  `compoundbuilding.js`, `siterenderer.js`, `worklights.js`, `yards.js`,
  `worth.js`, `serviceman.js`.
- Clearing and coming down: `clearworks.js` (the bulldozers stepped by
  region and tier, their game objects views), `demolition.js`,
  `explosion.js`, `collapse.js`, `fires.js`, `rubble.js`, `ruin.js`,
  `burnt.js`, `felling.js`. Smoke: `smoke.js` (puffs worked out from their
  source and the time, drawn as particles), `wind.js`.
- The animals: `herds.js` (cows and sheep as records walking their farms'
  pens, bears roaming regions' wild land, near the camera, drawn after the
  buildings; skill `generators`, roads-vehicles-smoke.md).
- Roads: `roadman.js`, `road.js`, `roadview.js`, `roadworks.js`.
- Traffic: kept in `view/traffic/` (below); here `carman.js` (2D's views
  of the cars and their tick on the engine's loop, over
  `view/traffic/cars`), `pathfinding/`, `responders.js` (the
  world's fire engines and police drawn: views on the roads after their
  records, the engines at home on a fire station's apron).
- Drawing - the engine's renderer does the GL (`engine/engine/render/`;
  no GL or GLSL here): `lighting.js` (its `Config.gl` plug-in: the sun by
  the hour, night, lamps, beacons, handed to it as data), `weather.js`,
  `spritecache.js`, `cachedsprite.js`, `canvascache.js`,
  `generator.js` + `generatorcore.js` (the painting worker), `preloader.js`,
  `groundchunk.js`, `terrain.js`, `chunkman.js`, `tilesman.js` (which
  chunks are drawn: the camera's rings, shared/interest), `groundahead.js`
  (Terragen's ground blocks worked out ahead on a worker), `frames.js`
  (frames asked of the engine's loop; skill `rendering`, camera.md),
  `engineflags.js` (the engine's switches a game starts with: exactly
  `?engine=`'s, else the engine's defaults as a debug panel flipped them).
- Where the world runs: `host.js` (a wrapper of `view/host.js` adding the
  engine's Stats timing); `vkaria.js` CoreClock gives it the real time a
  frame.
- `view2d.js` - the 2D view behind the view contract (`src/view/`), a
  thin layer over the camera script, hilites and sprite cache.
- Camera and input: `view.js`, `turner.js` (turning; its GL the engine's
  `TurnView`),
  `components/camerascript.js`, `cameracontrol.js`, `areaselector.js` (2D's
  picking and handles over `view/selection`);
  lines and words over the city: the engine's `GLCanvas`.
- Sound: `audio/` (`soundman.js`, `distance.js`, `music.js`, `maker.js`,
  `motor.worklet.js`).

`view/` - the view contract (`docs/view.md`): `contract.js` (what a view
is, its units), and what both views share - `pick.js` (a screen point to a
tile: the view's ray cast over the ground, `shared/tileray`), `feed.js`
(the tiles whose buildings, ground or scenery changed, rows a frame),
`selection.js` (a selection of footprints, its handles and drags; unit
tests `selection.test.js`, `npm test`), `orders.js` (what a tool sends the
world: quotes, commands, error words), `shaping.js` (clearing, raising,
lowering the ground), `tools.js` (the player's tools over the contract:
the 3D view's), `traffic/` (the cars both views draw: `traffic.js` driving,
91 KB; `cars.js` the records by region and tier, 100 KB; `coreroads.js`;
`regions.js`, `start.js` the traffic for the 3D view; skill `traffic`),
`host.js` + `server.worker.js` (where the world runs: in the page, on a
worker - city-sim's `?worker=on` - or a share on a server, `?server=on`).
No view in it: imports neither `client/`, the engine (but `events`) nor
three.

`view3d/` - the 3D view behind the contract (go3d; `docs/view.md`):
`view3d.js` (an engine-three Stage and Orbit, drawn on a change),
`ground.js` (the world's ground in chunks of 48, flat colours, water's
surface, streamed to the fog, re-meshed from the Feed), `buildings.js`
(stand-ins - `standin.js` - at three levels by `ChunkLod`, sites, rubble,
road strips), `cars.js` (the traffic's stand-ins, one InstancePool),
`words.js` (words over the city, DOM), `thumbnail.js`, `marks.js`,
`input.js`. Never imports
`client/` or the 2D engine.

`shared/gen/` - the generators, run in the worker and in node tools:

- Painting out of boxes: `isobox.js` (the core), `blocks.js`,
  `stacking.js`, `compose.js`, `foundations.js`.
- Buildings: `houses.js`, `flats.js`, `offices.js`, `shops.js`, `civic.js`,
  `oldtown.js`, `parks.js`, `utilities.js`, `sites.js`, `brands.js`.
- The rest: `roads.js`, `terrain.js`, `trees.js`, `stones.js`,
  `vehicles.js`, `animals.js`, `smoke.js`, `looks.js`.
- `catalog.js` - every painted picture and how to paint it; `pack.js`.
- Sound: `sounds.js`, `music.js`, `dsp.js`, `skyline.js`, `country.js`,
  `bells.js`, `blast.js`, `fire.js`, `wind.js`, `whistle.js` (the far
  north's storm), `calls.js` (the animals), `motors.js`, `horns.js` (the
  cars'), `siren.js` (the police's).

`data/` - what can stand in the world (`buildings.js`, `houses.js`,
`shops.js`, ...) and the layers it is drawn in (`renderlayer.js`).
`initialcity.js` is Peepstown's save (179 KB, denied).

`citygen/` - cities generated from a seed: skill `citygen`.

## lab/

React + Tailwind pages, one bench each: sprites, sounds, music, doppler, woods,
traffic, buildings, demolition, replace, explosion, fire, climate, snow, cities,
lighting, 3d, contract (the view contract's test page). Shared: `lab/ui`
(`lab.css`, `kit.jsx`, `pages.js` lists the pages), and `lab/bench/world.js` (the world a bench runs the game's own way).
A new page is an HTML file, its folder, and an entry in `lab/ui/pages.js`.

## Commands (here, or `-w isometrica` at the root)

- `npm run build` - `dist/gfx` (`tools/packsprites.js`).
  Run it again after changing a generator while a dev server runs.
- `npm run dev` - the lab. `npm run build:lab` - into `lab/dist`.
- `npm run test:traffic`, `npm run test:cities`, `npm run test:core`,
  `npm run test:shares` - headless tests (`test:core`: a town played in
  node, twice the same, saved by region and put together the world to the
  byte, and over the local server's protocol, on a worker thread too;
  `test:shares`: the town in shares, two clients' copies the shares' to
  the byte, bulldozers handed over an edge).
- `npm run world:fingerprint|compare|bench|streams|chunks|traffic|smoke|works|worker|saves|frames` - what
  the world costs and hands the GPU, against a game's build served
  (`tools/world/`, `docs/world.md` Measuring); `world:fire` - a fire
  answered in the game's own client, near or `--away`.
- `npm run generate:*` - `tools/gen*.js`.
- `npm run sound:audition -- <round>`, `sound:measure`, `sound:live`
  (Web Audio rendered in a browser), `sound:texture` (likeness to a
  recording), `sound:bench` (the game's sound on the fire bench,
  headless): the sound-design program's tools (`sound-design/tools/`).
- `npm run terrain:measure` - a world's shape in pictures and numbers:
  the terrain program's tool (`terrain/tools/`; root skill `terrain`).

## Skills (`.claude/skills/`)

- `buildings` - buildings and roads going up and coming down (sites,
  clearing, roadworks, demolition, blasts, fire, ruins), and the city: area,
  road network, people, jobs, water; the core's clock, chance, names and
  commands (core.md); the world as a local server (server.md); saves a
  region at a time (saves.md); the world in shares on servers (shares.md).
- `citygen` - city generation: `src/citygen`, the cities bench,
  `test:cities`.
- `traffic` - how the traffic drives: Driver, junctions, lanes, routes,
  roundabouts, buses, how many cars and why; the cars by region and tier;
  road speeds and costs; the testbed and `test:traffic`.
- `rendering` - what the world hands the engine's renderer and when: the
  light (sun, night lamps, windows, beacons), weather's numbers, wind,
  smoke, the sea, the camera turning and zooming, lines and words over the
  city, ground chunks. How it is drawn: the engine's skill `rendering`.
- `generators` - how every picture is painted: the worker, manifests and
  sprite cache, buildings out of boxes, ground and climate, trees, stones,
  roads, vehicles, the farms' animals, smoke; `src/data` catalogue rows.
- `sound` - sounds and music made from numbers (`shared/gen` sounds, music,
  dsp...), and what the game plays when (`client/audio`). New sounds and
  reworking how the game sounds go through the root `sound-design` program
  (state in `sound-design/`).
- `lab` - the lab's pages and benches (`bench/stage.js`, `bench/world.js`),
  adding a page, building and deploying the lab.

## Docs

`README.md` - the overview and the index of the skills.
`docs/performance.md` - where a frame and a tick go, the debug panel.
`docs/decisions.md` - the owner's general decisions on how the world's
agents, the traffic and features like them are built.
`docs/view.md` - the view contract: what the world and a game ask of a
view (2D or 3D), its units, picking, the world's feed, what is left out.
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

The world redrawn in 3D on three.js, beside the frozen 2D view: a program,
run as the root skill `go3d` (`/go3d`). Its state, roadmap, tests plan and
goldens are in `go3d/` here (`STATE.md` first); its lab page `lab/3d`, its
picture tests `tools/go3d` (`npm run test:3d`); the view contract
(`docs/view.md`, `src/view/`) and its tests (`lab/contract`,
`npm run test:contract`).
