# The 3D program - roadmap

Phases in order; a phase starts when its gate is met. Status is one of
`not started | building (step NN) | done (commit) | blocked (why)`, and
`done` names its evidence. P3 runs beside P1 and P2; P4-P6 can overlap once
P3 has a style.

| Phase | What                                | Status                                           |
| ----- | ----------------------------------- | ------------------------------------------------ |
| P0    | Apparatus and spike                 | done (steps 01-02b; gate: the owner, 2026-12-19) |
| P1    | The seam: view contract, `?view=3d` | built (steps 03-05; gate: below, the owner's)    |
| P2    | Ground, camera, picking             | built but the gate (steps 05-06; below)          |
| P3    | Art direction (rounds)              | round 01: faceted (owner); the rest waits        |
| P4    | Buildings                           | not started                                      |
| P5    | Roads and traffic                   | begun in step 07 (cars as stand-ins)             |
| P6    | Nature and props                    | not started                                      |
| P7    | Light and weather                   | not started                                      |
| P8    | Mechanics parity                    | begun in step 06 (tools on stand-ins)            |
| P9    | Performance and devices             | not started                                      |
| P10   | Cutover                             | done on this branch (step 08: 3D the only view)  |

## P0 - Apparatus and spike

Nothing is built on three.js until it has shown it can carry a city.

- `01-apparatus`: the dependency, `lab/3d`, the screenshot harness and
  goldens (VERIFY L5), `npm run test:3d`, the kept code's tests in CI.
- `02-spike`: one scene at Peepsopolis size from a real generated city -
  the ground of its regions as chunk meshes, every building a grey box of
  its footprint and storeys (instanced or merged per chunk), 500 moving
  cars as one instanced mesh, one sun with a shadow map. Counts from
  `renderer.info`; the owner's GPU run for frame time.
- **Gate / kill**: draw calls stay in the low hundreds and do not grow with
  the number of buildings; the owner's machine holds its frame rate orbiting
  the whole city; bundle growth is known. If three.js fails it, the spike is
  repeated on Babylon.js before anything else depends on either.
- `02b-detail`: the same city with stand-in buildings as detailed as real
  ones will be (hundreds to thousands of triangles, windows, roofs), with
  levels of detail per chunk and instanced repeated parts - the counts
  zoomed in, zoomed out and at 16×, and the budgets P3 and P4 design to.
- Leaves: `knowledge/threejs.md` (what batches, what does not, the
  renderer's settings), the chunk and batch layout P2 and P4 build to.

## P1 - The seam

- `03-census`: every module of `isometrica/src/client` marked kept (used by
  both views as it is), split (a kept half and a 2D half), or 2D-only; every
  call city-sim makes into the client and engine. A table in
  `knowledge/seam.md`. Small model.
  With it, the events census: every emitter and listener that crosses the
  seam or runs per frame, and for each whether an event is needed at all.
  The owner's rule: as fast as possible, or a different approach - the
  program's lean is changed-lists in typed arrays read once a frame for
  anything hot, plain callbacks for the rare (a building built), no
  general emitter in `view3d`. `04-contract` decides from the census, and
  fixes or retires `events` `once`.
- `04-contract`: the view contract (`docs/view.md`, `src/view/`), the 2D
  view behind it (`client/view2d.js`) drawing nothing differently, its
  tests (`npm run test:contract`, CI). Settled there: units are tiles and
  steps; the view owns the ray, kept code the pick (`shared/tileray` over
  `tileCorners`); the world's changes are rows by tile (`Feed`) read once a
  frame; rare world events stay on the emitter, camera and pointer are
  pulled or plain callbacks; no emitter in `view3d`.
- `05-switch`: `view3d` as an empty stage behind the contract (attach,
  camera on an `Orbit`, `ray`, `toScreen`, a flat ground plane); city-sim
  holds a `view` - `view2d` by default, `view3d` with `?view=3d` - and its
  camera, canvas, progress, thumbnail and highlight calls go through it
  (the list: `steps/04-contract/REPORT.md`); `client.prepare` and the 2D
  tools' own picks stay 2D's. `test:contract --view=3d` passes but for
  what an empty stage cannot show (probe of buildings).
- **Gate**: contract tests (VERIFY L3) pass on 2D; perf hashes and the world
  fingerprint unchanged; city-sim plays a town for a minute on `?view=3d`
  with no errors.
- Evidence (step 05, uncommitted at writing; `steps/05-switch/REPORT.md`):
  `view3d` draws the real ground (Terragen, chunks of 48, flat colours,
  fog closing the view), not a plane; `test:contract` 2d and 3d pass (3d:
  the building probe a note until P4); `npm run test:play3d` (L6 1-3, one
  golden, in CI, ~50 s); `npm run perf` 33 scenes equal; fingerprint of the
  2D build IDENTICAL to HEAD's before the step.

## P2 - Ground, camera, picking

The owner's order (2026-12-20): the big world before the look - scale,
ground meshes made fast and cached, trees. So P2 grows `08-world` and what
its numbers call for, and P6's trees come forward into it; P3's further
rounds and P4's families wait.

- Terragen's ground (each tile its four corners, slopes to 3 steps - 4 since the voxel ground - walls
  where neighbours break, heights uncapped, climate by height) to chunk
  meshes in typed arrays - `shared/mesh`; rivers and the sea; streaming by
  the rings `tilesman` keeps, ground ahead of the camera from Terragen's
  worker; edits to the ground re-mesh one chunk. The tilt's lower cap is fixed and fog always
  closes the far edge, mountains or not (the owner, 2026-12-20).
- The orbit rig: pan, turn, zoom, tilt from a lower cap that hides the
  horizon (Q4) up to straight down, touch and
  mouse, easing; the camera never looks at the horizon, fog closes the far
  edge.
- Picking: built in 04 (`src/view/pick.js`); view3d's `ray` from its
  camera. The grid, the tile and area selectors (their kept half into
  `src/view/`), highlights and outlines (`highlight`), the city's border;
  `footprint` from the frustum to the fog for `tilesman`/`groundahead`.
- Ground is flat-coloured by climate zone until P3 says how it looks.
- **Gate**: `test:contract --view=3d` on three seeds' ground: every
  tile's middle picks itself or a nearer tile on its ray (L3; 2D's own
  pick differs by its draw order near cliffs, measured in 04, not a gate);
  mesher unit tests (L1); pan-turn-zoom e2e (L6); goldens per climate.

- Step 06 (`steps/06-tools/REPORT.md`): the selectors' kept half
  (`src/view/selection.js`), what a tool sends (`orders.js`), the tools on
  the contract (`tools.js`), `host.js` moved out of `client/`; view3d
  draws stand-in buildings (three levels, `ChunkLod`, chunks of 48),
  sites, rubble, road strips, water, the grid, the city's border; L6
  scenarios 4-6 and 8 and L4 counts in `test:play3d`. Left for the gate:
  ground from Terragen's worker ahead, goldens per climate, three seeds'
  contract picks.

## P3 - Art direction

The owner's rounds (SKILL §6), beside P1-P2. Each settles part of STYLE.md.

- Round 1, the block: one street of houses, a shop and a tree on a slope, in
  three or four directions (voxel-like texels, flat-shaded facets, painted
  gradients, ...), day and night, orbitable.
- Round 2, light: sun and shadow softness, ambient, night windows and lamps.
- Round 3, nature and ground: trees, ground by climate, water, snow.
- Leaves: STYLE.md, `shared/texel`, the part kit (walls, roofs, windows,
  doors, chimneys) the building families are assembled from.
- **Gate**: the owner's verdict on rounds 1 and 2 before P4 fans out.

## P4 - Buildings

- A model generator per catalogue family - houses, shops, flats, offices,
  civic, old town, parks, utilities, farms - each a step of its own, in
  parallel, mid model, to STYLE.md and the part kit.
- The world's lifecycle on them: sites and construction, levels, replace,
  demolition and collapse, ruins and rubble, burning and burnt.
- Batching per chunk as P0 laid out; a building changing re-batches its
  chunk only.
- **Gate**: coverage test - every catalogue code × layout × storeys × side
  yields a model inside its footprint and height (L1); instance counts equal
  the core's building counts on generated cities (L4); a contact sheet per
  family seen by the owner.

## P5 - Roads and traffic

- Road meshes from connection codes and ramps, junctions, roundabouts,
  crossings, bus stops, roadworks, closures.
- Vehicles, buses, responders as instanced models driven from `carman`'s
  records; their lamps; breakdowns and parked cars.
- **Gate**: `test:traffic` unchanged; every car record has an instance at
  its tile position (L4); road sheet golden for all connection codes.
- Begun in step 07: carman's records moved to `src/view/traffic/` (both
  views'), stepped on 3D by city-sim's `hold3d`, drawn as box stand-ins in
  one `InstancePool` (`view3d/cars.js`); the L4 car check and "a car drives
  it" in `test:play3d`. Not yet: models, lamps, roads as meshes.

## P6 - Nature and props

Trees and woods (instanced, felling), stones, yards, farm animals and herds,
the small things of parks.

- **Gate**: counts against `core/woods` (L4); goldens per climate zone.

## P7 - Light and weather

The sun by the hour and the north's short days; shadows; night - windows,
street lamps, car lamps, beacons, work lights, without a light per lamp;
fog, clouds, rain, wet, snow lying, lightning; smoke, fire and blasts as
particles; the sea.

- **Gate**: goldens at fixed hours and weathers; the owner's round on night;
  lamp count does not change the draw-call count.

## P8 - Mechanics parity

Everything a player does, on 3D: build, lay and remove roads, shape ground,
demolish, blow up, bulldozers, replace and upgrade, fires and responders,
labels, lines and words over the city, the world map's jump, sound by the
camera's distance, saves made in 2D opening in 3D and back.

- **Gate**: the L6 scenarios pass on `?view=3d` in city-sim; a checklist of
  the 2D view's features, each `done`, `dropped (owner)` or `later`.
- Begun in step 06: build, roads, founding, inspecting and its buttons,
  demolish on 3D through the same screens (`view/tools`); step 07: shaping
  the ground (`view/shaping`, `Tools#shape`), words over the city (DOM by
  `toScreen`: costs, errors, income, other cities' names). Not yet: blasts,
  bulldozers and fires drawn, "Elsewhere", sound.

## P9 - Performance and devices

Levels of detail, instancing and budgets are already in from P0 and P4
(SKILL §2); this phase is what only measuring the finished thing can do.

Budgets per scene (triangles, draw calls, texture memory), levels of detail
by distance, a phone tier, nothing drawn when nothing changes; the engine's
bench and `perf:gpu` pointed at the 3D view; engine-perf resumes on it.

- **Gate**: the owner's GPU runs on their machines; budgets in CI as counts.

## P10 - Cutover

3D becomes the default (dev first, then a release tag); after the owner's
word, delete: the engine's renderer, GL core, viewport and sprites; the 2D
client views; the sprite generators and their manifests; the pixel
machinery of INVENTORY.md; food-rider; the lab pages that showed sprites.
Fix every CLAUDE.md, skill, README, lint rule and workflow in the same
commits.

- Done in step 08 (`steps/08-only3d/REPORT.md`), on the owner's word
  ("drop the 2D version in this branch", 3D the default with no switch):
  `engine/engine`, `isometrica/src/client`, the sprite tools, food-rider,
  the sprite labs and benches, `perf`/`perf:gpu`; city-sim plays 3D at
  `/`. Ahead of P3-P8's parity: what 2D drew that 3D does not yet
  (lights, weather, smoke, sound, blasts and fires drawn) waits for them.

## Not in this program

The horizon and the far view (distant terrain and cities, sky); WebGPU;
people on the streets; any change to rules, saves or UI.
