<!-- as-of: cd32f5c | covers: engine/engine, isometrica/src/client, isometrica/src/shared/gen -->

# What is specific to the pixel look, and what becomes of it

Verdicts: **drop** (deleted at the cutover - carried out in step 08:
every `drop` row's code is gone from this branch), **adapt** (the idea survives in
a 3D form), **keep**. A `review` re-checks these against the code.

## Projection and camera

| Technique                                                    | Where                                                                           | Verdict                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 2:1 dimetric constants (tile 64×32, 8 px a height step)      | `engine/render/cameras.js` PROJECTIONS, `shared/gen/isobox.js`, `stones.js`     | drop - a camera matrix                                  |
| Four pre-painted sides, quarter turns                        | `client/view.js`, `preloader.js`, sprite names `r0-r3`                          | drop                                                    |
| The faked smooth turn                                        | `engine/render/turn.js`, `client/turner.js`                                     | drop - the camera turns                                 |
| Pixel snapping of the camera                                 | `components/camera`, `viewport.snap`                                            | drop                                                    |
| Zoom steps, octave frames, CSS-pixel frames, NEAREST present | `client/cameracontrol.js`, `engine/viewport.js`, `resolution.js`, `gl/frame.js` | drop - continuous zoom; antialiasing decided in round 2 |

## Sprites

| Technique                                                               | Where                                                           | Verdict                                                       |
| ----------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------- |
| Ray-casting boxes into sprites                                          | `shared/gen/isobox.js` render, `paintTiles`                     | drop; `box` and `cut` are the model for `shared/mesh`         |
| Procedural per-pixel materials (brick, slate, glass)                    | `isobox.js` MATERIALS                                           | adapt - texel textures at one density, if STYLE.md keeps them |
| The painting worker, painting ahead, manifests                          | `client/generator*.js`, `preloader.js`, `tools/gen*`            | adapt - models built in a worker, cached                      |
| Atlas pages, LRU, sprite cache                                          | `client/canvascache.js`, `spritecache.js`, `engine/gl/pages.js` | drop - one texel atlas, geometry buffers                      |
| Whole-unit snapping, "nothing thinner than half a unit", 16-bit colours | `isobox.js`                                                     | drop; STYLE.md sets the grid of the new parts                 |
| Seams and painted interiors between neighbouring tiles                  | generators                                                      | drop - geometry meets                                         |
| Hand-painted trees, water ripples, smoke puffs                          | `shared/gen/trees.js`, sea frames, `client/smoke.js`            | drop - new 3D assets (P6, P7)                                 |
| `shared/pixels`                                                         | `shared/pixels`                                                 | keep - it paints the texel textures                           |

## Light

| Technique                                                               | Where                               | Verdict                                                 |
| ----------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------- |
| G-buffer with a normal and a height per sprite pixel                    | `engine/render/deferred.js`         | drop - real normals and depth                           |
| Screen-space shadow march over a height map                             | `render/shaders.js`                 | drop - a shadow map                                     |
| Light in thirds with a world-anchored Bayer dither                      | `shaders.js`, LOOK                  | drop, unless a round picks stepped light                |
| Dithered fades of buildings                                             | `shaders.js`                        | adapt - how a building in the way is shown is round 2's |
| Night as an emissive layer, lamps as a lamp target                      | `deferred.js`, `client/lighting.js` | adapt - emissive texels, lamps without a light each     |
| Weather drawn in the lit pass (clouds, fog, rain, snow, wet, lightning) | `shaders.js`                        | adapt - the numbers are kept, the drawing is new (P7)   |
| Xray of things behind buildings                                         | `deferred.js`                       | drop at first; back if orbiting does not replace it     |

## Order and picking

| Technique                                              | Where                                                                | Verdict                             |
| ------------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------- |
| Depth from screen y and z, layers, sorting             | `engine/canvas2drenderer.js`, `client/renderlayer.js`, `shared/draw` | drop - the depth buffer             |
| Per-pixel hit masks                                    | `canvascache.js`, `cachedsprite.hitAt`                               | drop - rays against bounds          |
| Diamond pick of the ground                             | `client/groundchunk.js` `tileAt`                                     | adapt - a ray against the heightmap |
| Foundations drawn as sprites under buildings on slopes | `shared/gen/foundations.js`                                          | adapt - foundation geometry         |

## Kept as they are

`core/`, `citygen/`, the catalogue's rows, `client/traffic.js`,
`pathfinding/`, `weather.js` and `wind.js` (numbers), `audio/`, `host.js`,
the rings of `tilesman.js`, the engine's `game.js`, `time.js`,
`coroutine.js`, `events`, `namespace`, `reactive-property`, all of
city-sim. P1's census turns this list into a table per file.
