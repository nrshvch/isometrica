# Audit: the engine's per-frame path

<!-- as-of: 9b87a55 | covers: engine/engine engine/events engine/namespace -->

As of `d0df700` (2026-12-01; caught up from `e47e0d1` - the move from AMD to
plain ES modules, `95a1b7e`, changed no behaviour but the rAF shim's place).
Read from the code, nothing timed - every item is _measured_ only in the
sense of read; costs are _inferred_. Paths are under `engine/engine/` unless
given in full. Re-check a ref before acting on it.

## Loading

- Plain ES modules from source, nothing built (`package.json` `main` is
  `main.js`). `main.js:3-20` imports every part for its side effect and
  exports `namespace("Isometrica.Engine")`.
- `namespace()` hangs `Isometrica` on `globalThis`, not `window`
  (`engine/namespace/main.js:20-28`); every module registers itself there on
  import (e.g. `components/transformcomponent.js:8`). Nothing touches
  `window`/`document` on import - importable in Node; `spritemanager.js` makes
  its blank `Image` only where there is one.
- The engine imports `events` by path (`../events/main.js`, e.g.
  `world.js:6`) - Node owns the bare name. It imports nothing from `shared/`.

## The loop

- rAF through a shim put on `window` once, when the first `Game` is made
  (`game.js:17-35`, called `:41`; the `setTimeout` fallback still commented
  out). `tick` asks for the next rAF first (`game.js:62`, the global
  `requestAnimFrame`), then returns early unless `1000/fps - SLACK` has passed
  by `performance.now()` (`game.js:67-70`; `SLACK` 4 ms at `:87`, `fps` 30 at
  `:130`). So the main thread wakes at the display rate (60-144 Hz) to draw at
  most 30.
- `pause` breaks the rAF chain at the next turn (`game.js:57-60`,
  `:143-154`). isometrica pauses on a hidden page
  (`isometrica/src/client/vkaria.js:291-302`); city-sim lowers `fps` to 20
  (idle, battery) or 10 (covered) (`city-sim/src/client/pace.js:9-14`,
  `:145-154`); food-rider stays at 30.
- Time: `Date.now()` (1 ms), dt capped at 200 ms (`time.js:39-49`); the rAF
  timestamp is ignored, and the cap's own `performance.now()` is not reused.
  Variable step, one update per drawn frame.
- No idle skip: every frame that passes the cap runs `time.tick` →
  `scene.tick` → `graphics.render` (`game.js:73-82`), each wrapped in
  `Stats.begin/end` (a call and an `on` check when Stats is off).
- `game.uncapped` turns the cap off (`game.js:137`, read `:69`).
- `coroutine.js` runs on `setTimeout`, uses `arguments` and `delete`
  (`:22-38`); nothing uses it.

## The scene

- `World` keeps one flat `gameObjects` array (`world.js:17`) with `null` holes
  closed by `compact` (`world.js:197-224`), which runs in full - O(N) - on any
  frame after a removal (early out only at `_holes === 0`, `:203`). A
  parallel `Float64Array`, 8 numbers per object, holds culling data (`:19`,
  `:27`, `:230-239`). `tickers` is dense with swap-remove (`:330-377`); a
  `stale` list feeds slot refreshes (`:250-286`).
- Every ticker ticks every frame (`world.js:379-397`; with Stats ticker timing
  on, `tickTimed` adds two `performance.now()` and a `Map.get` per ticker,
  `:404-418`, `stats.js:148-156`); each `GameObject.tick` loops its components
  (`gameobject.js:215-220`). No rates, no tiers, nothing skipped off screen.
- Transforms: three `Float32Array(16)` each
  (`components/transformcomponent.js:26-30`), lazy `dirtyL`/`dirtyW`
  (`:64-75`, `:224-244`). A setter writes, flags, calls `moved()` →
  `world.invalidate`, then `dispatchEvent(update)` (`:192-196`, `:217-221`,
  `:295-299`, `:308-312`) - three calls and an `_events` check even with no
  listener (`engine/events/main.js:31-33`, `engine/events/events.js:71-91`).
  `setPosition` under a parent may invert the parent's matrix (`:287-288`).
- **Bug** (still): a child's `onParentUpdate` sets its flags and invalidates
  but fires no event of its own (`components/transformcomponent.js:44-48`),
  so grandchildren are never marked dirty nor invalidated - propagation is
  one level deep.
- `AnimatedSpriteRenderer.tick` calls `setSprite` (and so invalidates) every
  tick, loops all frames calling `keep()`, steps one frame per tick and
  ignores `dt` and its own `speed` (`components/animatedspriterenderer.js:18`,
  `:29-45`).
- Shapes change after construction: `_worldIndex` (`world.js:133`, not on the
  prototype), `renderer`/`spriteRenderer`/`textRenderer`/`camera` set by
  components, `_tickerIndex` toggling `undefined`/number (`world.js:334`,
  `:376`), lazy `_events`; consumers subclass GameObject. The cull's property
  loads are polymorphic. About 9 heap objects per sprite object (a Sprite's
  `events`, a `Float32Array(3)` - `components/spriterenderer.js:13-17` - a
  Transform's closure, three matrices, `children`, `components`,
  `removeQueue` - `gameobject.js:6-11`).

## Rendering

- `graphics.render` walks the viewports (`graphics.js:56-66`);
  `Canvas2dRenderer.render` (`canvas2drenderer.js:422-489`) is the scene
  walker for both paths: `retrieve`/`compact`, M/V/D with a `mat4.mul` a frame
  (`:432-434`, `components/cameracomponent.js:154-156`), `reserve`,
  `refreshSlots`, `cull`, `groupLayers`, then `renderGL` when `Config.gl` is
  set (`:453-456`, `:594-652`) - always, in the games.
- Cull: a linear pass over every slot (`:250-326`) - sprite screen rect plus
  `cullMargin` (`:265-270`), point renderers in NDC (`:281-285`), loading
  sprites re-checked each frame and without the margin (`:293-311`), custom
  `cullingTest` (`:312-319`). No spatial index (the old octree was removed,
  `engine/docs/world.md:77-83`; `shared/spatial` exists now but the engine
  does not use it). Picking (`under`, `:511-580`) scans all N the same way.
- Depth order - painter's, on the CPU; no depth buffer:
  - Key: `d0·x + d1·y + d2·z` (`:324`), x/y/z the slot's world position, the
    localToWorld translation (`refreshSlot`, `:169-176`) - one point per
    object; pivot and picture size play no part. `D` is
    `camera.depthAxes` (`:434`), default `[1, -1, 1]`
    (`components/cameracomponent.js:98`); isometrica swaps it as it turns
    (`[away0, -1, away1]`) or goes top-down (`[0, -1, 0]`)
    (`isometrica/src/client/components/camerascript.js:363`, `:547`). Worked
    out for every visible entry, sorted layer or not.
  - Layers: `renderer.layer` into a `Uint8Array` (`:323`), grouped by a
    stable counting sort in world order (`groupLayers`, `:336-354`).
  - Sorted: a layer with more than one entry whose bit is clear in
    `noLayerDepthSortingMask` (`:470`, `:615`). `depthSort` (`:362-420`)
    quantizes the keys to 16 bits over that layer's own min..max, then a
    stable two-pass radix-256 sort, every frame.
  - Drawn from the end of each range back to the start (`:474`, `:624`):
    highest key first; ties and unsorted layers in reverse world order.
  - isometrica: 11 layers (`isometrica/src/data/renderlayer.js:5-24`),
    `noLayerDepthSortingMask = 3` - ground and groundDraw unsorted, roads up
    to tags (2-10) sorted (`isometrica/src/client/vkaria.js:95-101`).
  - Config (`config.js:5-24`): `layersCount`, `layerNames`,
    `noLayerDepthSortingMask`, `noLayerClearMask` (canvas path only, `:463`),
    `litLayersMask`, `flatLayersMask` (GL only, `:596-597`, `:621`),
    `cullMargin`, `gl`. Masks are 32-bit: layers past 31 would misread. The
    `config.depthSortingMask` at `:682` is in a commented-out old `render`.
- The `Config.gl` contract (`config.js:11-17`), as `renderGL` calls it:
  - `canvas` - read once, in `new Viewport` (`viewport.js:16-27`): it
    replaces the given canvas, the viewport gets no 2D context and no layer
    canvases (`:41`); `setSize` sizes it (`:387-388`).
  - `begin(viewport, M)` - once a frame per viewport, M world→screen
    (`canvas2drenderer.js:606`); then `SpriteRenderer.collect = gl` (`:607`).
  - per layer, every layer even when empty: `context` read (`:613`) and
    handed as the 2D context to every non-sprite renderer's `render`;
    `layer(lit, flat)` (`:621`); the entries; `flush()` (`:638`);
    `light()` once after the last lit layer (`:641-645`), never if no layer
    is lit.
  - `collect(renderer, sprite, x0, y0, height)` - once per visible sprite
    picture, from `SpriteRenderer.picture` while `collect` is set
    (`components/spriterenderer.js:173-179`); `height` undefined from plain
    `draw`.
  - `end(viewport.context, viewport)` - once (`:650`); `viewport.context` is
    `null` in GL mode. `collect` reset to `null` first (`:648`).
  - isometrica's `Lighting` is it (`isometrica/src/client/lighting.js:211-226`
    installs it; `begin :296`, `layer :329`, `collect :431`, `flush :508`,
    `light :628`, `end :652`).
- No WebGL in the engine: no `getContext("webgl")`, no GL calls - only
  comments naming it. The WebGL renderer and lighting are isometrica's
  (`client/glview.js`, `client/lighting.js`).
- GL path cost: every visible sprite is handed over again every frame, one
  `collect` call each - O(V), static or not.
- Canvas path (unused by the games): a full-size canvas cleared and
  composited per layer (`:458-487`), one `drawImage` per sprite,
  `save`/`globalAlpha`/`restore` when opacity ≠ 1
  (`components/spriterenderer.js:190-196`), text state set per draw
  (`components/textrenderer.js:46-58`). No dirty rects (TODO at `:1`).
- `viewport.js:373-388`: the backing store is the CSS size ÷ zoom - zoomed out
  to 0.5 it has 4× the pixels, at 0.25 16× - stretched by the page; no dpr.

## Allocation and JIT

- Clean: the loop, `World.tick`, cull, sort and draw allocate nothing; buffers
  are reserved typed arrays (`canvas2drenderer.js:94-164`); no comparators,
  no `forEach`, no string building (Stats' per-layer section names are made
  once, `:39-47`).
- Left: `getPosition()` without `out` allocates
  (`components/transformcomponent.js:77-80`, `:246-248`; 14 consumer calls
  with no argument), `getVisibleGameObjects` allocates and scans
  (`components/cameracomponent.js:166-187`; unused), growth in `reserve`
  rebuilds with `push` (`canvas2drenderer.js:146-148`).

## Stats, assets, API, tests

- `stats.js`: off by default; `performance.now()` sections into typed arrays,
  a 60-frame ring (`:22-61`, `:110-122`, `:163-208`); counters gameObjects,
  tickers, drawn; heap via `performance.memory`. CPU only - GPU timing is
  glview's. `snapshot()` allocates (`:286`).
- Asset manager: XHR blob thrown away, then `new Image()` fetches again
  (`lib/assetmanager/resource.js:21-35`, `:114-127`); no `ImageBitmap`. No
  consumer uses it or `SpriteManager` - isometrica has its own sprite cache.
- API on `Isometrica.Engine` (on `globalThis`, and `main.js`'s default
  export): Config, Stats, Game, GameObject (+`init`), Component, Camera,
  CameraComponent, TransformComponent, SpriteRenderer
  (+`picture`/`draw`/`collect`), AnimatedSpriteRenderer, TextRenderer,
  Renderer, AssetManager, SpriteManager, Coroutine, Canvas2dRenderer
  (+`under`). World, Viewport, Graphics and Time are reached through
  `game.scene`, `game.graphics.createViewport`, `game.time`.
- Consumer call sites (`isometrica/src`, `city-sim/src`, `food-rider/src`):
  `addComponent` 52, `getPosition` 44, `addGameObject` 39, `setPosition` 27,
  `rotate` 27, `setSprite` 26, `removeGameObject` 20, `destroy` 18,
  `addChild` 12, `setPivot` 8, `setLocalPosition` 8.
- No WebGL, no workers, no unit tests in the engine. Since step 02:
  `counters.js` (increments at the cull, sort, collect, compact, ticks,
  invalidate, transform update events, animated `setSprite`) and
  `flags.js`; the bench in `engine/perf/bench/` (`npm run perf`, its
  baseline `engine/perf/baseline.json`). Vitest lives only in `shared/`;
  CI runs lint, format, `npm test`, `npm run bench`
  (`.github/workflows/checks.yml`); `npm run perf:check`
  (`engine/perf/check.mjs`) runs those, the builds, the bench's counts and
  hashes, and the world's fingerprint.
- `engine/docs/world.md` designs regions, typed records and views, typed draw
  lists, tiers, a scheduler and a simulation worker. In `shared/`: `typed`,
  `spatial`, `schedule`, `interest`, `draw`, `integral`, `replica` built
  (`:305-307`); in the engine only the slots array, typed per-frame buffers,
  the radix sort and Stats (`:405-414`) - none of the libraries wired in.

## Top ten (N loaded, V visible, T tickers, M moved, A animated)

1. No idle skip: full CPU and GPU frame at the cap, always - O(N + V).
   (Flags off only since step 04: `idleSkip`, `wakeDue`, `animFrames`, R4.)
2. Linear cull of every loaded object, per viewport, per frame - O(N).
3. Every visible sprite re-handed to GL each frame - O(V), static or not.
4. Every sorted layer re-sorted each frame - O(V + 512·layers).
5. rAF wakes at the display rate to draw at 30 - 2-5× the wakeups.
6. Full `compact` after any removal - O(N) under churn.
7. Every ticker every frame, on screen or not - O(T × components).
8. A move costs setter, invalidate, 3-call dispatch, a 4×4 copy or multiply,
   maybe an inverse - O(M).
9. Animated sprites invalidate every tick and loop all frames - O(A × F).
10. Heavy, polymorphic objects - O(N) memory and GC, O(V) inline-cache
    misses.
