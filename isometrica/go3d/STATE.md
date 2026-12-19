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

## Where it stands

P0 building: the apparatus is in (`npm run test:3d`, golden `box`, the
kept code's tests in CI); the spike (step 02) is next.

## In flight

- `02-spike` - claude/beautiful-pasteur-4f8cho - 2026-12-19

## Next step

`02-spike` (P0): a generated Peepsopolis as ground chunks, grey boxes and
moving cars on the lab page; counts, then the owner's GPU. After it, the
gate: go on with three.js, or repeat on Babylon.js.

## Waiting on the owner

QUESTIONS.md Q1-Q6. None blocks P0 or P1.

## Run log

- 2026-12-19 - plan: inventory of the code, the owner's four answers, this
  program written. No code.
- 2026-12-19 - 01-apparatus: three 0.187.0 in `engine/three` (Stage), lab
  page `3d`, `test:3d` with a byte-stable golden, unit tests for the kept
  engine packages, five headless tests in CI. Found: `events` `once` fires
  every time (pinned as a failing test, not fixed).
