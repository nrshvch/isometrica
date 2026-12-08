# 07 - Zoomed out by octaves: frames at a power of two, resampled to the screen

Priority: P2 - pixels in proportion to the screen (closed; the owner's look) | Backlog: B19

## Goal

Zoomed out (zoom < 1) the frame is drawn crisp at the page's CSS pixels,
sprites picked NEAREST at any zoom: edgy at rest, and mid-pinch the pick
changes with every zoom change (shimmer). The owner (STATE, Decisions,
2026-12-08): supersampled, like zoom-in - a frame drawn on a fixed grid,
only its resample to the screen moving with the zoom - and half sprites at
zoom 0.5 and below, where they can be supersampled (full sprites between
0.5 and 1: "for zoom 2x we still use the original sprites"). Build it behind a new engine flag `octaveFrames` (with
`screenPixels`, in WebGL), on by default at the end once checks pass.

The model, zoom < 1 with the flag:

- The frame's unit `u` (the city's pixels across one frame pixel) is a
  power of two: `u = 2^floor(log2(1 / zoom))` - between 0.5 and 1 → 1
  (full sprites, the camera's pixels), exact 0.5 → 2, 0.25-0.5 → 2, exact
  0.25 → 4, and so on (factor 1 at the exact octaves).
- Half sprites exactly when u ≥ 2 (`cache.half` when `unit >= halfFrom`):
  a half texel is a frame pixel at u 2, squashed NEAREST 2:1 exactly at u
  4, etc. - every pick fixed within an octave.
- The camera on whole frame pixels: `snap = u`, `scale = 1 / u` (or keep
  `scale` meaning what its readers need - see below).
- The frame onto the device's canvas by `k = zoom × u × ratio`, in (0.5, 1]
  × ratio, from the top left as now: k ≥ 1 the existing path (NEAREST blit
  when whole, else SHARP_FS); k < 1 a new shrink pass with an area (box)
  filter over each device pixel's footprint - exact weights by texelFetch
  or bilinear taps, your call, but it must not alias at k down to 0.5 and
  must be a fixed function of the frame and k (no shimmer as the zoom
  moves). The zoom-in path (zoom ≥ 1) is untouched.
- Targets big enough for the frame: up to `ceil(2 × CSS)` per axis on dpr
  1 (device size elsewhere is usually enough) - made on a resize only, never
  in a pinch (`madeW`, `madeH`; the 05c rule).

## Scope

- Files: `engine/engine/viewport.js` (+ `flags.js`),
  `engine/engine/components/cameracomponent.js` if snap needs it,
  `isometrica/src/client/glview.js` (begin, present, targets, the shrink
  shader), `lighting.js` (`unitOf`, half), `frames.js` (`Frames.moves` reads
  `viewport.scale` as screen pixels per city pixel - keep that meaning,
  e.g. a new field or the zoom), `canvascache.js` if half selection needs
  it, `engine/perf/bench/glsink.js` (mirrors glview), the bench scenes if a
  pinch scene needs mid-octave zooms, `engine/perf/baseline.json`
  (`--update` only for scenes whose picture is the agreed change).
- Docs in the same commit: `isometrica/.claude/skills/rendering/camera.md`
  (Zoomed out, Any zoom, Fingers), `engine/CLAUDE.md` (Zoomed out), the flag
  description, `isometrica/.claude/skills/rendering/light.md` if the dither
  or light wording moves.
- Not: zoom ≥ 1 rendering; the generators; city-sim or food-rider code.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`).
- New behaviour behind `octaveFrames`; the old crisp path stays reachable
  with the flag off until the gate.
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.
- Every reader of `viewport.scale`, `snap`, `pixelSize`, `frameWidth`,
  `enlarge`, `glview.unit`/`backW` keeps its meaning or is updated: the
  pointer and picking (cachedsprite shown, the half mask at x >> 1), the
  smooth turn (`turner.js`, `GLView#readHeights`, glview upscale; its OVER
  zoom 1/3 becomes u 2), the dither/rain/see-through origin (`origin /
  unit`, whole by the snap), lamps' `lodShift`, the shadow ground map,
  `Frames.moves`. Grep them all.
- Zero allocation per frame; no new GPU target in a pinch.
- The dither may smooth out (agreed); nothing else of the look at exact 0.5
  and 0.25 should change.

## Look-ahead

- Expected gain (counts model): none on time by intent; frame pixels
  zoomed out ∝ CSS × (1 / (zoom × u))², 1-4× between octaves (0.667:
  2.25×); + one full-canvas pass where k ≠ 1.
- Enables: LOD paintings at 0.25 slot in as an octave; B11's post AA moot
  zoomed out.
- Cheapest spike: the shrink pass alone at u 2, zoom 0.4, on the bench;
  kill criterion: visible aliasing or shimmer on the owner's look.

## Acceptance

- C: pixels shaded per pass by zoom on the zoom scenes, before/after
  (z05, z025 equal; mid-octave per the model); no `canvasSizes` in a pinch.
- V: frame hashes unchanged at zoom ≥ 1 and at exact 0.5 and 0.25 (the
  dither aside if it had to move - say so); the rest the agreed change.
- Checks: `npm run perf:check` clean (lint, format, tests, builds,
  fingerprint).
- G questions to queue: frame and GPU ms through a pinch 1 → 0.25, dpr 1
  and 2, flag off vs on.

## Commands

- `npm run perf` (`--scene=`, `--flags=`, `--update`), `npm run perf:check`.
- `npm run world:fingerprint` / `world:compare` as perf:check runs them.

## Report

`REPORT.md` beside this brief, in the template's shape: at most 400 words and
one table, no pasted logs (if the Write tool refuses the file, write it with a
shell heredoc). Commit on the program branch as
`git commit -m "<one-line subject>" -m "<body, at most five lines>"` - the
subject alone on its line; don't push.
