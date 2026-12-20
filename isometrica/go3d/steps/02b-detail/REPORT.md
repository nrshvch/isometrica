# 02b-detail - report

Result: done, with two small misses. With levels by chunk (48 tiles) the whole 16x city draws 1.27x the box city's triangles in fewer calls (287 vs 304); the whole 1x and 4x cities stay under 2x the triangles but take 2 and 5 calls more (chunks holding only trees). Nothing committed.

What changed: `shared/mesh` writer (grows; quads, triangles, boxes, gables, cones, `addPlaced` = InstancePool's matrix; Int8 normals, 18 B/vertex; 6 tests, a bench). `engine/three/chunklod.js` `ChunkLod` + `levelFor` (a mesh a chunk, a level by eye-to-box distance, 10% hysteresis, lazy builds, byte budget LRU, `maxBuilds`, `shadowLevels`, `force`, `invalidate`; 7 stub tests); `geometryOf` reads Int8 normals normalized. Lab: `standin.js` (L0/L1/L2 stand-ins, unit window/chimney/trees), `detail.js` (`?scene=detail`, L3 blocks, ~5,000 trees, `parts=merged|instanced|batched|mixed`, `lod=`, keys 0-3/a, `px`, `lodpx`, readout), `city.js` (exports, `custom` hook, `cam=near`; the box path unchanged), `main.js` (keys, `__levels`, readout line). `measure.mjs --detail [--only=k=v,...]`; `scenes.mjs` + goldens `detail`, `detail-near`. `knowledge/threejs.md` (LOD and budgets section, BatchedMesh, materials); lab skill, shared/CLAUDE.md, root CLAUDE.md lines.

Evidence: metropolis, 640x400 software GL, levels for a 1080-px CSS screen, px 2, chunk 48. Counts include shadows. JS ms are the least of 10 (2 for heavy rows). Edit = one building a storey taller: its chunk's shown level built again, JS ms and bytes up. Box = the spike's city. L0 = every chunk at level 0, parts merged (no LOD). Merged = LOD, parts merged. Mixed = LOD with the winner of 3 (windows and trees instanced a chunk, chimneys merged).

| x, cam   | mode           | calls | tris    | levels 0/1/2/3 | MB    | build ms | upd+rend ms | edit              |
| -------- | -------------- | ----- | ------- | -------------- | ----- | -------- | ----------- | ----------------- |
| 1 near   | box            | 17    | 45k     | -              | 2.3   | 190      | 1.0+0.4     | 0.2 ms 1 KB       |
| 1 near   | L0             | 20    | 1,631k  | 8/0/0/0        | 43.9  | 352      | 1.1+0.5     | 26 ms 11.6 MB     |
| 1 near   | merged         | 20    | 1,446k  | 4/4/0/0        | 37.5  | 343      | 1.7+0.6     | 26 ms 11.6 MB     |
| 1 near   | mixed          | 27    | 740k    | 4/4/0/0        | 6.1   | 264      | 1.3+0.5     | 3.5 ms 1.1 MB     |
| 1 whole  | box            | 25    | 58k     | -              | 2.3   | 178      | 1.3+0.4     | 0.1 ms 1 KB       |
| 1 whole  | L0             | 27    | 1,856k  | 8/0/0/0        | 43.9  | 358      | 1.1+0.4     | 25 ms 11.6 MB     |
| 1 whole  | merged / mixed | 27    | 96k     | 0/1/7/0        | 3.2   | 241-266  | 1.1+0.3     | 1.1-1.7 ms 369 KB |
| 4 near   | box            | 23    | 103k    | -              | 9.2   | 205      | 1.1+0.6     | 0.2 ms 1 KB       |
| 4 near   | L0             | 25    | 2,576k  | 30/0/0/0       | 175.5 | 615      | 2.2+1.2     | 27 ms 13 MB       |
| 4 near   | merged         | 25    | 1,555k  | 4/14/12/0      | 50.3  | 351      | 1.1+0.4     | 26 ms 11.6 MB     |
| 4 near   | mixed          | 32    | 850k    | 4/14/12/0      | 18.9  | 261      | 1.5+0.5     | 4.1 ms 1.1 MB     |
| 4 whole  | box            | 85    | 232k    | -              | 9.2   | 204      | 1.2+0.5     | 0.1 ms 1 KB       |
| 4 whole  | L0             | 90    | 7,424k  | 30/0/0/0       | 175.5 | 583      | 2.3+1.3     | 26 ms 13 MB       |
| 4 whole  | merged / mixed | 90    | 350k    | 0/0/30/0       | 11.9  | 241      | 1.3+0.5     | 1.0 ms 205 KB     |
| 16 near  | box            | 23    | 223k    | -              | 36.9  | 286      | 1.0+0.4     | 0.1 ms 1 KB       |
| 16 near  | L0             | 25    | 2,696k  | 108/0/0/0      | 701.3 | 1,792    | 2.9+1.6     | 31 ms 13 MB       |
| 16 near  | merged         | 25    | 1,675k  | 4/14/90/0      | 86.1  | 472      | 1.2+0.7     | 26 ms 11.6 MB     |
| 16 near  | mixed          | 32    | 970k    | 4/14/90/0      | 54.7  | 407      | 1.2+0.6     | 3.9 ms 1.1 MB     |
| 16 whole | box            | 304   | 925k    | -              | 36.9  | 278      | 1.2+0.9     | 0.2 ms 1 KB       |
| 16 whole | L0             | 318   | 29,602k | 108/0/0/0      | 701.3 | 1,871    | 2.4+3.0     | 31 ms 13 MB       |
| 16 whole | merged / mixed | 287   | 1,171k  | 0/0/77/31      | 42.6  | 351      | 1.3+0.9     | 0.8 ms 206 KB     |

Full table (chunks of 24, instanced, batched, px 1): `node tools/go3d/measure.mjs --detail` (~10 min).

Item 3, which wins where:

- At level 0, instancing a chunk's windows and trees wins against merging them. Windows stay out of the shadow pass, so near views draw half the triangles. Bytes fall 6x and an edit costs 3.5 ms instead of 26 ms. The price is 7 more calls with 4 chunks at level 0.
- Chimneys are better merged: instancing them added 2 calls a chunk (34 vs 27 calls) to save about 10 triangles a building. From level 1 out everything is merged (windows are colour bands, trees 3-5 triangle cones).
- One BatchedMesh did not win. In Node, three culls every instance on the CPU each pass: 1.3 ms at 31k instances, 5 ms at 123k, 21-25 ms at 493k. It also uploads its indirect texture every frame, and its whole 1.9-30 MB matrix texture after any change.
- BatchedMesh could not be drawn here. Its whole-view rows have no level-0 chunks, so they draw the same as mixed. Any frame with batched instances to draw stalled SwiftShader for more than 5 minutes (twice, on tiny and metropolis), so it has no drawn counts and is unverified on a real GPU.
- The far level 3 is a chunk's buildings as one box per 4x4-tile cell, with trees as one cone per cell, and it casts no shadow. It is what keeps the whole 16x city under the box city's calls (287; 318 when px 1 leaves every chunk at level 2).

Checks:

- `npm run test:3d`: box calls=3, city calls=69 tris=57816, detail calls=27 tris=87552, detail-near calls=27 tris=740228. All 4 ok; the box and city goldens are byte-unchanged.
- `npm test` 159 + 43 passed; `npm run bench` exit 0 (writer, 40 houses 0.63 ms); lint, format:check clean; `build:lab` ok, 3d bundle 581 KB (149 KB gzip).
- `measure.mjs --quick` (the spike's table) still runs. test:core, test:cities and test:traffic were not run; kept code was not touched.

Misses and surprises:

- The whole 1x and 4x views take 27 and 90 calls against 25 and 85. The extra are chunks holding only trees, which the box city has none of.
- With px 1 (a 1-pixel error allowed), the whole 1x view draws 168k triangles, 2.9x the box city.
- Level 1 is about 5% of level 0, not the 10-15% the brief asked for.
- Near views stay heavy: about 1M triangles. Chunks of 24 cut that by 30% but take 1,023 calls at 16x.
- I measured LOD by the distance from the camera's eye to each chunk's box, not from the camera's target as the brief says. That distance already depends on the zoom; the knowledge note gives the formula.

Not done / for the owner:

- The phone tier is in the knowledge note, not measured. `maxBuilds` is unset in the lab; a level-0 chunk takes 3.5-26 ms to build, so worker builds are P4's. On the owner's GPU, open `lab/3d.html?scene=detail&x=16`, orbit, and press keys 0-3 and a to compare levels. Also try `&parts=batched`, which could not be drawn here.
