# Isometrica

![Isoville](public/miniville.gif)

A game played in one isometric world, in one repository: applications in
`apps/`, what they are made of in `packages/`, each with its own
`package.json`.

- [`packages/shared/`](packages/shared) - generic libraries any of the others may use, each
  with its unit tests and benchmarks (`npm test`, `npm run bench`); it
  imports from none of them.
- [`packages/world-sync/`](packages/world-sync) - what keeps a world the same
  on many machines: frames and copies, shares, who watches what, the steps.
  Knows no world and no transport.
- [`packages/engine/`](packages/engine) - the three.js layer the
  world is drawn with, and a value to watch for the game's screens
  (`reactive-property`), ES modules imported from source - nothing to build.
- [`packages/terragen/`](packages/terragen) - the land: a seed in, a world's
  heights out - continents, mountains, cliffs. Knows no world.
- [`packages/ground/`](packages/ground) - the ground in three axes: what is
  shaped, dug and heaped in the land, and its mesh. Knows no world either.
- [`packages/isometrica/`](packages/isometrica) - the world: terrain,
  buildings, roads, traffic, the generators its things are made of. No game of
  its own, nothing drawn: it runs on a server too.
- [`packages/isometrica-view/`](packages/isometrica-view) - the world drawn and
  heard: its 3D view, its map, its sound.
- [`packages/city-sim-rules/`](packages/city-sim-rules) - the city builder's
  rules, for the game and its server alike. No screens.
- [`apps/city-sim/`](apps/city-sim) - the city builder, at https://peeps.land.
- [`apps/server/`](apps/server) - the world's server, for a city played by
  many. Run locally only, not deployed.
- [`apps/lab/`](apps/lab) - pages to look at the packages without a game.

This branch is 3D only: the 2D game (and the delivery game, food-rider) are
kept in git history and on other branches.

The game depends on isometrica, isometrica-view, its rules and the engine by path
(`"isometrica": "file:../../packages/isometrica"`) and owns everything else: its start
up, its screens, its saves, its clock, its deploy. The root `package.json`
only ties them together as npm workspaces, so one `npm install` installs
them all.

### Live demo

https://peeps.land (city-sim)

### Legacy

Isometrica started as JavaScript city building game prototype I've built around 2012.
In 2026 I've added more features and vehicles.
Keeping it alive for historical reference only.

https://legacy.peeps.land.

### Lab

Every sound and piece of music the generators make, played in the page,
the traffic testbed and the 3D lab:

https://isometrica-lab-dev.isometrica.workers.dev/

### Features

- Procedurally generated, endless world
- Low-poly 3D on three.js, a camera that orbits

### How to run

- Install dependencies, at the root

> npm install

- Start the game's dev server

> npm run dev:city-sim

- Look at the world without a game - the lab's pages

> npm run dev:isometrica

- Build the lab, to put up somewhere (into `apps/lab/dist`)

> npm run build:lab

- Build the game, into `apps/city-sim/dist/`

> npm run build

### Deploying

The game and the lab deploy on their own to Cloudflare Workers,
from their own workflows (`.github/workflows/city-sim.yml`,
`isometrica.yml`, both through `_deploy.yml`), and only when something it is
built of changes: its own files or a package it imports, not their notes,
tests and tools, nor the other app. What counts is each workflow's `paths`;
`npm run test:deploys` checks them against the builds. A tag always deploys.

main is the only long-lived branch. What runs where:

| When                     | city-sim                | lab                     |
| ------------------------ | ----------------------- | ----------------------- |
| push to any other branch | a preview of the branch | a preview of the branch |
| push to main             | https://dev.peeps.land  | `isometrica-lab-dev`    |
| tag `<app>/vX.Y.Z`       | https://peeps.land      | `isometrica-lab`        |

Previews are at `https://<branch>-<worker>.isometrica.workers.dev`, the lab
at `https://<worker>.isometrica.workers.dev`.

To release one app, tag main with its name and version - Actions →
**release** → Run workflow, or from a laptop:

> git tag city-sim/v0.3.0 origin/main && git push origin city-sim/v0.3.0
