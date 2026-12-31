# The 3D program - state

Read first by `/go3d`, then `HANDOFF.md`. Short besides Decisions (the owner's, never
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

- 2026-12-21 - The gate: a senior model verifies each step's result
  before the owner is told to look, within the step's scope, that 3D
  properly migrates 2D. The ground smooth-shaded, the grid still hard.
- 2026-12-23 - After 09c + 09d: ground, water, palette, roads, shore,
  cars' scale liked. Models a phase of their own with their own verifier
  (one seamless body, glass and decoration as texture). The world first
  (nature, animals, weather, water, map), "and maybe a car"; the city's
  things (fire, blasts, ruins, bulldozers) after; the terrain generator
  tool last. Skipped: rain, thunder, lightning, bells, the town's hum,
  chimney smoke for now, lamps and headlights (their shadows too).
- 2026-12-23 - After 10b: 2D's code is the specification. 3D is the
  rendering level only; everything else is migrated as it was; only what
  was pixels' own is dropped, and only the owner drops it. Clouds hide
  cast shadows and their shadow falls by the sun; the sun and shadows
  move smoothly; a mountain casts a shadow; a tap hides the overlays; the
  border and the tools' marks as 2D's.
- 2026-12-23 - Sessions: keep them small. State, decisions and tasks live
  in these files (`HANDOFF.md` says how a session picks up).

- 2026-12-23 - This session does the light, the models, the overlays
  and nature (steps 1-3 of Next step); weather, the map and sound are the
  owner's for later sessions, with more buildings and effects.

- 2026-12-22, the camera: no Q/E turns, no top view, no turning by a
  drag from the screen's edge - accepted as they are; 3D's pinch (zoom
  about the middle, tilt) is good. The view opens at tilt 30 as 2D's did
  and keeps the last tilt the player left (CONSTRAINTS.md, last section).

- 2026-12-22, placeholders: no time spent on stand-in buildings (their
  look, doors, thumbnails); builders and reviewers work on and judge what
  is converted - the croft, the cars, the trees (CONSTRAINTS.md, last
  section).

- 2026-12-25, the look at light, overlays, models, nature: "it turned out
  cool on the whole". No grid over the world any more, only round what is
  edited; farms straight on the world's ground, no plate; animals and
  vehicles one body, trim by texture and bump; the fog thicker with more
  air, not with less; a slight perspective to try. Fine as they are:
  animals through buildings, no stumps, no wind for now, no planting of
  trees. (TODO.md; the words in CONSTRAINTS.md.)

- 2026-12-25, the LEDGER's 20 "dropped" rows confirmed. Turning by a
  drag from the screen's edge is wanted back (it takes back 2026-12-22's
  "ok" without it): the game should be playable with one hand.

- 2026-12-26, the ground in three axes: cliffs out of the rock's skin, Surface
  Nets kept (smooth, carved, leaning 27 degrees, no going back on the look);
  city rules stay the grid's. Digging, heaping, tunnels and rivers, tried in
  a debug menu, "does not work well enough": taken out whole, the slider that
  cuts the ground open stays.

## Where it stands

3D is the only view on this branch (step 08): city-sim's plain address
plays it; 2D's code is at `8032b30^` and on `origin/main`. Passed senior
review: 09, 09b, 09c, 09d (the look), 10-world (the big world streamed,
worker meshing, stand-ins), 10b-tools (ground and road tools on relief,
grid switch, hours, night by a moon).

- `LEDGER.md`: about 300 features of 2D against 3D - some 105 missing, 49
  differ, 116 same, 20 dropped as pixels' own (the
  owner agreed to these on 2026-12-25), 14 unchecked. The plan is made from it.
- Layout and budgets: `knowledge/threejs.md`; costs:
  `knowledge/world-costs.md`; the contract: `packages/isometrica-view/docs/view.md`.
- Open from 10-world: skirts cost ~3 ms a chunk meshed on the page
  (pan3d's ground bound loosened to 12 / 24 ms, not re-measured); a far
  forest fills 13-19 s after a fast far pan (one worker); two Earths in
  memory; no phone measured.

## In flight

17-ground (the owner's order of 2026-12-29): the ground in one store of three
axes, the game as it is. On branch `claude/ground-3d`, off 16's; built and
checked. The ground before it (`?ground=old`) is deleted by his decision of
2026-12-30, no comparison made; `steps/17-ground/PLAN.md`.

16-shaping (the owner's order of 2026-12-28): the ground pulled up and down
by hand, with the ground round coming along or the picked tiles alone (round
three, after the owner played two: walls look as the generator's); digging and the cut off. On branch
`claude/terrain-shaping`, off 15's; `steps/16-shaping/PLAN.md`; for the owner
to play.

15-floors (the owner's order of 2026-12-26: floors, a tunnel like the metro's,
cells picked on walls, a camera on foot, the world cut open): built, on branch
`claude/dazzling-dijkstra-bfw8uq`; for the owner to look at. How it works:
`docs/view.md`, "The walker", "The world cut open", "Floors"; the plan
`steps/15-floors/PLAN.md`. Left out: a pit from above, a taller ceiling's
button (the command is there), shares on a server, floors over the ground
(bridges).

Before it: 10e-handed, 10c-light, 10d-overlays, 11-models and
12-nature have passed review, and the owner looked at them on 2026-12-25:
liked as a whole, the remarks in `TODO.md`. What the steps taught is in
the skill `modelling` (`packages/isometrica-view/.claude/skills/modelling`): a brief for
anything drawn names its checklist.

Notes left by the reviews: level 2's farm walls paler than level 1's;
farms 40-58 % of a near town chunk's triangles; buildings' level limits
not worked out again on a resize; a blank city opens at tile 0,0 in deep
sea; pin-pricks of sky through cliffs where tiles meet and water standing
on seed 1's cliff (10c-light's REVIEW, there before); the furthest zoom
under 1 % from its triangle bound, so what is added far off needs a trim
first; never measured on a real graphics card: the far spruce's shader,
the second 2048 shadow map.

## Next step

The owner's look at 15-floors. The first trial of digging, its light in caves
and running water is in git at `395897c` (`view/water.js`, `shared/flow`).
Known: a sunlit cliff has up to 1 % false shade (`test:play3d`'s bound is 3 %).

Then, in order; each reads 2D's code first and updates its LEDGER rows.

1. `TODO.md`: what the owner asked for on their look of 2026-12-25 - the
   grid only round what is edited, no plate under farms, the bear and the
   bus in one body, mountains at noon, the fog, the camera's angle, the
   main thread's stutter (another session may have it); then cars turning
   smoothly, what stands in front cut away while building, one-handed
   turning from the screen's edge, zoom buttons (not decided).
2. `14-weather`: falling snow in the world's space (stays put as the
   camera moves, straight down unless the wind blows; 2D's effect liked),
   the blizzard as 2D's, snow cover moving with the snow line, living
   water and waves on the shore. No rain.
3. `13-map`: the world's own colours, kept levels that pan fast, the map
   filling the dialog with axes and buttons over it, pinch, no go-to, the
   player's dot with the camera's cone kept after a jump; no compass.
4. Sound wired to the 3D camera (all of it is silent: LEDGER).
5. From the LEDGER, to be cut into steps then: camera (glide, where the
   player left off, double tap), picking what is seen, the buildings'
   models beyond the croft and farm, night lights, then the city's
   things - fire, demolition and blasts, bulldozers and machines,
   responders, smoke.
6. Last: the terrain generator tool.

## Waiting on the owner

- More wild animals than the two bears, or not (built as 2D's).
- Overlays: the tools' "Done" hides the selection (the reviewer would
  keep it so); missing: the town limit signs, the one-way arrow in a
  road's preview, the "Another" button.
- Fine-tuning later: the look, the tilt's lower cap, the zoom's range.

## Run log

- 2026-12-19 - plan: inventory of the code, the owner's four answers, this
  program written. No code.
- 2026-12-19 - 01-apparatus: three 0.187.0 in `packages/engine/three` (Stage), lab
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
  `shared/jobs`), trees at four levels to the fog, the shaders' noise from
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
- 2026-12-22 - the owner's look at 10b: four faults in the light
  (`10c-light`), overlays missed (`10d-overlays`), and the rule that 2D's
  code is the specification. `LEDGER.md` written. `11-models` started.
- 2026-12-24 - 10c-light (5 rounds), 10d-overlays (4), 11-models (5) and
  12-nature (3) passed. Nature's rounds: snow as blots, dust as balls,
  far levels that showed, then snowy spruces changing at the last switch;
  the far spruce now finds its tiers in the shader. `test:pan3d`, not run
  since 10e, found the view holding 108 MB of 96: chunks gone kept their
  geometry (`ChunkLod`, older than nature); now 89 at the most. play3d's
  races on CI's slow runner cured. Lesson: run pan3d on every step that
  adds geometry; a still view's bytes are not a pan's.
