# 05-switch - city-sim on either view, by `?view=3d`

Phase: P1 Model: large - it rewires a game without changing what it draws
Branch: claude/beautiful-pasteur-4f8cho

## Question

Can city-sim start, play and show its whole UI over a 3D view that draws
only the ground - reached through the view contract alone - while the
default (2D) game stays exactly as it is?

## Read first

- `isometrica/docs/view.md`; `isometrica/src/view/*.js`;
  `isometrica/src/client/view2d.js`.
- `isometrica/go3d/steps/04-contract/REPORT.md` - the city-sim lines that
  change; `isometrica/go3d/knowledge/seam.md` §3;
  `isometrica/go3d/knowledge/threejs.md` (layout, budgets).
- `.claude/skills/go3d/SKILL.md` §2 (the rules), `CONSTRAINTS.md`.
- city-sim's `CLAUDE.md` and its skill `ui`; `isometrica/terrain/STATE.md`
  Decisions (the ground's model); `engine/three/*.js`.

## Do

1. `isometrica/src/view3d/` - a view implementing the contract on
   `engine-three`: attach/detach, the camera (Orbit: free turn, tilt from a
   lower cap of 30° to 90°, scale), `toScreen`, `ray`, `footprint`,
   `progress`, `highlight` (a flat tint or outline on tiles is enough),
   `setInput` (click, drag, wheel, touch pinch and two-finger turn),
   `probe`. It draws the ground only, from the world's own terrain
   (Terragen where the world uses it) through `shared/mesh` `ground` in
   48-tile chunks for its footprint, coloured flat by terrain type, and
   re-meshes a chunk when the Feed says its ground changed. Buildings,
   roads, cars: nothing yet - `thumbnail` may return a placeholder. No
   import of `src/client/` or the 2D engine (lint enforces it); if a kept
   module it needs lives in `client/`, import it only if the census
   classes it kept and the lint rule allows, else say so in the report
   rather than moving code.
2. Starting the world without the 2D client: what `client/main` does that
   a 3D start also needs (host, core clock, traffic, audio) against what
   is 2D's. Make the smallest start for `view3d` that runs the simulation
   and the view; list what it leaves out (sound, cars) for later phases.
3. city-sim: `?view=3d` picks the view; every place the 04 report lists
   goes through the contract, so the same UI code serves both; what is
   2D-only (debug panel rows, sprite preloading) is skipped on 3D. The
   default path must stay byte-for-byte in behaviour. The 3D code must not
   be in the 2D game's initial bundle, nor the 2D client in the 3D one's
   where avoidable: dynamic import; report both bundle sizes before and
   after.
4. Tests: `npm run test:contract -- --view=3d` passes (the same file);
   add VERIFY L6 scenarios 1-3 as a runner in `isometrica/tools/go3d/` or
   `city-sim/tools/` (start a town on `?view=3d`, pan across chunks, turn
   a full circle, zoom through the range, tilt to both caps; assert no
   console errors, the camera reads back, chunks stream, the core's clock
   advances) with one screenshot kept as a golden of the ground. In CI if
   under two minutes.
5. Docs: `isometrica/docs/view.md` where 3D now exists; root, isometrica
   and city-sim `CLAUDE.md`; city-sim's `ui` skill; `ROADMAP.md` P1 status
   and evidence.

## Done means

- `?view=3d` in city-sim: the UI is up, the world's clock runs, the ground
  of the start area is drawn, the camera pans, turns, zooms and tilts by
  mouse and touch, a click reports the right tile.
- Without `?view=3d`: `npm run perf` hashes equal; the world's fingerprint
  identical to a build of HEAD before your change (as step 04 did it);
  `city-sim/tools/servertest.mjs` passes if it ran before.
- `npm run lint`, `format:check`, `npm test`, `test:3d`, `test:contract`
  (2d and 3d), `test:core`, `test:cities`, `test:traffic`, `test:shares`,
  `npm run build` pass.

## Don't

- Change what 2D draws or any rule of the world; style the ground beyond
  flat colours; add buildings, roads or cars to the 3D view (P4, P5).
- Commit, push, fetch or merge.

## Report

`isometrica/go3d/steps/05-switch/REPORT.md`, under 60 lines: result,
files, evidence, bundle sizes, what the 3D start leaves out, surprises
(especially anything the contract got wrong - say what you changed in it),
follow-ups, questions for the owner.
