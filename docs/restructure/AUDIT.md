# Audit of isometrica at 7008b60, before the restructuring

**Paths here are those before the move of phase 1**: `isometrica/`, `shared/`, `engine/` are now under `packages/`, `city-sim/` and `isometrica/lab/` under `apps/`, `lab/cities` and `lab/trafficbed` in `packages/isometrica/fixtures/`. `graph.mjs` reads both.

Counts are of import statements (static unless said), production files only unless said; tests, benches and fixtures apart.
Made by `graph.mjs` (rerun: `node graph.mjs <repo> <outdir>` → `graph.txt` tables, `graph.json` every edge with file:line; run the other two in `<outdir>`: `node q.mjs <fromRegex> <toRegex> [prod|test|tool]` lists edges; `node headless.mjs` → `headless.txt` transitive closures).
After the move, change `zone`/`target` in graph.mjs. Its workspace package names are read from package.json. Not read: package-lock.json, initialcity.js, ui/icons, assets, gifs (so "unread" for their contents).

## 0. What stands in the way (short)

1. **terragen ⇄ core is the only production cycle** (terragen → core → {terragen, ground}; ground → terragen): two lines, `terragen/index.js:7-8` (`core/terrain`, `core/climate`). No file-level cycle exists; it is a directory/package one.
2. **The world on a worker / on a server is not the page's world.** `useGround` is called for Terragen only by the page (`city-sim/src/ui/session.js:444`), the lab's ground page (`lab/ground/main.js:62`) and two view workers. `core/serve.js`, `view/server.worker.js`, `view/host.js`, `city-sim/worker/shares.js` never reach `terragen/earth.js` (closures in headless.txt), so `?worker=on` and `?server=on` run the core on the noise ground (`core/terrain.js` calcZ). Measured in `world-print.mjs`: 484,736 of 524,288 tile corners differ; in the browser the copies diverge at the first roads and the server refuses them as on water while the page shows them built (baseline.md, test:server; `diag-server.mjs`). Existing behaviour, not caused by the move; a move that "fixes" it changes results, one that drops the noise ground breaks core/cities/traffic/shares tests, which all run on noise too.
3. **The Earth's seed is not the game's seed.** The game always uses `makeEarth()` = Earth seed 1; play3d's seeds 9, 1, 14 are `Math.random` seeds choosing the start. A map fingerprint of "seed 9" is another Earth no player sees (worldmap's made files: seed 1 only).
4. **`core/persistence/citypersistence.js:12` statically imports `data/initialcity.js`** (179 KB, Peepstown's save): a game's city inside the headless core, in every worker and server bundle.
5. **The new ground's proof is the old ground.** `ground/{mesh,untouched}.test.js`, `ground.bench.js` and `view3d/fieldmesh.test.js` compare to `view3d/solidmesh.js`. Removing the old ground first needs those outputs frozen (hashes), or the tests go with it.
6. **Silent traps of a move** (nothing fails): eslint's `boundary()` globs match nothing and lint stays green; `.gitignore` re-includes `!/*/.claude/skills/` one level deep only, so `packages/x/.claude/skills/new.md` is ignored; `.claude/settings.json` denials are root-anchored, so initialcity/icons become readable; workflow `paths:` stop triggering deploys; `vitest run src/core src/view src/terragen …` filters skip what left `isometrica/src`.
7. **`test:core`'s "the core loads nothing of the client" is vacuous**: it looks for `/src/client/` in module ids (`tools/coretest.mjs:1348-1351`); that directory no longer exists.
8. `useTerragen`/`startSpot` hold a module-level singleton (`terragen/index.js:12`), `Terrain.useGround` another (`core/terrain.js:298`), Climate's height a third: two copies of a module (one by package name, one by relative path) would split the world's state. Import each package one way only.

## 1. Import map

### Target packages (production)

| from \ to  | shared          | engine | terragen    | ground | isometrica     | three |
| ---------- | --------------- | ------ | ----------- | ------ | -------------- | ----- |
| terragen   | 9               | -      |             | -      | **2** ✗        | -     |
| ground     | 4               | -      | 3           |        | -              | -     |
| engine     | 0 (1 in a test) |        | -           | -      | -              | 7     |
| isometrica | 64              | 65     | 12          | 6      |                | 16    |
| lab        | 10              | 7      | 1           | -      | 62             | 14    |
| city-sim   | 1               | 5      | 1 (dynamic) | -      | 43 (3 dynamic) | -     |

Tests: ground → isometrica **13**, → terragen 10; terragen → isometrica **1**; isometrica → ground 3, → terragen 2; engine → shared 1.
Tools: isometrica/tools → lab 2 by ssrLoadModule + 5 by page (section 5); isometrica/terrain → terragen 22; city-sim/tools → isometrica/tools 5, → isometrica/src/shared/gen 5.
By relative path across the new package lines: lab→isometrica 62, isometrica(+terrain, tools)→terragen 35, ground→terragen 13, ground tests→isometrica 13, isometrica→ground 9, city-sim/tools→isometrica 5, terragen→isometrica 3, lab→terragen 1, isometrica→shared 1 (`tools/worldmap.mjs`), isometrica→engine 1 (`vitest.config.js`). Everything else goes by name.

### Inside isometrica/src (production; rows import columns)

|             | core  | data | view | view3d | shared/gen | shared/*.js | citygen | terragen | ground | shared pkg | events | namespace | engine-three | three | simplex     |
| ----------- | ----- | ---- | ---- | ------ | ---------- | ----------- | ------- | -------- | ------ | ---------- | ------ | --------- | ------------ | ----- | ----------- |
| core        |       | 30   | 0    | 0      | 0          | 2           | 0       | 3        | 5      | 15         | 18     | 29        | 0            | 0     | 3           |
| data        | 0     |      | 0    | 0      | 0          | 0           | 0       | 0        | 0      | 0          | 0      | 2         | 0            | 0     | 0           |
| citygen     | 7     | 5    | 0    | 0      | 0          | 0           |         | 0        | 0      | 1          | 0      | 0         | 0            | 0     | 0           |
| view        | 58    | 13   |      | 0      | 4          | 0           | 0       | 0        | 0      | 21         | 5      | 0         | 0            | 0     | 0           |
| view3d      | 39    | 11   | 23   |        | 16         | 0           | 0       | 7        | 1      | 24         | 0      | 0         | 11           | 16    | 0           |
| worldmap    | 6     | 1    | 0    | 0      | 1          | 0           | 0       | 2        | 0      | 3          | 0      | 0         | 0            | 0     | 0           |
| audio       | 4     | 1    | 1    | 0      | 12         | 0           | 0       | 0        | 0      | 0          | 0      | 0         | 0            | 0     | gl-matrix 1 |
| shared/gen  | 1     | 0    | 0    | 0      |            | 0           | 0       | 0        | 0      | 0          | 0      | 0         | 0            | 0     | 1           |
| shared/*.js | 0     | 0    | 0    | 0      | 0          |             | 0       | 0        | 0      | 0          | 0      | 0         | 0            | 0     | 1           |
| terragen    | **2** | 0    | 0    | 0      | 0          | 0           | 0       |          | 0      | 9          | 0      | 0         | 0            | 0     | 0           |
| ground      | 0     | 0    | 0    | 0      | 0          | 0           | 0       | 3        |        | 4          | 0      | 0         | 0            | 0     | 0           |

- Cycles: files none (static, nor with dynamic + workers); directories one: {core, ground, terragen}; packages the same one: {isometrica, ground, terragen}.
- Hidden cycle the graph cannot see: core ⇄ data through the global `Isometrica.Core` (`data/buildings.js:4` says so; `data/{buildings,…}` hang `BuildingData` on the namespace). Import order matters; `core/main.js` re-exports the namespace object.
- Layering: core imports no view, view3d, audio, lab, three. view imports no view3d, three, engine-three. The world imports the lab nowhere in `src/`; two of its _tools_ do (`tools/citytest.mjs:54`, `tools/traffictest.mjs:42`). `isometrica/tools/go3d/handed.mjs:17` serves `city-sim` (world's tool → app).
- `shared/gen/catalog.js:33` → `core/climate` is the one upward edge of the generators; catalog, compose and pack are imported by nobody (2D sprites).
- audio → `view/weather` (`soundman.js:11`): fine by layer, but soundman is imported by nobody (section 9).
- Workers: `view/host.js:132` server.worker, `view3d/remote.js:40` world.worker, `worldmap/tiles.js:105` map.worker, `audio/maker.js:36` audio.worker, `audio/soundman.js:25` motor.worklet (`?worker&url`), `lab/music/player.js:26`, `tools/coretest.mjs:1237` (node). All `new URL(..., import.meta.url)` inside their own directory: they move whole. Globs: `worldmap/made.js:6-7`.
- What imports ground from outside skips its index: `core/{hollows,terrain,persistence/refusal}.js` take `store`, `shapes`, `spans`; only `view3d/fieldmesh.js` takes the index (which pulls the mesher in; core must keep a mesher-free entry).

## 2. terragen (`isometrica/src/terragen`, 10 modules + 4 tests)

- Out of it: `shared/detmath` 8, `shared/voxel` 1 (`cliffs.js:13` noise3), and `index.js:7-8` → `core/terrain`, `core/climate`; test `cliffs.test.js:2` → `core/terrain`.
- Knows of the world: only `index.js` (`Terrain.useGround`; `Climate.zoneAt` "temperate"; `startSpot`: town rules - heights 2..30, y <= 30768 because tile indices go negative past 32768). `earth.js`+`ground.js` closure = 10 files, no npm, no globals.
- One more impurity: `lib.js:12` default seed from `process.env.TERRAIN_SEED` (guarded; for the terrain program's reviewers). Default seed 1.
- Who imports what:
  - `earth.js`+`ground.js` (makeEarth, makeGround): `view3d/world.worker.js:13-14`, `worldmap/map.worker.js:8-9`, `tools/worldmap.mjs:38-39` (ssr), ground's tests (dug, scenes, untouched), bench and make.mjs and `view3d/chunkmesh.test.js:16-17`. `ground.js` alone (`BLOCK`): `view3d/remote.js:17`.
  - `index.js`: `city-sim session.js:431` (dynamic), `lab/ground/main.js:9`, `terrain/tools/startwater.mjs:56`.
  - `shape.js` (shapeLevel): `core/terrain.js:8`, `ground/{store:15,field:12}`, `terragen/solid.js:8`; `terrain/tools/shape.mjs` re-exports it.
  - `cliffs.js`: `core/scree.js:11` (patchAt), `core/terrain.js:9` (cornerAt), `ground/carve.js:7` (carvedAt, cornerAt), `view3d/carve.js:7` (old), `terragen/ground.js:16` (leanAt).
  - `solid.js`: `view3d/{solidmesh:14,ledge:16,carve:8}` - all old ground.
  - `lib, world, massif, gullies, drainage`: 12 round files in `isometrica/terrain/rounds/{01,02,03,07,08}` (22 edges with the tools). These are kept history that runs.
- Someone else's in it: `solid.js` (+ test) is the old ground's voxel field: view meshing, dies with it. `shape.js` is not used by terragen's own heights at all: a tile's corners = ground's (or core's); of it `shapeGrid, breakSlopes, relaxSmall, clampNeedles, MAX` serve only `terrain/tools/iso.mjs`. `cliffs.js` is half and half: `leanAt` is terragen's, `carvedAt`/`cornerAt`/`patchAt` are the ground's look; they share the seeds and `patch()`. `index.js` is the world's glue (belongs in isometrica, e.g. core or citygen). `ground.js` `put/has/counts/blocks` exist for the view's worker hand-over, but are generic. No workers in it: the workers that run it are `view3d/world.worker.js` and `worldmap/map.worker.js`, and stay with those.
- Entry points to keep public: `earth.js` makeEarth; `ground.js` makeGround, workBlock, BLOCK; `cliffs.js` leanAt/carvedAt/cornerAt/patchAt; `shape.js` shapeLevel (+ shapeTile for its test). Of makeEarth's result used outside terragen: `seed`, `height` (makeGround, printOf, worldmap Sampling, startSpot).
- Determinism now: no test pins the Earth directly. What there is: `map:world -- --check` (`worldmap/sample.js:206` printOf: 1024 whole-tile heights against `worlds/1/world.json` "1-24f19041"; **not in CI**); indirectly `ground/scenes.test.js` (sha of triangles against `fixtures/prototype.json`, on Earth seed 1), `test:3d` hashes in `go3d/goldens/ground.json`. New here: `terragen-print.mjs` (baseline.md).

## 3. ground (`isometrica/src/ground`, 10 modules, 9 tests, 1 bench, 6 fixtures)

- Out of it, production: `shared/{rows,typed,voxel}` 4; `terragen/shape` (`store:15`, `field:12`), `terragen/cliffs` (`carve:7`). Nothing else; closure 16 files, no npm, no globals. Knows nothing of the world (what stands on it is handed in: `stands`, `day`, `colours`, `seed`).
- Its importers: `core/hollows.js:11-13` (shapes, spans, store), `core/terrain.js:12` (store), `core/persistence/refusal.js:7` (spans), `view3d/fieldmesh.js:10` (index); tests `core/hollows.test.js:5-6`, `view/level.test.js:4`.
- Entry points: `index.js` (Ground, DIG, FILL, HEAP, ball, box, slab, STEP, broken, crownAt, meshOf, daylight); plus deep `store.js`, `spans.js`, `shapes.js` for the core.
- Tests that reach up (must be cut or moved to isometrica):

| file                              | core                           | view3d       | terragen           |
| --------------------------------- | ------------------------------ | ------------ | ------------------ |
| dug.test.js                       | terrain :2                     |              | earth, ground :3-4 |
| fixtures/dug.js                   | terrain, scree, errorcode :6-8 |              |                    |
| fixtures/random.js                | terrain, scree :7-8            |              |                    |
| mesh.test.js                      | terrain, scree :3-4            | solidmesh :5 |                    |
| untouched.test.js                 | terrain :2                     | solidmesh :5 | earth, ground :3-4 |
| ground.bench.js                   | terrain :2                     | solidmesh :5 | earth, ground :3-4 |
| scenes.test.js, fixtures/make.mjs |                                |              | earth, ground      |

Clean already: field, light, store, writer tests, fixtures/check, scenes.

- `vi.mock("../terragen/cliffs.js")` by path in `ground/field.test.js:10`, `ground/scenes.test.js:23` (and `view3d/solidmesh.test.js:9`, old): once terragen is a package the mock must name what `carve.js` imports, or carving silently stays on.
- `make.mjs` needs folders of the prototype branch; it cannot be rerun from this repo alone.

## 4. The old ground (`?ground=old`)

Whole files, 1,687 production lines + 793 of tests:

| file                                                                 | lines        | note                                                 |
| -------------------------------------------------------------------- | ------------ | ---------------------------------------------------- |
| view3d/solidmesh.js                                                  | 668          | imported by chunkmesh:14 and by ground's tests/bench |
| view3d/hollowmesh.js                                                 | 390          | chunkmesh:16, solidmesh                              |
| view3d/ledge.js                                                      | 371          | solidmesh only (ground has its own ledge.js)         |
| view3d/carve.js                                                      | 81           | near copy of ground/carve.js                         |
| terragen/solid.js                                                    | 177          | only the three above                                 |
| view3d/solidmesh.test.js, hollowmesh.test.js, terragen/solid.test.js | 619, 106, 68 | 13 + 3 + 3 tests                                     |

Branches in shared files:

- `city-sim/src/ui/session.js:470-478` (inAddress' second argument), `:483-487` (`attach` option).
- `view3d/view3d.js:33` (HOLLOW, SKIN), `:137-144`, `:158-160`, `:169-179`.
- `view3d/ground.js:322-324` (GRID_OVER skin, hollow), `:507-516, 552, 652` (grounded's `how`), `:823-873` (old, hollows, hollowMaterial), `:895, 1037-1050, 1212, 1486, 1497, 1513-1515`.
- `view3d/chunkmesh.js:14, 16, 215-217, 255-257, 276, 286-287, 332` (solidOf, crownOf, hollows; the `crown` argument of skirted).
- `view3d/world.worker.js:171` (`m.old`), `view3d/remote.js:45, 65, 149-151` (`draws(old)`).
- `view3d/cutaway.js:42-45` SKIN, HOLLOW.
- `lab/ground/main.js:4, 68`, `lab/ground/numbers.js:95` (hollows), `lab/ground/scenes.js:72-73`.

Tests: `view3d/fieldmesh.test.js:163-177` (one test, "as it was keeps its hollows apart"); `ground/untouched.test.js` (all of it), `ground/mesh.test.js:5, 51-73` `same()` and the one test that calls it (`:84-113`); `ground/ground.bench.js:5, 84, 90` (two "today's" rows).
Goldens: `go3d/goldens/old/{ground.json,tunnel.png,tunnel-inside.png}`.
Tool option: `tools/go3d/run.mjs:9-12, 34-48, 136, 194` (`--ground=old`), comment `scenes.mjs:70`. CI does not run it; it passes here.
Docs: CLAUDE.md:130-131, city-sim ui/SKILL.md:27, lab/SKILL.md:63, isometrica/CLAUDE.md:100, docs/view.md:459, go3d/STATE.md:109, steps/17-ground/PLAN.md:10, 82-91 (step 8, "the owner compares", still open).

Shared with the new ground, must stay: `terragen/shape.js` shapeLevel, `terragen/cliffs.js`, `shared/voxel` surface + noise3, chunkmesh's tile sheet (`shared/mesh` ground), `skirted`, `castmap.js`, `cutaway.js` but its two names, `core/hollows.js` (the game's tunnels), `ground/*`, the material's `grounded`.
Not the old ground, though it sounds so: the noise ground (`core/terrain.js` calcZ). The headless tests, the lab's contract, traffic and woods pages, and `?worker/?server=on` stand on it; `fieldmesh.js` has a branch for it (`seed === null`).

## 5. The lab (`isometrica/lab`)

- Imports: isometrica/src 62 (view3d 17, core 13, shared/gen 9, data 7, view 6, audio 5, citygen 5), terragen 1 (`ground/main.js:9`), all by `../../src/...`; `shared/*` 10 (mesh, texel), `engine-three` 7, `three` 14 (undeclared, hoisted), react.
  By page: 3d → citygen, core/levels, data, view3d/{buildings,detail,models,standin}; contract → core, view/{contract,feed,pick,host}, view3d/view3d; ground → core/main, terragen/index, view3d/{remote,view3d,chunkmesh}; models → 13 view3d/gen/data modules; sounds, music, doppler → audio/{wake,distance}, shared/gen/{sounds,music}; traffic → trafficbed only; trafficbed → core/{closures,roadrules,terrain}, view/traffic/traffic; woods → core/{climate,terrain,woods}, data/trees.
- After the move these go by `isometrica/<path under src>` (exports `./*` → `./src/*.js` covers every one; `terragen` needs its own name).
- Depends on lab pages or files:

| who                                | what                                                         | run by                                       |
| ---------------------------------- | ------------------------------------------------------------ | -------------------------------------------- |
| tools/go3d/run.mjs                 | serves lab, `/3d.html`, `/ground.html`; `lab/vite.config.js` | test:3d, CI                                  |
| tools/go3d/emblem.mjs              | `/models.html`                                               | test:3d, CI                                  |
| tools/go3d/contract.mjs            | `/contract.html`                                             | test:contract, CI                            |
| tools/go3d/{measure,turntable}.mjs | `/3d.html`, `/models.html`                                   | by hand                                      |
| go3d/rounds/01-block/sheets.mjs    | `/3d.html?scene=round1`                                      | by hand                                      |
| tools/citytest.mjs:54              | `/lab/cities/check.js`                                       | test:cities, CI                              |
| tools/traffictest.mjs:42           | `/lab/trafficbed/scenarios.js`                               | test:traffic, CI, and before each lab deploy |
| .github/workflows/isometrica.yml   | build:lab, `directory: isometrica`                           | deploy                                       |

- `cities/check.js` and `trafficbed/{bed,scenarios}.js, city.json` are not lab: the world's test fixtures, headless (the traffic page shows the bed). They must stay in packages/isometrica (or the world's tests import an app); then `lab/traffic/{Traffic.jsx,view.js}` import them from there.
- `contract/world.js`, `ground/{scenes,world,numbers}.js` are the 3D tests' worlds: whoever owns test:3d/test:contract (today `isometrica/tools/go3d`, goldens `isometrica/go3d/goldens`) goes through an app. Either those tools move to apps/lab, or they stay and point at `../../apps/lab`.
- Build: `vite build lab` (root = lab, 10 HTML inputs, `base: "./"`, react + tailwind plugins, worker format es); `lab/ui/lab.css:6` `source("..")` is the lab folder, holds after a whole move. wrangler: `isometrica/wrangler.jsonc` (names isometrica-lab-dev / isometrica-lab, assets `./lab/dist`, `$schema ../node_modules/...`).
- Moves: `lab/**`, wrangler.jsonc, the `dev`/`build:lab` scripts, devDependencies `@tailwindcss/vite, @vitejs/plugin-react, react, react-dom, tailwindcss`, isometrica/.claude/skills/lab. Stays: trafficbed's bed/scenarios/city.json, cities/check.js, vite + pngjs (tools).
- The tag `lab/vX.Y.Z`, the Worker names and workflow file name isometrica.yml (named in release.yml:79) need not change.

## 6. Headless core

Closures (static + dynamic + workers; full lists in headless.txt):

| entry                          | files          | outside core/data                                                                                                                           |
| ------------------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| all of core (68)               | 107            | ground 3 (store, shapes, spans), terragen 2 (shape, cliffs), src/shared 2, shared pkg 11 libs, engine events + namespace, npm simplex-noise |
| server                         | 8              | events, shared/{replica,schedule,typed}                                                                                                     |
| mirror                         | 9              | + core/ 1                                                                                                                                   |
| share / sharehub / shareclient | 99 / 100 / 101 | as all of core                                                                                                                              |
| serve                          | 98             | as all of core                                                                                                                              |
| view/server.worker             | 99             | serve + itself                                                                                                                              |
| view/host                      | 104            | shareclient, mirror, serve through the worker                                                                                               |
| all of view (34)               | 152            | + shared/gen 7, shared/{integral,interest,outline,raybox,tileray}                                                                           |
| citygen                        | 51             | core 9, ground 3, terragen 2                                                                                                                |
| ground/index                   | 16             | terragen 2, shared 4                                                                                                                        |

- three, engine-three, view3d, audio, lab: in none of them. core → citygen: none; core → view: none.
- Browser globals: none at module top level anywhere in core, view, citygen, terragen, ground but `self.onmessage` in `view/server.worker.js:10`. Inside functions:
  - `core/persistence/citysync.js`: document :34, fetch :52, 87 (guarded), window + `window.confirm` :68, window :282, 296, 309, Blob.
  - `core/persistence/citypersistence.js`: document/window :424-441, 473-475 (listeners guarded by typeof; `window.location.reload()` :435 only in onReplaced).
  - `core/persistence/citystore.js:104` localStorage (guarded default).
  - `view/host.js`: Worker :132, location :283, 307, WebSocket :318. `view/weather.js`: location :140, window :273. `view/traffic/cars.js:2359` window. All guarded or only on the page's path.
  - `core/logic.js`, `core/serve.js`, `shared/schedule`: `performance`, `setInterval` (every host has them).
- So: the core runs without a browser, but persistence's page half (sync over /api, page reload, confirm dialog, tab listeners, localStorage) and Peepstown's save live in it and ship in the server's bundle. They are the violations of the spirit, not of the letter.
- city-sim/worker: `index.js` (dev, production) = index + saves, `cloudflare:workers` alone: 5.14 KiB. `world.js` (env shares, never deployed) = + shares.js → `isometrica/core/{share,server,persistence/regions}`, `../src/game.js` (dynamic import of citygen inside it is bundled: 14 files): 727.85 KiB. No three, view3d or WebGL in either (closure and grep of the dry-run bundles, `bundles/`). It resolves node's `events` name by wrangler `alias` to `../engine/events/main.js`.

## 7. Where the rules live

In city-sim and deciding an outcome:

- `src/game.js`: `tick: 300000` (game ms a tick: day/night, building times and burning are by it), `catchUp: true`, save keys `city-sim.v2`, `/api`. Used by `session.js:447-452` and again by `worker/shares.js:44-45`.
- `src/ui/session.js`: which start a new player gets (`:72-88`, size "town", START_SPREAD 40, seed from start.js), sizes offered (Hud.jsx:603-633).
- `src/ui/catalogue/Catalogue.jsx:117, 156-162`: the price of a replacement worked out by itself (footprint × clearTileCost + cost); core/city.js:284 works out the real one. Shown only, but a second copy of a rule.
- `catalogue/buildings.js`: the order offered, words; `hidden` comes from the data. `client/cityarea.js` + hold.js `border`: the drawn border only; its two tiles are core's `CityRoads.AREA`.
- `worker/`: saves' limits (1.9 MB, 10 kept, 409 on a stale base), rate limit 120/min (wrangler), shares: 4 MB of frames kept, ids. No permissions anywhere: whoever has a city's id reads, writes and commands it.

Game-specific, but in isometrica:

- Prices and economy: `core/config.js` (tickDelay 1000, clearTileCost 250, digTileCost 5000, terraformTileCost 10000, water × 10), `core/city/cityresources.js:22` (start 100,000), `data/*.js` (costs, taxes, jobs, hidden), `core/levels.js`, `core/city/*` (needs, population, tax), `citygen/index.js:25-50` (purse by size).
- `view/tools.js` (1,834 lines): the player's tools and their prompts ("Give city a name!", default "Peepsville" :917), `view/orders.js:27` error words, `view/worth.js` words.
- `citygen/names.js` and the data's names (Peeps-), `data/initialcity.js` (Peepstown), `shared/gen/brands.js`.
- Persistence of a game's saves: `core/persistence/city{store,sync,persistence}.js` (localStorage rows, `/api` protocol with city-sim's Worker, the "OK/Cancel" text).
- 2014 leftovers wired in but doing nothing for the game: core/city/laboratory, researchstate, researchdirection, world/marketsrv, gatherreq, buildingpositioning.

## 8. Paths a move breaks

| group                             | where                                                                                                                                                                                                                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| workspaces                        | package.json:7-13 (`shared, engine, engine/*, isometrica, city-sim`); scripts `-w` by name survive; `multiplayer:status` :26 by path                                                                                                                                                                                    |
| `file:` deps                      | isometrica: engine-three, events, namespace, shared (4); city-sim: events, isometrica, reactive-property (3). package-lock.json regenerates                                                                                                                                                                             |
| exports                           | isometrica `./*` → `./src/*.js` (src/terragen, src/ground leave it: `isometrica/terragen/index` in city-sim session.js:431); shared `./*` → `./*/index.js` fine                                                                                                                                                         |
| `events` alias (node's name)      | isometrica/vitest.config.js:9, tools/coreloader.mjs:24, tools/citytest.mjs:44, city-sim/wrangler.jsonc:23. traffictest, climatemap and terrain tools have none; if the engine becomes one package `engine/events`, all four go                                                                                          |
| vite/vitest                       | lab/vite.config.js (self-relative), city-sim/vite.config.js (`git rev-parse`, tag regex; self-relative); isometrica `test` script filters by `src/…` dirs; terragen/ground packages need vitest scripts + root `npm test`, `bench` chains                                                                               |
| eslint.config.mjs                 | 13 globs with package paths (:76-78, 104, 108, 112, 124-128, 135, 142) and 5 `boundary()` sets (:146-175), regexes ENGINE/ISOMETRICA/CITY_SIM on specifiers; needs new sets for terragen, ground, lab                                                                                                                   |
| .prettierignore                   | `engine/` (any depth: still ignored), `isometrica/assets/`, `city-sim/src/ui/icons/` (anchored by slash: stop matching, `format` would rewrite the icons)                                                                                                                                                               |
| .gitignore                        | `!/*/.claude/skills/`, `!/*/.claude/rules/` (one level), 5 `isometrica/...` output paths                                                                                                                                                                                                                                |
| .claude/settings.json             | 3 denials anchored at root (initialcity, assets, icons)                                                                                                                                                                                                                                                                 |
| workflows                         | city-sim.yml `paths` :20-23, `directory`; isometrica.yml `paths` :24-26, `directory`, `-w isometrica` twice; release.yml by file name; checks.yml none                                                                                                                                                                  |
| wrangler                          | both `$schema: ../node_modules`, city-sim alias `../engine/events/main.js`, lab `./lab/dist`                                                                                                                                                                                                                            |
| tools, `../` across packages      | city-sim/tools: pan3d:22, play3d:29-30, 41, 43 (golden and out in isometrica/go3d), servertest:13-14, play3d/nature:16; genlogo by name. isometrica/tools: worldmap (`../../shared/raster`), go3d/handed:17 (`../../../city-sim`), genmusic/gensounds `require("../src/shared/gen/…")` (tools/package.json is commonjs) |
| tools, `/src/…` under a Vite root | ssrLoadModule: coretest 15, sharetest 7, worldmap 5 (2 terragen), climatemap 2, citytest 2 (1 lab), traffictest 1 (lab), coreworker 1, servertest 2, terrain/tools 6 + 4 computed (`--source`). With terragen a package `/src/terragen/…` must become a package specifier                                               |
| terrain program                   | terrain/rounds + tools: 21 relative edges into `src/terragen` (`../../../src/terragen/…`), shared/detmath by name                                                                                                                                                                                                       |
| go3d, sound-design, engine/perf   | sheets.mjs → lab; 27 sound-design edges → src/shared/gen, 3 → src/audio; engine/perf/status.mjs:19-27, 96-148 and tools/multiplayerstatus.mjs:13-14, 190-191, 409 read git history and other branches by old paths: after a move they miss what unmerged branches changed                                               |
| tests by path                     | vi.mock ×3 (section 3)                                                                                                                                                                                                                                                                                                  |
| hidden by name                    | `require("isometrica/tools")` none; `isometrica` package exports only src: `tools/world/page.mjs`, `coreloader.mjs`, `compare.mjs` used by city-sim need an export or a home                                                                                                                                            |
| docs (refs / files)               | root CLAUDE.md 26, README 4; root .claude 99/18; city-sim md + skills 41/6; engine 215/36 (perf history 189); shared 12/1; isometrica CLAUDE 28, README 10, .claude 153/27, docs 54/3, go3d 577/70 (history mostly), terrain 7/3, multiplayer 59/4, sound-design 20/9                                                   |
| comments naming paths             | isometrica/src 195 lines, lab 22, tools 16, city-sim 39, engine 5, shared 7                                                                                                                                                                                                                                             |

Unaffected: Service Worker's precache (file list from dist), index.html's `/src/main.jsx`, worldmap globs, all workers' URLs.
City-sim saves carry no paths.

## 9. Generic code outside shared/, small packages, dead code

Candidates (file - what - used by):

- `terragen/lib.js` hash, rng (= mulberry32, a second copy of shared/random), noise, fbm, ridged, smoothstep, quantile, blur, Macro - terragen only. Bits must not change: move, never merge with others.
- `src/shared/seeded-simplex.js` (core/terrain) and `src/shared/enumeration.js` (core/msgsrv, one user: inline).
- hash of 2-3 ints, `clamp`, `smoothstep`, `seeded`: private copies in 15, 12, 4 and 3 files (core/{ambient,burning,climate,woods}, gen/*, view/{stands,weather}, view3d/chunkmesh, worldmap/sample…); same names, different constants. Merging hashes changes the world; clamp/smoothstep safe.
- Worker job plumbing written three times: `view3d/remote.js`, `worldmap/tiles.js`, `audio/maker.js` (shared/jobs already used by the first two).
- `ground/writer.js` and `shared/mesh` writer: two growing mesh writers. Triangle fingerprints three times: `ground/fixtures/check.js`, `lab/ground/numbers.js`, shared/hash (unused).
- `tools/world/page.mjs` (Playwright, seeded page, flag), `tools/go3d/compare.mjs` (picture diff), `tools/coreloader.mjs`: used by isometrica's and city-sim's tools alike: a tools library.
- `core/tileiterator*`, `core/vtime`, `view/frame|grid|outline` are the world's, not generic.

Engine packages: `events` used (core 18, view 5, city-sim 3); `namespace` used by core 29 + data 2 only, as the global `Isometrica.Core` which view, city-sim and lab read through `core/main` - nothing generic left in it; `reactive-property` by city-sim 2 only (bridge.js, worldaction.js), and carries its own copy of events.js/event.js/subscription.js (25 diff lines apart). `engine-three` used by view3d 11, lab 7.

Nobody imports: `src/audio/soundman.js` (2,086 lines; the 3D game has no sound yet; with it `music.js`, `maker.js` + worker, motor worklet, and gl-matrix's one use), `src/shared/gen/{catalog,compose,pack}.js` (626 lines, 2D sprites), `shared/{draw,hash,pixels}` (tests only), `core/sharehub.js` (tests' tool sharetest only). They are documented as waiting for use; not removed without the owner.

## 10. Dependencies declared and used

| package.json                                | undeclared, works by hoisting                                                                     | declared, unused                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| root                                        | -                                                                                                 | (eslint, prettier: CLIs)                                                         |
| shared                                      | - (`shared` itself by self-reference in 2 tests)                                                  | -                                                                                |
| engine (engine-packages)                    | vitest (its script)                                                                               | -                                                                                |
| engine/three                                | shared (three.test.js), vitest                                                                    | -                                                                                |
| engine/events, namespace, reactive-property | vitest                                                                                            | -                                                                                |
| isometrica                                  | **three** (30 imports: view3d 16, lab 14, 1 tool), vitest, playwright (global install, by design) | - (gl-matrix only for the unimported soundman; react, tailwind for the lab only) |
| city-sim                                    | **shared** (start.js:6)                                                                           | wrangler (CLI)                                                                   |

Version pins: three 0.187.0 in engine/three only; view3d imports it directly beside engine-three, so it wants the same pin (or a re-export). vitest only in shared's devDependencies.
