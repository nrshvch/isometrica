# A world as big as you like, in isometrica

> Since go3d step 08 the 2D view is deleted on this branch: the paths below
> under `client/` and `engine/engine/`, and the `world:*` measures and
> `tools/world/` (Measuring), name that 2D code as it was - it lives on in
> git history and the 2D branches. What is kept is the design: the core,
> `shared/`, `src/traffic` and the 3D view (`packages/isometrica-view`) build on it.

How isometrica's world - the ground, the trees, the roads and the buildings,
the traffic, the smoke - is to be kept and simulated when it is far bigger
than the screen: by one player today, two cities far apart, one huge city,
and later many players at once, each in a different part of it.

The mechanism is the engine's, and is in
[the engine's world](../../engine/docs/world.md): regions with stable
addresses, records and their views, observers and the rings round them,
tiers, the scheduler, effects worked out from their source and the time, one
clock, seeded chance, and saving, sending and deciding by region. This is
what isometrica puts into it. Its nine steps are built (The way there);
what is left is still to come there.

## What there is now

**The camera decides what exists.** `tilesman` draws the chunks (24×24
tiles, 12 on a small screen) that come into the camera's view ring and lets
them go only once they have been beyond its near ring for a while - the
regions of a quadtree whose leaves are the chunks, worked out once a frame
(step 2; skill `rendering`, chunks.md). What is drawn is still all there is:
`chunkman` hands it on to `buildman` (building views made on a chunk coming
in, destroyed on it going, `client/buildman.js:299`, `:311`) and `envman`
(trees and stones), and a chunk let go of takes them with it.

**The cars are agents by region** (step 3; skill `traffic`, agents.md).
Each is a record kept by its chunk, stepped by one traffic system on the
core's roads (`traffic/coreroads.js`) - every frame in the view and near
rings, a few times a second within a budget in a coarse ring three to four
chunks further out, not at all beyond, where it sleeps and is brought up to
date as it wakes. Its game object is only its view, made in the view ring.
Panning away and back finds the same cars. How many there are still goes by
the city's roads in the chunks drawn, and new ones are put on there.

**The bulldozers are agents too** (step 5; skill `buildings`, going-up.md):
records of the world's (`core/works.js`), each with the tiles it has still
to get to, stepped by region as the cars are - every frame near the camera,
a few times a second in the coarse ring, beyond it brought up to date once a
second - and in one go however long it has been. What one does, a tile
cleared or a tile of a building down, is done by its record, seen or not;
they are saved with the city and brought on by the time since. A
bulldozer's game object, and a demolition's, is only its view, in sight.

**The core keeps the whole world and ticks all of it**, on one clock, with
no browser in it (step 6; skill `buildings`, core.md). `Logic`
(`core/logic.js`) has one world in memory: the terrain, every building and
road, the cities. Its clock goes on only by `advance` - by real time in
fixed steps of 50 ms, or as fast as a node tool likes (`npm run test:core`)

- and the whole world ticks every second of it, watched or not; after time
  away `catchUp` plays the ticks missed, a game day at most. Building,
  clearing, research and the bulldozers go by that clock, chance by a toss of
  the world's seed, every building and bulldozer has a name that lasts, and
  what the player does goes in as a command (`core/commands.js`).

**The world is a local server** (step 7; skill `buildings`, server.md).
Only `core/server.js` moves the world on and does commands; what it did -
the steps, the commands as JSON, pauses, a digest after every tick - goes
out as frames (`world-sync/replica`), which a copy plays (`core/mirror.js`).
The client sends commands through a host (`packages/isometrica-view/src/view/host.js`) and reads the
copy, a world of the same shape as before. In the page (the default) the
copy is the server's own world; with city-sim's `?worker=on` the server runs
on a Web Worker (`core/serve.js`), the page's world a copy playing its frames
(a few hundred bytes to a kilobyte a second), the saves made there and
written here. The copy plays every step, so the main thread still does the
world's work; only the saving leaves it.

**A city is saved a region at a time** (step 8; skill `buildings`,
saves.md): a small header (the time, the seed, the last name, the city's
own totals) and a record a region of 24 tiles - its ground's edits, what
stands there, who lives in it, the bulldozers - packed with
`world-sync/replica`, written only when it changed (`shared/records`: whatever
changes it marks its region, `Logic#touch`). The cars are kept by the same
regions, only those whose cars drove. Opening reads all of it at once, as
the city's sums are of the whole city; the server is still sent the whole
save, put together from the regions.

**The world can be on servers, a share each** (step 9; skill `buildings`,
shares.md; city-sim's `?server=on`, not deployed): a share of 16 by 16
regions is a world of its own under a server, its regions' records kept
by it, a Durable Object in city-sim's own environment. A client is
subscribed to the shares its coarse ring takes in, a copy of each opened
from the share's base and the frames since and played a little behind; a
command over a share's edge is done in both, a bulldozer coming to one is
handed to the next. The page draws one share's world, its city's.

**The smoke is worked out, not kept** (step 4; skill `rendering`,
smoke.md): a puff is a function of its source, its seed and the time, its
drift the wind's integral; the chimneys round the view are found by region
with their reach, and every puff alive is a row of one draw list, drawn in
one batch after the buildings. Nothing of it ticks or is a game object.
Puffs let out once (a car, a fire, a blast, a bulldozer) are rows of where
and when; when they are let out is still their emitter's.

**Every ticker runs every frame**, far or near: the engine's `World.tick`
(`engine/engine/world.js:379`) goes through every game object with something
to tick (the cars are stepped by the traffic system, by region, since step
3, chimneys and puffs tick no more since step 4, and the bulldozers are
stepped by region since step 5). A few scripts tick
less often by keeping their own count of the time.

**What is already done right**, and is the pattern for the rest:

- The ground and the trees are a function of the noise (`core/terrain.js`
  `calcZ`, `core/ambient.js`), with only what was changed kept on top
  (`Terrain#store`, `clearedTiles`, the trees taken away).
- Much is worked out from a time rather than ticked: a building going up
  (`core/construction.js` start, getProgress, on the world's clock), the grass growing back (`bareSince`,
  `bareFor`), ground being cleared, whether a chimney's fire is lit (a toss of
  the tile and the time, `client/smoke.js` burning), where the
  road crews stand (from the road's progress), the weather, the water, the
  lights blinking.

## How isometrica cuts up its world

**A quadtree over the ground.** The engine's implicit quadtree, over x and z
in world units; height is not cut, the ground being one layer with things
standing on it. A leaf is a chunk, 24 tiles across - `24 × tileSize` world
units, the root at the world's origin (`client/tilesman.js`) - so a few
leaves cover the screen. The server's share of the world, later, is a node a
few levels up: 16×16 leaves, 384 tiles across.

**Tiles are isometrica's.** A tile x, y is at `x × tileSize, height ×
tileZStep, y × tileSize` in the world (`client/terrain.js:762`), and its
region is the engine's `keyOf` that - never worked out from a tile's index.
The index, `(y << 16) ^ x`, stays what it is inside isometrica, with its edge
(below).

**The chunks the ground is drawn in** (24 tiles, `client/groundchunk.js`) are
the quadtree's leaves, so a region's ground is one chunk, drawn when the
region comes into the view ring. What is loaded, simulated and drawn follows
the regions and their tiers.

## What is what

The engine's three kinds, in isometrica:

- **State**: the ground and what was done to it (`Terrain#store`,
  `clearedTiles`, `bareSince`), roads and buildings, what is going up and
  coming down. What is procedural - the heights from the noise, the trees and
  stones - is not kept at all but worked out for a region when it is wanted;
  only what was done to it is.
- **Agents**: the traffic (step 3), and the bulldozers bringing ground and
  buildings down (step 5) - records by region, saved, brought up to date.
  A demolition is no agent of its own: the building keeps how far down it
  is, the bulldozers bring it the rest of the way, its view only shows it.
- **Effects**: smoke from chimneys, from broken-down cars, the bulldozers'
  dust, a demolition's debris. A puff is a function of its source, its seed
  and the time, its drift the wind's (since step 4); a chimney is a source
  by region, its fire a toss of its tile and the time. A burning building's
  smoke is let out by the fire's view, so only in sight: its fire as a
  source with its reach is still to come.

## The cases

- **Another player builds a road a tile beyond what I see.** The road is its
  region's state, applied by that region's owner whether the region is being
  simulated or not. My near ring is wider than my screen, so I am subscribed
  to the region and the road is in my copy of it already; its view is made as
  the region comes into sight. Further off still, I subscribe as I come close,
  and the region I am sent has the road in it.
- **Smoke from a building burning out of sight.** "On fire since t" is the
  building's state. Its reach takes in my screen, so its region is kept
  coarse; the puffs are worked out from the fire, the time and the wind, and
  those that have drifted into sight are drawn where they have got to.
- **Cars coming my way.** Agents in the near and coarse regions, driving; one
  crossing into sight gets a view right where it is.
- **Panning a chunk away and back.** The regions left go down to near, coarse
  or keep-alive, not out of memory in seconds, and their records are kept:
  the same cars, where they had got to.
- **Two cities far apart, or one huge one.** Each is simulated as fully as
  somebody is looking at it; the rest sleeps and is brought up to date when
  wanted. The core's tick of the whole world every second becomes the tick of
  the regions awake.

## Going over the whole world, today

What goes over everything now, and what each becomes:

- Every building is subscribed to the core's tick on its own
  (`core/building.js:391`), and the game asks its city whether it is missing
  anything every tick (`city.missing`, `city-sim-rules/src/books.js:45`): the regions awake are ticked,
  and what a building adds is kept as a rate and summed up the tree.
- The road network is worked out again for the whole city whenever anything
  in it changed (`city-sim-rules/src/city/cityroads.js:575`): a graph a region, kept up as
  the region changes.
- The sound goes through every building in the world for every survey
  (`client/audio/soundman.js:542`): the regions in the near ring, through the
  index.
- The renderer culls every game object and `World.tick` ticks every ticker:
  bounded by what is in sight, once views exist only there.
- A city was saved whole every five seconds: now a region at a time,
  those changed (step 8) - but put together whole to go to the server, and
  opened whole.

## Workers

isometrica paints its pictures on a worker (`client/generator.worker.js`,
on `OffscreenCanvas`), makes its sounds on another (`client/audio/audio.worker.js`),
and can run the whole simulation on a third, as a local server
(the game's `server.worker.js`, `?worker=on`; step 7): the world there, the
page's a copy playing its frames - commands in, frames out, the protocol
the shares on servers use too (step 9). What is still to come there:
a copy that takes state by region (typed tables, `Published` through shared
memory) instead of playing every step, so that the simulation's work leaves
the main thread; the bulldozers in sight stepped there with the camera's
rings; the heights and trees of regions coming into the near ring, from the
noise; a waking region's traffic brought up to date.

## Typed arrays, in isometrica

The engine's rule - all state in typed arrays, iterated over as typed arrays
only, game objects views at most, the renderer handed typed draw lists - and
where isometrica stands with it:

- **Typed already**: the ground, a game object a chunk with its tiles in typed
  arrays, culled from numbers alone (`client/groundchunk.js:57`); the heights
  the noise gives, kept in two typed arrays (`core/terrain.js:125`,
  `noiseHeight` `:132`); the engine's slots and what it draws a frame; and
  the smoke, its chimneys a store by region and its puffs rows of one draw
  list (step 4) - though each still goes to the GPU through `Lighting`, a
  call a puff.
- **Still objects, a frame at a time**: every picture is a `CachedSprite`
  (`client/cachedsprite.js:27`), handed to `Lighting.collect`
  (`client/lighting.js:394`) and asked to write itself (`glQuad`,
  `client/cachedsprite.js:492`) - a call a picture, reading fields of several
  objects; every tree is a game object, and so is every car in
  view (only its view, since step 3: the traffic keeps a row a car - its
  region, when it was stepped - but its driver and its errand are objects
  still); a building is a game object with its pieces as game objects under
  it.
- **Still objects in the core**: buildings in dictionaries by id and by tile
  (`core/buildings.js:208`, `:209`), and what was cleared off the ground
  (`clearedTiles`, `bareSince` in `core/terrain.js`); its shape is rows by tile
  (`packages/ground`).

What they become: pictures by number, the atlas a typed table; the ground
writing rows into a draw list instead of handing pictures over one by one;
trees and cars rows in draw lists and records in stores - the traffic as
structs of typed arrays, as the smoke is one draw list of particles already
(step 4); and in the core, every region's edits and
buildings as typed tables: heights by grid point, cleared ground as bits,
buildings as rows with a kind number.

## Measuring

Every step below is measured before and after, on the same world every run:
a fresh profile, `Math.random` seeded, looked at headless through Playwright
(`tools/world/`). The tools need a page running isometrica's client, served -
a game's build (the numbers here are city-sim's: `npm run build:city-sim`,
then `npx vite preview` in `city-sim`) - and know nothing of the game.

- `npm run world:fingerprint -- <url> <out.json>` - every quad the ground
  hands the GPU in a frame, the tile a pick finds at every 8th pixel, and the
  grid, from the side turned three ways and from above;
  `npm run world:compare -- <a.json> <b.json>` says IDENTICAL, or where the
  two first differ (and exits 1).
- `npm run world:bench -- <url> <out.json>` - a still frame's sections, the
  heap, a pass over the slots, a tile picked, the ground's own loop, chunks
  made and let go of on a pan, a quarter turn held and direct, what four turns
  allocate.
- `npm run world:streams -- <url>` - chunks made and let go of crossing a
  chunk's edge and back, on a quarter turn (direct and held) and on the view
  from above and back, counted until nothing more changes. Before step 2: 3
  and 3 on every crossing, 13 and 13 on a direct turn and on the view from
  above; now 3 and 0 the first time over the edge, nothing else.
- `npm run world:chunks -- <url>` - chunks kept straight through clearing and
  drawing again (exits 1 if not).
- `npm run world:traffic -- <url>` - on a city generated from a fixed seed
  (`--city=town|city|metropolis`; `none` for the town a new player starts
  on, which has few cars): the cars round where the camera starts, and how
  many of the same ones (by driver) are there after it has gone twelve
  chunks away and come back; and what the traffic's tickers take a frame,
  with the cars awake, stepped full and coarse, and seen, over the town, six
  chunks off, twelve, and sixty out in the country. It opens the game on
  that city through city-sim's own way of starting one (a session key), the
  only tool that knows a thing of the game.
- `npm run world:works -- <url>` - on the town a new player starts on: a
  building of two to six tiles demolished and the trees of a patch by it
  cleared, the game's own way, three times - watched, for how long it takes;
  with the camera twelve chunks away for a minute, when it got done and the
  game objects and tickers the works kept from eight seconds on; and saved
  and opened again (a reload) six seconds in, whether it goes on where it
  was and gets done.
- `npm run world:worker -- <url>` - the world in the page against the
  world on a worker (`?worker=on`): the main thread's ms on the world a
  frame and a second (moving it on, or playing the worker's frames), the
  bytes a second the frames come to, how long a command takes from sent to
  seen in the page's copy (twenty, and a clearing), and after a while with
  the bulldozers out whether the copy is the worker's world - both saved,
  the same to the byte, no digest off (exits 1 if not).
- `npm run world:saves -- <url>` - on a generated town: what saving writes
  to localStorage (the city's saves and the traffic's), bytes and rows a
  save and a minute, with the camera still for a minute and panning twenty
  chunks away and back over another; how long a save holds up the main
  thread; reading the save back whole, and the ground drawn after a
  reload; and whether what storage holds is the world, to the byte, before
  and after a reload (exits 1 if not). `--dump=<file>` saves the town
  mid-demolition with its cars, `--migrate=<file>` opens that save (made
  by another build) five seconds on: the same city, buildings and names,
  the demolition going on and done, the cars, and over a reload again.
- `npm run world:fire -- <url>` - on a city generated from a fixed seed: a
  building some way from a fire station (one put up by a road, if the city
  has none) set on fire the game's own way, and the world's fire engine and
  police car followed every second, records and views - sent, there, the
  fire put out in time, the road shut and the police car across it, sirens
  going, no car of the traffic driven onto the road shut, all back in
  after and the station's two engines on its apron before and after (exits
  1 if not). `--away` keeps the camera six chunks off meanwhile: the world
  answers all the same, nothing of it drawn. `--shots=<dir>` takes the
  scene and the station.
- `npm run world:frames -- <url>` - on a generated town, the camera still,
  with the engine's frame flags on (`--flags=`, default
  animFrames,wakeDue,idleSkip): the frames, rAF wakeups and timers a
  second, and the frames each source asked for and the world changes it
  made, by day, at night, in rain and zoomed out (packages/engine/perf step 04).
- `npm run test:shares` - in node, no browser: a generated town cut into
  shares, two clients subscribed by their rings, commands from both, a
  frame lost and a share opened again, ground cleared over an edge: every
  copy its share's world region by region to the byte, every bulldozer
  owned by one share at every frame, the same twice. `apps/server`'s
  `npm run test:server` tries the Durable Object, run locally, with two
  pages.
- `npm run world:smoke -- <url>` - on a generated town (`--city=town` by
  default): the game objects and tickers there are for smoke, what it costs
  a frame (its tickers, or since step 4 its section), the chimneys in reach
  and the puffs alive and on the screen, over the town, twelve chunks off
  and sixty out in the country; and whether the same time gives the same
  puffs, asked twice and again after going twelve chunks away and back.

To compare two builds: build one, copy its `dist` aside, build the other,
and serve both - one with `npx vite preview --port 4173`, the copy beside it
with `--port 4174 --outDir <the copy>`. Then three runs of each, turn about,
and the middle of the three: a software GPU shares the processor, so one run
says little, and three alternating ones agree.

Playwright is not one of the repository's dependencies - its browsers are a
download of their own. Cloud sessions have it; elsewhere,
`npm install -g playwright` and `npx playwright install chromium`.

## The way there

Built, every step on its own, measured before and after (Measuring) with
the debug panel's `Stats` and `npm run test:traffic`. How each works is in
the skills now; here is what it came to.

1. **The engine's parts, as libraries in `shared/`**, each tested and
   benchmarked - typed, spatial (partitions and indexes), random's toss,
   interest and schedule (now `world-sync`), draw: shared's skill `world`. The ground drawn
   from a draw list: `world:compare` IDENTICAL, its loop 0.0404 → 0.0394
   ms.
2. **isometrica's quadtree and rings that hold** (skill `rendering`,
   chunks.md): only the 3 chunks ahead made the first time over an edge
   (was 3/3 every way, 13/13 on a turn and from above).
3. **The traffic, the first agents** (skill `traffic`, agents.md): 86 of
   88 cars round the start found again twelve chunks away and back (was
   0); 0.08 ms a frame with every car asleep.
4. **Smoke worked out, not kept** (skill `rendering`, smoke.md): no game
   objects nor tickers for it (were 250 and 254), 0.27 ms a frame for all
   of it.
5. **Bulldozers and demolitions as agents** (skill `buildings`,
   going-up.md): done out of sight in the time they take in sight, saved
   and going on after a reload (before, a demolition stood half down for
   good).
6. **One clock, seeded chance, names that last** (skill `buildings`,
   core.md): a town played 36 game hours in node, the same save twice to
   the byte (`npm run test:core`).
7. **The simulation on a worker**, as a local server (skill `buildings`,
   server.md; `?worker=on`): the copy the worker's world to the byte, 1.1
   KB a second of frames; the clock by real time in steps of 50 ms.
8. **Saving a region at a time** (skill `buildings`, saves.md): a town's
   save every 5 s 32 KB → 0.5 KB with nothing changed, what storage holds
   the world to the byte (`world:saves`).
9. **Regions on the server** (skill `buildings`, shares.md; `apps/server`,
   its skill `server`; `?server=on`, a Worker of its own, not deployed): a share of 16 by 16 regions a Durable Object, its regions'
   records in its storage; clients subscribed to the shares their coarse
   rings cover, a copy a share from its base and the frames since, played
   100 ms behind, a lost frame asking for the base again; commands over an
   edge done in both shares; bulldozers handed over. _Done: in node
   (`npm run test:shares`) a town in 6 shares, two clients' 8 copies their
   shares' worlds region by region to the byte, 17 handovers of which 10
   bulldozers worked on both sides of an edge, never one in two shares nor
   lost, a road a tile beyond one client's view in its copy, one where
   nobody looked there once it panned over, the same twice; locally on the
   Durable Object (`npm run test:server`) two pages see each other's
   roads, a third finds both after they left, ground cleared over an edge
   from node handed between two of them; the default unchanged:
   `world:compare` IDENTICAL like for like (side1 1402 or 1409 quads on
   either build), frame 8.48 → 8.31 ms, saves and the worker as at step 8._

**Settled on the way**: the world's fixed step is 50 ms (server.md; the
traffic steps by the frame, as before); a region left is kept by the
ground's rings and hold (chunks.md), and the traffic's cars asleep for
good.

### Still to come

- **A city over more than one share**: every share's world has the city,
  but its money, research and people are each share's own (shares.md, Not
  yet). Its totals - and the road network, the sound's survey, a tick of
  every building - kept by region and summed up the tree (Going over the
  whole world, today).
- **Copies that take state by region** instead of playing every step:
  the regions' state in typed tables (Typed arrays, in isometrica), frames
  of their changes (`world-sync/replica` Table, `Published`), so that the
  simulation's work leaves the main thread and a page can draw the regions
  of several shares - today it draws one share's world, the ground of the
  next the noise's.
- **The regions awake ticked, not the whole world**: two cities far apart,
  one huge one (The cases) - a share's world still ticks all it has.
- **Cars as the server's agents**, handed over as the bulldozers are; a
  burning building's smoke as a source with its reach (What is what).
- **The server as the game's**: saves through the shares rather than the
  page, who may connect, a share asleep woken by an alarm (`apps/server`'s
  skill, Not yet).

**Once built**, how a part works is written in the skill of the package it is
in (`<package>/.claude/skills/`), as the repository does it, and this design
keeps only what is still to come.

## Found on the way

- Puffs were sorted in among the buildings by where they were; drawn as one
  batch after them they are hidden by the depth buffer instead, all of a
  puff as near as its middle and half its height more (the engine
  renderer's billboard), so what is in front of it is told a pixel at a time.
- Smoke took numbers off `Math.random` every frame. With it gone, a world
  opened seeded (`tools/world/page.mjs`) goes on differently from before
  once it is running - the same town grows other buildings - so tools that
  run a while compare like with like only on the same build.
- A burning building's smoke is let out by its view (`client/fires.js`),
  a demolition's by its own: none out of sight. The bulldozers' dust is let
  out in view only, by design.

- A tile's neighbour worked out by adding to its index is wrong from y =
  32768 and at x = 65535 (`core/terrain.js:164`, `:684`, `core/buildings.js:67`
  and a few files more: `building.js`, `construction.js`, `ambient.js`,
  `city/cityroads.js`, `city/citybuildings.js`).
- A building's view is made when it is built even when its chunk is not
  loaded (`client/buildman.js:814`), and stays until that chunk has come in
  and gone again.
- Before step 5 a demolition opened again stood half down for good, the
  bulldozers gone with the page, till it was demolished again; and out of
  sight a tile of it came down in no time, with no view to say how long its
  fall took (now `KNOCK_MS`, 2.4 s, in sight the fall's own). A
  demolition's view was never let go of once made; now it goes with its
  chunk.
- `world:fingerprint`'s second side (a quarter turn from the start) is not
  steady: run to run, on the same build, its quads come out one of three
  ways (1402, 1406 or 1409, the shore drawn from tiles a little apart), so
  a compare is IDENTICAL only against a run that came out the same way.
  The other three views always are.
- Bulldozers brought up to date in one go each do all they did in that
  stretch before the next does any: what two of them did within the same
  stretch is done in the order of their rows, not of when.
- The traffic was saved whole every five seconds (`Carman#save`): every
  car of every region visited, asleep or not, so it grew with the world
  seen. Since step 8 only the regions whose cars drove are written.
- A region woken has its cars where they were left: only what they were
  waiting out goes on (`CarAgent#advance`); their driving is not played
  over, and they did not drive while asleep.
- Headless, the game draws two frames a second, so every coarse region is
  due every frame: the coarse budget (1 ms) is what bounds them there. The
  regions round the camera cost the traffic about 0.08 ms a frame when no
  car is awake.
- The bus stops and the lorries' starts are still the loaded roads
  (`client/roadman.js` getStops, getRoadTiles), the same tiles as the
  chunks drawn.
- What carman found in the chunks drawn was kept two seconds whatever was
  drawn meanwhile: coming back to a town, its cars were counted against the
  roads of where the camera had been, and nearly all taken off
  (`reconcile`). Now found again whenever a chunk is drawn or let go of
  (`Tilesman#version`).
- Before step 6 a building went up on the real clock (`setTimeout`,
  `Date.now`) while the world's ticks went by a timer of their own and the
  bulldozers by the frames: hidden, the buildings went on going up, the
  bulldozers stood still and the ticks were made up for after. Step 6 put
  all of it on one clock, moved by the frames - so under 5 frames a second
  (the engine's 200 ms cap; headless, 2 a second) the world went slower
  than real time. Since step 7 the clock goes by real time in fixed steps,
  however few frames there are.
- The client wrote to the world outside commands: a block's look picked as
  it was first drawn (`compoundbuilding`) and the bus stops (`carman`) on
  the building itself, a site's bulldozers sent by `buildman` on hearing it
  was built (so in node nobody sent them), a fire's view burning its
  building down, `clearworks` stepping the bulldozers near the camera, and
  a demolition's view saying how long a tile takes to fall. A copy of the
  world on a worker would come out different: now the first two are a
  command (`look`), the sweep is the core's, and a copy (`Logic#follows`)
  takes none of the rest - its bulldozers go a second at a time, as the
  worker's frames have them.
- Opening a save asked the real clock twice (the bulldozers brought on,
  then the ticks caught up), a few ms apart; now once (`CityPersistence`
  `opened.now`), so a copy opened from the same save at the same time is the
  same world.
- On a worker, a command is seen in the page's copy a frame of the page
  later: headless, where the page draws two frames a second, about 460 ms;
  the worker answers within a millisecond, the page is busy drawing.
- The client asked for the city as `getCity(0)`: right only because the
  first city a page made was numbered 0, counted per page. A city keeps its
  number in the save now, counted per world (`CityService#nameCity`).
- `namespace` hung everything on `window`, and `data/buildings` took its
  layers from `client/renderlayer`: the core could not load in node without
  a `window` made for it, nor without the client. Now `globalThis`, and the
  layers are `data/renderlayer`.
- A city's names and seed are kept with its save, in its header, not by
  region: two players' cities would count from the same 0. The shares of
  one city count apart (step 9); two cities in one world do not yet.
- `world-sync/replica`'s Writer padded a record with whatever an earlier frame
  had left in its buffer: the same records were not the same bytes, so a
  region made again always looked changed. It pads with zeros now.
- `Terrain#save` and the people by house went in the order of a JS object's
  keys: ascending for tiles below y 32768, the order they came in beyond
  (their index is negative there), so a save put together from regions
  could not be told to be the same. Both are sorted by the tile, as
  unsigned, now - as before for every tile but those.
- Every five seconds the city wrote its whole save, 32 KB for a town, with
  nothing in it changed; now a header of 500 bytes and the regions
  changed.
- A quarter turn and the view from above take the camera to the world's
  origin on the way (`client/components/camerascript.js:533`, `:345`): the chunks no longer follow it
  (worked out once a frame), but whatever else listens to the camera moving
  hears it there (`cityman` keepWhere).
- A copy cannot be opened from a world already running: its clock, the
  time to its next tick and what is left of a step are not in a save, so a
  copy opened from one goes on differently. A share keeps what its world
  was opened from and every frame since, which a copy opens from and plays
  (a new base is the share saved and opened again, its copies too).
- Two shares opened from the same save would give the same names: each
  counts its own, every 4^8th from its index (`Logic#name`).
- A clear over a share's edge done in each share on its own sent a crew
  from each, none crossing: the share of its first tile crews the whole
  stretch, the tiles the others cleared waiting there only while it does.
- A tile's corners on a share's edge (the ground's grid points) are moved
  by the share of whichever tile was shaped: each share keeps its own.
- wrangler left isometrica's `import Events from "events"` to node's
  `events`: ours is `shared/events` since.
- A page given a city's address it has nothing of, and the saves server
  neither, opens no city under that id; on the server it asks the city's
  directory which share the city is in (`home`) and is sent it.
