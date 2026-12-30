# The 3D program - verification

Seven layers. Each step's brief names the layer its "done" is written in.
One command runs what can run in the container: `npm run test:3d` (built in
P0), beside the existing `npm test`, `test:core`, `test:cities`,
`test:traffic`, `test:shares`.

| Layer         | What it proves                             | Where it runs                      | Built in  |
| ------------- | ------------------------------------------ | ---------------------------------- | --------- |
| L1 Unit       | A library or pure function is right        | Vitest, Node, no GL                | each step |
| L2 Kept code  | Rules, saves, cities, traffic did not move | existing headless tests, now in CI | P0        |
| L3 Contract   | A view answers the world and UI as 2D did  | `test:contract`                    | P1        |
| L4 Scene data | What is drawn is what the world holds      | Playwright, counts not pixels      | P2 on     |
| L5 Goldens    | The picture did not change by accident     | Playwright, software GL            | P0 on     |
| L6 Mechanics  | A player can play                          | Playwright through city-sim        | P2 on     |
| L7 The owner  | It looks good and runs fast                | rounds, `perf:gpu`                 | P3, P9    |

## By component

- **Kept engine parts** (loop, time, coroutine, events, namespace,
  reactive-property): L1 tests written in P0-P1, before the renderer beside
  them is touched. They have none today.
- **Scene graph** (world, gameobject, component, transform): characterised
  by L1 tests in P1 only for what `view3d` keeps using; the rest is listed
  for deletion, not tested.
- **Rendering** (`packages/engine/three`): L1 for batch and pool bookkeeping (add,
  remove, grow, re-batch one chunk) against a stub; L4 for draw calls and
  triangles from `renderer.info`; L5.
- **Assets** (`shared/mesh`, `shared/texel`, model generators): L1 with a
  benchmark, as every `shared/` library - closed meshes, normals outward,
  UVs inside the atlas, bounds inside the footprint, the same seed giving
  the same bytes; the coverage test over the whole catalogue.
- **Terrain**: L1 mesher against `core/terrain` (every slope type, chunk
  edges meeting without cracks, re-mesh after an edit); L3 `tileAt` parity
  with 2D; L5 per climate.
- **World assets** (buildings, roads, trees, cars): L4 counts against the
  core on generated cities of several seeds; L5 contact sheets.
- **City building**: L2 as today; L6 scenarios.

## L5 - goldens, and their limits

- Fixed seed, fixed clock hour, fixed camera, 640×400, animation stopped,
  the container's Chromium with software GL. Compared with a small
  tolerance; a failing diff is written as an image for the report.
- Few and small (dozens, not hundreds): the files live in git
  (`apps/lab/tools/goldens/`).
- They catch regressions. They are not evidence of quality or speed, and a
  real GPU will not match them pixel for pixel.
- The real ground's scenes (step 17: `apps/lab/ground`, `GROUNDS` in
  `apps/lab/tools/scenes.mjs`) keep numbers beside the pictures, in
  `apps/lab/tools/goldens/ground.json`: by chunk near the place its vertices, triangles,
  cast triangles and a hash of those, so one triangle moved fails the run.
  Which: `apps/lab/tools/out/<scene>.triangles.txt` of a run before and after, compared.
- A golden is updated only by a step whose brief says the look changes, and
  the old and new pictures go in its report.

## L6 - the scenarios

Scripted through city-sim's own UI at its plain address (`?view=3d`
until step 08), asserting on the core's
state, on no console errors, and with a screenshot kept:

1. World: start a tiny town from a seed; ground, buildings and cars appear.
2. Pan across a region border; chunks stream in and out.
3. Turn a full circle and zoom through the whole range; tilt to both caps.
4. Build a house on flat and on sloped ground; it goes up through its site.
5. Lay a road across a slope, join it to the network; a car drives it.
6. Demolish, blow up, bulldoze; rubble clears.
7. Night and rain: lamps light, nothing errors.
8. Save, reload, and open a save made in the 2D view (the 2D half
   dropped in step 08 with the 2D view: saves are the core's, unchanged).

Before them all, from step 10e (`apps/city-sim/tools/play3d/handed.mjs`): the
world the way round 2D showed it at the opening view - +x up and right,
+y up and left, by the contract and by a marked tile's pixels; a tap on
them picks the tile; cars on the right of their road as seen; a croft's
house at the end of its lot the core says it faces. `npm run test:3d`
has the firm's emblem read forwards (`apps/lab/tools/emblem.mjs`), `npm test`
the mapping (`src/view3d/space.test.js`, engine-three's `Left`).

Scenarios 1-3 exist from P1 (step 05, `npm run test:play3d`,
`apps/city-sim/tools/play3d.mjs`); 4-6 and 8 from step 06
(`apps/city-sim/tools/play3d/tools.mjs`: a corner shop on flat and sloped
ground through its site, a road across a slope joined to the network,
demolish to cleared ground, save and reload, a 2D save on 3D - with
stand-ins, so "a car drives it", blow up and bulldozers drawn wait for
P5 and P8); L4 there too: the view's buildings, road strips, sites and
rubble equal the core's in the chunks shown on two seeds' towns, and the
town zoomed out held to 60 calls and 300k triangles (measured 42-43,
170-175k). Step 07 added: a car sent to the new road drives it and is drawn
there (5); 7 as "the ground shaped, then built on" (raised a step, the
chunk re-meshed, the new top picked, a shop built on it - night and rain
wait for P7); words over the city placed by `toScreen` and not touched
while the camera stands; L4 every car in view an instance on its tile and
the pool one draw call whatever the count, on both seeds. Step 09b: three
starts (Math.random seeds 9, 1, 14; 9 in full with the golden, the others
the town, the fog on the highest ground near, a road across a slope laid
where a car can drive it and a car driving it, L4 counts and cars); draw
calls and triangles near (tilt 45, scale 20: <= 32, 480k) and zoomed out
(<= 75, 340k) per start. Step 09c: the cars' pools a draw call a body
type in view and every instance at scale 1 (L4; so near calls <= 42); 5b, a road dragged along
a slope's side level across its width; L1 for a road tile's cross-section
and its neighbours' edges meeting (`view3d/roads.test.js`), the planner
(`view/roadplan.test.js`), the cars' one scale (`view3d/cars.test.js`), a
fir's tiers' one turn and a tree's snow (now `view3d/plantmodels.test.js`).
Step 12 (`apps/city-sim/tools/play3d/nature.mjs`; `-- --nature` alone): every
plant and stone drawn where the core says, each kind gone to and seen, the
switches of level in a wood and a savannah, the bears, a tree planted,
felled by bulldozers and by a blast. Each
later phase adds its own.

## While 2D lives

`npm run perf` frame hashes and the world fingerprint
(`packages/isometrica/tools/world/compare.mjs`) must not change: they are the proof
that the seam did not disturb the frozen view (checked last in step 07's
first part; the owner has since dropped 2D on this branch). Step 08 deleted
the 2D view, `npm run perf` and `tools/world` with it: this layer is over.
`npm run test:play3d -- --prod` plays the production build at `/` (CI).
