# 05e - Per-pixel shading at page pixels; full-size sprites, half variants zoomed out

Priority: P2 - pixels in proportion to the screen (P0, P1) | Backlog: B18

## Goal

The owner tried R5-R8 on the preview (STATE, Decisions 2026-12-08): the
mips' zoomed-out look is no better than plain squashing (stair-step
diagonals), `mipSprites` fills the sprite pages ~1.5× faster, `texelLight`
costs a lot by day (four shadow reads a pixel), and zoomed in they want
light per pixel, not per texel. They chose the standard 3D-engine set:
shading per drawn pixel at every zoom, crisp (no smoothing), frames at the
page's CSS pixels enlarged onto the device's by the engine, sprites drawn
NEAREST from their full-size slot, and a simplified texture streaming -
half-size variants made on the fly zoomed out, replacing the originals'
slots there. This step builds it behind flags, off by default, and removes
`mipSprites` and `texelLight`. Read the 2026-12-08 decision in STATE first;
it is the spec, and it supersedes the 2026-12-07 per-texel ones.

## Scope

- Engine: `flags.js` (remove `mipSprites`, `texelLight`; new flags, e.g.
  `pixelLight` for the per-pixel frame and `halfSprites` for the variants -
  your names, each `about` saying what it needs), `viewport.js` (the frame
  at CSS pixels on a device-pixel canvas; `devicePixels` stays as is, the
  comparison), `counters.js` for new counts.
- isometrica: `glview.js` (G-buffer and lit pass at the frame's pixels at
  every zoom, sprites NEAREST, `present`, the pages; remove MIPS, meanWay,
  `pad`, uploadLevels and what only they use), `lighting.js` (texelLight
  out; shadows, clouds, lamps per frame pixel), `canvascache.js`,
  `cachedsprite.js`, `spritecache.js` (quarter slots, variants, release,
  eviction, the swap on zoom-in), `engineflags.js` if needed.
- Bench: `glsink.js`, `countinggl.js`, `scenes.js`, `run.mjs`; `gpu/run.mjs`
  and `gpu/report.mjs` (their mip/texel configs become the new flags).
- Docs, same commit: `engine/CLAUDE.md` (Zoomed out), the rendering skill
  (`camera.md` Zoomed out and Fingers, `light.md`, `SKILL.md`), the
  generators skill (sprite cache and pages), `measuring.md` if it names the
  removed flags.
- Not: MSAA or any AA (B11), the deferred core (P3), the frame flags (04),
  `screenPixels`' and `pinchZoom`'s base behaviour without the new flags.

## Constraints

- The skill's §1 and §6 hold; the owner's decisions in STATE hold.
- Nothing ties the renderer to the isometric projection: the direction is a
  standard deferred pipeline (P3) - positions from the frame's pixel and
  the inverse projection, not iso shortcuts.
- Per pixel: positions, shadows, clouds, lamps, fog and the dither are
  worked out per drawn pixel at every zoom (in too). The G-buffer is at the
  frame's pixels; sprites magnified and minified NEAREST, so normals and
  heights stay blocky per sprite pixel and only distance, falloff and
  shadow edges get smooth. One shadow march a pixel (texelLight's four
  gone). No supersampling, averaging or mip levels anywhere.
- Frames: at the page's CSS pixels by default (with the new flag), on a
  canvas at device pixels, enlarged by `present` - NEAREST for a whole
  factor, sharp bilinear for a fraction (dpr 1.25) - never the browser's
  smoothing. With `devicePixels` the frame is the device's pixels, no
  enlargement. Targets fixed, made on a resize or dpr change only (counted;
  pinch reallocations stay 0). A pan at 1.5 must not shimmer: the camera
  snaps so the NEAREST pattern stays put (as `screenPixels`' snap).
- Sprites: drawn from the full-size slot at every zoom, nothing generated
  per zoom sub-step, so fast zooming churns no pages. At zoom ≤ 0.5 a half
  variant of each sprite drawn there, made on the fly from the full
  painting (2×2 box: `shared/pixels` halve - premultiplied colour, normals
  as vectors renormalised in the same encoding the shader reads (05d's
  meanWay bug: black = up vs a stored vector), height the nearest to the
  eye, night lights by mean); four variants in one original slot's area.
  Made within a per-frame budget (the full slot drawn NEAREST meanwhile).
  Once a sprite has its variant, its full slot may be released zoomed out -
  the saving. Zooming back in shows the variant stretched NEAREST until the
  original is painted again, then swaps. Picking (canvascache alphaAt) stays
  right in every state.
- At 0.667: the owner's lean is the full sprite (1.5 sprite pixels a drawn
  pixel makes the half soft); measure both (slots, bytes, a picture hash
  only) and report - the owner decides. Default to full at 0.667.
- Generic parts (a quarter-slot packer, the halving) go to `shared/` with
  tests and a benchmark (root CLAUDE.md, Tools first) if they are generic.
- Remove the replaced code: no dead flags, shaders or page options. A
  removed name in `?engine=` (the owner's old links) should warn and be left
  out rather than throw - your call, reported.
- At zoom 1, dpr 1, with the new flags the picture equals base (hashes).
  Elsewhere the picture changes by the owner's decision; base (all flags
  off) equals `baseline.json` exactly.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved.
- No pictures for the owner: they try it on the preview deployment. Say
  exactly which debug-panel switches (city-sim, "Engine (on the next
  start)") or `?engine=` to turn on.

## Look-ahead

- Expected (C): zoom 0.5 page area and bytes uploaded ~1/4 of zoom 1's for
  the same sprites; lit pass one shadow read a pixel; zoom > 1 lit pixels ∝
  the page (2 → 4× the texel frame's, the look's price); dpr 1.25 a present
  pass of the device's pixels.
- Enables: B11's AA on a crisp frame; P3's G-buffer at the frame's pixels;
  impostor streaming (a variant per level of detail) later.
- Kill criterion: if the swap on zoom-in can't be made without visible holes
  or a stall, or the variants cost more page area than they save, report -
  the owner decides.

## Acceptance

- C: `npm run perf` - base equals `baseline.json` (only new counters or
  scenes added; the removed flags' keys out of non-base configs). New counts:
  page slots used and page area, bytes uploaded, variants made, originals
  released and repainted - at zoom 1 and 0.5, and a zoom 1 → 0.5 → 1 sweep,
  base vs the new flags. The bench's sprites must go through a page cache
  shaped like glview's for these (drive the real allocator if it runs
  headless, else a model in glsink - say which).
- V: zoom 1 dpr 1 hashes equal base with the flags; `npm run perf:check`
  clean; `world:compare` IDENTICAL with the flags off and on
  (`fingerprint.mjs --engine=`).
- Game: the city-sim dev build with the new flags (SwiftShader): zoom 2, 1,
  0.667, 0.5, 0.333, back to 2, a pinch - no GL errors, no holes, the
  variant → original swap seen in counts, the pointer right.
- G-preview: `npm run perf:gpu -- --quick --browsers=chrome`; not a claim.
  G question to queue: frame and GPU ms at zoom 0.5-2, base vs the new
  flags (± devicePixels at dpr 1.25 and 2).

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools, `npm run perf:gpu -- --quick ...` (temp output only).

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(zoom × config: slots, page area, KB up, Mpx per pass, shadow fetches,
hashes vs base), the design in a few lines, 0.667 full vs half, and the
switches to try. Shell heredoc if the Write tool refuses. Stage only your
own files. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
