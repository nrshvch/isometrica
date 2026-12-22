# 10b-tools - the ground and road tools, the grid, the hours

The owner cannot use the tools in 3D and asked for these by name
(`.claude/skills/go3d/CONSTRAINTS.md`, 2026-12-23: the grid, the tools,
the hours, the satellite and zoom buttons). Read those words first. 2D's
behaviour is the reference: `git show origin/main:<path>` (2D's selection
handles, road drag, grid toggle, clock).

## Build

1. **The tools work again in the game** (city-sim at its plain address):
   the ground tool (raise, lower, level, clear) and the road tool. A
   selection is drawn on the ground, lying on its relief, with its
   handles; it is stretched and resized by dragging a handle and moved by
   dragging its body, by mouse and by touch, as in 2D
   (`src/view/selection.js`, `tools.js`, `shaping.js`, `roadplan.js`,
   `view3d/marks.js`, `input.js`). The road's run is previewed while
   dragged (where it will lie, level across a slope) with its cost and
   error words. Find out first why they do not work now and say so in the
   report. Stand-in buildings stay; a road's bed and embankment on a
   slope must be seen.
2. **The grid**: a toggle as 2D had (where 2D had it; kept in the store
   as before), off by default if 2D's was. The line is as wide in the
   world as 3 px at the nearest zoom and scales with the ground when
   zooming out (not kept at 3 px), blackish and half see-through so the
   ground shows through; it must not shimmer or thicken into a grey wash
   far out (fade it there as now). One constant for the width.
3. **The hours**: a switch for the day's cycle (run / hold) and the hour
   set by hand, in the game's screens where the clock is (or the debug
   panel if the clock has no room): morning, noon, evening, night. The
   light follows through `sky.js`; night is dark with a moon's light, no
   lamps or headlights. A mountain's far side must be plainly darker at a
   low sun: check the ground's normals do that, and measure what casting
   the relief's shadow on the ground would cost (the shadow map's reach
   against a mountain's size); build it only if cheap, else report.
4. **Buttons**: the HUD's satellite view button and its zoom buttons go
   (`city-sim/src/ui/world/Hud.jsx`), and what only they used.

## Verify

- Unit tests for what is new in `src/view` (selection on relief, the
  grid's width by zoom as numbers).
- `test:play3d`: scenarios that drag a ground selection's handle and its
  body, shape the ground, drag a road over a slope, by mouse and by
  touch; the grid on and off and its width in pixels at the nearest zoom
  (3 +- 1) and half that at half the zoom; the hour set to night and
  noon (the picture's brightness apart). Goldens rewritten only where
  the grid's look changes them: say which and why.
- Every check before handing back: lint, format:check, npm test, bench,
  build, build:lab, test:3d, test:contract, `test:play3d -- --prod`,
  test:core, test:cities, test:traffic, test:shares, test:pan3d (long
  timeouts: play3d ~480 s, pan3d ~650 s here).

## Rules

- No URL switches; the owner opens the plain address.
- The view contract's boundaries hold (`docs/view.md`, `npm run lint`).
- Keep `REPORT.md` here current as you go (what is done, measured, not
  done, not verified); a senior reviewer compares the result with 2D.
- CLAUDE.md, skills and `docs/view.md` made wrong are fixed in the same
  change. Do not commit. Read-denied files stay unread.
