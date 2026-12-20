# 07-traffic - cars, ground shaping and words on 3D

Phase: P5 (first part), P2's rest Model: large - carman's records are
split from their 2D views Branch: claude/beautiful-pasteur-4f8cho

## Question

Can the world's own traffic, untouched, drive through the 3D view as
stand-in cars; can the ground be shaped there; and can the city's words be
read - leaving, again, only how things look?

## Read first

- `isometrica/go3d/steps/06-tools/REPORT.md` (what still does nothing,
  follow-ups); `isometrica/docs/view.md`; `src/view/`, `src/view3d/`.
- `isometrica/go3d/knowledge/seam.md` on `carman.js` (records L196-2092,
  views after), `terrainman.js`, `cityborder.js`; isometrica's skill
  `traffic` (cars.md: records by region and tier; what must hold).
- `engine/three/instancepool.js`; `knowledge/threejs.md`.

## Do

1. Cars: carman's kept half (the records by region and tier, their
   stepping, the traffic it drives) moved out of `client/` to a kept place
   both views use; 2D's views stay in `client/` over it, behaviour
   unchanged (`test:traffic`, the fingerprint, perf hashes). `view3d`
   reads the records once a frame and writes one instance pool: box
   stand-ins sized by vehicle kind, placed on the road's surface (slopes,
   ramps), heading from the record; parked cars, buses, responders as the
   same stand-ins in other colours. Frames while cars move follow what
   the traffic paces (no drawing when nothing moves).
2. Ground shaping on 3D: the part of `terrainman` both views can use moved
   to `src/view/`; the tool on 3D through the contract; the ground chunk
   and its neighbours re-meshed from the Feed.
3. Words over the city in 3D: the labels `tools.words` collects, drawn as
   DOM or one canvas overlay positioned by `toScreen` - whichever costs
   nothing when the camera is still; city names and floating income.
4. A unit test file for `src/view/selection.js` (it has none), and the 2D
   check step 06 skipped: pulling a selection handle in 2D gives the same
   result as before the move.
5. Tests: L4 - every car record in view has an instance at its tile
   position, on a generated town of two seeds; L6 scenario 5 extended (a
   car drives the new road); scenario for shaping ground and building on
   it; draw-call bound unchanged by the number of cars.
6. Docs as they become wrong (view.md, CLAUDE.md files, the traffic skill
   where files moved, ROADMAP, VERIFY).

## Done means

- Those tests pass on `?view=3d`; `test:traffic` output unchanged; 2D's
  fingerprint identical and perf hashes equal.
- `npm run lint`, `format:check`, `npm test`, `bench`, `test:3d`,
  `test:contract` (2d, 3d), `test:play3d`, `test:core`, `test:cities`,
  `test:shares`, `npm run build` pass.

## Don't

- Style anything; add sound, light by the hour, weather, fire, blasts
  (P7); change how the traffic drives; touch `go3d/rounds` or the lab's
  `round1`. Commit, push, fetch or merge.

## Report

`isometrica/go3d/steps/07-traffic/REPORT.md`, under 60 lines, kept current
from the start: result, what moved and what was wrapped, evidence with
counts, what still does nothing on 3D, surprises, follow-ups, questions.
If you run short: finish parts in order, fully, and say what is left.
