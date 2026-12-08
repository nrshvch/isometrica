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
  - `lib/` - AABB, bounding box, asset manager.
- The WebGL renderer and the lighting are isometrica's (`client/glview.js`,
  `client/lighting.js`), not here.

## Frames (`game.js`, `world.js`, `time.js`)

The loop draws at most `fps` (30) a second. Three flags (`flags.js`, off by
default; the bench's configs, in a game `?engine=a,b` or its debug panel -
isometrica `client/engineflags.js`) make it do nothing while nothing changes
(perf step 04):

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
- `game.changed(source)` - the world changed by source; `game.asked()` -
  frames asked and changes made by source, rAF wakeups, timers, frames
  drawn (`world:frames` in isometrica reads it).
- Time: `time.time` goes on by all the time there was; `dt` counts from
  when a frame was asked for after the world stood still, so nothing jumps;
  `time.gone` is all of it since the last tick - for "look every N ms".
  `pause` stops the loop and its timer, `resume` starts the clock afresh.
- The bench puts its own timers in (`Game.timers`); `npm run perf`'s
  differential draws every frame against idleSkip and wants the same
  picture every refresh.

## Zoomed out (`viewport.js`, `components/cameracomponent.js`)

The backing store is the camera's pixels: page ÷ zoom. With the flag
`screenPixels` (off by default; perf step 05), below zoom 1 in WebGL it is
the page's own (`backingWidth`, `backingHeight`), and the renderer draws
the camera's pixels `scale` (the zoom as p / q) of one across;
`width`, `height`, sprites' places and the pointer stay in the camera's
pixels. The camera then moves `snap` (q) of them at a time
(`getWorldToScreen`). With `pinchZoom` too (step 05c; `anyZoom`), any
zoom - a pinch's on its way - and the backing store the page's at every
zoom, its size set only on a resize: zoomed in the renderer draws `width`
by `height` in its corner and enlarges it; zoomed out at a zoom no
fraction, `snap` is 1 / zoom. With `devicePixels` (step 05d; `fixed`,
`ratio`, `enlarge`) the same on the device's pixels (`devicePixelRatio`,
re-read when it changes; the canvas' device-pixel box where the browser
gives it) with zoom × ratio for the zoom: under 1 the frame is the
device's pixels, else the camera's, enlarged `enlarge` (zoom × ratio)
device pixels a texel by the renderer. With `pixelLight` (step 05e;
`frameWidth`, `frameHeight`) the frame is the page's CSS pixels at every
zoom, on a canvas of the device's pixels, the renderer lighting each
pixel and enlarging the frame `enlarge` (the ratio) onto the canvas; with
`devicePixels` too, the device's pixels at every zoom, not enlarged.
`halfSprites` (step 05e, the renderer's; defined in `flags.js`): half-size
sprites zoomed out. `pixelSize` stays page pixels per camera pixel, for
the pointer. `Counters` counts `canvasSizes`. isometrica's side: its skill `rendering`,
camera.md (Fingers, Zoomed out).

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
