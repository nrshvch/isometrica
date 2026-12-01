# Audit: the engine's per-frame path

<!-- as-of: e47e0d1 | covers: engine/engine engine/events engine/namespace -->

As of `e47e0d1` (2026-11-30). Read from the code, nothing timed - every item
is _measured_ only in the sense of read; costs are _inferred_. Paths are under
`engine/engine/` unless given in full. Re-check a ref before acting on it.

## The loop

- rAF through a shim on `window` (`main.js:2-12`; the `setTimeout` fallback is
  commented out). `tick` asks for the next rAF first (`game.js:38`), then
  returns early unless `1000/fps - SLACK` has passed (`game.js:45-46`;
  `SLACK` 4 ms at `:63`, `fps` 30 at `:106`). So the main thread wakes at the
  display rate (60-144 Hz) to draw at most 30.
- `pause` breaks the rAF chain (`game.js:33-36`, `:119-130`). isometrica
  pauses on a hidden page (`isometrica/src/client/vkaria.js:230-233`);
  city-sim lowers `fps` to 20 or 10 (`city-sim/src/client/pace.js:9-14`);
  food-rider stays at 30.
- Time: `Date.now()` (1 ms), dt capped at 200 ms (`time.js:40-50`); the rAF
  timestamp is ignored. Variable step, one update per drawn frame.
- No idle skip: every frame that passes the cap runs `time.tick` →
  `scene.tick` → `graphics.render` (`game.js:49-58`).
- `game.uncapped` turns the cap off (`game.js:108-113`).
- `coroutine.js` runs on `setTimeout`, uses `arguments` and `delete`; nothing
  uses it.

## The scene

- `World` keeps one flat `gameObjects` array (`world.js:19`) with `null` holes
  closed by `compact` (`world.js:172-226`), which runs in full - O(N) - on any
  frame after a removal (`:199-226`). A parallel `Float64Array`, 8 numbers per
  object, holds culling data (`:21`, `:29`, `:232-241`). `tickers` is dense
  with swap-remove (`:332-379`); a `stale` list feeds slot refreshes
  (`:252-288`).
- Every ticker ticks every frame (`world.js:381-399`); each `GameObject.tick`
  loops its components (`gameobject.js:217-221`). No rates, no tiers, nothing
  skipped off screen.
- Transforms: three `Float32Array(16)` each (`components/transformcomponent.js:26-30`),
  lazy `dirtyL`/`dirtyW` (`:64-75`, `:226-246`). A setter writes, flags, calls
  `moved()` → `world.invalidate`, then `dispatchEvent(update)` (`:192-196`,
  `:297-301`, `:310-314`) - three calls and an `_events` check even with no
  listener (`engine/events/main.js:31-33`, `engine/events/events.js:73-93`).
  `setPosition` under a parent may invert the parent's matrix (`:289-290`).
- **Bug**: a child's `onParentUpdate` sets its flags but fires no event of its
  own (`components/transformcomponent.js:44-48`), so grandchildren are never marked
  dirty nor invalidated - propagation is one level deep.
- `AnimatedSpriteRenderer.tick` calls `setSprite` (and so invalidates) every
  tick, loops all frames calling `keep()`, steps one frame per tick and
  ignores `dt` and its own `speed` (`components/animatedspriterenderer.js:19`,
  `:30-45`).
- Shapes change after construction: `_worldIndex` (`world.js:135`),
  `renderer`/`spriteRenderer`/`textRenderer`/`camera` set by components,
  `_tickerIndex` toggling `undefined`/number (`world.js:336`, `:378`), lazy
  `_events`; consumers subclass GameObject. The cull's property loads are
  polymorphic. About 9 heap objects per sprite object (a Sprite's `events`, a
  `Float32Array(3)`, a Transform's closure, three matrices, `children`,
  `components`, `removeQueue`).

## Rendering

- `Canvas2dRenderer.render` (`canvas2drenderer.js:423-490`) is the scene
  walker for both paths: `retrieve`/`compact`, M/V/D with a `mat4.mul` a frame
  (`components/cameracomponent.js:156-158`), `reserve`, `refreshSlots`, `cull`,
  `groupLayers`, then `renderGL` when `Config.gl` is set (`:454-456`,
  `:595-653`) - always, in the games.
- Cull: a linear pass over every slot (`:251-327`) - sprite screen rect plus
  `cullMargin` (`:266-271`), point renderers in NDC (`:282-286`), loading
  sprites re-checked each frame (`:294-312`), custom `cullingTest` (`:313-319`).
  No spatial index (the old octree was removed, `engine/docs/world.md:76-82`).
  Picking (`under`, `:512-581`) scans all N the same way.
- Layers: counting sort by layer (`:337-355`), then per sorted layer a
  two-pass base-256 radix sort on 16-bit depth keys, every frame (`:363-421`).
- GL path: per layer `gl.layer`, one `Sprite.collect` call per visible sprite
  (`components/spriterenderer.js:176-179`), `gl.flush`; `gl.light` after the
  last lit layer; `gl.end`. Every visible sprite is handed over again every
  frame.
- Canvas path (unused by the games): a full-size canvas cleared and
  composited per layer (`:459-487`), one `drawImage` per sprite,
  `save`/`globalAlpha`/`restore` when opacity ≠ 1 (`components/spriterenderer.js:190-196`),
  text state set per draw (`components/textrenderer.js:46-58`). No dirty
  rects (TODO at `:1`).
- `viewport.js:374-386`: the backing store is the CSS size ÷ zoom - zoomed out
  to 0.5 it has 4× the pixels, at 0.25 16× - stretched by the page; no dpr.

## Allocation and JIT

- Clean: the loop, `World.tick`, cull, sort and draw allocate nothing; buffers
  are reserved typed arrays (`canvas2drenderer.js:95-165`); no comparators,
  no `forEach`, no string building.
- Left: `getPosition()` without `out` allocates (`components/transformcomponent.js:77-80`,
  `:248-250`; 11 consumer calls), `getVisibleGameObjects` allocates and scans
  (`components/cameracomponent.js:168-189`; unused), growth in `reserve` rebuilds with
  `push` (`:147-149`).

## Stats, assets, API, tests

- `stats.js`: off by default; `performance.now()` sections into typed arrays,
  a 60-frame ring (`:22-69`, `:111-123`, `:164-209`); counters gameObjects,
  tickers, drawn; heap via `performance.memory`. CPU only - GPU timing is
  glview's. `snapshot()` allocates.
- Asset manager: XHR blob thrown away, then `new Image()` fetches again
  (`lib/assetmanager/resource.js:28-35`, `:116-127`); no `ImageBitmap`. No
  consumer uses it or `SpriteManager` - isometrica has its own sprite cache.
- API on `Isometrica.Engine`: Config, Stats, Game, GameObject (+`init`),
  Component, Camera, CameraComponent, TransformComponent, SpriteRenderer
  (+`picture`/`draw`/`collect`), AnimatedSpriteRenderer, TextRenderer,
  Renderer, AssetManager, SpriteManager, Coroutine, Canvas2dRenderer
  (+`under`). World, Viewport, Graphics and Time are reached through
  `game.scene`, `game.graphics.createViewport`, `game.time`.
- Consumer call sites: `addComponent` 54, `getPosition` 46, `addGameObject`
  39, `setPosition` 28, `setSprite` 27, `rotate` 27, `removeGameObject` 21,
  `destroy` 19, `addChild` 13, `setPivot` 9, `setLocalPosition` 8.
- No WebGL, no workers, no tests, no benches in the engine. Vitest lives only
  in `shared/`; CI runs lint, format, `npm test`, `npm run bench`
  (`.github/workflows/checks.yml`).
- `engine/docs/world.md` designs regions, typed records and views, typed draw
  lists, tiers, a scheduler and a simulation worker; built so far: the slots
  array, typed per-frame buffers, the radix sort, Stats (`:399-408`).

## Top ten (N loaded, V visible, T tickers, M moved, A animated)

1. No idle skip: full CPU and GPU frame at the cap, always - O(N + V).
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
