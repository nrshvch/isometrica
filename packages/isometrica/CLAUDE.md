# isometrica - the world

Terrain and climate, buildings and roads, cities, the traffic, and the
generators (the box models buildings, roads and vehicles are made of, the
sounds and the music): headless, it runs on a server. What draws it and plays
it is `packages/isometrica-view`, and nothing here - sources, tests, fixtures,
tools - imports that, the engine or three, nor names what only a browser has
(`npm run lint` fails otherwise; the saves alone ask for it, by `typeof`). No
game and no screens: a game starts it and hands it a `ui` to talk to.
Nothing here may know about a particular game. It is imported as
`isometrica/<path under src>`, e.g. `isometrica/core/terrain`, and five of
its tools for others' own (`isometrica/tools/args`, `isometrica/tools/world/page`, `.../go3d/compare`,
`.../coreloader`, `.../modulegraph`: `exports` in `package.json`).

## Where things are (`src/`)

`core/` - the world's state and rules, headless - nothing of a view nor
a browser (`npm run test:core` plays it in node; skill `buildings`, core.md):

- What is done to the world, for nothing, asking no city and no rules (lint):
  `clearing.js` (ground cleared, a building brought down), `shaping.js` (the
  ground moved, rock dug and put back), `sites.js` (`world.sites`: put up, in
  another's place, out of a save; rubble), `blast.js` (blown up, hit, fallen, set
  on fire).
- `city.js` + `city/` (buildings, roads, water, its commands): a city and every
  change made to it - build, clear, explode, replace: may it, what it costs, paid, done. The
  game's, on its way out (`docs/restructure/CITY.md`): nothing else of `src/`
  takes it in but what makes and saves one (lint).
- A building's life: `building.js`, `buildings.js`, `construction.js`,
  `levels.js` (upgrades), `burning.js`, `replacement.js`, `buildingstate.js`.
- A game is played in a world by what it adds to one (skill `buildings`, core.md):
  nothing here asks for it. The cities are on its economy - prices, money, people,
  jobs (rules.md) -, no file here: the city builder's is
  `packages/city-sim-rules`, which makes its worlds.
- Ground: `terrain.js` (tile index, heights; a cell - a tile and a floor;
  every edit kept in `packages/ground`'s store, `Terrain#store`),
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
  nobody drives them), `roadgraph.js` (the roads as cars read them),
  `networks.js` (which of them go together: the game adds them, one a city);
  `data/responders.js` the kinds.
- `namespace.js` - `namespace("Isometrica.X")`: the old global `Isometrica`,
  which the core and the data hang their parts on.
- `logic.js` (the world's clock - `advance`, ticks, catching up - seeded
  chance, names that last), `commands.js` (what is done to it by a word, as
  plain objects: `Logic#command`; three its own, the rest the game's to add), `vtime.js` (the game's time of day),
  `persistence/` (saves: by region - `regions.js` - in localStorage, a
  whole save for the server sync; skill `buildings`, saves.md).
- The world as a local server (skill `buildings`, server.md): `server.js`
  (moves it on by real time in fixed steps, takes commands, writes frames:
  world-sync/replica), `mirror.js` (a copy playing them), `serve.js` (the
  server on a worker).
- The world in shares, a server each (skill `buildings`, shares.md):
  `share.js` (a share's world, its commands and frames, bulldozers handed
  over), `sharehub.js` (shares in one thread), `shareclient.js` (copies of
  the shares a client's rings cover, a little behind).

`traffic/` - the traffic (skill `traffic`), headless: `traffic.js` driving,
91 KB; `cars.js` the records by region and tier, 100 KB; `coreroads.js`;
`regions.js`, `start.js` the traffic started round a view.

`land/` - what a game's world stands on: Terragen's Earth (`packages/terragen`),
made once, as the core's ground (`useTerragen`), and a spot for a new city (`startSpot`).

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

`data/` - what can stand in the world (`buildings.js`, `houses.js`,
`shops.js`, ...).
`initialcity.js` is Peepstown's save (179 KB, denied).

`citygen/` - cities generated from a seed: skill `citygen`.

## fixtures/

What the headless tests play on, also shown by the lab
(`isometrica/fixtures/<path>`): `freerules.js` (an economy that asks nothing,
and a world with cities on it), `freegame.js` (a game with no city), `trafficbed/` (the traffic testbed's world,
its scenarios), `cities/check.js` (`test:cities`'s check, told how
the game makes its world), `earth.js` (places on the Earth
players stand on: `test:earth`). And `pins.js`: how
the tests hold what is made of `Math.sin` the same on every machine.

The pages to look at all this without a game are an app of their own:
`apps/lab`.

## Commands (here, or `-w isometrica` at the root)

- `npm run test:traffic` - the traffic, headless, on the testbed's roads;
  `-- --earth` on those of cities on Terragen's Earth.
- `npm run test:cities`, `npm run test:core`, `npm run test:shares` (at the
  root, or `-w city-sim-rules`) - headless tests too, in `city-sim-rules`, as the
  towns they play are on the game's economy (`test:core`: nothing of
  `src/` takes in a view, three or the ground's mesher, however far down, and
  every file of it loads in node; a
  town played in node, twice the same, saved by region and put together the world to the
  byte, and over the local server's protocol, on a worker thread too;
  `test:shares`: the town in shares, two clients' copies the shares' to
  the byte, bulldozers handed over an edge). They stand on the core's own
  noise.
- `npm run test:earth` (at the root) - the four on Terragen's Earth, the ground players
  stand on (`-- --earth` of each): twelve cities in places of different kinds,
  some played, driven and shared, what comes of each held by value
  (`fixtures/earth.js`, which says how that is put right when it was meant).
- `npm run test` - the unit tests (Vitest): `src/core`'s, `src/land`'s, and
  what the generators make, held by value (`src/shared/gen/pins.test.js`,
  `seeds.test.js`: a seed or a table's row changed is red there, and how it is
  put right when it was meant).
- `npm run generate:sounds`, `generate:music` - every sound and piece out
  as WAV files (`tools/gen*.js`); `npm run map:climate`
  (`tools/climatemap.mjs`).
- `npm run terrain:measure` - a world's shape in pictures and numbers:
  the terrain program's tool (`terrain/tools/`; root skill `terrain`).

## Skills (`.claude/skills/`)

- `buildings` - buildings and roads going up and coming down (sites,
  clearing, roadworks, demolition, blasts, fire, ruins), and the city: area,
  road network, water, what it asks of the economy; the core's clock, chance, names and
  commands (core.md); the world as a local server (server.md); saves a
  region at a time (saves.md); the world in shares on servers (shares.md).
- `citygen` - city generation: `src/citygen`, its check (`fixtures/cities`),
  `test:cities`.
- `traffic` - how the traffic drives: Driver, junctions, lanes, routes,
  roundabouts, buses, how many cars and why; the cars by region and tier;
  road speeds; the testbed and `test:traffic`.
- `generators` - buildings, roads, vehicles, trees and stones out of boxes
  (what go3d converts to models), ground and climate, the farms' animals,
  smoke; `src/data` catalogue rows.

## Docs

`README.md` - the overview and the index of the skills.
`docs/decisions.md` - the owner's general decisions on how the world's
agents, the traffic and features like them are built.
`docs/world.md` - the design for a world far bigger than the screen: what
isometrica puts into the engine's (`packages/engine/docs/world.md`); its steps are
built, and it keeps what is still to come.

## Multiplayer

One shared world for many players - profiles, cities' owners - built on a
generic, transport-agnostic multiplayer (`packages/world-sync`), with games on top: a
program, run as the root skill `multiplayer` (`/multiplayer`). Its intent,
state, roadmap, open questions and findings are in `multiplayer/` here
(`STATE.md` first); its designs, once written, `docs/multiplayer.md` here
and world-sync's. `tools/multiplayerstatus.mjs` prints the board.

## Terrain

A world shaped like the real one - continents, relief, slopes and
cliffs, 3D ground - is a program, the root skill `terrain` (`/terrain`);
its concept, state, rounds and knowledge in `terrain/` here (`STATE.md`
first, `CONCEPT.md` the direction).
