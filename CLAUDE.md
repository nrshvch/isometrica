# Isometrica monorepo

One isometric world and the games played in it, as npm workspaces. Node 24,
plain ES modules (no TypeScript), Prettier (`npm run format:check`).

## Packages

Who may import whom (`npm run lint` fails otherwise):

- `shared` - from none of the others.
- `engine` - from `shared`.
- `isometrica` - from `engine` and `shared`.
- `city-sim`, `food-rider` - from `isometrica`, `engine` and `shared`; never
  from each other.
- Inside `isometrica`, the view contract (`isometrica/docs/view.md`):
  `src/view/` (the contract and what both views share: pick, feed,
  selection, orders, tools, host) imports no view, no engine but
  `events`, no three; `src/view3d/` neither `src/client/` nor
  the 2D `engine`.

The packages:

- `shared/` - generic libraries, imported as `shared/<lib>` (`shared/random`,
  `shared/pixels`). See Code below and `shared/CLAUDE.md`.
- `engine/` - the hand-rolled engine (the WebGL core and the deferred
  renderer: G-buffer, shaders, the lit pass, the turn's GL; game objects,
  components), the small packages `events`, `namespace`,
  `reactive-property`, and `three/` (`engine-three`: the generic three.js
  layer of the 3D program: `Stage`, `ChunkBatch`, `InstancePool`,
  `ChunkLod`, `Orbit`).
- `isometrica/` - the world: terrain, buildings, roads, traffic, the
  world's lights and weather (handed to the engine's renderer as data),
  sound, the generators that paint everything, city generation, the lab
  pages. No game and no screens of its own.
- `city-sim/` - the city builder (React, Tailwind, zustand; a Cloudflare
  Worker keeps the saves). https://peeps.land
- `food-rider/` - the delivery game (older jQuery/Less UI).

Each package has its own `CLAUDE.md` and `.claude/skills/`. They load only
once you read or edit a file in that package, so knowledge stays where it
belongs:

- How the world works → `isometrica/`. Never in a game's files. How it is
  drawn (the renderer) → the engine's skill `rendering`.
- Engine performance → the root skill `engine-perf` (`/engine-perf`), a
  program run one iteration at a time; its state is in `engine/perf/`.
- Multiplayer (the engine's generic, transport-agnostic part; isometrica's
  shared world on it: players, profiles, cities' owners) → the root skill
  `multiplayer` (`/multiplayer`; `/multiplayer status` to ask where it
  stands), a program; its state is in `isometrica/multiplayer/`.
- How the game sounds → the root skill `sound-design` (`/sound-design`), a
  program run a round at a time (research, options, the owner picks); its
  state is in `isometrica/sound-design/`.
- The world's terrain (continents, relief, slopes and cliffs, 3D ground)
  → the root skill `terrain` (`/terrain`; `/terrain status`), a program
  run a round at a time (research, options measured and reviewed by its
  agents in `.claude/agents/`, the owner picks); its state is in
  `isometrica/terrain/`.
- The move to 3D (the world redrawn as low-poly on three.js with a camera
  that orbits; the 2D view frozen beside it until the cutover) → the root
  skill `go3d` (`/go3d`; `/go3d status`), a program run a step at a time;
  its state is in `isometrica/go3d/`. While it runs: no new features in the
  2D view or `food-rider`, and engine-perf is paused.
- A game's screens, saves, rules, deploy → that game's folder. Never in
  `isometrica/` or `engine/`, and never in the other game.

## Code

- **Data-oriented wherever it can be.** Keep the data many things share in
  typed arrays (one array per field, indexed by entity), and write the hot
  loops over those arrays. Objects and classes are views of that data - a
  GameObject, a sprite - not where it lives. The pattern is
  `isometrica/src/client/groundchunk.js`: a stretch of ground as typed arrays,
  one gameObject to cull and draw it.
- **Tools first, then the task.** When a task needs something generic, build
  that part as a library in `shared/` - small, encapsulated, nothing of any
  package in it - and do the task as the integration of it. Look in `shared/`
  before writing something generic again.
- **Every library in `shared/` has unit tests and a benchmark**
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
  The model is `isometrica/.claude/skills/citygen`.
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
- `npm run dev:city-sim`, `dev:food-rider`, `dev:isometrica` (the lab).
- `npm run build` (both games), `build:city-sim`, `build:food-rider`,
  `build:lab`. Each builds isometrica's pictures first; the engine is
  imported from source.
- `npm run test:traffic`, `npm run test:cities`, `npm run test:core`,
  `npm run test:shares` - isometrica's headless tests.
- `npm run multiplayer:status` - where the multiplayer program stands,
  and its work on branches not merged yet.
- `npm run lint`, `npm test` (shared's, the engine packages' and
  isometrica's `src/view` unit tests), `npm run bench`.
- `npm run test:3d` - the 3D lab's scenes drawn in headless Chromium (software
  GL) at 640x400 and compared to `isometrica/go3d/goldens/` (`-- --update`
  writes them, `-- --scene=<name>` runs one; scenes listed in
  `isometrica/tools/go3d/scenes.mjs`; a failed diff lands in git-ignored
  `isometrica/go3d/out/`).
- `npm run test:contract` - the view contract's tests (go3d L3): a view
  driven through it on the lab's bench world, in headless Chromium
  (`isometrica/tools/go3d/contract.mjs`, `-- --view=2d|3d`; needs
  isometrica built).
- `npm run test:play3d` - city-sim on `?view=3d` played through its canvas
  and screens (go3d L6 scenarios 1-8 but 7's night: a town, panning,
  turning, zoom and tilt by mouse and touch, a click's tile, the fog;
  building on flat and sloped ground, a road across a slope and a car
  driving it, demolish, the ground shaped and built on, words over the
  city, save and reload, a 2D save on 3D; L4 counts and every car in view
  against the core on two seeds; one golden,
  `-- --update`; `-- --tools` the tools alone; `city-sim/tools/play3d.mjs`,
  `play3d/tools.mjs`).
- `npm run perf` - the engine's bench: generated scenes driven in Node
  against a counting WebGL2 context, one table of counts, frame hashes and
  CPU per scene, diffed against `engine/perf/baseline.json` (`-- --update`,
  `--scene=`, `--flags=`; `engine/perf/bench/`).
- `npm run perf:check` - all of the checks above, the builds, the bench's
  counts and hashes, and the world's fingerprint in one table
  (`engine/perf/check.mjs`).
- `npm run perf:gpu` - the owner's: the bench's scenes in every installed
  browser on the real GPU; writes, commits and pushes
  `engine/perf/runs/<date>-<machine>/` (`engine/perf/gpu/`; development:
  `-- --quick --browsers=edge`, written to the temp dir, opens windows).
- Deploys: `.github/workflows/*.yml` to Cloudflare Workers; main → dev,
  `<app>/vX.Y.Z` tag → production (see README, Deploying).
