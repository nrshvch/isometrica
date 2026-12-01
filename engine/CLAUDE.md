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
  a fake clock, through a bench `Config.gl` against a counting WebGL2
  context; counts, hashes, allocations and U against `perf/baseline.json`.
- `npm run perf:check` (root) - lint, format, tests, the builds, the bench's
  counts and hashes, and the world's fingerprint after an engine change
  (`perf/check.mjs`).
- `npm run perf:gpu` (root) - the owner's G run (`perf/gpu/`): the same
  scenes and `glsink` in every installed browser on the real GPU, into
  `perf/runs/`, committed and pushed.
