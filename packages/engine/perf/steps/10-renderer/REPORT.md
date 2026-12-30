# 10 - the whole renderer the engine's: adopt

Parts 1-3 moved the deferred renderer (`34587f6`), the frame, light, sight and shadow step (`1d2b092`)
and the smooth turn's GL (`a1d6660`) into `engine/engine/render/`. Part 4 (`4052920`): the docs. It is a pure move: every count, hash and fingerprint is equal, and `isometrica/src` has no GL or GLSL left.

| scene           | config                       | axis                    | before    | after                | Δ   |
| --------------- | ---------------------------- | ----------------------- | --------- | -------------------- | --- |
| all 33          | base, flags, all             | GL counts, hashes       | `f8f923c` | equal                | 0   |
| renderer calls  | 6 scripted (clear, storm, fog, fixed, plain, turn) | GL calls, shader text | `f8f923c` | same; part 4 GLSL comments only | 0   |
| fingerprint     | defaults / all off           | quads, picks, grid      | merge-base | IDENTICAL, both     | 0   |

- What isometrica hands in now:
  1. Pictures as records (page, rect, layer, elevation, flags `SKIP/DARK/FROM/GLOW`), and particles as numbers.
  2. The camera as a name (`"side"`/`"top"`), the matrix `M` and the viewport, plus night, shadows, `calm` and overlay on `begin`.
  3. The sky (sun, ambient) and `sky.weather` (cloud, fog, rain, wet, wind) as numbers.
  4. Lamps as a float table (`passes.lamps`) and the see-through tint.
  5. Tuning as `look` (the fog and cloud constants) to `new DeferredRenderer(pageSize, maxPages, look)`, and ground heights to `TurnView.elevations`.
- Hard cases:
  - Projection: data in `render/cameras.js` (`PROJECTIONS` with `ground`, `up`), picked by name; `sunStep` and `upOf` live there. `OVERLAY_LIT`'s depth and the turn's mesh shader assume the side camera, which the engine owns.
  - The turn: all GL is in `TurnView` (targets, mesh, take, forget, show, render). Isometrica keeps when, which sides, heights, DOM and blur.
  - Weather numbers: isometrica works them out each frame (`weather.js` into `sky.weather`). Their constants (`fogNear`, `cloudChange`, ...) are the engine's `LOOK`, baked into the shader text, with isometrica's values handed in.
- Drawbacks met: glsink and `gpu/page.js` keep their stand-in shaders, since the renderer would change their locked hashes.
- Surprises: the call harness drifted on beacons (`Math.random` order); re-seeded.
- Knowledge that no longer holds: `client/glview.js` (deleted). Refs in `depth-and-gl-core.md` and `cost-model.md` now point at `render/deferred.js`, `render/shaders.js` and `render/cameras.js` (as-of `a1d6660`). `perf/status.mjs` WATCHED still names `glview.js`, on purpose (parallel work).
- GPU questions: none new.
- Next: B5 and the owner's G run. Branches touching `glview.js` re-apply to `render/`.
