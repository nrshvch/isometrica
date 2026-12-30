# 02 - The counting context, the bench scenes, `npm run perf`, the baseline

Priority: apparatus (before P1-P3) | Backlog: -

## Goal

The second half of the CPU-side apparatus (SKILL §5, axes C, U and the
command-stream half of V). Drive the engine in Node, deterministically, on
generated scenes, through a bench GL backend against a counting WebGL2
context, and print one table of exact counts and upstream CPU per scene. Then
commit the baseline every later step is measured against. Step 03 reuses the
same scenes and backend in real browsers for G.

## Scope

- New: `engine/perf/bench/` - the backend, the counting context, the fake
  clock/rAF/DOM for Node, the scenes, the runner; `engine/perf/baseline.json`.
- Engine (`engine/engine/`): counters only - a small module (one `Int32Array`
  or `Float64Array` of named slots, a reset, a read) and increments at the
  points listed below. One increment per loop pass, not per object, where the
  count is known (`n` objects culled → `+= n`). No behaviour change.
- Root `package.json`: `perf`; `engine/perf/check.mjs`: add the counts check.
- Not: isometrica, the games, any optimisation.

## Constraints

- The skill's §1, §5 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `measuring.md` beside it).
- This brief's file:line refs are from 2026-12-01, before the world branch
  landed: open the code before relying on one; list the ones that moved in
  the report. `knowledge/audit-engine.md` and `audit-isometrica.md` were
  refreshed on 2026-12-02 - read them for the current frame path.
- The engine is imported from source in Node (step 01 made it possible; it
  imports `events` by path, `Isometrica` hangs on `globalThis`, the rAF shim
  goes on at the first `new Game()` - see `engine/CLAUDE.md`).
- **The backend** (`bench/glsink.js`) implements the engine's `Config.gl`
  contract as `canvas2drenderer.js` `renderGL` calls it: `begin(viewport, M)`,
  `context`, `layer(lit, flat)`, `collect(renderer, sprite, x0, y0, height)`,
  `flush()`, `light()`, `end(ctx, viewport)`. It mirrors the shape of
  isometrica's GLView (`isometrica/src/client/glview.js`: `add` at ~1512, 24
  floats an instance; `flush` at ~1547, `bufferData(STREAM_DRAW)` whole per
  layer, one `drawArraysInstanced` per layer; a full-screen lit pass after the
  last lit layer; screen clears at `begin`) so its counts stand for the real
  path's shape - read those ranges, don't copy isometrica code into the
  engine. It runs on any WebGL2 context: the counting one here, a real one in
  step 03.
- **The counting context** (`bench/countinggl.js`): a WebGL2 stand-in that
  records per frame: draw calls, instances, program / texture / buffer /
  framebuffer binds and switches (a bind to the already bound object counted
  apart), bytes uploaded by buffer and texture calls, clears, and pixels
  shaded per pass - instanced quads clipped to the target, full-screen passes
  as the target's size. Unknown calls throw, so nothing is silently uncounted.
- **Overdraw** (for the owner's question whether depth sorting is still
  needed - `knowledge/depth-and-gl-core.md`): per sprite pass, a coverage
  count per target pixel (a `Uint16Array` the size of the target, cleared
  per pass, +1 per covered pixel of each quad): mean and max layers per
  covered pixel, share of pixels covered more than once, and the pixels a
  z-buffer would reject if each instance carried its sort depth (drawn back
  to front, a pixel is wasted when a nearer instance later covers it). Rect
  coverage, not alpha - say so; it is the upper bound of the waste.
- **Time** is the runner's: a fake clock and a fake rAF that fires at a given
  display rate (60, 120), so wakeups, frames drawn and ticks per simulated
  second are exact. The minimal DOM/canvas stand-ins the engine needs live in
  `bench/`, not in the engine.
- **Scenes** (`bench/scenes.js`): generated, no assets; each has an id and is
  set by N, zoom, motion, churn, idleness, viewport (1280×800 default), dpr.
  At least: `still-10k` (nothing changes), `pan-10k` (camera moves),
  `movers-10k-1k` (1k of 10k move), `anim-10k-1k` (1k animated sprites),
  `churn-10k-100` (100 added and removed a frame), `zoom-10k-z1|z05|z025`
  (zoom 1, 0.5, 0.25), `big-100k` (100k loaded, ~10k on screen). Sprites of
  a few sizes on a few layers (some lit, some depth-sorted, like isometrica's
  `Config`), deterministic (`shared/random` seeded).
- **Engine counters**: objects visited by the cull, slots refreshed, objects
  sorted, `collect` calls, compact runs and slots moved, ticks (tickers ×
  components), transform invalidations, `update` events dispatched,
  `setSprite` calls by animated renderers.
- **Per scene, per second of simulated time** after a warm-up: wakeups,
  frames drawn, ticks; **per drawn frame**: the engine counters, the context's
  counts, backing-store pixels; **allocations**: bytes allocated per frame by
  the engine's frame (pick a method that works in Node 24 and say which and
  its error in the report); **U**: min of ≥8 timed runs of a frame, µs.
- **V (command stream)**: a hash per frame of everything handed to the
  context (call sequence, arguments, uploaded bytes). Equal hashes = the same
  picture. Recorded in the baseline.
- `npm run perf` prints one table (scene × the main counts, U) and a diff
  against `engine/perf/baseline.json` (counts and hashes exact; U as ratio,
  flagged inside ±10% as noise). `--update` rewrites the baseline;
  `--scene=<id>` and `--flags=<a,b>` select. Flags: a tiny registry
  (`engine/engine/` or `bench/`, your call - later steps put every
  optimisation behind one) the runner sets per config, so A/B runs
  interleave in one process.
- `perf:check` gains a step: counts and hashes equal the baseline (U
  ignored).
- No new dependencies unless unavoidable (say why). Long output through
  `tail -n 40`; big files in ranges.

## Look-ahead

- Expected gain: none; this is the ruler. The baseline's numbers are the
  cost model's first measured terms - report which `cost-model.md` terms they
  confirm or contradict (e.g. still-10k frames/s 30 and wakeups/s 60/120;
  cull visits N; bytes 96·V per frame; backing pixels × 1/z²).
- Enables: every later step's acceptance numbers; step 03's browser runs.

## Acceptance

- `npm run perf` runs all scenes in under ~2 minutes and prints the table.
- Deterministic: two runs give identical counts and hashes.
- `npm run perf:check` clean, including the new step.
- The baseline committed.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table (the
baseline: scene × wakeups/s, frames/s, cull visits, collects, draw calls,
bytes uploaded, pixels shaded, allocations, U), no pasted logs. Say which
cost-model terms the numbers confirm or contradict. Commit on the current
branch as `git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push. If
the Write tool refuses REPORT.md, write it with a shell heredoc.
