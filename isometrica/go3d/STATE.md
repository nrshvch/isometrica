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

## Where it stands

P0 and P1 built. City-sim starts on `?view=3d` without the 2D client: its
UI, the world's clock, Terragen's ground in chunks of 48 closed by fog, the
free camera by mouse and touch, picking. The default game is unchanged.

- Layout and budgets: `knowledge/threejs.md` (chunks of 48, four levels of
  detail by the eye's distance, instanced windows and trees up close).
- The contract: `isometrica/docs/view.md`; `src/view/`, `src/view3d/`,
  `client/view2d.js`; city-sim holds a view through `ui/hold2d.js` or
  `hold3d.js`, each loaded on demand.
- Fog: clear to 1.25 orbit distances, opaque at 2.6; at the lowest tilt and
  furthest zoom one sees 312 tiles, 36-38 chunks, about 160k triangles of
  ground.
- Not in the 3D start yet: sound, cars, buildings and roads drawn, the
  tools (build, road, terrain, inspect are no-ops), labels, the saved
  camera. `client/host.js` is kept code still living in `client/`: it
  moves out before the cutover.

## In flight

- `06-tools` - claude/beautiful-pasteur-4f8cho - 2026-12-20

## Next step

On the owner's pick of round 01: finish it into STYLE.md, `shared/texel`
and the part kit; then round 02 (light). After 06: P2's gate.

## Waiting on the owner

- **Round 01's verdict**: `rounds/01-block/contact.png`, `closeup.png`,
  `OPTIONS.md`; live at the lab's
  `3d.html?scene=round1&opt=a|b|c|d&time=day|night&level=0|1&cam=wide|close`
  (keys a-d, n, 0/1). A texel, B faceted, C soft toy, D ink. The
  program's pick: A, with B's roof overhang and jagged cliff.
- P1's gate, by eye: city-sim's preview with `?view=3d`.
- The tilt's lower cap and the zoom's range: tuned later by the owner.
- QUESTIONS.md Q1-Q3, Q5.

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
