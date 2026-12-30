# 05c - A pinch zooms the camera: any zoom, on fixed-size targets

Priority: P2 - pixels in proportion to the screen (P0, P1) | Backlog: B16

## Goal

Today a pinch draws at the zoom step under the fingers and the page scales
that frame the rest of the way (`isometrica/src/client/cameracontrol.js`
onPinch, `zoomUnder`, `show`, onPinchEnd; `Viewport#restRect`). The owner's
decision (STATE, 2026-12-07): a pinch changes the camera's zoom itself; let
go, it settles on the nearest step (`ZOOMS` 0.5, 0.667, 1, 1.5, 2), eased
as a real zoom. Behind a flag, make the renderer draw any zoom without
re-creating its targets every frame of a gesture.

## Scope

- isometrica: `cameracontrol.js` (the pinch: the camera's zoom each move,
  still pulled onto the sharp zooms within `SNAP`; the settle as a real
  zoom; no page scaling while the flag is on), `components/camerascript.js`
  (`zoom`), `glview.js` and `lighting.js` (targets and the frame's size, a
  final enlargement), `turner.js` if the turn's zoom shares the path. Read
  `isometrica/.claude/skills/rendering/` (SKILL.md, camera.md: Fingers,
  Zoomed out) first.
- Engine: `viewport.js` (`setSize`, `scale`, `snap`, the pointer), the camera
  component, `flags.js` (`pinchZoom`), `counters.js` (reallocations).
- Bench: a pinch sweep scene (the zoom moving through 0.4-2.4 and settling)
  that counts target reallocations and pixels per pass a frame.
- Docs: camera.md (Fingers, Zoomed out), `engine/CLAUDE.md` (Zoomed out).
- Not: MSAA (B11), the deferred core (P3), the frame flags (step 04).

## Constraints

- The skill's §1 and §6 hold; the owner's decisions in STATE hold: zoom ≥ 1
  at a step pixel-exact; per texel at every zoom (zoomed in each texel
  shaded once, zoomed out a pixel its texels' average - `mipSprites`,
  `texelLight`); a standard deferred core ahead (nothing it would undo).
- The standard way, your design within it: render targets the size of the
  screen, made on a resize only; zoomed in, the frame drawn into a viewport
  of the camera's pixels within them and enlarged NEAREST onto the canvas
  (dynamic resolution - the dither stays per texel); zoomed out, the
  `screenPixels` path. Any zoom, not only a fraction p/q: mid-gesture the
  camera on whole frame pixels, uneven pixels and slight shimmer accepted;
  at the steps, exactly today's picture.
- `pinchZoom` needs `screenPixels` (and is best with `mipSprites`,
  `texelLight`); off, the pinch is as today.
- The pointer, picking, area selection and the pinch's spot under the
  fingers stay right at every zoom.
- Not one GPU target re-created in a pinch: counted.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open the
  code before acting on a ref; list the ones that moved.
- No pictures for the owner: the owner tries it on the preview deployment
  (a phone). Say exactly how to turn it on.

## Look-ahead

- Expected (C): reallocations in a pinch sweep N frames → 0; pixels per pass
  ∝ the screen below 1, ∝ the camera's pixels above (as today at the steps).
- Enables: the deferred core's fixed targets and a final enlargement pass;
  a free zoom later if wanted.
- Kill criterion: if the in-between zooms look broken (not just uneven), or
  the pointer can't be kept right, report it - the owner decides.

## Acceptance

- C: `npm run perf` - the base config equals `baseline.json` (add only new
  counters or scenes); the pinch sweep with and without `pinchZoom`.
- V: at every step zoom, hashes with the flags equal those without
  `pinchZoom` (and at ≥ 1 equal the base, judged on the picture as it
  reaches the page); `npm run perf:check` clean; `world:compare` IDENTICAL
  with the flags off and on (`fingerprint.mjs --engine=`).
- G-preview: `npm run perf:gpu -- --quick --browsers=chrome` on the sweep;
  not a claim. G question to queue: frame ms mid-pinch, base vs the flags.

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools, `npm run perf:gpu -- --quick ...` (temp output only).

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(zoom or phase × config: reallocations, Mpx per pass, hashes at the steps
equal?), the design in a few lines, and the address to try it with. Shell
heredoc if the Write tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
