# 09c-fidelity - the cars, roads and trees as 2D had them

The owner rejected step 09's picture. Read first:
`.claude/skills/go3d/CONSTRAINTS.md` (last section: their words),
`.claude/skills/go3d/SKILL.md` §2, `steps/09-slice/REPORT.md`,
`steps/09b-slice/REPORT.md`. The reference is the 2D game: the generators
here (`isometrica/src/shared/gen/roads.js`, `vehicles.js`, `trees.js`) and
the deleted 2D view on `origin/main` (`git show
origin/main:isometrica/src/client/<file>`). Work in this tree on branch
`claude/beautiful-pasteur-4f8cho`; do not commit.

## Fix (find the cause of each; measure, don't guess)

1. Cars: "for some reason have different scales". Every car one scale,
   the 2D car's size against a road lane and a house
   (`view3d/cars.js`, `view/traffic/cars.js` records).
2. Roads: "dont connect properly and have weird slopes, like a straight
   road having a slope across the road". A road tile is level across its
   width; along its length it follows the slope as 2D's road pieces did
   (which ground shapes 2D allowed a road on: `core/roadrules.js`,
   `core/surface.js`); straight, bend, T, cross, dead end and the ends of
   kerbs, pavements and markings meet without gaps or steps
   (`view3d/roads.js`, `view3d/ground.js` under a road).
3. Firs: "pyramids with different rotation, making them look weird". One
   tree's tiers share one rotation (a tree may be turned as a whole);
   the owner's fir: two or three three-sided pyramids stacked, slightly
   overlapping, on one tall three-sided trunk pyramid.
4. Oaks: "made of multiple spheres looking weird". Rework as one low-poly
   crown that reads as the 2D oak (`shared/gen/trees.js` shapes and
   colours), few triangles.
5. Trees' shadows: "broken for fir trees". Every tree casts and takes a
   correct shadow at all three levels' distances that show shadows.
6. Snow on trees as 2D had it (`origin/main` client's tree snow / the
   generators' snowy tree looks): by the same climate and weather numbers,
   in the tree material's shader, instanced - no second set of meshes.

## Rules

- Instanced, batched, levels by `ChunkLod`; generic parts in `shared/`
  with tests and a bench. No URL switches. Goldens change (say which).
- Add a check for each fix where one can be written (unit test or a
  `test:3d` / `test:play3d` assertion: car scales equal, a road tile's
  cross-section level, a fir's tiers' rotations equal).

## Done means

lint, format:check, `npm test`, build, build:lab, test:3d, test:contract,
`test:play3d -- --prod`, test:core, cities, traffic, shares - all pass,
run by you. Screenshots beside the report: `cars.png`, `roads-flat.png`,
`roads-slope.png`, `junctions.png`, `trees.png`, `trees-snow.png`.

## Report

`steps/09c-fidelity/REPORT.md`, kept current as you go: per item the
cause found, the fix, the check; what you did not verify. A senior
reviewer checks the running game against 2D after you. Hand back <30 lines.

## Also

`steps/09b-slice/items-5-6.patch` (the croft to budget, rubble as its
boxes fallen, the site by the core's progress; applies cleanly) - apply
it first if it still does, and keep its tests passing.
