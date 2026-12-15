---
name: rendering
description: How the engine draws in WebGL - the deferred renderer (engine/engine/render - DeferredRenderer, its G-buffer, targets, shaders, pass tables, lamps, the lit pass with sun, shadow march, clouds, fog, rain, wet, lightning, thirds and dither; xray, readHeights, the overlay's lit tail), its cameras (side, top: PROJECTIONS, sunStep, upOf), the look a world hands in (LOOK), and the smooth turn's GL (TurnView). Load before changing engine/engine/render or what a game's Config.gl plug-in hands it.
---

# Rendering (the engine's)

The engine draws the world; a world only hands it what to draw. Everything
GL - context, G-buffer, shaders, targets, passes, shading maths - is here;
when, where and how much (an hour, a lamp's place, a cloud's drift, a
picture's pixels) is the world's (isometrica's skill `rendering`).

## Where

`engine/engine/` unless a path says otherwise:

- `gl/` - the WebGL2 core every renderer stands on (`CLAUDE.md`, WebGL):
  `GLCore`, pages, streams, `GLFrame` (fit, present), passes, `GLCanvas`.
- `render/deferred.js` - `DeferredRenderer`: the G-buffer and its
  targets (setup, make), the frame (begin, clear), the sprite record (add,
  keep, particle, keepSight), the pass tables (setPasses) and their
  uniforms, flush, lamps (lamp), the lit pass (light, lightUp, weather),
  present, readHeights, GPU timing (gpuPhase).
- `render/shaders.js` - its GLSL: SPRITE_FS, XRAY_FS, STAMP, LAMP, `litFS`
  (the lit pass, built from the look), OVERLAY_LIT; WHOLE, DEPTH_OF; `LOOK`.
- `render/cameras.js` - the cameras as numbers: `PROJECTIONS` (side, top),
  `project` (their uniforms), `sunStep`, `upOf`.
- `render/turn.js` - `TurnView`: the smooth turn's own canvas and GL.
- Driven by `canvas2drenderer.js` renderGL through `Config.gl`, a world's
  plug-in (isometrica's `client/lighting.js`), which owns the renderer.

## A frame

`begin(viewport, M, camera, night, shadows, margin, bare, overlay, level)` -
the camera by name (level: the ground the camera stands on, for the haze
by height, lit.md), the targets made again if `GLFrame#fit` says, cleared; the
means (MEAN, by octaves at u ≥ 2) and the origin (from M) worked out. Then
a layer at a time: `layer()`, `add` + the world's 16 floats + `keep` per
picture (`particle` for puffs, after the rest), `keepSight` for what is
kept in sight, `flush(lit, flat)` - its pass table, xray, the overlay.
After the last lit layer `lamp(...)` per lamp and `light(sky, lamps)`;
`present()` at the end.

- Sprite record (`FLOATS` 24): rect x, y, w, h; alpha, elev, dither, over;
  then per picture (colours, normals, heights, shine) page, x, y and how -
  `SKIP`, `DARK`, `FROM`, `GLOW`. Lamp record (16): x, y, z, reach; r, g,
  b, peak; ax, ay, cone, tall; wrap (`WRAP`), foot, down, spill.
- `sky`: `ambient`, `sun`, `dir`, `step` (sunStep, or null: no shadows),
  `weather` - cloud, cloudAt, clouds, unturn, grey, fog, fogColor, haze,
  glowSky, wet, snow, falling, blizzard, fallAt, fallWind, rain, slant, flash, bolt (`BOLT` points), time; none is
  `NO_WEATHER`.
- More in [lit.md](lit.md): the G-buffer, depth, passes, the lit pass.

## Cameras

The isometric projection is data where it can be (`PROJECTIONS`: ground,
unground, rise, depthWeights, toSide, reach, up) and a world picks one by
name. Where it is not - `OVERLAY_LIT`'s depthOf and the turn's mesh
(MESH_VS) are the side camera's in their text - the engine owns it as its
side camera.

## The look

`new DeferredRenderer(pageSize, maxPages, look)`: `look` over `LOOK` -
lamps' thirds (mostSteps, dayDim), fog, the haze by height (height*), clouds (cloudLight: their shade), the shadow march (steps,
bias, out, step), snow (snowUp, snowFlat, snowColor, snowPacked,
snowBank, snowBump, snowLeaves), snow falling (fallLayers, fallTop,
fallSpeed, fallCell, fallDense, fallSway, fallExposure, driftHigh). Put into the shaders' text as constants when they are
made: no uniform, no call more a frame. `shadowMargin` (steps × step) is
how far off screen a world should draw for shadows.

## The smooth turn (`TurnView`)

`new TurnView(canvas)` - its own context; `targets(w, h)`; `take(source,
heights)` a side's colours and heights as textures; `elevations(cols, rows,
data)` the ground's heights every `ELEV_STEP` pixels; `show(turn, a, b, k,
mixed)` each side over its lifted mesh, turned about the spot, the two
mixed (MIX_FS); `forget`; `TurnView.turned` the side camera's turn of a
point. The world decides when, which sides, the ground's heights.

## Must hold

- A move here keeps every GL call: the bench draws through `glsink`, not
  this renderer, so a change of calls is checked on a scripted harness
  (every call and shader source of Lighting's frames and a turn, before and
  after: perf step 10) and `world:compare`.
- No world in it: nothing names a world's file, a building, a car. Data in
  (records, numbers), never callbacks into the hot loop.
- Nothing touches `window` or `document` on import; the canvas is made in
  the constructor.

## Testing

`npm run perf:check`; the world's pictures in isometrica's lab
(`/lighting.html`, `/sprites.html`) and `?light=0`, `?weather=`, N, W
(isometrica's skill `rendering`).
