# 02-spike - can three.js carry a whole city?

Phase: P0 Model: large - the batch layout is built on by every later phase
Branch: claude/beautiful-pasteur-4f8cho

## Question

A generated Peepsopolis (138×102 tiles, about 1,000 buildings, 1,400 road
tiles) drawn by three.js from plain data: how many draw calls, triangles and
bytes, how do they grow with the city, and which way of batching should P2
and P4 build to? The answer is numbers and a recommended layout, not a
pretty picture.

## Read first

- `.claude/skills/go3d/SKILL.md` §2, §7; `isometrica/go3d/ROADMAP.md` P0.
- `isometrica/go3d/knowledge/city-data.md` - how to get the city, its
  ground, buildings, roads and cars as data (unverified: check as you go).
- `isometrica/go3d/steps/01-apparatus/REPORT.md`; `engine/three/stage.js`;
  `isometrica/lab/3d/main.js`, `scenes.js`; `isometrica/tools/go3d/`.
- `isometrica/src/client/groundchunk.js` (head) - the data-oriented model.

## Do

1. `shared/mesh` - a first library, no three.js in it, with unit tests and
   a benchmark (root CLAUDE.md, Code): typed-array geometry for (a) a
   heightmap chunk from corner heights (positions, normals, indices; flat
   shaded facets; a colour per tile) and (b) many axis-aligned boxes merged
   into one geometry. Only what the spike needs.
2. In `engine/three`: the pieces that turn those arrays into three.js
   objects - a chunk batch (one mesh per chunk of ground, one per chunk of
   merged buildings) and an instance pool (one InstancedMesh for all cars,
   matrices written from a typed array). No Object3D per building or car.
3. Lab scene `city` (`?scene=city&seed=&size=`): generate the city; ground
   in chunks of 24×24 tiles, coloured by `plan.at` (free, road, lot, water);
   each building a grey box of its footprint and a height (storeys where the
   row has them, a guess by kind elsewhere); 500 cars as instances moving
   on the roads - the real `traffic.js` through the trafficbed's `Bed` if it
   runs at this size within the step, else points walking `plan.roads`, and
   say which; one directional sun with one shadow map; a simple orbit
   (drag to turn, wheel to zoom, tilt capped 30-70°) so the owner can look.
4. Measure, as a table in the report, for the sizes citygen has (tiny town
   to metropolis) and for 1×, 4× and 16× Peepsopolis (the plan tiled):
   draw calls, triangles, geometries, buffer bytes, time to build the
   scene, JS ms per frame with cars moving (min of N; in the container this
   is CPU-side only - never report its frame time as GPU evidence).
   Compare at least two batch layouts for buildings (merged per chunk
   against one InstancedMesh of unit boxes) and say which and why, with
   what each costs when one building changes.
5. With frustum culling per chunk: the same counts looking at a corner of
   the 16× city.
6. Goldens: `city` at a fixed seed, hour and camera added to
   `tools/go3d/scenes.mjs`, with its expected draw calls as an upper bound.
7. For the owner's GPU: add to the lab page an on-screen readout (frame
   time averaged over 2 s, draw calls, triangles) and a `?x=<n>` multiplier,
   so one URL shows whether their machine holds its rate at 1×, 4×, 16×.
   Do not build a new GPU script.
8. Write `isometrica/go3d/knowledge/threejs.md` (as-of header): what
   batches and what does not, renderer settings chosen, the recommended
   chunk and batch layout, costs of an edit, anything three.js made hard.

## Done means

- `npm run test:3d` passes with the new golden; `npm test` (with
  `shared/mesh`), `npm run bench`, `npm run lint`, `npm run format:check`,
  `npm run build:lab` pass; `test:cities`, `test:traffic` unchanged.
- Draw calls at 1× are in the low hundreds or fewer and do not grow with the
  number of buildings inside a chunk; the report says plainly if not.

## Don't

- Touch the 2D view, `engine/engine`, or any kept code's behaviour (import
  it; if something must be exported, export only).
- Style anything: grey boxes, flat colours. No textures.
- Commit or push.

## Report

`isometrica/go3d/steps/02-spike/REPORT.md`, under 60 lines, in the form of
`.claude/skills/go3d/brief.md`; the table of counts in it.
