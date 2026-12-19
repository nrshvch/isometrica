# 02b-detail - does it still hold when buildings have detail?

Phase: P0 Model: large - sets the budgets every asset is designed to
Branch: claude/beautiful-pasteur-4f8cho

## Question

The spike drew grey boxes (12 triangles a building). Real low-poly
buildings will have roofs, windows, doors, chimneys. With stand-ins that
detailed, what do levels of detail and instancing have to be for the view
zoomed out over a whole city, and over 16 cities, to cost about what the
box city costs? The answer is a layout and budgets, in numbers.

## Read first

- `.claude/skills/go3d/SKILL.md` §2; `isometrica/go3d/knowledge/threejs.md`;
  `steps/02-spike/REPORT.md`; `.claude/skills/go3d/CONSTRAINTS.md` (last
  entry).
- `shared/mesh/index.js`, `engine/three/*.js`, `isometrica/lab/3d/city.js`,
  `isometrica/tools/go3d/measure.mjs`.
- three.js docs for what you use (LOD, BatchedMesh, InstancedMesh): check
  the installed version's behaviour, do not rely on memory.

## Do

1. A stand-in building generator in the lab (not art - P3 decides the look):
   from footprint, storeys and a seed, a body, a pitched or flat roof,
   window and door quads per storey and side, a chimney - at three levels:
   L0 full (target 300-2,000 triangles by size), L1 simplified (body and
   roof, windows as vertex colour bands, about 10-15% of L0), L2 a box
   (12). Geometry through `shared/mesh` (extend it, with tests and bench).
2. Levels by chunk, not by building: each chunk holds a merged geometry per
   level and draws the one for its distance from the camera's target, with
   hysteresis so it does not flicker; built lazily, kept or dropped by a
   byte budget. In `engine/three` as a generic piece, unit-tested against a
   stub (which level at which distance, hysteresis, the budget).
3. Compare, with counts, for repeated parts (windows, chimneys, trees as
   cones - add about 5,000 trees on free ground): merged into the chunk
   against instanced per chunk against one BatchedMesh; and a far level
   where a whole chunk's buildings are one simplified mesh. Say which wins
   where, and what an edit to one building costs in each.
4. `measure.mjs`: the table for metropolis at 1×, 4×, 16×, zoomed in (a few
   blocks), the whole city, the whole 16× - draw calls, triangles drawn,
   buffer bytes held, build ms, JS ms per frame - for: L0 everywhere (no
   LOD), LOD by chunk, LOD plus the winner of 3. Counts are evidence;
   browser frame time here is software GL and is not.
5. Budgets written into `knowledge/threejs.md`: triangles and draw calls
   per view, triangles per building by level, bytes per chunk; switching
   distances as a function of zoom; what to do on a phone tier. A test in
   `tools/go3d/scenes.mjs`: the detailed city zoomed out stays under the
   draw-call and triangle bounds (golden plus counts), `?scene=detail`.
6. The lab page: `?scene=detail&x=` with the readout, and a key or param to
   force a level, so the owner can see each level and the switch.

## Done means

- The whole-city and 16× views with LOD draw within about 2× the box
  city's triangles and no more draw calls than it; the report says plainly
  where that fails.
- `npm run test:3d`, `npm test`, `npm run bench`, `npm run lint`,
  `npm run format:check`, `npm run build:lab` pass; goldens `box` and
  `city` unchanged.

## Don't

- Style or texture anything; touch the 2D view, `engine/engine` or kept
  code; fetch, merge, commit or push.
- Another agent is working in this tree, read-only except for
  `isometrica/go3d/knowledge/seam.md` and `steps/03-census/`: leave those.

## Report

`isometrica/go3d/steps/02b-detail/REPORT.md`, under 60 lines, the table in
it.
