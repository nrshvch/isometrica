# 07-traffic - report

**Result: parts 1-6 done on 3D, with box stand-ins.** The world's own traffic drives on `?view=3d`, the ground can be shaped and built on, and words float over the city. The 2D check skipped in step 06 (pulling a handle) was skipped again, because the owner dropped 2D mid-step (see below).

## Moved vs wrapped

- Moved (`git mv`, one copy) `client/traffic.js` and `client/coreroads.js` to `src/view/traffic/`. Importers updated: carman, the traffic bed and food-rider's deliveryman.
- Split `client/carman.js` (110 KB). The kept half went to `view/traffic/cars.js` (100 KB): CarAgent, the system by region and tier, keeping, reconciling, stops and types. It takes a `root` (core, regions, roadman, look, generated). `client/carman.js` (17 KB) is now 2D's views over it: a CarAgent subclass with place, lamps and puffs, VehicleRenderer, Car, its tick with Stats, and `ask`. It subclasses `Cars` and keeps the same statics. Other changes: `Pathfinder.manhattan` inlined, `Road.wayOf` became `RoadRules.wayOf`, and `Lighting.HAZARD` now reads the kept `HAZARD`.
- New in `view/traffic/`: `regions.js` (tilesman's rings over a tile box) and `start.js` (the 3D traffic: the core's roads in the regions, body types from `shared/gen/vehicles` `describe()` with no pictures). City-sim's `hold3d` starts it in `attach`, steps it each frame with `regions.update(view.footprint)` then `Cars#frame`, and hands it to the view with `View3D#drive`.
- New `view3d/cars.js`: one InstancePool of unit boxes. Each box is sized by body type (generator length and width, a height table), sits at `groundHeight` (the road's surface) and is turned by the driver's heading. Colours: driving, parked, bus, fire, police. It only writes and asks for a frame when a car in view moved 0.5 px or more.
- Ground shaping: the shared part of city-sim's `terrainman` moved to `view/shaping.js` (errorText, TOOLS, questions, rings, quote, command, areaOf). Terrainman uses it for 2D. `Tools#shape` is the 3D tool (selection, rings, blocked tiles, quote hint, toggles, Done), and the drag handling it shares with `build` is now one helper, `handling`. The ground and buildings re-mesh from the Feed (already in place).
- Words: `view3d/words.js` is a DOM layer placed by `toScreen` (`say` floats by CSS animation; `label` stays). It is placed again only on a camera move or a new word. `Tools` now floats its `say` words through the view (costs, errors, `income`). On 3D, `session.floatIncome` goes to `world3d.income`, and the names of cities other than the player's are labels.
- New `src/view/selection.test.js` (10 tests). isometrica now has `npm test` (`vitest run src/view`), and the root `npm test` runs it.

## Evidence

- Part 1 on 2D, before the owner's change: `test:traffic` byte-equal (timings stripped), world fingerprint against a HEAD build IDENTICAL (4 sides, 0 quads, 0/16000 picks), `npm run perf` 33/33 counts and hashes equal. `test:traffic` is still byte-equal at the end.
- `test:play3d`: all passed, 29 ok. New checks:
  - L4 cars: on seed 1, 16 cars, 16 in view, 16 drawn, 0 off their tile, draw calls 34/34/33 with all, one and no cars drawn. On seed 20261220: 21/21/21, 0 off, calls 36/36/35.
  - Scenario 5, a car drives the new road: a car sent with `headFor` reached a laid tile and its stand-in was drawn there.
  - Scenario 7, shaping: corners went 27 to 28, 1 chunk re-meshed, a click on the new top picked it, then a shop went up on it (state 2, probe 11).
  - Words: the label within 2 px of `toScreen` before and after a pan; 0 placements over 10 frames of a still camera.
- Frames: 113 of 120 frames drawn with cars in view at scale 20, 33 of 120 zoomed out, 0 of 120 with no traffic. These are counts, not timings.
- Also passing: lint, format:check, npm test (181 + 45 + 10), bench, test:3d, test:contract --view=3d, test:core, test:cities, test:shares, npm run build.
- Golden `play3d-ground.png` unchanged: the cars are hidden for that grab because they move by the page's clock.

## Not run (owner: 2D dropped on this branch)

- test:contract --view=2d.
- The fingerprint and perf hashes after part 1.
- The 2D handle-pull check.
- A 2D drive of terrainman after its refactor. The change is mechanical and the same order is kept, but it is unverified.

## Still does nothing on 3D

Car models, lamps, indicators and smoke; ramp pitch (boxes sit level on slopes); bulldozers, blasts, fire; sound; light by the hour and weather; "Elsewhere"; the dashed rings (marks have no dash).

## Surprises

- Editing source during `test:play3d` makes Vite reload and the run fails with "context destroyed".
- Raising a tile is blocked by buildings two tiles away, so the test looks for a tile with `quoteTerraform` first.
- 3D's traffic shares 2D's save keys (`<saves>.traffic.<id>`), so a 3D session restores and keeps the same traffic.

## Follow-ups

1. On 3D the traffic's regions (24 tiles) span the whole fogged footprint, so every car there is stepped in full. Bound it (view ring to the fog's near distance) when cities get big.
2. When 2D goes (step 11): fold `client/carman` away. `Cars` then needs no `Agent` or `lookOf` hooks.
3. `isometrica/package.json` uses Vitest from the hoisted root without its own devDependency, because the lockfile was not touched.

## Questions

- City names over other cities on 3D, but not the player's (2D city-sim shows none): is that wanted?
