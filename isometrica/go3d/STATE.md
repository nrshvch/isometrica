# The 3D program - state

Read first by `/go3d`. Under 60 lines besides Decisions (the owner's, never
pruned). The plan is ROADMAP.md; the tests, VERIFY.md.

## Decisions (the owner's)

- 2026-12-19 - Camera "Free orbit, tilt capped". Look "New art direction".
  2D "Freeze, delete at cutover". Library "three.js, confirmed by a spike".
  (In full: `.claude/skills/go3d/CONSTRAINTS.md`.)

## Where it stands

P0 building (step 01).

## In flight

- `01-apparatus` - claude/beautiful-pasteur-4f8cho - 2026-12-19

## Next step

`01-apparatus` (P0): three.js as a dependency, a lab page `lab/3d` that
shows a spinning box on the engine's loop, the Playwright harness that
screenshots it in the container and compares to a golden, `npm run
test:3d`, and the kept code's headless tests added to CI. Then `02-spike`.

## Waiting on the owner

QUESTIONS.md Q1-Q6. None blocks P0 or P1.

## Run log

- 2026-12-19 - plan: inventory of the code, the owner's four answers, this
  program written. No code.
