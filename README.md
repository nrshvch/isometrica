# Isometrica

![Isoville](public/miniville.gif)

Games played in one isometric world, in one repository. Each top folder is a
package of its own, with its own `package.json` and build:

- [`shared/`](shared) - generic libraries any of the others may use, each
  with its unit tests and benchmarks (`npm test`, `npm run bench`); it
  imports from none of them.
- [`engine/`](engine) - the engine everything is drawn with, and the small
  packages it and the games use (`events`, `namespace`,
  `reactive-property`), ES modules imported from source - nothing to build.
- [`isometrica/`](isometrica) - the world: terrain, buildings, roads,
  traffic, lighting, and the generators that paint it. No game of its own.
- [`city-sim/`](city-sim) - the city builder, at https://peeps.land.
- [`food-rider/`](food-rider) - the delivery game.

A game depends on isometrica and the engine by path
(`"isometrica": "file:../isometrica"`) and owns everything else: its start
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

Every sprite, sound and piece of music the generators
make, painted and played in the page:

https://isometrica-lab-dev.isometrica.workers.dev/

### Features

- Procedurally generated, endless world
- Minimalistic hand-rolled game engine, drawn in WebGL

### How to run

- Install dependencies, at the root

> npm install

- Start a game's dev server - each builds isometrica's pictures first

> npm run dev:city-sim

> npm run dev:food-rider

- Look at the world without a game - isometrica's lab pages

> npm run dev:isometrica

- Build the lab, to put up somewhere (into `isometrica/lab/dist`)

> npm run build:lab

- Build both games, each into its own `dist/`

> npm run build

- Or one alone

> npm run build:city-sim

> npm run build:food-rider

### Deploying

Each game, and isometrica's lab, deploys on its own to Cloudflare Workers,
from its own workflow (`.github/workflows/city-sim.yml`, `food-rider.yml`,
`isometrica.yml`, all through `_deploy.yml`), and only when it, isometrica
or the engine changes.

main is the only long-lived branch. What runs where:

| When                     | city-sim                | food-rider              | lab                     |
| ------------------------ | ----------------------- | ----------------------- | ----------------------- |
| push to any other branch | a preview of the branch | a preview of the branch | a preview of the branch |
| push to main             | https://dev.peeps.land  | `food-rider-dev`        | `isometrica-lab-dev`    |
| tag `<app>/vX.Y.Z`       | https://peeps.land      | `food-rider`            | `isometrica-lab`        |

Previews are at `https://<branch>-<worker>.isometrica.workers.dev`, food-rider
and the lab at `https://<worker>.isometrica.workers.dev`.

To release one app, tag main with its name and version - Actions →
**release** → Run workflow, or from a laptop:

> git tag city-sim/v0.3.0 origin/main && git push origin city-sim/v0.3.0
