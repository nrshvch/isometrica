# 05b - Zoomed out, every pixel shows its texels' average: sprites and light

Priority: P2 - pixels in proportion to the screen (P0, P1) | Backlog: B14

## Goal

Step 05 (`screenPixels`, R5) draws zoomed out at the screen's pixels: every
pass ∝ the screen, but a sprite's silhouette is a pick (glview `COVERED`), so
thin details - fences, poles, wires - break up or vanish, and the dither is a
screen-pixel pattern. The owner's decision (STATE, 2026-12-07): shading and
dither **per texel at every zoom** - zoomed out a screen pixel shows the
average of the texels it covers, so sprites, thin detail and light look as
they did before step 05, at screen cost. On top of `screenPixels`, behind new
flags, make it so with pre-filtered pictures (mip levels) - **no MSAA** (the
owner: skipped until the z-buffer change, B11).

## Scope

- isometrica (`isometrica/src/client/`): `glview.js` (the texture pages'
  levels, the G-buffer pass's outputs, `COVERED`), `canvascache.js` (the gap
  between slots - `GAP` 1 today; two levels need ~4), `lighting.js` (the
  dither and the shadow edges zoomed out), `cachedsprite.js` if a picture's
  layers change. Read `isometrica/.claude/skills/rendering/` (SKILL.md,
  camera.md "Zoomed out", light.md) before changing them.
- Engine: `flags.js` (the new flags), `counters.js` (new counts).
- Bench (`engine/perf/bench/`): `glsink.js` and `countinggl.js` count what the
  new path costs (level bytes uploaded, texture fetches a pixel if it grows);
  the zoom sweep runs the new configs.
- Docs: the rendering skill (camera.md "Zoomed out" rewritten for the
  per-texel rule), `engine/CLAUDE.md` if flags or commands change.
- Not: MSAA; the deferred core (P3: world normals, depth impostors written as
  `gl_FragDepth` from the inverse view-projection, the shadow map from
  proxies - B12, B15); the z-buffer (B11); the frame flags (step 04).

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`). The owner's decisions in STATE hold, most of all: zoom
  ≥ 1 pixel-exact; per texel at every zoom; the pipeline heads for a standard
  deferred core (P3) - build what this step needs so it moves into that core
  unchanged, and nothing iso-specific it would have to undo.
- **Depth, not height**: a sprite's third picture is today a height map (how
  high a texel stands over its ground) and glview turns it into the depth
  buffer's value; in the decided pipeline it is the sprite's **per-texel
  depth**. New code, names and docs here speak of depth (the same data; the
  conversion stays where it is until P3).
- Two flags, each its own lever, default off, meaningful only with
  `screenPixels` on:
  - `mipSprites` - sprites zoomed out: two mip levels of the texture pages
    (zooms ≥ 0.5 in the game, ~0.333 mid-turn), made per picture as it is
    uploaded (its slot only, never a whole-array `generateMipmap` per upload),
    gutters so levels don't bleed. Colour: the mean of the covered texels,
    premultiplied, alpha = coverage. Normals: averaged and renormalised.
    Depth: never averaged - a level's texel takes the nearest of its texels
    to the camera. In the G-buffer pass (drawn in sorted order, alpha-blended
    today) colour and normal blend by coverage - a 1-texel fence at 0.5 is a
    half-strength line, as the browser's average made it; the depth output
    gets its own alpha, 0 or 1 by coverage ≥ ½, so it is a pick in the same
    draw; the hardware depth buffer is written by any covered fragment (an
    edge pixel's depth test for what is drawn later is off by at most that
    pixel - say so if it shows).
  - `texelLight` - the lit pass zoomed out shows the per-texel dither's
    expected value over the pixel's texels (the thirds, the lamp pools' fray,
    cloud and fog edges) and shadow edges averaged over a few taps across
    them; no extra passes.
- Picking (a click read off the frame) still lands on what is under it.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open the
  code before acting on a ref; list the ones that moved in the report.
- Large step: land `mipSprites` first, measured and with pictures, then
  `texelLight`; if it outgrows one run, name what is left.

## Look-ahead

- Expected (C): the same pixels shaded as `screenPixels`; new: level bytes
  (+1/3 of the pages) and their uploads. G (_inferred_): z05 ~3.2 ms with
  `screenPixels` → about the same with both flags (a trilinear fetch and the
  dither's average), vs 10.9 ms before step 05.
- Enables: the deferred core's minification as is. MSAA with
  alpha-to-coverage, or a sorted pass for edge pixels, is B11's question when
  opaque sprites go front to back - these levels serve it either way.
- Kill criterion: if thin details still vanish or shimmer in the pan without
  MSAA, report what fails and what MSAA would cost - the owner decides.

## Acceptance

- C: `npm run perf` with `--flags=screenPixels`, `screenPixels,mipSprites`,
  `screenPixels,mipSprites,texelLight` in one process on the zoom sweep; at
  zoom ≥ 1 counts and hashes equal the base. The base config equals
  `baseline.json` (add only new counters or scenes).
- V: `npm run perf:check` clean, `world:compare` IDENTICAL with the flags off
  and on (`fingerprint.mjs --engine=`). Pictures for the owner, **every row at
  the same game time, weather and state** (measuring.md): three columns -
  before step 05 (flags off), `screenPixels`, `screenPixels` + both new flags
  - at 0.667, 0.5 and 0.333, by day and at night, with a ×3 crop over thin
  detail (fences, poles) and a lamp-lit street, plus a short pan at 0.5.
  PNGs in the OS temp dir, their paths in the report.
- G-preview: `npm run perf:gpu -- --quick --browsers=chrome
  --scenes=zoom-10k-z05,zoom-10k-z0667` with the three configs (make
  `perf:gpu` run them); not a claim.
- G question to queue: z0667, z05, z0333 frame and GPU ms for the three.

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools (`npm run world:compare -w isometrica`, `fingerprint.mjs --engine=`),
  `npm run perf:gpu -- --quick ...` (temp output only).

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(zoom × config: Mpx per pass, level MB, quick GPU ms, hashes at ≥ 1 equal?),
the design in a few lines, and the picture paths. Shell heredoc if the Write
tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
