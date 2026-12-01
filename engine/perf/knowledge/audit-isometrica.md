# Audit: the real GPU path (isometrica) and what the games use

<!-- as-of: d0df700 | covers: isometrica/src/client/glview.js isometrica/src/client/lighting.js isometrica/src/client/glcanvas.js isometrica/src/client/groundchunk.js isometrica/src/client/tilesman.js isometrica/src/client/renderlayer.js isometrica/src/client/vkaria.js isometrica/src/client/generator.js isometrica/src/client/carman.js isometrica/src/client/traffic.js isometrica/src/client/smoke.js isometrica/src/client/host.js isometrica/src/core/mirror.js shared/draw isometrica/tools/world -->

As of `d0df700` (2026-12-01; first written at `e47e0d1`, caught up after
the world branch merged: ground from a draw list, rings, traffic as
records, smoke as particles, the world as a local server). Read from the
code, nothing timed - costs are _inferred_; numbers quoted from
`isometrica/docs/world.md` are _field-reported_ (SwiftShader). Paths under
`isometrica/src/client/` unless given in full. This is not engine code; it
is here because the engine's frame ends in it and the owner decided the
engine may take over its generic parts (STATE.md). How each part works is
in isometrica's skills (`rendering`, `traffic`, `buildings`); this note is
only what a frame costs.

## The frame

- Engine loop (≤30 fps, `engine/engine/game.js`) → `Canvas2dRenderer.render`
  → `renderGL` (`engine/engine/canvas2drenderer.js:594`; `Config.gl` is
  `Lighting`, `lighting.js:211-226`; 11 layers, `src/data/renderlayer.js`;
  0-4 lit, 0-2 flat, layers 0-1 not depth-sorted, `vkaria.js:95-101`;
  `cullMargin` 64). Layer 3 (vehicles) is empty: cars draw on the
  buildings layer (`carman.js:1883`).
- Per frame: `Lighting.begin` (`lighting.js:296`) → `GLView.begin`
  (`glview.js:1383`) clears the ground map, the G-buffer (+depth), the
  shine target and the back buffer. Per layer: radix sort, each renderer's
  `render` → `picture` → `Lighting.collect` (`lighting.js:431`) →
  `GLView.add` (24 floats, `glview.js:1528`) and `CachedSprite.glQuad`
  (`cachedsprite.js:492`); lines, shapes and text to `GLCanvas`
  (`lighting.js:164`); `Lighting.flush` (`lighting.js:508` →
  `glview.js:1576`) - on the buildings layer it first runs `Smoke.draw`
  (`smoke.js:669`, hooked at `vkaria.js:120`); after layer 4, `light`
  (`lighting.js:628` → `glview.js:1775`); `Lighting.end` (`:652-668`, the
  preloader's step).
- Ground: one game object per chunk of 24×24 tiles (12×12 on screens
  ≤800 px; `groundchunk.js`, `config.js:18`), culled whole by its
  `cullingTest` (`groundchunk.js:356`, `:471`), then its tiles - a
  `shared/draw` `DrawList` + `Pictures` (`:70-71`) - culled by `Visible`
  (`:375-397`, one shared `Visible(1024)`, `:40`). The draw list is only
  the cull: each tile on screen still goes `picture` → `collect` → `add` →
  `glQuad`, last first. `world:compare` IDENTICAL, loop 0.0404 → 0.0394 ms
  (_field-reported_).
- Smoke: no game objects, no tickers (`components/smokesource.js` is gone).
  Each frame `Smoke.draw` works out every puff alive from the chimneys in
  reach (`GridIndex` by chunk, `smoke.js:289`, query `:534`; per chimney a
  loop over its last ttl/800 ms turns with hashes, `:554-578`) and the
  one-off puffs (`:584-606`) into one `DrawList(512)` (`:486`), gets each
  picture's floats once (`prepare`, `:618-660`), culls with `Visible`, and
  hands each puff to `Lighting.particle` (`lighting.js:403`: 24 floats, 16
  copied). Was 250 game objects and 254 tickers over a town; now 0.27 ms a
  frame for all of it (_field-reported_).
- Nothing in the world is drawn with canvas2d; `GLCanvas` makes a 2D canvas
  and a texture per new text string, kept 120 frames (`glcanvas.js:27`,
  `:650-690`, `:1034`). The turn uses a second WebGL2 canvas (`turner.js:373`)
  and reads heights back with `readPixels` (`glview.js:1438`).

## WebGL

- WebGL2 required (`glview.js:959-971`): no antialias, no default depth,
  stencil on.
- One `drawArraysInstanced(TRIANGLES, 0, 6, n)` per batch (`:1759`);
  per-instance `rect`, `misc`, `src0..2` (`:1116-1140`). The instance array
  is rebuilt on the CPU every frame and re-specified whole per layer with
  `bufferData(..., STREAM_DRAW, 0, n*24)` (`:1587`); the buildings layer's
  particles a second `bufferData` of their range (`:1701-1707`) into the
  same buffer. Lamps the same (16 floats, `uploadLamps` `:1965`); the
  overlay one buffer per layer (`glcanvas.js:912`).
- Draw calls by day: ≤4 G-buffer batches in practice (layers 0, 1, 2, 4;
  `:1590`), plus one particle batch when puffs are on screen (`:1711`,
  `drawParticles` `:1696`), a stamp pass after each non-flat lit batch while
  shadows are on - buildings and particles, so 2 (`:1604`, `:1718`, stamp
  `:1661`), xray when something is kept in sight (`:1610`, `:1625`), lamps
  when there are any (`:1802`), one full-screen lit pass (`:1837`), one
  plain batch per non-empty upper layer (`:1601`), one per overlay op (each
  text string its own op and texture). At night a shine batch per lit batch,
  particles included (`:1592`, `:1713`). Roughly 8-16 plus the overlay.
- 6 programs in GLView (`:1066-1071`), 4 in GLCanvas; every batch rebinds
  framebuffer, draw buffers, program, uniforms (looked up by name each
  time, `uniform` `:142`), texture (`batch` `:1724-1760`).
- Textures: one `TEXTURE_2D_ARRAY` of RGBA8 1024² pages, 4 doubling to 32
  (128 MB) (`grow` `:1272-1343`, `vkaria.js:113`); lit pictures stored 3
  wide (albedo, normal, height), night 7 wide (`generatorcore.js:88`); each
  new slot uploaded with `texSubImage3D` (`glview.js:1357`). Screen-sized:
  4 RGBA8 G-buffer targets, a light texture with mipmaps, a ground map
  (w+128)×(h+128), DEPTH24_STENCIL8 - now attached to the shine target too,
  for the particles (`resize` `:1446-1510`).
- Depth: `depthFunc ALWAYS` with `gl_FragDepth` written (`:300-315`,
  `:1752-1756`); painter's order decides; depth only hides overlays, lamps,
  xray and now particles (`LEQUAL`, `depthMask` on the G-buffer only,
  `:1745-1750`; billboard depth `:302`) behind things. `gl_FragDepth` plus
  `discard` (`:300`) → no early-Z; overdraw paid in full.
- Blending: normal alpha (`:1410`), MAX for the stamp (`:1675`), additive
  lamps (`:1800`).
- Lighting deferred: G-buffer (+shine at night) → lamps additive into the
  light texture, `generateMipmap` each frame with lamps (`:1811`) → one
  full-screen `LIT_FS` (`:548`) marching 32 steps per sunlit pixel through
  the ground heightfield stamped this frame (`:646-680`), lamp light,
  weather. No shadow maps. GPU timing by `EXT_disjoint_timer_query_webgl2`
  (`:992`, `gpuResults` `:1035`).

## Culling, rings, simulation, workers

- Chunks: `tilesman.js` keeps a `shared/spatial` Quadtree, leaves a chunk,
  and a `shared/interest` `Interest` with the camera's box as observer
  (`:45-76`). A ticker once a frame (`:180`, `update` `:224-247`) looks
  again only if the camera moved, then `interest.update`: a chunk is made
  as the box touches it (VIEW) and let go of only below NEAR (two chunks
  beyond), after `HOLD` 2 s a level (`:23`) - so loaded = view + near ring,
  for 4 s at least. Turns and the view from above make none; first time
  over an edge, 3 chunks (was 13 on a turn) (_field-reported_). A coarse
  ring (3-4 chunks out) draws nothing; it is the traffic's.
- Culling: the engine's linear cull over every game object in the world
  (`canvas2drenderer.js:230`) - chunks, building pieces, trees, car views,
  overlay renderers; ground in two levels; smoke culled by `Visible` from
  its own list; the grid rebuilt only when the camera moves past its
  margin (`components/terraingridrenderer.js:26`, `:142-158`). No occlusion
  culling, no depth pre-pass. The culling commits of PR #38 stand.
- Still game objects: a building is a parent with a child per picture
  piece (`buildingview.js:152`, `:866`); each tree and stone a pooled game
  object (`envman.js:128-136`, ~1,320 trees in the measured city); a car's
  view (`Car`, `carman.js:1874`: GameObject + `VehicleRenderer`, no ticker),
  made only while its region is in view (`show`/`hide` `:2112-2130`).
- Traffic is one system, `CarManScript.tick` (`carman.js:2207-2245`):
  `Traffic.frame` rebuilds the tile→driver index over every awake driver -
  full and coarse rings, not asleep (`traffic.js:2757-2800`); the scheduler
  (`shared/schedule`, `:2278`) steps FULL regions (view, near) every frame
  and COARSE ones every 250 ms within 1 ms a frame (`:183-185`), each car
  via `stepRegion` (`:2014`) → `CarAgent.step` → `Driver.update`, smoke
  (`:1445`, `Smoke.puff`), then `track` (index, sleep, view); then every
  view `place()`d (`:1508`). DORMANT regions: not stepped, drivers out of
  `traffic.drivers` (`traffic.js:2695-2705`). A `Driver` is still ~35
  fields with arrays and a `Set` (`traffic.js:917-983`). Saves every 5 s on
  `requestIdleCallback`, only regions that drove.
- The world as a local server (`host.js`): `CoreClock` (a ticker,
  `vkaria.js:260-276`) hands the host real ms each frame. `InThread`
  (default): `server.run(ms)` steps `Logic#advance` in 50 ms steps and
  writes a replica frame, `mirror.apply` takes only versions (`host.js:67-75`).
  `OnWorker` (`?worker=on`, city-sim only): the worker steps the world on
  its own timer and posts frames; the page's world is a copy that **replays
  the same steps** (`core/mirror.js:68-69`: `world.advance` per step) and
  checks a digest after each tick - the simulation is not taken off the
  main thread, only its saves are (written back in the page). `OnServer`
  the same over a socket, a share's frames played 100 ms behind. 1.1 KB a
  second of frames (_field-reported_). Traffic, smoke, the works' views,
  rendering: always the main thread.
- Painting worker (`generator.js`, unchanged): min(4, cores−1) module
  workers (`:80-85`, `:416`), 2 jobs each, most recent first (`:281`),
  unwanted after 30 frames dropped; 16 MB LRU (`:37`, `:241`); pixels
  transferred back after an extra copy (`generatorcore.js:62-76`).
  OffscreenCanvas only to read the hand-drawn input sheets. Falls back to
  the main thread (`generator.js:472`).
- Still on the main thread: hand-drawn sheets decoded
  (`spritecache.js:709-735`), composing each picture from parts
  (`cachedsprite.js:160`, `:678`, `:876`), the picking mask and
  `texSubImage3D` within 4 ms or 25% of a frame (`canvascache.js:147-297`),
  all WebGL, all of the above. Audio has its own worker
  (`audio/maker.js:36`).
- Per-frame allocations: blinker and brake arrays per car view
  (`lighting.js:1074`, `:1129`), a `high` array per tall sprite in
  `keepTop` (`:563`), a key string per text draw (`glcanvas.js:588`), small
  arrays in `sun()` (`:1286`) and `weatherSky()` (`:1358`). Smoke and the
  ground's cull allocate nothing (typed arrays, grown by doubling).

## Still and idle

No "needs redraw" anywhere. Every frame (≤30 a second, rAF at display
rate) runs every ticker, the full cull, the smoke worked out, the full
re-upload, the G-buffer, the stamp and the lit pass. A hidden page pauses
the game and the host (`vkaria.js:288-300`). Things that do change on their
own: the sea (`animatedsprite.js:31`), weather, beacons, blinkers, smoke,
cars. Already skipping work: the stale-slot list, the grid geometry, the
border outline, a black light texture with no lamps (`glview.js:1787`), the
rings' look only when the camera moved (`tilesman.js:229`), the preloader's
survey on change, the canvas cache's give-up flag.

## Measuring that exists

- `Stats` feeds city-sim's debug panel (`?debug=on`): sections, counters, GPU
  ms per phase. New since the world branch: `world` (main-thread ms on the
  world, `host.js:24`), `tilesman`, `traffic: full/coarse/views`,
  `traffic save`; counters `cars`, `cars awake`, `cars stepped (coarse)`,
  `car views` (`carman.js:2169-2177`), `smoke`; `smoke sources`, `puffs`,
  `puffs on screen`, `puffs drawn` (`smoke.js:21-25`).
- `isometrica/tools/world/` (`npm run world:*`): Playwright, headless
  Chromium with SwiftShader (`page.mjs:45-54`), 1280×800, seeded
  `Math.random`, against a served build. `fingerprint`/`compare` (every
  ground quad, a pick every 8th pixel, the grid, three sides and above),
  `bench` (heap, objects, a still frame's sections, slot pass, pick, ground
  loop, pan, allocations over turns, a quarter turn), `streams`, `chunks`,
  and new: `traffic` (cars found again after a far pan), `smoke` (objects,
  tickers, section ms, chimneys in reach, the same puffs twice), `works`,
  `worker` (main-thread ms and bytes, page vs worker), `saves`. No fps, GPU
  time or draw calls; SwiftShader GPU numbers are not representative
  (`isometrica/docs/performance.md:70`).
- `isometrica/lab/bench/stage.js`, `world.js` set up stages to watch; they
  measure nothing.

## The engine API the games use

Files importing `"engine"`: isometrica 39, city-sim 3, food-rider 2. No new
engine symbol since `e47e0d1`. Occurrences of `engine.X` (isometrica:
`src/` only):

| symbol           | isometrica  | city-sim | food-rider |
| ---------------- | ----------- | -------- | ---------- |
| GameObject       | 54          | 1        | 4          |
| Stats            | 43          | 5        | -          |
| Component        | 31          | -        | 2          |
| SpriteRenderer   | 26          | -        | -          |
| Config           | 19          | 1        | -          |
| TextRenderer     | 6           | -        | -          |
| Renderer         | 5           | -        | 3          |
| Camera           | 1           | -        | -          |
| Canvas2dRenderer | 1 (`under`) | -        | -          |

- `Config` fields set: `gl`, `cullMargin`, `litLayersMask`,
  `flatLayersMask` (`lighting.js:211-226`), `layersCount`, `layerNames`,
  `noLayerDepthSortingMask`, `noLayerClearMask` (`vkaria.js:95-101`), and
  the lab benches' own.
- Patterns: subclassing by `GameObject.init`/`call` and
  `Object.create(X.prototype)`; `Renderer` with custom `render` and
  `cullingTest` (the ground chunk); static hooks `SpriteRenderer.collect` /
  `picture`; draw lists (`shared/draw`) beside the engine, handed to it
  through `picture` (ground) or straight to `Lighting.particle` (smoke).
- Through `vkaria.game`: `logic.world.addGameObject`, `scene.addGameObject`,
  `scene.removeGameObject`, `graphics.createViewport`, `fps`, `time`,
  `uncapped`, `pause`, `resume`.

## Top ten in the real path

| #   | cost                                                                                                                             | grows with visible                  | grows zoomed out                                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| 1   | `LIT_FS` full-screen: 32-step march, lamp mip blur, weather (GPU)                                                                | no                                  | ×4 pixels at 0.5 (`engine/engine/viewport.js:378-381`)               |
| 2   | G-buffer fill: 3 targets, `gl_FragDepth`, `discard`, overdraw, stamp and shine passes, now a particle batch and its stamp (GPU)   | sprite and puff area × overdraw     | ∝ pixels                                                             |
| 3   | engine cull over every loaded object (chunks, building pieces, trees, car views), slot refresh of movers (CPU)                   | loaded (view + near ring, held 4 s) | more chunks                                                          |
| 4   | per visible sprite and ground tile `collect` → `add` → `glQuad`, re-specified whole with `bufferData` per layer (CPU)             | linear                              | quadratic                                                            |
| 5   | the traffic system: index over awake drivers, FULL cars stepped, COARSE within 1 ms, views placed; other tickers (works) (CPU)   | cars in view + near (+ coarse ring) | more regions in each ring                                            |
| 6   | overlay: grid and borders tessellated in script, a draw and texture per label                                                    | edges, labels                       | quadratic                                                            |
| 7   | main-thread composing and `texSubImage3D` (≤4 ms or 25%)                                                                         | new pictures                        | spikes on pan, turn, zoom-out                                        |
| 8   | lamps: `for…in` over every street light ever drawn (never removed, `lighting.js:715`), car views', `generateMipmap`              | visible lamps; all lamps seen ever  | quadratic at night                                                   |
| 9   | 4-5 screen-sized clears a frame, ≤30 fps on rAF, no idle skip                                                                    | no                                  | ∝ pixels                                                             |
| 10  | smoke worked out every frame: chimneys in reach × turns of a puff's life, hashes, `Visible` cull (CPU; 0.27 ms _field-reported_) | chimneys within reach of the view   | more chimneys (reach grows the box)                                  |

Gone from the old ten: "chunk streaming in the pointer handler, turn
rebuilds" - chunks are made once a frame in a ticker, only as they come
into view, and a turn or the view from above makes none (a quarter turn's
re-picturing, 57 ms at `e47e0d1`, is not re-measured). "Every ticker every
frame: cars, puffs, chimneys" became #5 (one system by tier) and #10
(smoke, no objects). The world's own step (`host.frame`, the `world`
section) is small and stays on the main thread either way (a worker's
frames are replayed in the page).
