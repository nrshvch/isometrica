# 05 - Pixels in proportion to the screen: zoomed out, draw the screen's pixels

Priority: P2 - pixels in proportion to the screen, not the zoom (P0, P1) |
Backlog: B3

## Goal

Zoomed out, the engine sizes the canvas CSS ÷ zoom (`engine/engine/viewport.js`,
`setSize`) and the browser shrinks it onto the page: at zoom 0.5 every pass
(clears, the G-buffer's sprites, the lit pass) shades 4× the pixels the screen
shows, at 0.25 16×. On the G run (`engine/perf/runs/2026-12-01-desktop-118bkp9`,
Chromium, Iris Xe) z1 is ~2.2 ms, z05 10.9 ms, z025 31 ms. Behind a flag, keep
the backing store at the page's own pixels when zoomed out and put the zoom
in the projection. Make the zoomed-out picture look as good as today's.

## Scope

- Engine: `viewport.js` (backing size, `viewportMatrix`, `pixelSize`, the
  screen ↔ world mapping input uses), the camera component if needed,
  `flags.js` (`screenPixels`), `counters.js`.
- Bench (`engine/perf/bench/`): `glsink.js` and the scenes take the zoom in
  the projection under the flag, and a zoom sweep (z1, 0.667, 0.5, 0.333,
  0.25) counts pixels per pass for base and flag.
- isometrica (`isometrica/src/client/`): `glview.js` (projection, how
  pictures are sampled when minified), `lighting.js` and everything that goes
  by the pixel (the dither, the shadow march, clouds, fog, rain, the bolt,
  lamps), `turner.js` (the smooth turn zooms out by `OVER`), `cameracontrol`,
  `areaselector` and anything mapping a page point to the world, picking (a
  click read back off the frame), ground chunks and canvas caches. Read
  `isometrica/.claude/skills/rendering/` (SKILL.md, camera.md, light.md,
  chunks.md) before changing any of them.
- Docs: `engine/CLAUDE.md`, the rendering skill where it describes the
  canvas size or zoom.
- Not: the frame flags of step 04, the GL core (P3), depth (B11), the
  generators' pictures except to add minified levels if you choose that.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`). New behaviour behind `screenPixels`, default off; the
  old path stays until the gate.
- **Zoom ≥ 1 stays pixel-exact** (the owner's decision): with the flag on,
  frame hashes at z1 and above equal the base, and `world:compare` is
  IDENTICAL with the flag on and off.
- **Zoomed out may differ in pixels if it looks as good** (the owner's).
  Today the browser smooths the big canvas down; the new picture must not
  shimmer, alias or sparkle as the city scrolls. The rendering skill's
  must-holds stay: which way a pixel looks and how high it stands are never
  blended like colours (a minified normal or height is a pick, not an
  average), light in steps of a third dithered by world position, nothing
  fades. Your design - mip levels of the texture array for colour, generated
  half pictures, a pick for normals/heights, the dither at the screen's
  pixels when zoomed out - written down in the rendering skill.
- The game's zooms are `ZOOMS` 0.5-2 (`cameracontrol.js`), and the smooth
  turn draws zoomed out by `OVER` (`turner.js`), so ~0.33 mid-turn at 0.5.
  Those are the ones to get right; 0.25 is the bench's stress case.
- A click still lands on what is under it, at every zoom; the pinch, edge
  drag and area selection still track the fingers.
- A step that runs something which commits or pushes (the GPU script) tests
  it only with output to the OS temp dir (`--quick`).
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.
- Large step: if it outgrows one run, land the engine and bench half plus
  glview's projection with a first minification, measured and with
  pictures; name what is left in the report rather than leave it half done.

## Look-ahead

- Expected gain (C, bench): pixels shaded per pass at z05 ×4 → ×1 of z1,
  z025 ×16 → ×1, plus the minified sampling's small cost. G: z05 10.9 →
  ~2.5 ms, z025 31 → ~2.5 ms (Chromium); in the game at 0.5 and 0.667 4× and
  2.25× fewer pixels.
- Enables: impostors for far zoom at screen cost; the lit pass's rate or
  resolution (B10) as a separate lever.
- Kill criterion: if the zoomed-out picture can't be made to look as good
  (the owner judges the pictures), the flag stays off; report what failed.

## Acceptance

- C: `npm run perf` with and without `--flags=screenPixels`, the sweep in
  one process: pixels per pass ∝ screen at every zoom < 1; at ≥ 1 counts and
  hashes equal to base. The base config equals `baseline.json` (add only new
  counters or scenes).
- V: frame hashes at zoom ≥ 1 unchanged with the flag; `npm run perf:check`
  clean, `world:compare` IDENTICAL. Pictures for the owner: a served
  city-sim build with a generated city (`isometrica/tools/world/`, Playwright
  installed globally), base and flag side by side at 0.667, 0.5 and mid-turn,
  by day and at night, plus a short pan at 0.5 (a few frames) to show no
  shimmer - PNGs in the OS temp dir, their paths in the report.
- U: A/B in one process only (measuring.md); report, don't gate.
- G question to queue: z05, z0.667, z025 frame and GPU ms with the flag.
  Make `perf:gpu` run the flag on the zoom scenes if it doesn't.

## Commands

- `npm run perf` (`--flags=`, `--scene=`), `npm run perf:check`, the world
  tools (`npm run world:compare -w isometrica` and friends), `npm run
  perf:gpu -- --quick --browsers=chrome` (temp output only).

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(zoom × config: Mpx per pass, frame hash equal?), the design chosen for
minified pictures in a few lines, and the picture paths. Shell heredoc if
the Write tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
