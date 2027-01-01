# lab - pages to look at the packages without a game

React + Tailwind pages (some plain JS), one bench each: sounds, music,
doppler, woods, traffic, 3d, models (every 3D model on a turntable, by level,
with counts), contract (the view contract's test page, its world
`contract/world.js`), ground (places on the real ground). Shared: `ui`
(`lab.css`, `kit.jsx`, `pages.js` lists the pages). A new page is an HTML
file, its folder, an entry in `ui/pages.js` and in `vite.config.js`'s inputs.

- Imports isometrica, isometrica-view, the engine and `shared` by name, one way for each
  module (`isometrica/<path under src>`,
  `isometrica-view/<path under src>`): two copies of one would split the
  world's state. Nothing imports the lab. Of `city-sim-rules` only the economy
  (`/economy`), which a world is made with (lint).
- `test:3d` and `test:contract` drive the pages 3d, models, ground and
  contract in Chromium (`tools/`): run them after a change to one, or to how
  the world is drawn.
- The traffic page shows isometrica's testbed (`isometrica/fixtures/trafficbed`).

## Commands (here, or `-w lab` at the root)

- `npm run dev` (`npm run dev:isometrica` at the root), `npm run build` into
  `dist/` (`npm run build:lab`).
- `npm run test:3d`, `npm run test:contract` (the same at the root; what each
  checks: root CLAUDE.md). The pictures and the ground's numbers they are
  held to are in `tools/goldens/`, what a run draws in git-ignored
  `tools/out/`. By hand: `node tools/measure.mjs`, `node tools/turntable.mjs`.
  What they share with city-sim's (`isometrica/tools/world/page`,
  `isometrica/tools/go3d/compare`) is isometrica's.
- Deploy: `.github/workflows/isometrica.yml`, the Workers in `wrangler.jsonc`.

## Skills (`.claude/skills/`)

- `lab` - every page and its address, adding one, building and deploying.
