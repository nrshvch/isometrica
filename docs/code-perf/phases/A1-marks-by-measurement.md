# 10 - holding the line

Runs beside the others: each phase leaves its part of it.

- `BUDGET` in `apps/city-sim/tools/alloc3d.mjs` is filled for the phases
  that are the same on any machine (rest, pan slow, turn); a phase that
  brings one down brings its budget down with it. `test:alloc3d -- --brief
--check` a job in `.github/workflows/checks.yml` (browser jobs), once two
  runs in CI agree.
- Every function a frame reaches marked `@hot`: lint then holds it. A list
  of the entry points that must be marked (`View3D.prototype.frame`,
  `Traffic.prototype.frame`, the worker's chunk build, `Logic.prototype.tick`)
  checked by the lint rule's tests or a rule of its own.
- `ground`'s and `terragen`'s 79 arrow functions gone as their files are
  worked on; then `prefer-arrow-callback` off and `func-style` on for
  `packages/`.
- `test:same3d` in CI against the merge base for a branch that says it
  draws nothing differently.
