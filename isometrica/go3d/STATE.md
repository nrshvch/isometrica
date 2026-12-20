# The 3D program - state

Read first by `/go3d`. Under 60 lines besides Decisions (the owner's, never
pruned). The plan is ROADMAP.md; the tests, VERIFY.md.

## Decisions (the owner's)

- 2026-12-19 - Camera "Free orbit, tilt capped". Look "New art direction".
  2D "Freeze, delete at cutover". Library "three.js, confirmed by a spike".
  (In full: `.claude/skills/go3d/CONSTRAINTS.md`.)
- 2026-12-19 - Built on the latest Terragen (the terrain program's branch).
  Events: fix, replace with a package, or "take different approach instead
  of events" - as performant as possible, "if its needed at all".
- 2026-12-19 - The P0 gate: "ive checked on my pc the perf is ok". And
  LoD, instancing and batching are applied from the start: detailed
  buildings "zooming out will drop the fps".

- 2026-12-20 - The camera is free but for one cap: it may not tilt low
  enough to show the horizon. "straight down is allowed too".
- 2026-12-20 - The lower tilt cap is a fixed angle, and there is "always
  ... a fog on the horizon" - mountains do not move the cap.

- 2026-12-20 - Round 01: "faceted", low poly (STYLE.md), fine-tuned later.
  And the order of work: "a world at first, the big world, scalability ...
  cache performance when you generate the terrain meshes ... the trees".

- 2026-12-20 - An alpha next: the whole game flow in the world, a few
  buildings, roads, tools, cars, one variation - variety later. 2D is
  dropped on this branch and 3D is the default, no URL switch. Textures,
  bump and normal maps allowed; decals as far trees; the existing box
  assets converted to models. Demos are URLs that work when opened.

- 2026-12-20 - "depth first, and then we go wide": one of each thing all
  the way through before variety.

## Where it stands

P0, P1 built; P2 nearly. On `?view=3d` city-sim is playable with stand-ins:
found a town, build from the catalogue, roads, demolish, inspect, save and
reload, a 2D save opened in 3D. The default game is unchanged.

- Layout and budgets: `knowledge/threejs.md`. The contract:
  `isometrica/docs/view.md`.
- Shared by both views now, in `src/view/`: `selection.js`, `orders.js`,
  `host.js` (+ worker), `pick.js`, `feed.js`; `tools.js` is the 3D view's
  tools over the contract. 2D's `areaselector` and `buildman` are wrapped
  over them, not yet split further.
- `view3d`: ground, water's surface, stand-in buildings at three levels
  (`ChunkLod`), sites, rubble, road strips, grid, border, marks,
  thumbnails, fog.
- A town zoomed out: 42-43 draw calls, about 170k triangles (bounds in
  `test:play3d`: 60 and 300k).
- On 3D since 07: the world's traffic as box cars (one instance pool),
  ground shaping, words over the city. Kept traffic code is in
  `src/view/traffic/`.
- Nothing yet on 3D: sound, blasts, bulldozers, fire and smoke, light by
  the hour, weather, car lamps.

## In flight

- `08-only3d` - claude/beautiful-pasteur-4f8cho - 2026-12-20

## Next step

Toward the alpha, in order, after 07 lands:

1. `08-only3d` (in flight) - 3D the default and only view, and what only
   2D needed deleted (it was to be step 11: done at once, so nothing after
   carries 2D along).
2. `09-models` - the converter from the generators' boxes to models with
   levels; a few buildings (one with a variation), real roads, a few cars,
   the owner's trees; sites and demolition readable.
3. `10-world` - the big world: ground worked out and meshed off the main
   thread, cached, coarser further out, trees at scale; measured on long
   pans (`knowledge/` has the findings on Terragen's costs).
   Then: sound, light by the hour and weather, the asset viewer, variety.

## Waiting on the owner

- Nothing blocks. Fine-tuning later: the look, the tilt's lower cap, the
  zoom's range. QUESTIONS.md Q3, Q5 (Q1 and Q2 are answered by the
  conversion of the existing assets: by code, same catalogue).

## Run log

- 2026-12-19 - plan: inventory of the code, the owner's four answers, this
  program written. No code.
- 2026-12-19 - 01-apparatus: three 0.187.0 in `engine/three` (Stage), lab
  page `3d`, `test:3d` with a byte-stable golden, unit tests for the kept
  engine packages, five headless tests in CI. Found: `events` `once` fires
  every time (pinned as a failing test, not fixed).
- 2026-12-19 - 02-spike: `shared/mesh`, chunk batches, instance pool,
  orbit; the city scene and its golden; counts above. Terragen merged
  after it. Owner: built on Terragen; events to be rethought (P1).
- 2026-12-19 - 03-census: `knowledge/seam.md`. Client 91 files: 29 kept
  (246 KB), 26 split (594 KB), 36 2D (339 KB). City-sim asks about 15
  things of the view. No world event fires more than once a second; only
  the camera and the pointer are per frame. The emitter's `once` fixed
  (nothing called the broken one).
- 2026-12-20 - 02b-detail: `ChunkLod`, the mesh writer, stand-in buildings
  at three levels and a chunk level, trees; scenes `detail`, `detail-near`
  with goldens and count bounds; the budgets.
- 2026-12-20 - 04-contract: the view contract, the kept pick
  (`shared/tileray`) and feed, the 2D adapter, 48 contract checks on 2D;
  2D's pictures and fingerprint unchanged. Found: 2D's own pick gives the
  tile behind a near cliff; `perf:check`'s fingerprint baseline predates
  Terragen (identical against HEAD).
- 2026-12-20 - 05-switch: `view3d` (ground, camera, input, marks, fog),
  city-sim on either view, `test:contract --view=3d`, `test:play3d` (L6
  scenarios 1-3) in CI. Not run: city-sim's server test (needs a local
  Worker). The step's agent was cut off by a usage limit at its docs; the
  orchestrator checked and finished it.
- 2026-12-20 - round 01-block: four directions of one street, day and
  night, two levels; `shared/texel`, `shared/mesh` edges; the sheets.
  With the owner.
- 2026-12-20 - 06-tools: the tools on 3D with stand-ins; selection, orders
  and host moved to `src/view/`; L6 scenarios 4-6, 8 and L4 counts in
  `test:play3d`; 2D's fingerprint and hashes equal. Not checked: pulling a
  selection handle in 2D after the move.
- 2026-12-20 - 07-traffic: carman split (records to `view/traffic/cars.js`),
  box cars on 3D, shaping, words; `selection` unit tests; isometrica's own
  `npm test`. 2D not re-verified after part 1 (dropped by the owner).
