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

P0 done: three.js carries a city with building-like detail, by levels of
detail per chunk. P1 building: the census and the contract are in (`isometrica/docs/view.md`,
`src/view/`, 2D behind it as `client/view2d.js`, `npm run test:contract`);
the switch is next.

- Layout and budgets (`knowledge/threejs.md`): chunks of 48 tiles; one
  mesh a chunk shows one of four levels by the eye's distance (full,
  simplified, box, a chunk's blocks), 10% hysteresis, built when wanted,
  kept to a byte budget. At the full level windows and trees are instanced
  per chunk and windows cast no shadow; from the next level out all merged.
- Counts (exact): the whole city 27 calls, 96k triangles (boxes: 25, 58k);
  16 cities whole 287 calls, 1.17M (boxes: 304, 925k); without levels 29.6M
  triangles and 701 MB. A building: 830 triangles full (290-1,970), 40
  simplified, 10 as a box.
- Open from 02b: near views are heavy (about 740k triangles for a few
  blocks at the full level) - the budget P3's art is designed to, and the
  owner's GPU to judge; BatchedMesh could not be drawn in software GL and
  was ruled out on its CPU cost only; the phone tier is written, not
  measured.

## In flight

- `05-switch` - claude/beautiful-pasteur-4f8cho - 2026-12-20

## Next step

`05-switch` (P1): `view3d` as an empty stage behind the contract, city-sim
on it with `?view=3d` - the lines of city-sim that change are listed in
`steps/04-contract/REPORT.md`. Then P1's gate.

Carried into P2: the lab's scenes stand on the old noise ground, not
Terragen's - corner order against `tileCorners`, a building's base and a
car's height on broken ground, the shadow box and orbit target on
mountains are unchecked.

## Waiting on the owner

- A look, when convenient: the lab's `3d.html?scene=detail` (keys 0-3
  force a level, `a` back to automatic; `&x=16`; `&cam=near`). Is the
  near view's rate fine on your GPU, and are the switches too visible?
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
