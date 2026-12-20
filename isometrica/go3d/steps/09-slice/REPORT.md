# 09-slice - report

## Result (one of each, depth first; parts 1-6 done, 7 partly, 8 partly)

- [x] converter `shared/boxmodel` (14 tests, bench: 402 boxes 40 ms); `shared/mesh` addTurned + detail per vertex (22 tests)
- [x] house: croft 4013 (the commonest in towns: 126 over 6 seeds), thatch / tile roof by tile hash, its site at two stages, foundations on slope; others stay stand-ins; lab `3d.html?scene=asset&code=4013&level=0|1|2`. Rubble still the old heap.
- [x] road: asphalt (`view3d/roads.js`) on the ground's own planes, kerbed pavements, dashes / bend / dead-end marks, none in junctions, ramps; other kinds plain strips
- [x] car: vehicles' saloon converted, every car as it, paint by record on the body only, pitched on ramps, one InstancePool, simplified > 55, box > 110
- [x] trees (`view3d/trees.js`): fir (3 pyramids on a trunk) and oak (2 blobs), per chunk by ChunkLod: full < 30, one pyramid/blob < 80, past that a darker wood's floor on the ground tile (no draw call); gone where built (Feed SCENERY/BUILDING re-mesh ground and trees)
- [x] picture, partly: border a thin line (marks.js filled every outline); water 0.05 over its bed (stripes gone); one sun with a 2048 shadow map over 40 units round the look point, hemisphere ambient; ground shaded a little by height and per tile. Not done: climate palette review, cliffs beyond the old rock rule, cleared lots as earth.
- [~] seeds: draw calls far 54-58 (bound 60) and 270-290k triangles (bound 300k) on seed 9's town; L4 car-tile check compares within 0.01 (was floor() of each: float32 at a tile edge, the CI flake); "a car drives the new road" picks another car when its first parks on the way (it crashed on `car.driver` null, then failed with the car gone after 3 frames). Not done: fog on high ground (seeds 1, 14), car on new road on seeds 5/6/14, play3d on three seeds.
- [~] tests: converter + models unit tests (budgets, bounds in footprint, looks differ, determinism). Not done: count bounds near/far as new checks (the far one exists and passes).
- [x] lab asset scene; docs: shared/CLAUDE.md (boxmodel), isometrica/CLAUDE.md view3d map, STYLE.md "Proposed by step 09" (marked for the owner).

Checks, all passing after the last edit: lint, format:check, npm test (197+36+16), bench (boxmodel among them), test:3d (no golden changed: its scenes are the lab's), test:contract, test:play3d dev and `--prod` (far town 51-58 calls, 183-252k triangles, bounds 60 / 300k), test:core, test:cities, test:traffic, test:shares (their last lines ok; read by tail only), npm run build, build:lab. Golden updated once: `play3d-ground.png` (before: the stand-in town, 56.8% of pixels differed; after: models, trees, shadows).

## Numbers (triangles / bytes, full - simplified - box)

- croft thatch 1316/76.8 KB - 368/21.8 KB - 38/2.2 KB; tile 1341 - 379 - 36; site 112 / 438 (stages); conversion 20-60 ms each, cached
- car: one sedan geometry per level shared by every car (one pool); its triangle count not measured separately
- fir 12-13, oak 19 (full); 3 / 8 (one pyramid / blob)
- seed 9 town, 1000x625: close (scale 12) 15 calls 285k tris; town (4x) 18 calls 280k; far (1x) 56 calls 278k. Shadows add 4-8 calls and up to ~130k triangles near.

## Screenshots (production build, plain address): `close.png` (both croft looks, shadows, car), `near.png` (town), `far.png`

## Surprises

- The border's "teal fill" was marks.js filling every outline by default.
- Cutting a face exactly where a beam hides part of it tripled a house's triangles; boxmodel keeps such faces whole (depth hides them) unless `exact`.
- Trees as their own far level doubled the far calls (92); folding the far level into the ground's tile colour made it free.
- Water at its bed's height striped (z-fight): lifted 0.05.

## Cost of a second asset

A building: a `MODELS` row (look names, site name) - conversion is generic; a few minutes plus a look in the asset scene. Over budget today: the croft is 1.6x STYLE's 830 at full, 9x at simplified - the simplified level wants its own pass (merge facades, drop beams).

## Left / follow-ups

- rubble as a heap; the site refreshed by progress (stage chosen at build); cleared lots as earth
- seeds 1/14 fog, 5/6/14 car on the new road, test:play3d on three seeds
- near/far count bounds as checks; croft's simplified level to budget
