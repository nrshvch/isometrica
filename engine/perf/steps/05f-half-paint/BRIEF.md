# 05f - Per texel zoomed in, crisp zoomed out; half sprites painted at 0.5; `devicePixels` gone

Priority: P2 - pixels in proportion to the screen (P0, P1) | Backlog: B18

## Goal

Step 05e (R9, `75905f1`) made `halfSprites`' variants by box-averaging the
full-size picture (canvascache `Half`, `shared/pixels` halve). The owner
(STATE, 2026-12-08, the second entry): that is not what they asked for -
"when i say generate - i mean project same model onto smaller size sprite".
A half variant is painted by the generators themselves at half scale: the
same boxes, trees, roads and cars projected onto a sprite half as big (a
tile 32 × 16 pixels instead of 64 × 32), so thin details are drawn for that
size rather than smudged. Also: drop `mipSprites` and `texelLight` entirely
(no warning for old links), and drop `devicePixels` and its support - "it
lags heavily anyways".

**Changed mid-build (STATE, third 2026-12-08 entry; the subagent told):**
zoom ≥ 1 back to per sprite pixel - light, shadows, clouds, dither on the
texel grid, the frame enlarged once by zoom × dpr onto the device-pixel
canvas (05d's `enlarge` path, kept as the default when `devicePixels`
goes; NEAREST whole, sharp bilinear a fraction); `pixelLight`'s per-page-
pixel shading zoomed in goes. Zoom < 1 crisp at CSS pixels: sprites
squashed NEAREST from the full-size sprites (no COVERED mean), light and
dither per screen pixel, enlarged by dpr. The half paintings at ≤ 0.5 stay
this step's main work. `pixelLight` folded into `screenPixels` /
`pinchZoom` and removed if it has no job left - no dead flags. Acceptance:
zoom ≥ 1 dpr 1 hashes equal base; dpr > 1 the texel frame equal, only the
enlargement differs. Where this paragraph and the rest disagree, this
holds.

## Scope

- Painting at a scale: `isometrica/src/shared/gen/` - `isobox.js` (a ray a
  pixel: rays at half the resolution, the same boxes in units), the
  generators that paint without isobox (`vehicles.js`, `animals.js`,
  `smoke.js`, `flats.js`, `offices.js`, `brands.js`, ... - survey them),
  `catalog.js` (createPainter, a `scale` on the request), `looks.js`;
  `client/generatorcore.js`, `generator.js` (the request and its answer, the
  queue), `spritecache.js`, `cachedsprite.js`, `canvascache.js` (a Half
  filled from a half-scale painting, composites put together at half scale,
  offsets and heights halved), `glview.js` where it reads a Half.
- Removal: `devicePixels` everywhere (`viewport.js`, `glview.js`,
  `lighting.js`, the bench, `gpu/`, docs) - keep `pixelLight`'s own frame at
  CSS pixels enlarged onto a device-pixel canvas (NEAREST whole, sharp
  bilinear a fraction): that is the default path, not the switch.
  `engineflags.js` back to its pre-05e rule (an unknown name in `?engine=` is
  an error) - no removed-name warning. No trace of `mipSprites`,
  `texelLight`, `devicePixels` in code, skills or CLAUDE.md files (the
  program's history files - LEDGER, steps, runs - stay as written).
- `shared/pixels` halve: if nothing uses it after this, remove it with its
  tests and bench lines; if something does, keep it.
- Bench: `glsink.js`, `pages.js`, `scenes.js`, `run.mjs`, `gpu/` - drop the
  devicePixels configs; keep the dpr scenes (they test the CSS → device
  enlargement); count half-scale paint requests.
- Docs, same commit: `engine/CLAUDE.md` (Zoomed out), rendering skill
  (`camera.md`, `light.md`, `SKILL.md`), generators skill (`SKILL.md`,
  `boxes.md` and the others that say how a picture is painted),
  `measuring.md`, `shared/CLAUDE.md` if halve goes.
- Not: the per-pixel frame (`pixelLight`) beyond removing devicePixels; AA
  (B11); P3.

## Constraints

- The skill's §1 and §6 hold; the owner's decisions in STATE hold.
- A half variant is a painting of the model at scale 0.5, never a
  resampling of the full picture. Every layer the full one has - colours,
  normals, heights, night lights - painted at that scale by the same code.
  Hand-drawn inputs a generator projects (textures on a model) may be read
  at the half scale's density; a picture with no model at all (only a
  hand-drawn image) gets no variant and stays full size, NEAREST - list
  them in the report.
- Half-scale anchors: a variant drawn at zoom 0.5 lands where the full
  picture minified would, to the frame pixel; heights and depth consistent
  with the full picture's (picking right, as 05e's 98.5 % or better).
- Painted in the worker, off the main thread, through the generator's queue
  and its budget; the full slot drawn NEAREST until the variant arrives. The
  rest of 05e's streaming stays: four variants to an original slot, the
  original released zoomed out, the variant stretched on zoom-in until the
  original is painted again. Default at 0.667 stays full.
- Deterministic: a half painting the same every time (seeded as the full
  one is).
- At zoom 1, dpr 1, with the flags the picture equals base (hashes); base
  (all flags off) equals `baseline.json` (only additions; removed configs'
  keys dropped).
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved.
- No pictures for the owner: they try it on the preview deployment. Say
  exactly which debug-panel switches or `?engine=` to turn on.

## Look-ahead

- Expected: worker paint time of a variant ~1/4 of the full one (rays ∝
  pixels; _inferred_ - measure it, ms a picture, full vs half); page area as
  05e's; zoomed-out thin details sharper than 05e's averaged ones.
- Enables: a painting per level of detail (0.25 later), impostors' LODs in
  P3.
- Kill criterion: a generator that can't paint at half scale without a
  rewrite - report which and why; the owner decides.

## Acceptance

- C: `npm run perf` - base equals `baseline.json`; pages scenes as 05e's
  plus half paints requested; no `devicePixels` config left.
- V: zoom 1 dpr 1 hashes equal base with the flags; `npm run perf:check`
  clean; `world:compare` IDENTICAL with the flags off and on
  (`fingerprint.mjs --engine=` the final flags).
- Game (city-sim build, SwiftShader headless is fine): zoom 2 → 1 → 0.667 →
  0.5 → 0.333 → 2 and a pinch path - no GL errors, no holes; variants
  painted at half scale (counted), picks; the worker's ms a picture, full vs
  half, per generator kind.
- G question to queue: frame and GPU ms at zoom 0.5-2, base vs the flags.

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools, `npm run build` in isometrica after a generator change.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(generator kind: painted at half? worker ms full / half; pictures with no
variant), the design in a few lines, what was removed, and the switches to
try. Stage only your own files. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
