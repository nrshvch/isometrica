---
name: ui
description: city-sim's own side - its React screens (HUD, bottom bar and card, catalogue and Replace, splash, welcome, city screen, debug panel, world map), how isometrica's client talks to them (bridge, zustand store), its border and ground shaping, offline play (Service Worker, precache, updates, install), the saves Worker, the world on the server (a Durable Object a share, ?server=on), its icons and logo. Load before changing city-sim/src, worker, public/sw.js or tools.
---

# city-sim: screens, offline, saves

The world is isometrica's; city-sim puts its own part into isometrica's
client (`src/play.js`) and its screens over the world. How buildings, roads,
traffic or painting behave is isometrica's skills (buildings, generators,
traffic...) - change those there, not here.

## Where

- `src/main.jsx` starts it; `src/game.js` - what the game is: five minutes a
  tick, saves under `city-sim.v2.*` in localStorage and on the server at
  `/api`, catching up while away (catchUp).
- `src/play.js` - its part of isometrica's client: ground shaping, the city
  border, the town's limits. `src/client/`: `terrainman.js` (the terrain
  mode), `cityborder.js` + `cityarea.js` (the border), `pace.js` (fewer frames
  while less goes on).
- `src/ui/` - React + Tailwind (`app.css`), routes (`router.jsx`): `/<id>`
  the world, `/<id>/catalogue[/<code>]`, `/<id>/city`, `/<id>/replace/<tile>`.
  - `session.js` - puts the world together once (engine, isometrica's
    client, `play.js`, the city opened), draws it into `WorldCanvas`;
    `startGenerated` for generated cities. `?worker=on` runs the world on a
    worker (isometrica `view/host` OnWorker; its skill `buildings`,
    server.md), `?server=on` on the server, a share of it a Durable Object
    (OnServer; server.md here), in the page otherwise.
  - `bridge.js` + `store.js` - isometrica's client tells the screens what to
    show through the `ui` it was handed (`ui.gameScreen().worldScreen()`: a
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
- The view (isometrica `docs/view.md`, the view contract): `session.js`
  draws the world by one - isometrica's `client/view2d` by default, its
  `view3d` with `?view=3d` - each dynamically imported with what it needs,
  so neither is in the other's bundle. `getView()` is it (camera reads and
  writes, `thumbnail`, `progress`); `onCamera(fn)` hears it move (its
  `setInput` camera). What a view does beyond the contract is its hold:
  `hold2d.js` (2D's zoom steps and label, the view from above, the
  splash's painting, home - moved as it was), `hold3d.js` (the same for 3D,
  and the 3D start). Hud, Splash, Preview and WorldMap go only through
  `getView`/`getHold`; DebugPanel's 2D rows stay inert on 3D (guarded).
- The 3D view (go3d P1): `hold3d.js` starts the world without the 2D
  client - the core, `view/host` (kept, in the page or `?worker=on` /
  `?server=on`), a clock a frame (as vkaria's CoreClock), held while the
  page is hidden - and `window.world3d` for the tools. The tools are
  isometrica's `view/tools` as `world3d.buildman`, so session.js's build,
  demolish, replace... reach them as 2D's buildman: the catalogue's cards
  and the bar's Road place on the canvas (tap, drag the selection, pull
  the white handle tiles, Done), the first one founds the city (the name
  asked), a tap on a building looks at it (`ui/inspected.js`, shared with
  play.js) and WorldHud's buttons act on it. The city's border is an
  outline of `client/cityarea`'s area. On 3D the address keeps its query
  as the screens change (`kept`), so a reload stays on 3D. Terrain is
  `view/tools` shape (`world3d.terrainman.enter`); the cars are isometrica's
  `view/traffic` started in `attach` and stepped in `start`'s frame, drawn
  by the view; words over the city are the view's (`say`, `label`):
  costs and errors, income (`world3d.income`, session's floatIncome), the
  names of cities not the player's. Left out until later phases: sound,
  the bulldozers and blasts drawn, the camera where it was left,
  "Elsewhere".
  `npm run test:play3d` (`tools/play3d.mjs`, `play3d/tools.mjs`) plays it.
- The world is Terragen's (isometrica `terragen/`): `session.js` calls
  useTerragen before the core starts; a new player gets a generated town at
  its startSpot (low land with slopes in sight), put within START_SPREAD
  (40) tiles of it if it fits there (citygen `spread`); generated cities
  start near one too.
- `worker/` - the Cloudflare Worker: the build, and `/api/cities/<id>`
  (`saves.js`); in the "shares" environment `/api/worlds` too (`world.js`,
  `shares.js`: server.md).
- `public/sw.js`, `public/manifest.webmanifest`; `tools/` (precache, icons,
  logo).

## Must hold

- Over the world nothing takes a click unless it says so: the layer over it
  is `pointer-events-none`, anything clickable `pointer-events-auto`.
- The screens read the store; isometrica's client never imports React or
  city-sim - it only calls the `ui` it was handed.
- Every address is the page: the Worker serves `index.html` for any it has
  no file for (`wrangler.jsonc` not_found_handling); `<base href="/">` has
  isometrica's `gfx/` fetched from the top.
- The Service Worker keeps one build whole; `sw.js` must keep
  `var BUILT = null;` for `tools/precache.js` to fill (the build fails
  without it). `/api` is never cached.
- Generated files (`src/ui/icons/`, `public/logo.png`, `public/icons/`) are
  written by their tools and checked in; change the tool, run it again.

## Testing

- `npm run dev` (saves in the browser only), `npm run build`,
  `npm run dev:worker` (built, served by the Worker with saves,
  http://localhost:8787), `npm run dev:shares` (the same with the world on
  the server: `?server=on`; `npm run test:server` against it).
- `?debug=on` or the menu's Debug panel; the HUD's map button.
- Deploy: `.github/workflows/city-sim.yml` - `prod` (https://peeps.land)
  from a `city-sim/vX.Y.Z` tag, `dev` (https://dev.peeps.land) from main,
  previews from other branches, each with saves of its own.

## More

- [screens.md](screens.md) - what each screen shows and does.
- [offline-and-saves.md](offline-and-saves.md) - Service Worker, precache,
  updates, install, the saves API.
- [server.md](server.md) - the world on the server: a Durable Object a
  share, the directory, wrangler's "shares" environment, trying it.
- [icons-and-logo.md](icons-and-logo.md) - drawing icons, painting the logo.
