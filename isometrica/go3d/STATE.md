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

3D is the only view on this branch (step 08): city-sim's plain address
plays it. 2D's engine, client views, sprite labs and tools, food-rider and
the old perf bench are deleted (about 105k lines); the generators are kept
whole for the conversion.

- Playable with stand-ins: found a town, build, roads, shaping, demolish,
  inspect, save and reload; the world's traffic as box cars; words.
- Layout and budgets: `knowledge/threejs.md`. The contract:
  `isometrica/docs/view.md`. Costs of the big world as they stand:
  `knowledge/world-costs.md`.
- Known wrong, found by trying other start towns: the fog check fails on
  seeds 1 and 14 (ground shows at the top on the highest ground); "a car
  drives the new road" fails on seeds 5, 6, 14; 70 draw calls zoomed out
  on one town (bound 60). The game is silent (soundman not wired to 3D).
  The picture is rough: cyan road strips, teal border fill, pale cleared
  lots, stripes on the water.
- `city-sim/src/start.js` draws a new player's start seed before anything
  else loads, so a seeded test starts in the same town in dev and in a
  build.

## In flight

- `11-models` - claude/beautiful-pasteur-4f8cho - 2026-12-22

## Next step

`10b-tools` passed its review (second round) and waits for the owner's
look. `10-world` passed its review (fourth round). The owner looked at 09c +
09d on 2026-12-23: the ground, water, palette, roads, shore and the cars'
scale are liked (CONSTRAINTS.md has the words). Next, by those words:

- `11-models`, a phase of its own with its own verifier
  (`.claude/agents/go3d-model-verifier.md`): how a generator's boxes
  become a model without parts sticking out - windows and decoration as
  texture or decals, a car one body with sloped glass and a narrower
  roof. Cars first, then the buildings (the croft, then the farm).
- `12-nature`: the world's own things 2D had and 3D lacks, from the
  generators: every tree kind (`shared/gen/trees.js`: oak, beech, ash,
  alder, birch, pine, spruce, snag, stump, log, logs, dead tree, saguaro,
  prickly pear; 3D draws a fir, a crown and a dead trunk), fallen trunks,
  the stones (`stones.js`) in the models' style, snow on the mountain
  tops, the farm's sheep and cows and the wild creatures - bears and the
  rest (`animals.js`); cacti, stumps, fallen trunks: all of it.
- `14-weather`: snow falling and the wind seen (a design to the owner
  as 2D's: in the world's space, staying put as the camera moves,
  straight down from above unless the wind blows), the far north's storm; no rain (switched off in 2D: skipped);
  snow lying on roofs and roads by the climate where they stand, moving
  with the snow line when the temperature setting moves it. Then sound
  (forest, ocean, wind, the town) on the 3D camera.
  With it, living water: the surface moving in the shader (ripples by
  the wind, the sun's glint), waves running up the shore.
- `13-map`: the map dialog (`city-sim/src/ui/world/WorldMap.jsx`): the
  world's own colours in place of the height map (biomes, snow, ice, two
  depths of water, cliffs, slopes as a shade of the ground's colour),
  drawn once and kept at levels so it pans fast; the map filling the
  dialog with axes and buttons over it, pinch to zoom in place of + and
  -, no go-to input; the player's dot with a cone the way the camera
  looks, kept after a jump on the map; no compass in the game. The
  satellite view button and the HUD's zoom buttons go (the camera is
  free; with `10b-tools`).
  The generator is fine by the owner: nothing for terrain.

Night's cycle (sun, shadows, the night forest) comes with `10b-tools`'
switch; lamps and headlights later. Skipped by the owner: thunder and
lightning, rain, chimney smoke for now, bells and the town's hum; fire,
blasts, ruins and bulldozers are the city's, after the world.

## Waiting on the owner

- A look at `10b-tools` on the preview: the tools, the grid, the hours.
  To judge: the grid pale by night (blackish would vanish), cast shadows
  staying under a cloud. Whether the relief's cast shadow (baked from the
  heights, a step of its own) should come sooner than the weather.
- Fine-tuning later: the look, the tilt's lower cap, the zoom's range.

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
- 2026-12-20 - 08-only3d: 3D the default and only view; 2D, food-rider
  and the old bench deleted; the game's build 8.0 MB to 2.1 MB (JS 915 KB
  to 504 KB gzipped); `test:play3d --prod` in CI. Not run: the server
  test (needs a local Worker).
- 2026-12-20 - 09-slice: about two thirds. `shared/boxmodel` (the
  generators' boxes to models, three levels); the croft with two roofs and
  its site, asphalt roads, the saloon car, firs and oaks, sun and shadows.
  Every check passes. Left: see Next step (`steps/09-slice/REPORT.md`).
- 2026-12-20 - 09b-slice: the fog closes a near-level ray on high ground
  (seeds 1, 14); the new-road car check fixed (the test's fault);
  `test:play3d` on seeds 9, 1, 14 with near and far count bounds (275 s).
  Croft budget, rubble and site stages built then held back as
  `steps/09b-slice/items-5-6.patch` after the owner's verdict.
- 2026-12-21 - 09c-fidelity: every car its own model at one scale; the
  road planner ported (`view/roadplan.js`), roads the generator's pieces
  through `shared/layers`; firs and the oak reshaped, trees' shadows and
  snow in the shader. Checks pass; with the reviewer. Not done: liveries,
  lamps, cars' shadows, street furniture, the drag's road preview.
- 2026-12-21 - 09c reviewed: PASS on the fourth round (`REVIEW.md`). Failed
  on seams across raised roads, dead trees as spikes, then twice on their
  trunks inside out - the fix and its test shared one blind spot (judging
  a face from a point outside a leaning trunk). The gate earned its keep.
- 2026-12-21 - 09d-ground: the ground smooth (shared vertices, averaged
  normals) with the grid in the shader; kinds mixed from a map of tiles
  (shore, sand, snow, rock, ice); 2D's light ported (`view3d/sky.js`),
  cloud shadows, snow on roads. A chunk 314 KB to 78 KB. Checks pass
  (`test:play3d` now 467 s here); with the reviewer.
- 2026-12-22 - 09d reviewed: FAIL (shore still tile squares, the ground
  one flat colour a kind, darks crushed by pow 2.2 against sRGB, the grid
  fading at the opening zoom), fixed - the waterline in the shader, 2D's
  painting through `swatch()`, lit as 2D multiplied - PASS on the second
  round, 2D run beside it both times.
- 2026-12-22 - 10-world built: the world as made on a worker (Terragen's
  blocks, untouched chunks' ground and trees), kept by bytes (`shared/lru`,
  `shared/jobs`), trees at three levels to the fog, the shaders' noise from
  a texture, the kerb smear (buildings' shadows by both sides); the
  ground on the page's thread 166-323 ms worst -> 3.5-8.3 ms
  (`test:pan3d`, new). Not built: coarser far ground (not needed by the
  numbers). `test:play3d -- --prod` 257 s. Open: a fast far pan outruns
  the one worker (holes at the edge a few frames), buffers 92 of 96 MB.
  With the reviewer.
- 2026-12-23 - 10-world reviewed twice: FAIL (stipple on roofs from the
  kerb fix, a blank screen on a fast pan), fixed (the sun's offset by the
  shadow's texel, a stand-in chunk); FAIL (sky through slits at a
  stand-in's edge), fixed (skirts, the stand-in's ice and snow). The owner
  looked at 09c + 09d: liked; asks for a models phase with its own
  verifier, the animals, the map (CONSTRAINTS.md).
- 2026-12-23 - 10-world reviewed a third time: FAIL (the skirt on a cliff
  along a chunk's edge), fixed (set back an eighth of a tile); PASS on
  the fourth round. Open from it: a skirt costs about 3 ms a chunk meshed
  on the page (`test:pan3d`'s bound without stand-ins now 12 / 24 ms: a
  skirt only beside a stand-in, or a faster `topAt`); a 1 px green line
  on a cliff seen exactly along a chunk's edge; the far forest comes a
  square at a time for 13-19 s after a fast far pan (one worker); the
  stand-in's water a little lighter at the shore; no phone measured.
- 2026-12-22 - 10b-tools: PASS on the second round (review round 1
  failed the hours: the shadow box's edge, clouds brightening, the sun's
  jumps, the night). The ground and road tools on the relief with
  handles, by mouse and touch; the grid a switch, 3 px at the nearest
  zoom; the hours held or run, night by a moon; satellite and zoom
  buttons gone. Open: the relief's cast shadow not built; touch not
  replayed in round 2; the day's smoothness not seen on a real GPU; 2D's
  keys Q, E, T, N; the city's border line through the fog at the furthest
  zoom and lowest tilt.
