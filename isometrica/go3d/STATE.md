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

## Where it stands

P0's gate passed on the owner's PC (three.js it is); one more P0 step
checks the same city with building-like detail and levels of detail. The branch now holds the
terrain program's (Terragen merged 2026-12-19).

- Counts (container, exact): Peepsopolis in 69 draw calls, 58k triangles,
  2.3 MB of buffers; 25 calls with 48-tile chunks. Calls follow chunks, not
  buildings. 16× the city seen whole: 939 calls at 24-tile chunks, 304 at
  48 - the far view needs the bigger chunk or levels of detail (P9).
- Layout chosen (`knowledge/threejs.md`): ground and buildings merged per
  48-tile chunk, a building rewritten in place (540 bytes); cars one
  instance pool. One InstancedMesh for all buildings is never culled.

## In flight

- `02b-detail` - claude/beautiful-pasteur-4f8cho - 2026-12-19

## Next step

After these two: `04-contract` (P1), on three.js.

Carried from the spike into P2: the lab's `city` scene stands on the old
noise ground, not Terragen's - corner order against `tileCorners`, a
building's base and a car's height on broken ground, the shadow box and
orbit target on mountains are unchecked.

## Waiting on the owner

QUESTIONS.md Q1-Q5.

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
