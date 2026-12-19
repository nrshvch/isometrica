# 02-spike - report

Result: done - three.js carries a generated Peepsopolis in 69 draw calls (25
at 48-tile chunks), calls follow chunks not buildings; layout: 48² chunks,
buildings merged per chunk, edited in place. Owner's GPU run pending. Nothing committed.

What changed: `shared/mesh/` (ground from 4 corners a tile - the
orchestrator's change - flat tops, walls where neighbours disagree, read
across chunk edges; boxes/setBox, 20 vertices a box; test + bench).
`engine/three/` chunkbatch.js, instancepool.js, orbit.js (tilt 30-70°),
`bufferBytes`, three.test.js (6). `lab/3d/city.js` (scene `city`),
`main.js` (`?loop=raf` readout, `?x=`, `__bench/__edit/__facts`), scenes.js.
`tools/go3d/measure.mjs`, `scenes.mjs` + `goldens/city.png` (calls ≤120),
`knowledge/threejs.md`; shared/CLAUDE.md, lab skill, root CLAUDE.md lines.

Evidence (SwiftShader: counts real; ms = JS min of 20, timer 0.1 ms, not GPU):

| city, x, layout, chunk, cam | calls | tris | geoms | MB   | build ms | upd/render ms |
| --------------------------- | ----- | ---- | ----- | ---- | -------- | ------------- |
| tiny, 1, merged, 24         | 8     | 4k   | 6     | 0.2  | 68       | 0.1/0.2       |
| town, 1, merged, 24         | 26    | 12k  | 19    | 0.5  | 118      | 0.1/0.3       |
| city, 1, merged, 24         | 33    | 29k  | 24    | 1.0  | 209      | 1.2/0.2       |
| metropolis, 1, merged, 24   | 69    | 58k  | 49    | 2.3  | 179      | 1.2/0.4       |
| metropolis, 1, instanced    | 33    | 58k  | 30    | 1.8  | 184      | 1.1/0.3       |
| metropolis, 1, merged, 48   | 25    | 58k  | 17    | 2.3  | 177      | 1.1/0.4       |
| metropolis, 4, merged, 24   | 246   | 231k | 175   | 9.2  | 206      | 0.9/0.5       |
| metropolis, 16, merged, 24  | 939   | 919k | 664   | 36.9 | 286      | 1.2/2.2       |
| metropolis, 16, instanced   | 385   | 922k | 382   | 29.0 | 271      | 1.3/1.1       |
| metropolis, 16, merged, 48  | 304   | 925k | 205   | 36.9 | 279      | 1.2/0.8       |
| 16, merged 24, corner       | 80    | 230k | 66    | 36.9 | 280      | 1.2/0.6       |
| 16, instanced, corner       | 43    | 523k | 40    | 29.0 | 328      | 1.2/0.4       |
| 16, merged 48, corner       | 42    | 285k | 34    | 36.9 | 275      | 1.3/0.4       |

Generation +18-270 ms. One building changed: merged re-merge of its chunk
0.1 ms JS, 58-66 KB up; merged in place <0.1 ms, 540 B; instanced 64 B but
0.3-0.7 ms at 4x/16x (bounding sphere over all instances). Cars: the real
traffic.js through the trafficbed's Bed at every size, 500, one simulation
shown in each copy of the plan (8,000 instances at 16x); Bed step ~1.4 ms.
Checks: `test:3d` ok box calls=3, ok city calls=69 tris=57816 (twice);
`npm test` 150 + 34 passed, 1 expected fail; `npm run bench` ok (24² ground
0.10 ms, 40 boxes 0.014 ms, setBox 0.1 µs); lint, format:check clean;
build:lab ok, 3d bundle 544 KB / 138 KB gzip (was 522 / 130); test:cities,
test:traffic exit 0, output equal to before but for ms.

Surprises: the gate holds at 1x, but a whole 16x is 939 calls at 24-tile
chunks - needs 48 (304) or LOD. One InstancedMesh is never culled (523k
tris at a corner vs 230k merged). city-data.md held (plan 102x138: site
turned). `?x=` copies the plan, so per-tile corners give walls at seams.

Not done / follow-ups:

- Owner's GPU: `lab/3d.html?scene=city&x=1|4|16` (and `&chunk=48`).
- `npm run perf` not run (engine/engine untouched). BatchedMesh, LOD,
  indexed ground tops not tried. Lab default chunk stays 24 (golden).
- Grid-point / slope assumptions left: corner order (x,y),(x+1,y),(x,y+1),
  (x+1,y+1) as `Surface.ground` - check Terragen's `tileCorners`; building
  base = highest corner of its corner tile only; car height = its tile's
  mean corner; orbit target and shadow box at y=0, far 5r (mountains need
  more). Mesher: no slope limit or cap; lab corners Int16.
  For the owner: does `x=16&chunk=48` hold your frame rate orbiting?
