# 08 - Half sprites gone; zoomed out, the original sprite supersampled at every octave

Priority: P2 - pixels in proportion to the screen (closed; the owner's look) |
Backlog: B18 (superseded), B19

## Goal

The owner, after a phone test (STATE Decisions, 2026-12-08): "ditch 0.5x
sprite generation. it messes with cache, doesnt help much, and instead we
should just use supersampling of original sprite for every zoomout level";
"leave device pixels alone". Remove the half variants (`halfSprites`, steps
05e/05f) entirely - flag, generation, cache, counters - and make every
zoomed-out octave draw from the original sprite, supersampled: with
`octaveFrames` at unit u ≥ 2 (zoom ≤ 0.5), a frame pixel takes the u × u
original texels it covers - colour their mean (opaque ones, as 05's
`COVERED` did), silhouette, normal and height a pick of one of them (never a
mean; rendering skill must-holds). u = 1 (0.5 < zoom < 1) is unchanged: the
frame at the city's pixels from the originals, shrunk by 07's area filter.

## Scope

- Files: `engine/engine/flags.js` (drop `halfSprites`), `viewport.js` only
  comments/docs if they name halves; isometrica `client/` - `glview.js` (the
  sprite and any other pass sampling a sprite's slot at u ≥ 2: colour, normal,
  height, the silhouette/stencil, picking), `cachedsprite.js` (`drawn`,
  `shown`, Half placement), `canvascache.js` (`Half`, `variant`, `half`),
  `spritecache.js`, `generator.js` / `generatorcore.js` (`halfPainted`, the
  scale < 1 paint path), `lighting.js` (`cache.half`), `engineflags.js`;
  `shared/gen/` (`scale.js`, `catalog.js` paint `{scale, phase}`, the
  painters that size through the grid) - remove the scale < 1 path where it
  only served halves; full-scale pictures must stay byte-identical (keep
  `scale.js` at scale 1 if removing it is riskier). Bench: `glsink.js`,
  `pages.js`, `scenes.js`, `run.mjs`, `gpu/run.mjs`, `gpu/report.mjs`,
  `baseline.json` (`--update` only for the removed `pages.halfPaints` and the
  u ≥ 2 pictures). Docs: `engine/CLAUDE.md` (Zoomed out),
  isometrica's rendering skill (camera.md Zoomed out, anything on halves),
  `isometrica/CLAUDE.md` if it names them.
- Not: device pixels / dpr handling (as they are), zoom ≥ 1, u = 1 frames,
  the shrink/enlarge resample, the frame flags (04, 06), the lighting's look,
  the games' code beyond following a removed flag.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`). The owner decided: no flag for the old path - halves
  go, like `mipSprites`/`texelLight` ("dont worry about old links"). The
  supersample is part of `octaveFrames`; with it off nothing changes.
- Zoom ≥ 1 and 0.5 < zoom < 1 pixel-exact against HEAD with the default
  flags; base (all flags off) equals `baseline.json`; `world:compare`
  IDENTICAL with flags off and with the defaults.
- The mean only inside the sprite's own rect (never a neighbour's slot on
  the page); transparent texels don't darken the mean; an edge pixel is
  opaque by the picked texel's silhouette, so outlines and picking stay as
  at u = 1 squashed. A click still lands on what is under it (picks match
  the full sprite as 05f measured, 98%+ at edges, 100% inside).
- u = 4 (≤ 0.25, bench only - the game's lowest is ~0.33 mid-turn, pinch
  0.4): the same rule over 4 × 4, or 2 × 2 then squashed if 16 fetches cost
  too much - your call, written down; it replaces the "squashed band".
- No new allocation per frame, no per-zoom textures, no new page memory:
  the point is the cache stays one full slot a sprite.
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).

## Look-ahead

- Expected gain (counts model): page memory at ≤ 0.5 back to full slots
  (pages-10k-z05 page KB 3603 → ~14413, half paints 1002 → 0: the owner
  takes that), no worker repaint on crossing 0.5 either way, no
  let-go/re-acquire churn; sprite-pass texel fetches at u = 2 up to 4× a
  pixel on ¼ the pixels (≈ z1's), u = 4 up to 16× on 1/16.
- Enables: one sprite path at every zoom; LOD paintings later only if G
  says so. Forecloses: nothing the owner wants.
- Kill criterion: the owner's look on the phone.

## Acceptance

- C: `pages.halfPaints` gone; pages-10k-z05 page KB and paints as with the
  flag off; z05/z0333/z025 texel fetches per sprite pixel as predicted.
- V: hashes unchanged at zoom > 0.5 (defaults) and for base; u ≥ 2 changed
  (the agreed change) - render z05 and z0333 of a bench scene and of the
  game (headless, SwiftShader is fine for the picture) to PNGs in the OS temp
  dir, compare against 05f's halves by eye in the report (one line each).
- The game: zooms 2 → 0.333 → 2 and a pinch, 0 GL errors, no holes, no
  half paints.
- Checks: `npm run perf:check` clean.
- G questions to queue: R12's pinch questions now without halves.

## Commands

- `npm run perf` (`--scene=`, `--flags=`, `--update`), `npm run perf:check`.
- `npm run world:fingerprint` / `world:compare` as perf:check runs them.

## Report

`REPORT.md` beside this brief, in the template's shape: at most 400 words and
one table, no pasted logs (if the Write tool refuses the file, write it with a
shell heredoc). Commit on the program branch as
`git commit -m "<one-line subject>" -m "<body, at most five lines>"` - the
subject alone on its line; don't push.
