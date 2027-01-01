# city-sim - the city builder

The game at https://peeps.land: found a city, build from the catalogue, lay
roads, shape the ground. Only this game's own part lives here: its start-up,
screens, saves server, border, deploy. How the world works
(buildings going up and coming down, traffic, painting, city generation) is
isometrica's: look there, and put such changes there.

## Where things are

- `src/main.jsx` starts it; `src/start.js` first of all draws the random
  number a new player's start is seeded from (so a seeded test starts in
  the same town in development and in a build). `src/game.js` - what the page
  is (the `/api` server, its address, what generates a city).
- The rules its server needs too, and what a screen tells of them, are
  `packages/city-sim-rules`: the tick, going on while away, the save key
  (`city-sim.v2.*`), the towns offered and the first one, the city's area
  (the border's), a replacement's price.
- The world is Terragen's (isometrica `land/`, `session.js`
  useTerragen): a new player starts in a generated town at its startSpot.
- `src/ui/` - React + Tailwind (`app.css`), routes in `router.jsx` (`/<id>`,
  `/<id>/catalogue[/<code>]`, `/<id>/city`):
  - `session.js` puts the world together and opens the city in the address
    (`startGenerated` for generated cities); it draws it by isometrica-view's
    3D view through the view contract (`getView`, `onCamera`) - the only
    view, no switch in the address. `hold.js` - how the game holds its
    view: the world's host and clock, the view, the tools
    (isometrica-view `view/tools`), the traffic, the border, and what the
    screens do with the view beyond the contract.
  - `bridge.js` + `store.js` (zustand) - what isometrica-view's tools say
    through the `ui` they were handed, for the screens to read.
  - `world/` - `GameScreen.jsx`, `Hud.jsx` (top bar and menu, 26 KB),
    `WorldHud.jsx` (bottom buttons), `Splash.jsx`, `Welcome.jsx`,
    `Prompt.jsx`, `UpdateReady.jsx`, `DebugPanel.jsx`, `WorldMap.jsx`.
  - `catalogue/`, `city/` (the city screen), `kit.jsx` (layout and
    controls), `install.js` (home screen), `updates.js` (new release).
  - `icons/` - generated (see below), denied for reading.
- `worker/` - the Cloudflare Worker: serves the build and `/api/cities/<id>`
  (`saves.js`, a Durable Object per city). Merging clashing saves is
  isometrica's `core/persistence/citysync.js`. The world on a server
  (`?server=on`, never deployed) is `apps/server`, which reads these saves.
- `public/sw.js` (Service Worker, offline), `public/manifest.webmanifest`.
- `tools/` - `play3d.mjs` + `play3d/tools.mjs` (the game at its plain address played
  through its canvas and screens: `npm run test:play3d`, `-- --prod`
  against a production build; its parts and CI's jobs of them:
  `play3d/parts.mjs`, `jobs.mjs`), `alloc3d.mjs` (`npm run test:alloc3d`: what a frame allocates, by who) and
  `same3d.mjs` (`npm run test:same3d`: two trees' pictures the same bytes) -
  the root skill `code-perf`'s, `pan3d.mjs` (`npm run test:pan3d`: the
  view's cost a frame while panning and zooming, what it holds at rest),
  `handed.mjs` (which way round the game shows the world, measured),
  play3d's golden and pictures in `play3d/{goldens,out}`,
  `precache.js` (the build writes the file list into sw.js),
  `genlogo.js` (logo and home-screen icons), `icons.js` + `genicons.js` (UI
  icons → `src/ui/icons/`).

City generation itself is isometrica's `src/citygen`: skill `citygen` in
`packages/isometrica/.claude/skills/citygen`. Here are only the menu rows that start
it (`Hud.jsx`) and `session.js startGenerated`.

## Commands (here, or `-w city-sim` at the root)

- `npm run dev` - Vite, saves in the browser only.
- `npm run build` - into `dist/`.
- `npm run dev:worker` - built and served by the Worker with its saves,
  http://localhost:8787
- At the root, `npm run dev:shares` - the same, with the world on the server
  (`?server=on`, `apps/server`); `npm run test:server` tries it.
- `npm run generate:logo`, `npm run generate:icons` - write checked-in files.
- Deploy: `.github/workflows/city-sim.yml`.

## Skills (`.claude/skills/`)

- `ui` - the screens and how isometrica-view's tools talk to them, the
  border, offline play and releases, the saves Worker,
  icons and logo.

## Docs

`README.md` - what the player can do, how to run it. `docs/` - the design
(`README.md`), `cities.md`, `economy.md`, `multiplayer.md`, `references.md`.
