# 04-contract - what the world and a game ask of a view

Phase: P1 Model: large - every later phase is written against this
Branch: claude/beautiful-pasteur-4f8cho

## Question

What is the smallest interface through which the kept world and city-sim
can drive either view - today's 2D one or a 3D one - and can today's 2D
view be put behind it without drawing one pixel differently?

## Read first

- `.claude/skills/go3d/SKILL.md` §2, §7; `CONSTRAINTS.md` (events; LoD).
- `isometrica/go3d/knowledge/seam.md` - the census, and its ten open
  questions: answer each. Its kept/split/2D classes are from imports, not
  read line by line: verify what you lean on.
- `isometrica/go3d/knowledge/threejs.md` - what a 3D view will want
  (chunks of 48, levels, records in typed arrays).
- `isometrica/.claude/skills/rendering/camera.md`; `isometrica/terrain/
STATE.md` Decisions; city-sim's `src/ui/session.js`, `bridge.js`.

## Do

1. **Design**, written to `isometrica/docs/view.md` (under 250 lines): the
   contract as a list of calls with types and units, in groups - camera
   (tiles and world units, yaw, tilt, zoom; what 2D's four sides and top
   map to), picking (who owns the ray: kept code over heights, both views
   the same answer), highlights and selectors, what the world tells a view
   (per chunk changed-lists against callbacks; cars and other moving
   records as typed arrays read once a frame), loading progress, building
   previews and catalogue thumbnails, lifecycle, streaming (which chunks,
   which level). For each: what 2D does today (file:line), what 3D will
   do. The events answer: which stay on the emitter (rare, at most once a
   second) and which become arrays or direct calls, with the rates from the
   census. What is deliberately not in the contract. Where `view3d` and the
   shared kept modules live, and the import rules that follow.
2. **The contract as code**: a module documented with JSDoc typedefs, and a
   2D adapter implementing it by calling what exists - a thin layer, no
   moving of the hubs' insides yet (that is done view by view in P2-P7, as
   each 3D view needs the kept half). No per-frame allocation in it.
3. **Contract tests (VERIFY L3)**: `isometrica/tools/go3d/` gains a runner
   that starts the world in a page the way the lab's benches do
   (`lab/bench/world.js`) and drives the adapter: camera set and read back,
   a tile picked at known world points on flat ground, a slope and a cliff
   (round trip world to screen to pick), a highlight set and cleared, a
   building built through the kept commands reported to the view. Written
   so the same file runs against `view3d` later by a parameter. Wire it
   into `npm run test:3d` or a sibling in CI, if it runs in under a minute.
4. Do not rewire city-sim yet; list in the report exactly which of its
   lines change in `05-switch`.
5. Update the root and isometrica `CLAUDE.md`, the lint rules if a new
   place is created, and `ROADMAP.md` P1-P2 where the design changes them.

## Done means

- The contract tests pass on the 2D adapter.
- `npm run perf` hashes unchanged; `npm run perf:check` table clean (it
  includes the world's fingerprint) - or, if perf:check cannot run here,
  the exact reason and what was run instead.
- `npm run lint`, `format:check`, `npm test`, `test:3d`, `test:core`,
  `test:cities`, `test:traffic`, `test:shares`, `npm run build` pass.

## Don't

- Change what 2D draws or any rule of the world; build `view3d` beyond
  what the design needs to name; commit, push, fetch or merge.

## Report

`isometrica/go3d/steps/04-contract/REPORT.md`, under 60 lines: the contract
in ten lines, the answers to the ten questions in a line each, evidence,
what the design changes in the roadmap, questions for the owner.
