# engine - the engine and its small packages

Every directory here is a package of its own: `engine/`, `events/`,
`namespace/`, `reactive-property/`. Packages never reach into isometrica or
the games, and nothing game- or world-specific belongs here.

- Plain ES modules, imported from source - nothing is built. `main.js` is
  each package's entry (`main` in its `package.json`). The engine imports
  `events` by path (`../events/main.js`): in Node the bare name is Node's
  own. `gl-matrix` (2.2.0, CommonJS) is imported as `import * as glMatrix`.
- Importable in Node with no `window`: nothing touches `window` or
  `document` on import - `namespace()` hangs `Isometrica` on `globalThis`,
  and the `requestAnimFrame` shim goes on `window` when the first `Game` is
  made (`game.js`).
- `engine/engine/`:
  - `game.js` (the loop, 30 fps at most), `world.js`, `gameobject.js`,
    `component.js` + `components/` (transform, camera, sprite, text and
    animated-sprite renderers).
  - `viewport.js`, `canvas2drenderer.js`, `graphics.js`, `spritemanager.js`,
    `time.js`, `coroutine.js`, `stats.js`.
  - `counters.js` - counts of the work done (cull visits, sorts, collects,
    ticks...), only added to, for the bench; `flags.js` - the switches
    every optimisation goes in behind (`Flags.on.<name>`), set by the bench.
  - `resolution.js` - how big the frame is drawn zoomed out, a policy a
    game hands in as `Config.resolution` (Zoomed out, below).
  - `lib/` - AABB, bounding box, asset manager.
  - `gl/` - the WebGL2 core (`GLCore`, WebGL below); `render/` - the
    deferred renderer on it (`DeferredRenderer`: the G-buffer, its shaders,
    targets and pass tables, the lit pass), handed what to draw by a
    game's `Config.gl` plug-in (isometrica's `client/lighting.js`).

## Frames (`game.js`, `world.js`, `time.js`)

The loop draws at most `fps` (30) a second. Three flags (`flags.js`, on by
default since perf step 06 - the bench starts from all off; in a game
`?engine=a,b` names exactly those on, or its debug panel - isometrica
`client/engineflags.js`) make it do nothing while nothing changes (perf
step 04):

- `animFrames` - an animated sprite sets its sprite, and invalidates, only
  when its frame changes: one a 1000/30 ms of `time.time`, as before.
- `wakeDue` - between frames a timer, not a rAF a refresh: it goes off half
  a refresh before the refresh the frame is due at (the refresh learnt from
  rAFs one after another), in hops of 30 ms at most (Chrome on Windows runs
  longer timers by the 15.6 ms system tick). A rAF stamped before its timer
  ran out (Chrome, its compositor awake) counts as the next refresh. dt is
  the rAF stamps', never assumed.
- `idleSkip` - no tick and no render unless the world changed or a frame
  was asked for. A change asks by itself: `World#invalidate`, an object
  added or removed, the camera, the viewport resized, input on the window,
  `run`, `resume`. Plain field writes that don't invalidate (a text,
  opacity, layer, enabled) don't; they ask.

Asking (a source is a name, counted by it):

- `game.requestFrame(source, ms)` - one frame, the next or `ms` on (from
  the frame's time inside a frame, else `performance.now()`);
  `requestFrameAt(source, at)` at a time of the page's clock. One pending a
  source, the soonest: a source asks again each frame it is ticked or drawn
  in while it goes on.
- `game.requestFrames(source, fps)` - standing, `fps` a second
  (`Infinity`: every frame there is), until asked with 0. A rate is for
  what moves slowly (a drift, a clock hand) - fewer frames, less power.
- `game.pace(source)` - source paces its own frames: its changes to the
  world (its ticker's, by its name) are counted but ask for none; it asks
  at the rate what it moves needs (isometrica's traffic).
- `game.changed(source)` - the world changed by source; `game.asked()` -
  frames asked and changes made by source, rAF wakeups, timers, frames
  drawn (`world:frames` in isometrica reads it).
- Time: `time.time` goes on by all the time there was; `dt` counts from
  when a frame was asked for after the world stood still (never while a
  rate stands: then from the last frame), so nothing jumps;
  `time.gone` is all of it since the last tick - for "look every N ms".
  `pause` stops the loop and its timer, `resume` starts the clock afresh.
- The bench puts its own timers in (`Game.timers`); `npm run perf`'s
  differential draws every frame against idleSkip and wants the same
  picture every refresh.

## Zoomed out (`viewport.js`, `components/cameracomponent.js`)

The backing store is the camera's pixels: page ÷ zoom. With the flag
`screenPixels` (on by default, with `pinchZoom` and `smoothOut`; perf
steps 05, 05f, 07, 08; in WebGL) it is the device's pixels (`devicePixelRatio`,
re-read when it changes; the canvas'
device-pixel box where the browser gives it) at every zoom, made on a resize
only (`fixed`, `ratio`), and the renderer draws a frame into its corner and
enlarges it by `enlarge` from the top left - NEAREST by a whole number,
sharp bilinear by a fraction. Zoom 1 and in, the frame is the camera's
pixels, a texel each, and `enlarge` zoom × ratio. Zoomed out it is the
page's CSS pixels (`frameWidth`, `frameHeight`), the camera's pixels
`scale` (the zoom as p / q) of one across, sprites NEAREST, and `enlarge`
the ratio; `width`, `height`, sprites' places and the pointer stay in the
camera's pixels, and the camera moves `snap` (q) of them at a time
(`getWorldToScreen`). With `pinchZoom` too (step 05c; `anyZoom`), any zoom -
a pinch's on its way - at a zoom no fraction `snap` 1 / zoom. `smoothOut`
(R18, the default; `smooth`): zoomed out only, that CSS-pixel frame at
any dpr, the sprites' colours the GPU's bilinear (MEAN, `means` 0) and
the stretch onto the device plain bilinear (`GLFrame#present`), with
`fxaaOut` (on trial) antialiased by FXAA at the frame's size before it (`FXAA_FS`). `octaveFrames`
(steps 07, 08; off by default, wins over `smoothOut`), with `screenPixels`: zoomed out the frame is drawn bigger
and squashed - u (a power of two) of the camera's pixels a pixel, as the
game's resolution policy has it (`Config.resolution`, `resolution.js`:
`texelDensity(minZoom)` u 1, every texel, down to minZoom, more only where
the room can't take it - isometrica's 0.5; with none, `Resolution.screen`,
never more than the screen) (`scale` 1 / u, `snap` u; from u 2 the renderer's sprites a mean of the
texels they cover); `frameWidth` the device's ÷ `enlarge` = zoom × u ×
ratio (under 1 the renderer shrinks it by an area filter, over 1 enlarges)
- the frame's content fixed, only the resample moves with the zoom - and
the renderer makes its targets `roomWidth` × `roomHeight` as the policy
says (`room`, at most 8192 a side), on a resize only. The engine owns the
mechanism (frame, targets, resample), the game the policy.
`pixelSize` stays page pixels per camera pixel (the zoom), for the
pointer. `Counters` counts `canvasSizes`. isometrica's side:
its skill `rendering`, camera.md (Fingers, Zoomed out).

## WebGL (`gl/`)

`GLCore(GLCore.context(canvas, attributes))` - what any WebGL2 renderer
here is built on, generic (no layout, no shader of a game's):

- Helpers: `program(vs, fs)`, `uniform(p, name)` (looked up once),
  `attribute`, `bind`, `texture2d`, `size`, `attach`, `depthStencil`,
  `attachDepthStencil` (one depth-stencil the targets share),
  `drawBuffers(n)`, `quad()` (the corners every quad is drawn from).
- `pages(size, max)` - pictures on the layers of one TEXTURE_2D_ARRAY,
  grown by doubling (copied through a renderbuffer: Adreno's
  `copyTexSubImage3D` reads layer 0 only), `upload`, `use`.
- `stream(floats, n)` - instances in one Float32Array grown by doubling,
  `next`/`keep`, `upload(from, n)` as a range, `vao(program, layout)` -
  the layout the plug-in declares.
- `frame` (`GLFrame`) - the frame's size from the viewport (`fit`, Zoomed
  out above), the screen it is drawn into and `present` onto the canvas
  (NEAREST blit, SHARP_FS, SHRINK_FS). `timer()` - TIME_ELAPSED queries.
- `draw(pass, n)` - a pass is a record (`GLCore.pass`: `{target, program,
  vao, outputs, blend, depth: {func, write}, unbind, uniforms, owner,
  data}`), run as exactly the calls it names, in a fixed order: nothing
  cached away, so the bench's counts and hashes stand for the hand-written
  draws it replaced. A plug-in keeps its passes as tables and runs them.
- `GLCore.Canvas` (`GLCanvas(core, litTail, outputs)`) - a canvas's 2D
  calls in WebGL (what `Canvas2dRenderer` draws through `Config.gl`): over
  the frame as it is, or into the renderer's targets by the fragment tail
  it hands in (`render/shaders.js` `OVERLAY_LIT`).
- `shaders.js` - `SPRITE_VS` (a quad an instance: `rect`, `misc`,
  `src0..2`), `PLAIN_FS`, `FETCH`, `UNIT`, `MEAN`, `FULL_VS`.

`render/` - the renderer on the core, the engine's whole (skill
`rendering`, `.claude/skills/rendering/`): `DeferredRenderer(pageSize,
maxPages, look)` - the G-buffer, its shaders (`render/shaders.js`, the
world's look as `LOOK` constants), targets, pass tables, lamps, the lit
pass; `render/cameras.js` (side, top as numbers; `sunStep`, `upOf`);
`TurnView` (`render/turn.js`, the smooth turn's GL). A game's `Config.gl`
plug-in owns one and hands it data a frame (isometrica's
`client/lighting.js`): the camera by name, pictures as records, lamps, the
sky and weather as numbers - never callbacks into the hot loop.

The bench's `perf/bench/glsink.js` draws its sprites through the core's
helpers, stream and passes, not the renderer (its own frame, stand-in
shaders and lit pass: its hashes lock their order). The design: perf
`knowledge/depth-and-gl-core.md` §5.

## Docs

`docs/world.md` - the design (not built yet) for a world far bigger than the
screen: regions with stable keys, records and views, rings and tiers, the
scheduler, threads, and the `shared/` libraries it is built from.

## Performance

The engine's performance is a program, run as the skill `engine-perf`
(`/.claude/skills/engine-perf/`, at the root so it can be invoked from any
session). Its state, ledger and knowledge are in `perf/` here: `STATE.md`
first.

## Multiplayer

Nothing here yet. By the owner's decision the engine is to own the generic
multiplayer - the authority, copies, hosts - transport-agnostic: a worker, a
socket, Cloudflare or a tunnel handed in, never built in; isometrica builds
its shared world on it. Worked on as the root skill `multiplayer`, its state
in `isometrica/multiplayer/`; its design for this layer, once written,
`docs/multiplayer.md` here.

## Commands

- `npm run perf` (root) - the bench (`perf/bench/`): the scenes in Node on
  a fake clock and timers, through a bench `Config.gl` against a counting
  WebGL2 context; counts, hashes, allocations and U against
  `perf/baseline.json`; `--flags=` for a config; the frame flags'
  differential (Frames).
- `npm run perf:check` (root) - lint, format, tests, the builds, the bench's
  counts and hashes, and the world's fingerprint after an engine change
  (`perf/check.mjs`).
- `npm run perf:gpu` (root) - the owner's G run (`perf/gpu/`): the same
  scenes and `glsink` in every installed browser on the real GPU, base and
  the frame flags on, and the engine's own loop on still and moving scenes,
  into `perf/runs/`, committed and pushed.
