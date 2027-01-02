# Isometrica monorepo

One isometric world and the game played in it, as npm workspaces: what is
opened in a browser in `apps/`, what it is made of in `packages/`, the repo's
management alone at the root. Node 24, plain ES modules (no TypeScript), Prettier (`npm run format:check`).

## Packages

Who may import whom (`npm run lint` fails otherwise):

- `shared` - from none of the others.
- `world-sync`, `engine`, `terragen` - from `shared`.
- `ground` - from `terragen` (its `src/`: `terragen/cliffs` alone) and
  `shared`.
- `isometrica` - from `ground`, `terragen`, `world-sync` and `shared`: no
  engine, no three, nothing of `isometrica-view`.
- `isometrica-view` - from `isometrica`, `engine` and what `isometrica` may.
- `city-sim-rules` - from `isometrica` and `shared`.
- `apps/city-sim` - from every package; `apps/lab` too, of `city-sim-rules`
  `/world` alone; `apps/server` - from `city-sim-rules`,
  `isometrica`, `world-sync` and `shared`.
- Each by its name, never by a path.
- No package imports an app, no app another app.
- Inside `isometrica-view`, the view contract (`packages/isometrica-view/docs/view.md`):
  `src/view/` (the contract and what is not the view's own: pick, feed,
  selection, orders, tools, host) imports no view (`view3d`,
  three) and nothing of the engine.

The packages:

- `packages/shared/` - generic libraries, imported as `shared/<lib>` (`shared/random`,
  `shared/events`). See Code below and `packages/shared/CLAUDE.md`.
- `packages/world-sync/` - a world kept the same on many machines, knowing no
  world and no transport: `world-sync/replica`, `shares`, `interest`,
  `schedule` (its `CLAUDE.md`).
- `packages/engine/` - `engine/three`, the generic three.js layer of the 3D
  view (`Stage`, `ChunkBatch`, `InstancePool`, `ChunkLod`, `Orbit`, `Lines`),
  and `engine/reactive-property`. The 2D
  engine and renderer are deleted on this branch (go3d step 08; the 2D
  game lives on in other branches).
- `packages/terragen/` - a seed in, a world's heights out, pinned by hash: a
  change of them is another map for every player (its `CLAUDE.md`).
- `packages/ground/` - the ground in three axes: its store (`ground`: what is
  shaped, dug and heaped) and its mesh (`ground/mesh`), apart, so that the
  core loads no mesher (its `CLAUDE.md`).
- `packages/isometrica/` - the world, headless, knowing no game: terrain, buildings, roads,
  traffic, the generators (the box models the buildings, roads and vehicles
  are made of, the sounds), city generation. Runs on a server. No game and no
  screens of its own.
- `packages/isometrica-view/` - the world drawn and heard: the 3D view
  (`src/view3d`), what stands between a view and the world (`src/view`:
  picking, the player's tools, where the world runs, weather and wind as
  numbers), the map of the world, sound. No game and no screens either.
- `packages/city-sim-rules/` - the city builder's rules, headless, for the
  game and its server alike: the tick, going on while away, the choice of a
  start, the city's area, a replacement's price, and the economy: prices, taxes,
  people, jobs, the treasury (its skill `economy`). The world knows none of it:
  the game's worlds are made here (`/world` newWorld), its cities (`src/city/`, skill
  `city`) put in. No screens (its `CLAUDE.md`).
- `apps/city-sim/` - the city builder (React, Tailwind, zustand; a Cloudflare
  Worker keeps the saves), drawn by the 3D view. https://peeps.land
- `apps/server/` - the world's server on Cloudflare: a share of a city's
  world a Durable Object (`?server=on`). Never deployed; what it needs of the
  game is bound to it, not imported (its `CLAUDE.md`).
- `apps/lab/` - pages to look at the packages and debug them without a game,
  and the tests that draw and drive those pages (`test:3d`, `test:contract`).

Each package has its own `CLAUDE.md` and `.claude/skills/`. They load only
once you read or edit a file in that package, so knowledge stays where it
belongs:

- How the world works → `packages/isometrica/`. Never in the game's files. How it is
  drawn → the 3D view (`packages/isometrica-view/src/view3d`, `packages/isometrica-view/docs/view.md`)
  and the go3d program below.
- How code is written to spare memory and the processor - the standard
  (nothing allocated in hot code, typed arrays, results written where the
  caller says), its audit and its phases → the root skill `code-perf`
  (`/code-perf`; `/code-perf status`), a program run a phase at a time; its
  state is in `docs/code-perf/`.
- Engine performance → the root skill `engine-perf`: paused, what it
  measured (the 2D renderer) deleted; its history is in `packages/engine/perf/`.
- Multiplayer (the generic, transport-agnostic part, `world-sync`; isometrica's
  shared world on it: players, profiles, cities' owners) → the root skill
  `multiplayer` (`/multiplayer`; `/multiplayer status` to ask where it
  stands), a program; its state is in `packages/isometrica/multiplayer/`.
- How the game sounds → the root skill `sound-design` (`/sound-design`), a
  program run a round at a time (research, options, the owner picks); its
  state is in `packages/isometrica-view/sound-design/`.
- The world's terrain (continents, relief, slopes and cliffs, 3D ground)
  → the root skill `terrain` (`/terrain`; `/terrain status`), a program
  run a round at a time (research, options measured and reviewed by its
  agents in `.claude/agents/`, the owner picks); its state is in
  `packages/isometrica/terrain/`, what it made `packages/terragen/`.
- The move to 3D (the world redrawn as low-poly on three.js with a camera
  that orbits; 3D the only view since step 08) → the root skill `go3d`
  (`/go3d`; `/go3d status`), a program run a step at a time; its state is
  in `packages/isometrica-view/go3d/`.
- The world on a server → `apps/server/` (how a share of it works →
  `packages/isometrica/`, skill `buildings`).
- The game's screens, saves, deploy → `apps/city-sim/`. Its cities, rules and
  economy → `packages/city-sim-rules/`. Never in another package.

The code is being cut into `apps/` and `packages/`, a branch a phase
(`claude/packages`, `claude/packages-1` and on): the plan, the audit and the
baseline each phase is checked against are in `docs/restructure/` (`PLAN.md`
first).

## Code

- **Data-oriented wherever it can be.** Keep the data many things share in
  typed arrays (one array per field, indexed by entity), and write the hot
  loops over those arrays. Objects and classes are views of that data - a
  mesh, an instance - not where it lives. The pattern is
  `packages/isometrica/src/traffic/cars.js`: the cars as records by region, and
  `packages/isometrica-view/src/view3d/cars.js` one instance pool drawing them.
- **Hot code allocates nothing.** What runs every frame, every tick or once
  for each of many is marked `@hot` in its comment and makes no object,
  array, function or string: its memory is made once and grown, its results
  go where the caller says. Lint holds it (`hot/no-alloc`); an allocation
  that is meant says why (`// alloc: <why>`, `// cold: <why>`). The standard,
  the three kinds of code and why: the root skill `code-perf`, `standard.md`.
- **Tools first, then the task.** When a task needs something generic, build
  that part as a library in `packages/shared/` - small, encapsulated, nothing of any
  package in it - and do the task as the integration of it. Look in `packages/shared/`
  before writing something generic again.
- **Every library in `packages/shared/` has unit tests and a benchmark**
  (`<lib>.test.js`, `<lib>.bench.js`, Vitest): the tests say it works, the
  benchmark keeps how fast it is measured. A change to a library runs both.
- `npm run lint`, `npm run format:check`, `npm test`, `npm run bench` - CI
  (`.github/workflows/checks.yml`) runs them all on every push and pull
  request. Lint must stay clean: fix what it finds rather than switching rules off.

## Reading

Many files are 20-120 KB, a third of it comments.

- Start from the package's `CLAUDE.md` map and its skills, not the READMEs.
- Find with Grep/Glob. Read a big file (over ~20 KB) in a range round the
  match (offset/limit), not whole.
- Grep the READMEs for what you need; don't read them whole.
- Pipe long build or test output through `tail -n 40`.
- Generated and data files are denied for reading in `.claude/settings.json`.

## Writing

- How an area works is written once, in that package's skill
  (`<package>/.claude/skills/<area>/`), not again in comments and READMEs.
  The model is `packages/isometrica/.claude/skills/citygen`.
- Code comments: a line or two of what and why, pointing at the skill when
  there is one. Don't restate the code.
- READMEs are overviews for people: change them when the layout, the
  commands or what a package is changes, not for every feature. A game's
  player-facing write-ups go in its `docs/`.
- Commit message: a one-line subject in the repo's plain style, a body of at
  most five lines.
- A change that makes a `CLAUDE.md` or a skill wrong fixes it in the same
  commit.

## Commands (root)

- `npm install` - every workspace at once.
- `npm run dev:city-sim`, `dev:isometrica` (the lab).
- `npm run build` (the game; also `build:city-sim`), `build:lab`.
  The packages are imported from source.
- `npm run test:traffic`, `npm run test:cities`, `npm run test:core`,
  `npm run test:shares` - the world's headless tests, on the core's noise: the
  traffic's in `isometrica`, those that play a town on the game's economy in
  `city-sim-rules`.
- `npm run test:earth` - the same on Terragen's Earth, seed 1, the ground
  players stand on: cities, towns played, driven and shared at places of
  different kinds, held by value (`packages/isometrica/fixtures/earth.js`;
  about two minutes).
- `npm run map:world -w isometrica-view -- --check` - whether the map made ahead
  is of the world terragen gives (seconds; CI runs it).
- `npm run dev:shares` - the game with its world on the server, locally
  (`apps/server`).
- `npm run test:server` - the same built and run by itself, and tried with
  three pages and a client from node (`apps/server/tools/servertest.mjs`; about
  100 s; what is wrong with the server today it says as `known wrong`).
- `npm run multiplayer:status` - where the multiplayer program stands,
  and its work on branches not merged yet.
- `npm run test:alloc3d` - what the game allocates a frame on the page's
  thread, by who allocated, and its collections: at rest, panned, turned,
  zoomed, frames of 16 ms by a held clock (`apps/city-sim/tools/alloc3d.mjs`;
  `-- --brief`, `--phase=<name>`, `--stacks=<n>`, `--check`; skill
  `code-perf`). `npm run test:same3d` - the game's pictures at eight stops of
  the camera, of two trees, held to the same bytes (`-- --out=<dir>` on one,
  `-- --against=<dir>` on the other): a change that is to draw nothing
  differently. `npm run code-perf:scan` - the constructs that allocate,
  counted by area. `npm run test:lint-rules` - the lint rule's own tests.
- `npm run lint`, `npm test` (the unit tests of every package, one after the
  other, and what `apps/server` is made of), `npm run bench`. The game and the
  lab have no tests of their own there: theirs are driven in a browser, below.
- `npm run test:alone` - the same tests and the world's headless ones, each
  package in a folder with only what it may import and what its `package.json`
  declares (`tools/alone.mjs`; `-- <name>` one; a minute; CI runs it): a new
  package gets a row there.
- `npm run test:deploys` - whether what the game and the lab are built of
  deploys them: each tested and built again without the files its workflow's
  `paths` leave out, to the same bytes (`tools/deploys.mjs`; half a minute;
  CI runs it). A new package deploys both till a line there leaves it out.
- `npm run test:3d` - the 3D lab's scenes drawn in headless Chromium (software
  GL) at 640x400 and compared to `apps/lab/tools/goldens/` (`-- --update`
  writes them, `-- --scene=<name>` runs one; scenes listed in
  `apps/lab/tools/scenes.mjs`; a failed diff lands in git-ignored
  `apps/lab/tools/out/`); the real ground's (`apps/lab/ground`: a cliff, by a low
  sun too, ground shaped by hand, a cliff by the sea, a tunnel) with their
  ground's triangles counted and hashed in `goldens/ground.json`;
  and a firm's emblem read forwards on both
  sides of its truck (`emblem.mjs`, `-- --scene=emblem`).
- `npm run test:contract` - the view contract's tests (go3d L3): the 3D
  view driven through it on the contract page's world, in headless
  Chromium (`apps/lab/tools/contract.mjs`).
- `npm run test:play3d` - city-sim at its plain address played through its canvas
  and screens (go3d L6 scenarios 1-8 but 7's night: the world the way
  round 2D showed it - the opening side, a marked tile's pixels and a tap
  on them, cars on the right of their road, a croft facing as the core
  says (`play3d/handed.mjs`); a town, panning,
  turning, zoom and tilt by mouse and touch, a click's tile, the fog; the
  grid's line 3 px at the nearest zoom and its switch, the hours held and
  run, a slope away from a low sun darker, a mountain's shadow on the
  ground behind it, no cast shadow under a full cloud, the running day's
  shadows moving every frame, a cliff's sunlit walls out of the relief's
  shadow and its others in it (every seed with a cliff within 800 tiles;
  nothing brighter under a cloud over it and its shadow fading with
  the cloud; seed 1's shaded cliff
  without a lit line, seed 9's folds close up without one down their
  corners);
  the ground tool's selection
  dragged by its handle and body by mouse and by a finger, a road's run
  previewed;
  the overlays as 2D drew them - the tap that hides, the border's
  width and dash in pixels, marks, ghost, price tags, a tower's reach;
  building on flat and sloped ground, a road across a slope and a car
  driving it, demolish, the ground shaped and built on, words over the
  city, save and reload; L4 counts and every car in view against the core
  on two seeds; three starts - seeds 9, 1, 14, the first in full, the
  others the town, the fog, the road and its car, the counts, draw calls
  and triangles near and far within bounds; `-- --seeds=a,b` others,
  `-- --brief` the first in part too; one golden, `-- --update`; `-- --tools` the tools alone, `-- --nature` the plants, stones and bears; `-- --floors` the tunnels: dug at a cliff, walked into, cut open, roads and houses on two floors, seed 9; `-- --shaping` the ground pulled up and down;
  `-- --prod` against a production build served as deployed; served
  once, each part of the first seed and the other seeds played by a process
  each, half the cores' worth at a time (`-- --jobs=<n>`), about 45 min on
  four cores (two at a time); `-- --part=<a,b>` those parts alone
  (`play3d/parts.mjs`), as CI's jobs do: `npm run test:jobs -w city-sim`
  holds `checks.yml` to playing each once;
  `-- --slow=<n>` the page's processor n times slower, as CI's: a check
  waits for what it asks or moves the page's clock, it never sleeps and looks;
  `apps/city-sim/tools/play3d.mjs`, `play3d/tools.mjs`).
- `npm run test:pan3d` - the game panned and zoomed over the big world
  (seed 9). At rest, the camera put at stops till all has come: chunks meshed,
  wanted, held and their triangles, the same on any machine, held to what they
  were. In motion: hardly a hole in view, the ground's work on
  the page's thread against a yardstick done beside it; ms, and what goes by the
  worker's pace (stand-ins, blocks, what came from the kept), told alone. Then
  drags of a set number of frames over unseen ground (go3d step 10;
  `apps/city-sim/tools/pan3d.mjs`; `-- --brief` is what CI runs;
  `-- --slow=4`, `--frame=500`, `--late=150` a worse machine, to try a change
  of it on; `-- --prod`, `-- --json=<file>`).
- Deploys: `.github/workflows/*.yml` to Cloudflare Workers, an app when what
  it is built of changed (never notes, tests or tools); main → dev,
  `<app>/vX.Y.Z` tag → production (see README, Deploying).

## A real GPU

From a cloud session, pictures (faster than software GL here) and frame times
on the owner's GPU runner: the root skill `gpu-test` (`/gpu-test`). Optional
for new work; for optimizing, the goal there is a steady 20 fps.
