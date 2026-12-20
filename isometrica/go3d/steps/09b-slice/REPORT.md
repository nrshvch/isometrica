# 09b-slice - report

Scope cut mid-step by the orchestrator (the owner's feedback): items 1-4
only; 5-7 dropped. Nothing of 5-7 is in the tree.

## Items

1. Fog on high ground - done. `view3d.js` (FOG_FRAGMENT, `fogFloor`): a
   fragment's fog depth is the larger of its distance from the eye and how
   far its ray would run to flat ground from the lowest tilt (distance x
   sin 30 / the ray's fall), so a ray near level is closed whatever it
   meets. On flat ground the picture is the same at every tilt: the
   golden did not change (0.001%). Without the change the check fails on
   seeds 1 and 14 (re-run to be sure); with it, passes on 9, 1, 14, 5, 6,
   2, 3. Lights, colours, normals not touched.
2. A car drives the new road - done; the cause was the test, three ways:
   - it sent the car while the road was a site: no car's way goes over a
     road under construction (core/roadgraph getRoad); seed 9 passed only
     because the road was finished by the time a second car was tried;
   - it laid the run where a road cannot be driven from the road beside
     it (a ramp's side, a step: core/roadrules meets) or cannot go at all
     (seed 1: nothing laid; seed 6: two of four tiles);
   - "joined" asked the city's members, which leave out a road that leads
     nowhere yet (cityroads prune) - true only by a house standing near.
     Now the run is chosen where each tile meets the one before level along
     their edge, one of them a ramp, the road quotes on all four, off a road
     of the network; the test waits until it is built; joined = the first in
     the network and each tile driven to and from the one before. The
     traffic was right; no change to it. Passes on 9, 1, 14, 5, 6, 3. Seed
     2 has no such run within 20 tiles of its centre (not one of the three).
3. Three starts - done: seeds 9 (in full, the golden), 1 and 14 (the town,
   the fog, the road and its car, L4 counts and cars, the bounds; a
   browser context each). `-- --seeds=a,b`, `-- --brief`. Labels carry
   the seed. `test:play3d -- --prod` here: 275 s with the build (CI's
   machine not measured; trim further by dropping a start if it runs over).
4. Count bounds - done, in test:play3d, every start (four yaws in full,
   two in part): near (tilt 45, scale 20) calls <= 32, triangles <= 480k -
   measured 14-26, 110-373k over seven starts; zoomed out at the lowest
   tilt calls <= 75, triangles <= 340k - measured 43-62, 174-265k (step
   09's 60 calls fails on seed 3 at 62). Triangles include the shadow pass.
   5-7. Dropped. 5 and 6 were built and tested before the cut and are kept
   beside this file as `items-5-6.patch` (applies to this tree; not
   reviewed by the owner, to use or not in 09c): boxmodel `sliver` (a
   board's edges not drawn), `fallen`, `inside` with tests and bench; the
   croft at 828-833 / 56-61 / 12 triangles; its rubble as its own boxes
   laid down, a tile's part each; a site's stage re-read from the core's
   progress. 7 (2D palette's colours on the ground, rock walls, earth on
   cleared ground) was written and reverted, not kept.

## Checks, run after the last edit, all passing

lint, format:check, npm test (197 + 36 + 16), bench, build, build:lab,
test:3d (no golden changed), test:contract (8.8 s), test:play3d -- --prod
("all passed (274.9 s)", golden 0.001%), test:core, test:cities,
test:traffic, test:shares (exit 0; their last lines read only).

## Not checked

- A real GPU; frame times (software GL here).
- CI's own time for test:play3d.
- The fog by eye beyond the screenshots: `far.png` is the lowest tilt.
- Marks (highlights) are not fogged by the new rule (they were not by the
  old one either).

## Screenshots (production build, plain address, seed 9, final tree)

`close.png` (12 calls, 255k triangles), `near.png` (34, 270k), `far.png`
(54, 265k).

## Docs changed

Root CLAUDE.md (test:play3d), isometrica/docs/view.md (the fog, the
starts), go3d/VERIFY.md (L6/L4 of 09b). `tools/world/page.mjs`: `seeded(n)`.
