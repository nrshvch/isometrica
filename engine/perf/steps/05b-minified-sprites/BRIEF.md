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
flags, make it so, the standard way a 3D renderer minifies textures.

## Scope

- isometrica (`isometrica/src/client/`): `glview.js` (the texture pages'
  levels, the G-buffer targets and their resolve, `COVERED`), `canvascache.js`
  (the gap between slots, `GAP` 1 today: two levels need ~4), `lighting.js`
  (the dither and the shadow edges zoomed out), `cachedsprite.js` if the
  targets' formats change. Read `isometrica/.claude/skills/rendering/`
  (SKILL.md, camera.md "Zoomed out", light.md) before changing them.
- Engine: `flags.js` (the new flags), `counters.js` (new counts).
- Bench (`engine/perf/bench/`): `glsink.js` and `countinggl.js` count what the
  new path costs (levels uploaded, samples, bytes resolved); the zoom sweep
  runs the new configs.
- Docs: the rendering skill (camera.md "Zoomed out" rewritten for the per-texel
  rule), `engine/CLAUDE.md` if flags or commands change.
- Not: the deferred core (P3: world normals, depth impostors, the shadow map
  from proxies - B12, B15), depth (B11), the frame flags (step 04).

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`). The owner's decisions in STATE hold, most of all:
  zoom ≥ 1 pixel-exact; per texel at every zoom; the pipeline heads for a
  standard deferred core (P3) - build what this step needs so it moves into
  that core unchanged (texture levels, multisampled targets, a resolve), and
  nothing iso-specific that the core would have to undo.
- Two flags, each its own lever, default off, both meaningful only with
  `screenPixels` on: `mipSprites` (sprites: texture levels for colour, normals
  averaged and renormalised, height a nearest or max - never averaged across a
  silhouette; MSAA with alpha-to-coverage on the G-buffer below zoom 1,
  resolved before the lit pass) and `texelLight` (the lit pass zoomed out
  shows the per-texel dither's expected value over the pixel's texels - the
  thirds, the lamp pools' fray, the cloud and fog edges - and shadow edges
  averaged by a few taps over the texels; no extra passes).
- The standard pieces, your design within them:
  - Mip levels: two are enough (game zooms ≥ 0.5; ~0.333 mid-turn). Make them
    when a picture is uploaded, for its slot only - not a whole-array
    `generateMipmap` every upload. Colour by the mean of the covered opaque
    texels with alpha as coverage (premultiplied); normals averaged and
    renormalised; heights as the owner's rule says (never blended like colour).
  - MSAA: WebGL2 can't read samples in a shader - resolve by
    `blitFramebuffer`. Colour averages; an integer target resolves to one
    sample (a way for height or ids). Depth resolves NEAREST. Ask
    `MAX_SAMPLES`; 4 by default, try 8 if allowed, report both.
  - Only below zoom 1: at ≥ 1 single-sampled, level 0, `NEAREST` - identical.
- Picking (a click read off the frame) still lands on what is under it.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open the
  code before acting on a ref; list the ones that moved in the report.
- Large step: land `mipSprites` first, measured and with pictures, then
  `texelLight`; if it outgrows one run, name what is left.

## Look-ahead

- Expected (C): the same pixels shaded as `screenPixels`; new: texture level
  bytes (+1/3 of the pages), MSAA samples ×4 on the G-buffer zoomed out,
  bytes resolved a frame. G (_inferred_): z05 ~3.2 ms with `screenPixels` →
  ~4-5 ms with `mipSprites` (MSAA bandwidth on Iris Xe), still ~2-3× under
  the 10.9 ms before step 05; `texelLight` ~free.
- Enables: the deferred core's minification as is; impostors far out.
- Kill criterion: MSAA costs more than ~2 ms at z05 on the quick G run - try
  2× before giving up, and report the trade for the owner.

## Acceptance

- C: `npm run perf` with `--flags=screenPixels`, `screenPixels,mipSprites`,
  `screenPixels,mipSprites,texelLight` in one process on the zoom sweep; at
  zoom ≥ 1 counts and hashes equal the base. The base config equals
  `baseline.json` (add only new counters or scenes).
- V: `npm run perf:check` clean, `world:compare` IDENTICAL with the flags off
  and on (`fingerprint.mjs --engine=`). Pictures for the owner, **every pair
  at the same game time, weather and state** (measuring.md): three columns -
  before step 05 (flags off), `screenPixels`, `screenPixels` + both new flags -
  at 0.667, 0.5 and 0.333, by day and at night, with a ×3 crop over thin
  detail (fences, poles) and a lamp-lit street, plus a short pan at 0.5. PNGs
  in the OS temp dir, their paths in the report.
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
(zoom × config: Mpx per pass, MB resolved, samples, quick GPU ms, hashes at
≥ 1 equal?), the design in a few lines, and the picture paths. Shell heredoc
if the Write tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
