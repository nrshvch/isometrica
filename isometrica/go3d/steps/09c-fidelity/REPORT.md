# 09c - fidelity: the cars, roads and trees as 2D had them

Nothing committed. `09b-slice/items-5-6.patch` still applied cleanly and is
in the tree (`models.js`, `shared/boxmodel`); its tests pass.

## 1. Cars - one scale

- **Cause.** `view3d/cars.js` drew every body type as the one saloon model
  stretched per instance to its type's length, height and width
  (`sx = type.length, sy = HEIGHT[type], sz = type.width`), so a bus was a
  saloon pulled long and each type had a different scale on each axis.
- **Fix.** Each body type is its own model, converted from the generator's
  boxes (`shared/gen/vehicles`) at 1/32 tile a unit like buildings and
  roads; an `InstancePool` per type, made when the type first drives; every
  instance at scale 1. The paint is a per-vertex byte (found by converting
  the boxes in white and in black paint), the colour the record's own
  (`COLORS`), so a type is still one draw call whatever its colours.
- **Check.** `src/view3d/cars.test.js`: every street type's model is the
  generator's size at 1/32; `Vehicles.update` gives every instance scale 1
  at the driver's place. `test:play3d` L4: every car in view on its tile,
  scale within 1e-5 of 1, a draw call a body type.
- **Cost.** A draw call per body type in view instead of one for all cars:
  the play3d "near" bound is raised from 32 to 42 calls (seed 9 measured
  32-37). This is a bound I changed, not one I met.

## 2. Roads

- **Cause, the slope across.** 2D's planner (`Road.plan` in the deleted
  client) chose each tile's surface along the drag; `view/tools.js` sent no
  surfaces, so the core gave each tile `Surface.natural` - the ground's own
  ramp, whichever way it faced. Measured: a run along x over ground falling
  to +y had corners `9988` on every tile; with the planner `9999`. Towns'
  generated roads were not affected (seeds 9, 1, 14: no ramp with a road at
  its side).
- **Cause, not connecting.** The 3D road was a hand-drawn tile: joined to
  any neighbouring road (not by the core's `meets`), always paved, 0.68
  wide, and where the surface stood over the ground nothing under it.
- **Fix.** `src/view/roadplan.js` is 2D's planner ported (level across,
  ramps only along the run, joins what is there); the road tool submits its
  surfaces. `view3d/roads.js` draws the generator's own piece
  (`shared/gen/roads`: kind, joins, ramp, one-way, as 2D's `Road.profile`
  chose it) rasterised by the new `shared/layers` into merged top quads,
  paint and kerb walls, laid on the tile's surface; a concrete top and
  walls down to the ground where the surface is over it (2D's foundation).
  Ramps get their dashes and the flat pieces' edge width. A change to a
  city's network redraws its roads (paved or not depends on it).
- **Check.** `src/view/roadplan.test.js` (cross slope levelled, ramps along
  the run, both ways, joins a road, deterministic). `src/view3d/roads.test.js`
  (every ramp level across, per kind; the cross-section equal on both sides
  of every joined edge, flat and ramp; pavement ends only where open).
  `shared/layers` tests and bench. `test:play3d` 5b: a road dragged by the
  UI along a slope's side, each tile's surface level across.

## 3. Firs

- **Cause.** The tiers were turned `a`, `a + 0.5`, `a + 1` and each pushed
  sideways, and were open underneath.
- **Fix.** One turn a tree; a tall three-sided trunk pyramid and two or
  three three-sided tiers on its axis, overlapping, bases closed. Sizes and
  colours per 2D kind from `shared/gen/trees`.
- **Check.** `trees.test.js`: `turnsOf` equal; base corners of every tier
  at the tree's one turn, each tier narrower and higher; triangle counts
  (3 + 4 a tier; 4 at level 1).

## 4. Oaks

- **Cause.** The crown was two stretched bipyramids side by side.
- **Fix.** One five-sided crown (bottom fan, band, top fan: 20 triangles)
  on a trunk, 23 triangles; 10 at level 1. Birch, poplar and the other
  crowned kinds are the same shape at their 2D proportions and colours.
- **Check.** `trees.test.js`: counts, the crown's width and height.

## 5. Trees' shadows

- **Cause.** (a) The material was one-sided, so three cast from back faces
  only, and the open-bottomed tiers cast slivers. (b) `ChunkLod` gave
  shadows to level 0 only.
- **Fix.** `shadowSide = DoubleSide`, closed bases, `shadowLevels: 2`.
- **Check.** By eye only (trees.png, roads-slope-b.png): no automated check
  written. Shadows reach as far as the stage's shadow box, as before.

## 6. Snow on trees

- **Cause.** "Snow" was a paler vertex colour on the snow kinds only; no
  climate in it.
- **Fix.** In the tree material's shader: the amount (`Climate.snowAt` at
  the tree, 2D's number) and how open to the sky a vertex is ride in the
  vertex details; white (2D's `snowColor`, `snowLeaves` 0.7) where openness
  and a world-space noise pass the amount. Bark takes none. Same meshes,
  same draw calls. Weather is always clear on this branch, so lying snow
  follows the climate alone, as the ground's does.
- **Check.** `trees.test.js`: the amount in the details (0 on bark, the
  climate's on leaves), same triangle count with and without. The picture
  by eye (trees-snow.png, trees-snow-edge.png).

## Also found

- The grid shader divided by `fwidth` 0: black speckles on the ground.
  Guarded.

## Screenshots

Dev server, seed 9, 1000x625, software GL. `cars.png` and `junctions.png`
are posed: one car of each type set on a test road for the picture.
`roads-flat.png`, `roads-slope.png` (ramps along the run), `roads-slope-b.png`
(level across, on concrete), `junction-town.png` (a generated town),
`trees.png`, `trees-snow.png`, `trees-snow-edge.png`.

## Checks run

All run by me on the final tree, all pass:

- `npm run lint`, `npm run format:check`.
- `npm test`: shared 205, engine 36, isometrica `src/view` + `view3d` 91.
- `npm run bench` (with `shared/layers`' new bench).
- `npm run build`, `npm run build:lab`.
- `npm run test:3d`: 4 scenes, no golden changed (the lab's scenes draw
  none of these).
- `npm run test:contract`.
- `npm run test:play3d -- --prod`: seeds 9, 1, 14, all passed (299.8 s)
  after the golden's update. First run: only the golden failed.
- `npm run test:core`, `test:cities`, `test:traffic`, `test:shares`.

Golden changed: `go3d/goldens/play3d-ground.png` (33.7% of pixels differ
from 09's: the trees, roads and cars), rewritten with `-- --update`.

## Not done, not verified

- Vans' and lorries' firm liveries and emblems; a firm's vehicle is white.
  Emergency lamps do not flash. Cars cast no shadow.
- Bus shelters, street lights and town signs are not drawn.
- Stumps, logs and cactus kinds are not drawn.
- The road's preview while dragging is tile highlights, not the piece.
- Thin dark ticks at tile joints on a raised road's concrete side: seen,
  not looked into.
- 5b found ground to test on seed 1 only (none by the town on 9 and 14).
- Trees' unlit faces are dark: the lighting is 09d's.
- Not compared pixel for pixel with the 2D game running; compared with
  2D's code (`origin/main` client and generators) and the generators'
  sizes.
- No real GPU: counts only.

## After the review (FAIL, two findings)

1. **Dark dotted seams across raised roads.**
   - **Cause.** `skirt` drew a concrete wall on every edge over the ground,
     also between two raised road tiles. Those inner walls lay in the joint's
     plane, their edges exactly on the outer walls' and the concrete top's
     edges: the same depth, so they fought through as dark dots. The tiles'
     tops also split a shared edge at different points (greedy rectangles),
     T-junctions that could let them show.
   - **Fix.** `profile` gives `flush`: a bit a side where the road beyond
     stands as high along the shared edge or higher; `skirt` draws no wall
     there. `shared/layers` `rects(g, out, ring)`: the grid's outermost
     cells merge only along their own edge, so two pieces alike along an
     edge split it at the same points - neighbours' tops share every vertex
     there.
   - **Check.** `roads.test.js`: `flush` by the neighbours' heights; a wall
     (two triangles) less a flush side; for every kind and every joined pair
     of pieces (flat and ramp) the tops' corners along the shared edge are
     the same. `layers.test.js`: with `ring`, a grid with a branch inside
     splits its edge as one without, every cell still covered once.
   - **Seen.** The reviewer's view (seed 1, 32666,22106, yaw 270, tilt 30,
     zoom 85) at 2x after: `fix-seams-2x.png`, and from above the other way
     `fix-seams-b-2x.png`: no seam. Before: the reviewer's
     `review-seams-2x.png`.
2. **Dead trees were dark needles.**
   - **Cause.** One three-sided pyramid to a point, in the bark's mean tone.
   - **Fix.** `trees.js` `bare`: a three-sided trunk, 2.2 units at the foot
     to 1.5 at the top, 22 tall (19-25 with the tree's size), leaning a
     little, broken off aslant with a flat top, three stubs (a spike each)
     at level 0; the bark 2D's lit grey (146,138,126). `deadtree`: thinner,
     26 tall, four longer branches (its forks are not drawn). 16 triangles
     (19 the deadtree), 7 at level 1 - where a dead tree was not drawn at
     all before. Snow on the broken top only, by the climate; `snowsnag`
     at least 2D's 0.1.
   - **Check.** `trees.test.js`: triangle counts, three top corners apart
     and at different heights, the stubs' reach, the colour, snow on the top
     alone.
   - **Seen.** `fix-snags-snow.png`, `fix-snags-snow-2x.png` (seed 9, deep
     snow), `fix-snags-firs.png` (among the firs by the town). The top is a
     few pixels: its snow hardly shows. Sides away from the sun are dark
     grey (the light: 09d).

Checks run again on this tree, all pass: lint, format:check, `npm test`
(shared 206, engine 36, isometrica 96), bench, build, build:lab, test:3d (no
golden changed), test:contract, test:core, cities, traffic, shares,
`test:play3d -- --prod` (seeds 9, 1, 14: all passed, 305.5 s, after the
golden's update; before it only the golden failed, 0.241% of pixels: the
dead trees). `go3d/goldens/play3d-ground.png` rewritten again.

The remaining items of "Not done" above, but the ticks at tile joints,
stand as they were.
