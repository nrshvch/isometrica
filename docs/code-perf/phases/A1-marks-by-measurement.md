# A1 - the marks asked for by measurement, and five rules

**Why.** The rule is asked for by a mark, and a session that writes no
mark is checked by nothing: 27% of the functions a frame runs are marked
(79 of 283 at rest, 136 of 497 panned), `shared` almost none
(REVIEW.md, 5). The line is not held.

**To do.**

1. `tools/code-perf/review/reach.mjs` made the tool `npm run test:reach`:
   the game played by the scripted scenes under V8's precise coverage; a
   function of the repository that ran once a frame or more and is neither
   `@hot` nor on a list of waivers with reasons fails. Then the same for a
   tick headless and a chunk on the worker. In CI. Today: 445 functions to
   mark, which give 304 findings (189 allocating, 115 calls to unmarked).
2. Rules added to `tools/eslint/hot.mjs` (tests with each): a class's fields
   first set in its constructor (54 findings, 12 classes); no `arguments`
   anywhere; no Set and no plain object asked by a tile in
   `isometrica/src/core` (REVIEW.md, 2); no `>>> 0` on a tile; a waiver
   lets one statement be, never a loop's body; `async`, generators, getters
   and string + string in a hot function told.
3. Budgets in CI on T1's yardsticks, not on bytes alone.

**Done when.** `test:reach` and the rules are in `checks.yml` and pass.

## The brief as first written (2027-01-01)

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
