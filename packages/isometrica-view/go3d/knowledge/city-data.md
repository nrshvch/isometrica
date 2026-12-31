<!-- as-of: cd32f5c | covers: isometrica/src/citygen, isometrica/src/core/terrain.js, isometrica/src/core/levels.js, isometrica/lab/trafficbed -->

# A generated city as plain data, without the 2D client

_Inferred_ from reading the code; nothing here has been run yet.

- **Generate**: `generate({size: "metropolis", seed, near: [x, y]})` from
  `src/citygen/index.js:65` returns `{plan, save}`. Pure core and data
  imports, runs in a browser (`lab/cities/scene.js:37` does). Peepsopolis is
  138×102 tiles, about 900-1,050 buildings.
- **Buildings**: `plan.standing()` (`plan.js:180`) - `{code, x, y, w, h,
rotation}`, plan-local tiles; world tile `plan.wx(x)`, `plan.wy(y)`.
  `w`, `h` the footprint, already turned. Kind from `info(code).kind`
  (`citygen/catalogue.js:76`).
- **Height**: only flats and offices carry storeys - `storeysOf(data,
level)`, `baseOf(data)` in `core/levels.js:66`. Houses, shops, civic, old
  town and parks have none in their rows: the height is in their generators.
  P4 needs a height per code from somewhere - a question for the census.
- **Units**: tile 1 (32 px, about 10 m); storey 12/32 = 0.375; ground step
  8/32 = 0.25.
- **Ground**: `plan.ground.height(wx, wy)` corner height in steps,
  `.corners`, `.isWater` (`citygen/ground.js:30-42`), over
  `Terrain.getGridPointHeight` (`core/terrain.js:77`). `plan.at(x, y)`:
  FREE 0, ROAD 1, LOT 2, WATER 3, KEPT 4.
- **Roads**: `plan.roads` - `{x, y, material, way, level, surface: [4]}`
  (`plan.js:96`, `grade.js:258`).
- **Cars**: `client/carman.js` is bound to the 2D client. `client/traffic.js`
  loads alone; `fixtures/trafficbed/bed.js` drives it headless: `new
World(rows)` with rows `[x, y, way, height|[4], ramp, stop, material]`
  (`:73`), `new Bed(world, seed)`, `bed.add({})`, `bed.step(33)`, positions
  `bed.cars[i].driver.x/.y` in tiles. Untested at Peepsopolis size; the
  fallback is points walking `plan.roads`.
