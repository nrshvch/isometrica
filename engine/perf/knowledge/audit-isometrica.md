# Audit: the real GPU path (isometrica) and what the games use

<!-- as-of: e47e0d1 | covers: isometrica/src/client/glview.js isometrica/src/client/lighting.js isometrica/src/client/glcanvas.js isometrica/src/client/groundchunk.js isometrica/src/client/tilesman.js isometrica/src/client/renderlayer.js isometrica/src/client/vkaria.js isometrica/src/client/generator.js isometrica/src/client/carman.js isometrica/src/client/traffic.js isometrica/tools/world -->

As of `e47e0d1` (2026-11-30). Read from the code, nothing timed - costs are
_inferred_. Paths under `isometrica/src/client/` unless given in full. This is
not engine code; it is here because the engine's frame ends in it and the
owner decided the engine may take over its generic parts (STATE.md).

**Stale where the world branch lands** - see "Parallel work" at the end: the
ground, the chunks, the traffic, the smoke and the simulation change there.
Re-audit those parts from the merged code before acting on them.

## The frame

- Engine loop → `Canvas2dRenderer.render` → `renderGL` (`Config.gl` is
  `Lighting`, `lighting.js:211-226`; 11 layers, `renderlayer.js`; 0-4 lit,
  0-2 flat, layers 0-1 not depth-sorted, `vkaria.js:79`; `cullMargin` 64).
- Per frame: `Lighting.begin` (`lighting.js:296`) → `GLView.begin`
  (`glview.js:1377`) clears the ground map, the G-buffer, the shine target and
  the back buffer. Per layer: radix sort, each renderer's `render` → `picture`
  → `Lighting.collect` (`lighting.js:394`) → `GLView.add` (24 floats,
  `glview.js:1512`) and `CachedSprite.glQuad` (`cachedsprite.js:492`); lines,
  shapes and text to `GLCanvas` (`lighting.js:164`); `flush`
  (`lighting.js:471` → `glview.js:1547`); after layer 4, `light`
  (`lighting.js:585` → `glview.js:1700`); `Lighting.end` (`:609-623`).
- Ground: one game object per chunk of 24×24 tiles (12×12 on screens
  ≤800 px; `groundchunk.js:57`, `config.js:18`), culled whole then tile by
  tile from typed arrays (`groundchunk.js:340`, `:359-402`) - the repo's model
  of data-oriented code. Chunks made and dropped by `tilesman.js` as the
  camera moves (`:23-40`, `:160-193`, `:245-269`).
- Nothing in the world is drawn with canvas2d; `GLCanvas` makes a 2D canvas
  and a texture per new text string, kept 120 frames (`glcanvas.js:638-688`).
  The turn uses a second WebGL2 canvas (`turner.js:373`) and reads heights
  back with `readPixels` (`glview.js:1424`).

## WebGL

- WebGL2 required (`glview.js:955-965`): no antialias, no default depth,
  stencil on.
- One `drawArraysInstanced(TRIANGLES, 0, 6, n)` per layer per target;
  per-instance `rect`, `misc`, `src0..2` (`glview.js:1114-1138`, `:1684`). The
  instance array is rebuilt on the CPU every frame and re-uploaded whole per
  layer with `bufferData(..., STREAM_DRAW, 0, n*24)` (`:1556`). Lamps the same
  (16 floats, `:1890`); the overlay one buffer per layer
  (`glcanvas.js:912`).
- Draw calls by day: ≤5 G-buffer batches, a stamp pass per non-flat lit layer
  while shadows are on (`:1573`, `:1628`), xray when something is kept in sight
  (`:1592`), lamps when there are any (`:1727`), one full-screen lit pass
  (`:1762`), one plain batch per upper layer (`:1570`), one per overlay op
  (each text string its own op and texture). At night a shine batch per lit
  layer (`:1561`). Roughly 8-15 plus the overlay.
- 6 programs in GLView (`:1060-1065`), 4 in GLCanvas; every batch rebinds
  program, uniforms, texture (`:1658`).
- Textures: one `TEXTURE_2D_ARRAY` of RGBA8 1024² pages, 4 doubling to 32
  (128 MB) (`:1266-1337`, `vkaria.js:92`); lit pictures stored 3 wide (albedo,
  normal, height), night 7 wide (`generatorcore.js:88`); each new slot
  uploaded with `texSubImage3D` (`glview.js:1343`). Screen-sized: 4 RGBA8
  G-buffer targets, a light texture with mipmaps, a ground map (w+128)×(h+128),
  DEPTH24_STENCIL8 (`:1440-1492`).
- Depth: `depthFunc ALWAYS` with `gl_FragDepth` written (`:298-309`, `:1678`);
  painter's order decides; depth only hides overlays, lamps and xray behind
  things. `gl_FragDepth` plus `discard` → no early-Z; overdraw paid in full.
- Blending: normal alpha (`:1403`), MAX for the stamp (`:1642`), additive
  lamps (`:1725`).
- Lighting deferred: G-buffer (+shine at night) → lamps additive into the
  light texture, `generateMipmap` each frame with lamps (`:1736`) → one
  full-screen `LIT_FS` marching 32 steps per sunlit pixel through the ground
  heightfield stamped this frame (`:640-680`), lamp light, weather. No shadow
  maps. GPU timing by `EXT_disjoint_timer_query_webgl2` (`:986-1055`).

## Culling, workers, simulation

- Culling: chunks within a radius growing with the view
  (`tilesman.js:58`); the engine's linear cull; ground in two levels; the grid
  rebuilt only when the camera moves past its margin
  (`components/terraingridrenderer.js:26`, `:158`); lamps tested with `seen()`
  (`lighting.js:661`) but every street light (`for…in`, `:671`) and car
  (`:807`) iterated each frame. No occlusion culling, no depth pre-pass. The
  culling commits are merged (PR #38: `43488bc`, `9f2492d`, `fdf75d3`,
  `14a0bac`).
- Painting worker (`generator.js`): min(4, cores−1) module workers
  (`:80`, `:416`), 2 jobs each, most recent first (`:281`), unwanted after 30
  frames dropped; 16 MB LRU (`:37`, `:241`); pixels transferred back after an
  extra copy (`generatorcore.js:62-76`). OffscreenCanvas only to read the
  hand-drawn input sheets (`:237-274`). Falls back to the main thread
  (`generator.js:472`).
- Still on the main thread: hand-drawn sheets decoded
  (`spritecache.js:709-735`), composing each picture from parts
  (`cachedsprite.js:160`, `:678`, `:876`), the picking mask and
  `texSubImage3D` within 4 ms or 25% of a frame (`canvascache.js:147-297`),
  all WebGL. Audio has its own worker (`audio/maker.js:36`); no simulation
  worker.
- A car: GameObject + Transform + `VehicleRenderer` + `CarScript` ticker
  (`carman.js:1804-1820`) + a `Driver` of ~35 fields with arrays and a `Set`
  (`traffic.js:917-983`). `CarScript.tick` (`carman.js:1566`) → `findWay`,
  smoke, blink, `driver.update`, `place()` → `setPosition` → stale
  (`:1465-1497`). `Traffic.frame` rebuilds a tile→driver `Map` every frame
  (`traffic.js:2738-2781`). Per-frame allocations: blinker and brake arrays
  (`lighting.js:1031`, `:1086`), `keepTop` per tall sprite (`:520`), a key
  string per text draw (`glcanvas.js:588`), small arrays in `sun()` and
  `weatherSky()`.
- A building is a parent with a child per picture piece (`buildingview.js:151`,
  `:851`); each tree a game object (~1,320 in the measured city); each smoke
  puff a pooled ticking game object (`components/smokesource.js:4-21`).

## Still and idle

No "needs redraw" anywhere. Every frame at `Game.fps` runs every ticker, the
full cull, the full re-upload, the G-buffer, the stamp and the lit pass. Things
that do change on their own: the sea (`animatedsprite.js:31`), weather,
beacons, blinkers. Already skipping work: the stale-slot list, the grid
geometry, the border outline, a black light texture with no lamps
(`glview.js:1712`), the preloader's survey on change, the canvas cache's
give-up flag.

## Measuring that exists

- `Stats` feeds city-sim's debug panel (`?debug=on`): sections, counters, GPU
  ms per phase.
- `isometrica/tools/world/` (`npm run world:*`): Playwright, headless Chromium
  with SwiftShader (`page.mjs:46-54`), 1280×800, seeded `Math.random`, against
  a served build. `fingerprint`/`compare` (every ground quad, a pick every 8th
  pixel, the grid, three sides and above), `bench` (heap, objects, a still
  frame's sections, slot pass, pick, ground loop, pan, allocations over turns,
  a quarter turn), `streams`, `chunks`. No fps, GPU time or draw calls;
  SwiftShader GPU numbers are not representative (`docs/performance.md:91-97`).
- `isometrica/lab/bench/stage.js`, `world.js` set up stages to watch; they
  measure nothing.

## The engine API the games use

Files importing `"engine"`: isometrica 38, city-sim 3, food-rider 2.

| symbol            | isometrica | city-sim | food-rider |
| ----------------- | ---------- | -------- | ---------- |
| GameObject        | 48         | 1        | 4          |
| Component         | 35         | -        | 2          |
| SpriteRenderer    | 28         | -        | -          |
| Stats             | 24         | 5        | -          |
| Config            | 18         | 1        | -          |
| Renderer          | 9          | -        | 3          |
| TextRenderer      | 6          | -        | -          |
| Camera            | 3          | -        | -          |
| Canvas2dRenderer  | 1 (`under`)| -        | -          |

- `Config` fields set: `gl` 9, `cullMargin` 3, `litLayersMask` 2,
  `layerNames` 2, and once each `layersCount`, `flatLayersMask`,
  `noLayerDepthSortingMask`, `noLayerClearMask`.
- Patterns: subclassing by `GameObject.init`/`call` and
  `Object.create(X.prototype)`; `Renderer` with custom `render` and
  `cullingTest`; static hooks `SpriteRenderer.collect` / `picture`.
- Through `vkaria.game`: `logic.world.addGameObject` 30, `scene.addGameObject`
  8, `scene.removeGameObject` 3, `graphics.createViewport` 2, `fps`, `time`,
  `uncapped`, `pause`, `resume`.

## Top ten in the real path

| # | cost | grows with visible | grows zoomed out |
| - | ---- | ------------------ | ---------------- |
| 1 | `LIT_FS` full-screen: 32-step march, lamp mip blur, weather (GPU) | no | ×4 pixels at 0.5 (`engine/engine/viewport.js:381`) |
| 2 | G-buffer fill: 3 targets, `gl_FragDepth`, `discard`, overdraw, stamp and shine passes (GPU) | sprite area × overdraw | ∝ pixels |
| 3 | cull over every loaded object, slot refresh of movers (CPU) | loaded, not visible | more chunks |
| 4 | per visible sprite `collect` → `add` → `glQuad` (CPU) | linear | quadratic |
| 5 | every ticker every frame: cars, puffs, chimneys, the traffic Map (CPU) | loaded cars, puffs | more chunks |
| 6 | overlay: grid and borders tessellated in script, a draw and texture per label | edges, labels | quadratic |
| 7 | main-thread composing and `texSubImage3D` (≤4 ms or 25%) | new pictures | spikes on pan, turn, zoom-out |
| 8 | lamps: every street light and car each frame, `generateMipmap` | visible lamps | quadratic at night |
| 9 | 4-5 screen-sized clears a frame, rAF at display rate, no idle skip | no | ∝ pixels |
| 10 | chunk streaming in the pointer handler, turn rebuilds (16 chunks 59 ms; a quarter turn 57 ms) | linear | more chunks a move |

## Parallel work: the world branch (unmerged, read 2026-12-01)

`claude/lucid-noether-3mfucw-2`, 22 commits ahead of main at `1a72999`,
builds `engine/docs/world.md`. Read from its commit messages and diffstat,
not its code - _field-reported_ by its own measurements. What it changes in
the items above:

- Libraries in `shared/`: `typed` (Store, RadixSort, ...), `spatial` (Grid,
  Morton quadtree, GridIndex, a packed R-tree), `schedule` (Clock, Scheduler
  by tier and budget), `interest` (rings), `draw` (Pictures, DrawList,
  Visible: cull by matrix, sort by layer and depth), `integral`, `replica`,
  `records`, `shares` (`82507ee`, `2e2b5bb`).
- Ground: a chunk's tiles are a DrawList culled by `Visible` (`a9c0fb1`).
- Chunks: rings from `shared/interest` replace tilesman's square (`e608413`).
- Traffic: drivers are records stepped by region, full near / coarse / asleep;
  a car's game object only in view (`f8cdb0b`) - "every ticker every frame"
  no longer holds for cars.
- Smoke: no game objects or tickers; puffs as rows of one draw list, worked
  out from source, seed and wind (`2f12e3f`) - 250 tickers fewer over a town.
- Simulation: `core/server` steps the world in 50 ms steps; `client/host`
  runs it in the page or on a worker (`?worker=on`) (`20bb160`); shares on
  servers (`b0730d2`). "No simulation worker" no longer holds there.
- Touches `glview.js` (+83/-), `lighting.js`, `renderlayer.js`, `vkaria.js`,
  `engine/namespace/main.js` (`window` → `globalThis`, the same change step
  01 makes), and adds `pretest:core`/`pretest:shares` running the r.js build
  that step 01 removes - merge note for whichever lands second.
