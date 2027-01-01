---
name: ui
description: city-sim's own side - its React screens (HUD, bottom bar and card, catalogue and Replace, splash, welcome, city screen, debug panel, world map), how it holds isometrica-view's 3D view (hold.js) and how isometrica-view's tools talk to the screens (bridge, zustand store), its border, offline play (Service Worker, precache, updates, install), the saves Worker, its icons and logo. Load before changing apps/city-sim/src, worker, public/sw.js or tools.
---

# city-sim: screens, offline, saves

The world is isometrica's, its view isometrica-view's; city-sim holds the
view (`src/ui/hold.js`) and puts its screens over the world. How buildings,
roads or traffic behave is isometrica's skills (buildings, generators,
traffic...), how they are drawn isometrica-view's and its `docs/view.md` -
change those there, not here.

## Where

- `src/main.jsx` starts it; `src/game.js` - what the page is: the server at
  `/api`, the game's address.
- `packages/city-sim-rules` (its `CLAUDE.md`) - what its server needs too:
  five minutes a tick, saves under `city-sim.v2.*` in localStorage, catching
  up while away (catchUp); the towns offered; the city's area, outlined by
  the view as its border (`hold.js` border); a replacement's price; how
  its world is made, the page's and its worker's alike (`/world`), its economy in
  it, and what of that the catalogue and a building's card tell (`/prices`, `/worth`).
- `src/ui/` - React + Tailwind (`app.css`), routes (`router.jsx`): `/<id>`
  the world, `/<id>/catalogue[/<code>]`, `/<id>/city`, `/<id>/replace/<tile>`.
  - `session.js` - puts the world together once (the core, where it runs,
    Terragen, `hold.js`, the city opened), draws it into `WorldCanvas`;
    `startGenerated` for generated cities. `?worker=on` runs the world on a
    worker (`src/server.worker.js`, built with the game's economy;
    isometrica-view `view/host` OnWorker; isometrica's skill `buildings`,
    server.md), `?server=on` on the server, a share of it a Durable Object
    (OnServer; `apps/server`, its skill `server`), in the page otherwise.
  - `bridge.js` + `store.js` - isometrica-view's tools tell the screens what to
    show through the `ui` they were handed (`ui.gameScreen().worldScreen()`: a
    hint, the buttons of what it is doing, a word asked for, the world given
    back); the bridge puts that into the zustand store the screens read.
  - `kit.jsx` - LayeredLayout, Container, Icon, buttons, screens.
  - `world/` - `GameScreen.jsx`, `Hud.jsx`, `WorldHud.jsx`, `Splash.jsx`,
    `Welcome.jsx`, `Prompt.jsx`, `UpdateReady.jsx`, `DebugPanel.jsx`,
    `WorldMap.jsx`, `worldaction.js`.
  - `catalogue/` (`Catalogue.jsx`, `Building.jsx`, `Preview.jsx`,
    `buildings.js`), `city/` (`CityScreen.jsx`, `stats.js`).
  - `install.js`, `updates.js` - home screen, new releases.
  - `icons/` - generated, do not edit (denied for reading).
- The view (isometrica-view `docs/view.md`, the view contract): its
  `view3d`, the only one - opening `/` with no parameters plays it.
  `session.js` loads it with `hold.js` (dynamically imported, three.js
  with it, so the splash comes up first). `getView()` is it (camera reads
  and writes, `thumbnail`, `progress`, `stats` for the debug panel);
  `onCamera(fn)` hears it move (its `setInput` camera). What the screens
  do with it beyond the contract is in `hold.js` (`getHold`): the grid
  and the hours as the store has them (`store.js` `grid`, `dayNight`,
  `hour`: the menu's Grid, Day and night and Morning / Noon / Evening /
  Night; the first two kept under 2D's keys `isometrica.grid`,
  `isometrica.daynight`) put to the view (`setGrid`, `setHours`) and
  `night` told back, the splash's progress, home, a building's
  thumbnail. Zooming and the view from above are the camera's gestures
  alone (the HUD's buttons for them went in go3d step 10b).
- `hold.js` starts the world - the core, `view/host` (in the page,
  `?worker=on` or `?server=on`), a clock a frame, held while the page is
  hidden - and `window.world3d` for the tools and tests. The tools are
  isometrica-view's `view/tools` as `world3d.buildman`, so session.js's build,
  demolish, replace... reach them: the catalogue's cards and the bar's
  Road place on the canvas (tap, drag the selection, pull a handle - the
  arrows and squares on the tiles round it - Done), the first one founds the city (the name asked), a tap on a
  building looks at it (`ui/inspected.js`) and WorldHud's buttons act on
  it. "Elsewhere" moves the camera to another start spot (session `roll`).
  The city's border is 2D's (`hold.js` border, from 2D's
  `client/cityborder`): an outline of `city-sim-rules/cityarea`'s area - white at
  0.55, 3 wide, dashed, on the ground under the roads - as it would be
  with what is being placed while a tool is up, amber round a part that
  would stand apart (APART), faint round what is detached (DETACHED). A
  tap on nothing puts it, the grid, the cities' names and the words over
  the buildings away until the next (isometrica-view `view/hidden.js`,
  `buildman.hidden`; a press on any screen brings them back: `attach`'s
  pointerdown). N switches the day's cycle (`keys`). The
  address keeps its query as the screens change (`kept`). Terrain is
  `view/tools` shape (`world3d.terrainman.enter`); the cars are
  isometrica's `src/traffic` started in `attach` and stepped in `start`'s
  frame, drawn by the view; words over the city are the view's (`say`,
  `label`): costs and errors, income (`world3d.income`, session's
  floatIncome), the names of cities not the player's. Left out until later
  phases: sound, light by the hour and weather (the HUD's Sounds, Day and
  night and Grid rows went with 2D), the bulldozers and blasts drawn, the
  rest. The camera opens where it was left: its tilt kept in the browser
  (`store.js` `keptTilt`), its place and the way it was turned with the
  city in its save (core `persistence.view()`: `at`, `yaw`, and 2D's
  quarter `turns`, as 2D's `client/cityman` kept them) - all written by
  session's `keepCamera` once the camera rests and as the page is put
  away (its listeners before the city's last save's), read by `attach` and `openWhereLeft`; without one at 2D's 30. `npm run test:play3d` (`tools/play3d.mjs`,
  `play3d/tools.mjs`, `play3d/handed.mjs`: the world the way round 2D
  showed it) plays it.
- The world is Terragen's (isometrica `land/`): `session.js` calls
  useTerragen before the core starts; a new player gets a generated town at
  its startSpot (low land with slopes in sight), put within START_SPREAD
  (40) tiles of it if it fits there (citygen `spread`); generated cities
  start near one too.
- `worker/` - the Cloudflare Worker: the build, and `/api/cities/<id>`
  (`saves.js`). `apps/server` is bound to it for both: `CitySaves`' `load()`
  is what it reads a city by.
- `public/sw.js`, `public/manifest.webmanifest`; `tools/` (precache, icons,
  logo).

## Must hold

- Over the world nothing takes a click unless it says so: the layer over it
  is `pointer-events-none`, anything clickable `pointer-events-auto`.
- The screens read the store; isometrica never imports React or city-sim -
  its tools only call the `ui` they were handed.
- Every address is the page: the Worker serves `index.html` for any it has
  no file for (`wrangler.jsonc` not_found_handling); `<base href="/">` has
  relative addresses fetched from the top.
- The Service Worker keeps one build whole; `sw.js` must keep
  `var BUILT = null;` for `tools/precache.js` to fill (the build fails
  without it). `/api` is never cached.
- Generated files (`src/ui/icons/`, `public/logo.png`, `public/icons/`) are
  written by their tools and checked in; change the tool, run it again.

## Testing

- `npm run dev` (saves in the browser only), `npm run build`,
  `npm run dev:worker` (built, served by the Worker with saves,
  http://localhost:8787); at the root `npm run dev:shares` (the same with the
  world on the server: `?server=on`; `npm run test:server` tries it).
- `?debug=on` or the menu's Debug panel; the HUD's map button.
- Deploy: `.github/workflows/city-sim.yml` - `prod` (https://peeps.land)
  from a `city-sim/vX.Y.Z` tag, `dev` (https://dev.peeps.land) from main,
  previews from other branches, each with saves of its own.

## More

- [screens.md](screens.md) - what each screen shows and does.
- [offline-and-saves.md](offline-and-saves.md) - Service Worker, precache,
  updates, install, the saves API.
- [icons-and-logo.md](icons-and-logo.md) - drawing icons, painting the logo.
