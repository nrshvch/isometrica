# engine - the engine's packages

Every directory here is a package of its own: `three/` (`engine-three`),
`events/`, `namespace/`, `reactive-property/`. Packages never reach into
isometrica or an app, and nothing game- or world-specific belongs here.
The 2D engine (`engine/engine`: the loop, game objects, the deferred WebGL
renderer) was deleted with the 2D view (go3d step 08); it lives on in git
history and the 2D branches.

- Plain ES modules, imported from source - nothing is built. `main.js` is
  each package's entry (`main` in its `package.json`). Unit tests beside
  the code (`*.test.js`, Vitest: `npm test` at the root runs them).
- Importable in Node with no `window`: nothing touches `window` or
  `document` on import - `namespace()` hangs `Isometrica` on `globalThis`.
- `three/` - the generic three.js layer of the 3D program: `Stage` (the
  renderer, scene, camera, light, `passes` drawn before each frame,
  `info()` of the frame with them), `ChunkBatch` (one mesh a
  chunk), `InstancePool` (one draw for many of a kind; `grown` a bigger
  one in its place), `ChunkLod` (a chunk's levels by distance), `Orbit`
  (the camera that orbits), `Lines` (lines a width on the screen, dashed,
  one batch from `shared/strokes`; `lit` as the surface they lie on),
  `left.js`
  (a left-handed scene under one mirror at its root: `Left`, `MIRROR`,
  `Stage`'s `left` and `world`, `Orbit`'s `left`). How the
  world uses it: isometrica `src/view3d` and `go3d/knowledge/threejs.md`.
- `events/` - the emitter the world fires (`Events.on`, `fire`, `once`).
- `namespace/` - `namespace("Isometrica.X")`, the old global namespace.
- `reactive-property/` - a value to set and watch (city-sim's screens).

## Docs

`docs/world.md` - the design for a world far bigger than the screen:
regions with stable keys, records and views, rings and tiers, the
scheduler, threads, and the `shared/` libraries it is built from.

## Performance

The engine performance program (root skill `engine-perf`, state in
`perf/`) is paused: what it measured was the 2D renderer. Its history
(`perf/STATE.md`, `LEDGER.md`, `knowledge/`, `steps/`) is kept.

## Multiplayer

Nothing here yet. By the owner's decision the engine is to own the generic
multiplayer - the authority, copies, hosts - transport-agnostic: a worker, a
socket, Cloudflare or a tunnel handed in, never built in; isometrica builds
its shared world on it. Worked on as the root skill `multiplayer`, its state
in `packages/isometrica/multiplayer/`; its design for this layer, once written,
`docs/multiplayer.md` here.
