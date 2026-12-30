# 05d - The device's pixels, never finer than a texel

Priority: P2 - pixels in proportion to the screen (P0, P1) | Backlog: B17

## Goal

Nothing in the engine reads `devicePixelRatio`: the canvas's backing store
is in CSS pixels (`engine/engine/viewport.js` setSize), and on a dpr > 1
screen (the owner's desktop 1.25, phones 2-3) the browser enlarges the
frame with smoothing. With `screenPixels` that made zoomed out blurry on the
owner's preview (2026-12-07); zoom 1 on dpr > 1 is smoothed too
(`imageRendering` pixelated only over zoom 1). The owner's decision (STATE,
2026-12-07): draw at the device's physical pixels, never finer than a
texel; light and dither per texel. Behind a flag, the frame reaches every
device pixel from the renderer, not from the browser's smoothing.

## Scope

- Engine: `viewport.js` (backing at device pixels; dpr re-read when it
  changes - a `matchMedia("(resolution: Npx)")` listener or the resize; the
  pointer), the camera component, `flags.js` (a new flag, e.g.
  `devicePixels`, needing `screenPixels`), `counters.js` if a count is new.
- isometrica: `glview.js` (targets, `present`, the mip level by texels per
  device pixel), `lighting.js` (the light map's size, `texelLight`),
  `cameracontrol.js` / `turner.js` only where they map CSS pixels. Read
  `isometrica/.claude/skills/rendering/` (SKILL.md, camera.md: Fingers,
  Zoomed out) first.
- Bench: scenes or a parameter for dpr 1.25, 2 and 3 (`glsink`,
  `countinggl`, the scenes), at zooms 0.5, 0.667, 1, 2.
- Docs: camera.md, `engine/CLAUDE.md` (Zoomed out).
- Not: MSAA (B11), the deferred core (P3), the frame flags (step 04).

## Constraints

- The skill's §1 and §6 hold; the owner's decisions in STATE hold.
- The standard way, your design within it: the frame drawn at whichever is
  coarser, the texel grid or the device's pixels. Where a texel covers
  several device pixels (zoom × dpr ≥ 1), the scene is drawn once per texel
  and the renderer enlarges it onto the device-pixel canvas: NEAREST by a
  whole number, "sharp bilinear" (NEAREST to the nearest whole multiple,
  then one linear step down) for a fraction - dpr 1.25 at zoom 1, dpr 3 at
  0.5. Where a texel is under a device pixel (zoom × dpr < 1), the frame is
  at device pixels and a pixel shows its texels' average (`mipSprites` by
  texels per device pixel, `texelLight`). The canvas's CSS size unchanged.
- Light and dither stay per texel at every zoom and dpr: never per device
  pixel where a texel is bigger.
- At dpr 1 the picture with the flag equals the one without, at every zoom
  (hashes). At dpr > 1 and zoom ≥ 1 the frame in texels equals today's;
  only the enlargement changes (the browser's smoothing → the renderer's).
- With `pinchZoom`: the fixed targets at device size, made on a resize or a
  dpr change only; none re-created in a pinch (counted). If the lamp glow
  at zoom 1.5/2 that differs with `pinchZoom` (LEDGER R7) falls out of
  this - the light map at the frame's size - fix it; else report it.
- The pointer, picking, area selection and the pinch's spot under the
  fingers stay right at every zoom and dpr.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open the
  code before acting on a ref; list the ones that moved.
- No pictures for the owner: the owner tries it on the preview deployment
  (a phone and the 1.25 desktop). Say exactly which debug-panel switches
  (or `?engine=`) to turn on.

## Look-ahead

- Expected (C): pixels shaded per pass ∝ min(texels, device pixels) - at
  dpr 2 zoom 0.5 four times the CSS-pixel frame of step 05; one extra
  present pass where enlarged.
- Enables: the deferred core's targets at device size (P3); the browser
  never resamples the frame.
- Kill criterion: if sharp bilinear looks worse than the browser's smoothing
  at a fractional factor, or the pointer can't be kept right, report it -
  the owner decides.

## Acceptance

- C: `npm run perf` - the base config equals `baseline.json` (add only new
  counters or scenes); the dpr scenes with and without the flag.
- V: at dpr 1 hashes with the flag equal those without; at dpr > 1 the
  texel frame equals today's; `npm run perf:check` clean; `world:compare`
  IDENTICAL with the flags off and on (`fingerprint.mjs --engine=`).
- G-preview: `npm run perf:gpu -- --quick --browsers=chrome`; not a claim.
  G question to queue: frame and GPU ms at dpr 1.25 and 2, zooms 0.5-2.

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools, `npm run perf:gpu -- --quick ...` (temp output only).

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(dpr × zoom × config: Mpx per pass, enlargement, hashes equal?), the design
in a few lines, and the switches to try. Shell heredoc if the Write tool
refuses. Stage only your own files. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
