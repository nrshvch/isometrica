# 10b-tools - report

The ground and road tools, the grid, the hours, the HUD's buttons. Not
committed. Pictures beside this file (800x520, the game at its plain
address, seed 9, software GL).

## Why the tools did not work (found first)

Played at the plain address (seed 9, mouse): the model under the tools
worked all along - a drag on a handle's tile pulled the selection, a drag
on its body moved it (`view/selection.js` through `view/tools.js`;
play3d's scenario 5 already pulled a road by its handle). What was missing
is everything the player sees and aims at:

- The ground tool drew **no handles at all**: 2D's selector drew them
  itself (`client/areaselector.js` drawHandles); `view/tools.js` `shape`
  never highlighted them, so there was nothing to take hold of but
  unmarked tiles beside the selection.
- A mark was a 1 px line (three's LineBasicMaterial) and a 12 % tint lying
  on the ground under the depth test: under a stand-in building or a tree
  it was hidden. A tool starts its selection in the middle of the screen -
  the middle of the town - so it started out of sight under a building.
- The road tool's handles were plain white tiles: none of 2D's arrows
  (which way a handle pulls) and squares (a corner, more than one way).
- No preview of a dragged road (where its surface will lie); the cost only
  in the hint line; a tile the world would not quote went red with no
  word why.

## Done

### 1. The tools

- `src/view/relief.js` (new, numbers only, unit-tested): a tile's top as
  the ground draws it (two triangles, split as `shared/mesh` splits), a
  shape draped over it cut along that split so every triangle lies on the
  relief, a side's band, a handle's arrow and square, a planned road's
  sides over the ground.
- `view3d/marks.js` makes its meshes of those: tints and borders on the
  relief (`style.width`: a band in tiles instead of a 1 px line),
  `style.markers` (arrows, squares; always seen), `style.surfaces` (a
  road's planned surface in place of the ground, its sides in `wall`),
  `style.through` (what a building, tree or hill stands over drawn
  fainter by a second pass with the depth test turned round, not hidden).
  A city's border (outline, no width) is drawn as before.
- `view/tools.js`: both tools draw their handles (`handleMarks`: an arrow
  the way each pulls, a square where it pulls more than one way - 2D's
  rule); the ground tool's picked tiles stronger; a road's run drawn as it
  would be laid while dragged (`roadplan.js` per change: each new tile's
  surface, level across a slope on concrete sides; `tools.planned`); over
  the selection the cost and the first refusal (`tools.noted`, the view's
  `label`: "$1500 · too steep" - for a tile the world does not quote, the
  core's own `buildingService.test` reason).
- `view3d/input.js`: a held drag (a selection moved or pulled) within 36
  px of the canvas's edge moves the camera on under it (2D's edgePan).
- By mouse and by touch: play3d drags both ways (below).
- Stand-in buildings unchanged. A road's bed and embankment: `road-built.jpg`
  (the run of `road-preview.jpg` built: level across the slope on its
  concrete).

### 2. The grid

- `src/view/grid.js` (new, numbers, unit-tested): `GRID_PX = 3`, the one
  constant - the line is `3 / scaleMax` tiles wide (scaleMax: pixels a
  tile at the nearest zoom, by the canvas's height), so it is 3 px at the
  nearest zoom on any screen and scales with the ground; `GRID_COVER`
  0.5 over a blackish `GRID_COLOUR`; whole from 8 px a tile, gone under 4
  (as before). The shader (`view3d/ground.js`) gives a pixel the share of
  it the line covers - never widened to a pixel, which is what thickened
  the old one far out.
- The toggle where 2D had it: the menu's "Grid" row, kept under 2D's key
  `isometrica.grid`, **on by default as 2D's was** (2D: on unless kept
  "off"). The view itself draws none until asked (`setGrid`); the tools
  no longer switch it (2D's did not).
- Measured in play3d (640x400, straight down over flat grass): 2.98 px at
  the nearest zoom (54.9 px a tile), 1.49 px at half of it, a pixel on
  the line covered 0.50; off: 0.

### 3. The hours

- `view3d/sky.js`: `daylight(h, north)` - 2D's `sun()` by day, by night a
  moon's light in the sun's place (3D's own: 2D lit nights by lamps); the
  sky and the fog go the night's colour (`skyTint`). `Sky#set(north, now,
hour)`; hour null is the still light as before, to the bit (the
  goldens' light is unchanged).
- `View3D#setHours(cycle, hour)`, `hours()`. The cycle follows
  `core.time.now`: the sun moves a tick (5 game minutes) at a time.
- The game: the menu's "Day and night" row (2D's switch and key
  `isometrica.daynight`, off by default as 2D's: ten in the morning) and
  under it four buttons - Morning 7, Noon 13.25, Evening 20, Night 1 -
  each holds the light there (pressed again: let go). In the menu, not
  by the clock: the clock's card has no room on a phone. The clock's
  icon is a moon and the screens go night blue while it is night (the
  store's `night`, as 2D).
- No lamps, windows or headlights (as told).
- **The mountain's sides.** The ground's normals do it: play3d reads, at
  Evening, the ground alone on the two tiles within 40 tiles of the
  highest ground that slope most towards and away from the sun - lit
  1.85 times the sky's light alone towards it, 1.00 away (no sun at all).
  `hours-noon.jpg`, `hours-evening.jpg`, `hours-night.jpg`.
- **The relief's cast shadow: measured, not built.** The ground only
  receives the sun's shadow. Letting it cast (`castShadow` on the ground's
  chunks, tried in the page, seed 9's highest ground, the eye 92 tiles
  off, Evening): the shadow pass draws 12 of the 25 chunks again, +12
  calls and +62,000 triangles (378,000 -> 440,000 a frame, +16 %); times
  under software GL are not evidence. The cost is not what rules it out,
  the reach is: the shadow map covers a square at most 80 tiles wide
  round the point looked at (25 wide at the nearest zoom), and only what
  is inside it casts. The relief there is 88 steps (22 tiles) high within
  60 tiles; at Evening's sun (0.25 up) its shadow is about 85 tiles long -
  longer than the whole map, and at the nearest zoom the mountain is
  outside it altogether. So a mountain's shadow would come and go as the
  camera moves and zooms. One picture with it on at the far zoom showed
  no acne (not checked near, nor at other hours). What would do it
  properly: the relief's shade worked out from the heights along the
  sun's way on the CPU into the chunk's tile map when the hour changes (a
  held hour: once) - a step of its own.

### 4. Buttons

- The HUD's satellite button and zoom buttons are gone, and what only
  they used: `hold.js` `seen`, `zoomStep`, `toggleTop`, `watch`; the HUD's
  re-read on every camera move (`onCamera` there), `top` and `zoom`.
- Left: the `satellite` icon in the generated icon set (`tools/icons.js`
  and `src/ui/icons/`, read-denied: not regenerated blind). `plus` and
  `minus` are the map's.

### 5. play3d made robust (the coordinator's item)

- "the world's clock goes on" waited a fixed 2 s; now it polls up to 30 s
  (`CLOCK_MS`) and fails only if the clock never moves.
- The parts run `floor(cores / 2)` at a time, at least one (`--jobs=<n>`
  another number), where it was one a core: 2 at a time on 4 cores here.
- No other fixed short wall-clock wait in `play3d.mjs` or
  `play3d/tools.mjs`: the rest count frames or poll state.

## Differs from 2D

- Handles: 2D's arrow and square, larger (tip 0.26 of a tile against
  0.11), on a faintly tinted tile; 2D left the handle's tile unmarked.
- Marks show faintly through what stands over them; 2D drew them over
  the ground and under the buildings' sprites.
- 2D grabbed a building being placed by its roof; here a drag takes the
  ground tile under the pointer.
- The road's preview is the planned surface and its sides as tinted
  shapes, not 2D's road sprites.
- Night is lit by a moon; 2D's lamps and windows are not there.
- The hours held by hand are new (2D had the cycle's switch only). A
  held hour does not move the clock: the clock's card shows the world's
  time, the icon the light's.
- 2D smoothed the sun between ticks; here it steps a tick at a time.
- With an hour held or the cycle on the sky and fog darken by night; with
  neither they are the constant day colour as before, in the north too.
- "Level" is not a tool of its own: 2D had clear, raise, lower (raise and
  lower level the picked ground a step), as here.

## Tests

- Unit (new): `src/view/relief.test.js` (10), `src/view/grid.test.js`
  (6), the hours in `src/view3d/sky.test.js` (5).
- play3d, new or changed: the grid's line 3 px at the nearest zoom and
  1.5 px at half (replacing the old line's darkness check); the menu's
  Grid off and on, kept; noon and night held by hand, brightness apart
  (still 51.6, noon 55.5, night 17.6 of 255), the screens night blue; a
  slope away from a low sun; the cycle run and held; scenario 5's run
  previewed while dragged - by mouse on seed 9, by a finger on seeds 1
  and 14; scenario 9: the ground tool's selection with 8 marked handles
  on a slope under a turned, tilted camera, a handle and the body dragged
  by mouse then by a finger, the camera still, the ground raised.
- Golden rewritten: `go3d/goldens/play3d-ground.png` only - the town's
  ground with the new grid (before: 2.06 % of pixels differed). test:3d's
  four goldens do not draw the view's ground: unchanged.

## Checks on the final code

All run here on the final code (4 cores, headless Chromium, software GL:
counts and main-thread times are evidence, frame rates are not).

| check                           | result                                                                                                                        |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                  | clean                                                                                                                         |
| `npm run format:check`          | clean                                                                                                                         |
| `npm test`                      | shared 222 of 222, engine packages 37 of 37, isometrica 134 of 134                                                            |
| `npm run bench`                 | ran, exit 0 (142 s)                                                                                                           |
| `npm run build`                 | built                                                                                                                         |
| `npm run build:lab`             | built                                                                                                                         |
| `npm run test:3d`               | box, city, detail, detail-near ok: goldens unchanged                                                                          |
| `npm run test:contract`         | all passed (32 checks, 111 s)                                                                                                 |
| `npm run test:core`             | all ok                                                                                                                        |
| `npm run test:cities`           | all ok                                                                                                                        |
| `npm run test:traffic`          | all ok                                                                                                                        |
| `npm run test:shares`           | all good                                                                                                                      |
| `npm run test:play3d -- --prod` | all parts passed: 86 checks, 0 failed (816 s)                                                                                 |
| `npm run test:pan3d`            | all passed (644 s): the ground's part of a frame p99 4.3-9.7 ms, worst 13.2 ms; the furthest zoom 75 calls, 396,468 triangles |

play3d takes 816 s here where it took about 280 s: two parts at a time
on four cores instead of four (item 5; `-- --jobs=4` is the old way).
The golden was written by `test:play3d -- --prod --update` (all parts
passed, 791 s) before the run above, which compares against it.

## Not done / not verified

- The relief's cast shadow (measured, above).
- The satellite icon not removed from the generated set.
- Edge pan while dragging a selection: built, not covered by a test, not
  compared with 2D's speed.
- A tool started over the town still starts its selection under the
  buildings in the middle of the screen (as 2D): seen through them now,
  not moved to open ground.
- CI itself was not run: that the clock check and two parts at a time
  cure the GitHub runner's failure is reasoned, not seen.
- Nothing was looked at on a real GPU or a phone; touch is Chromium's
  emulated touch.
- The look of the handles, the preview's colours, the moon's strength and
  the four hours are my choices, not the owner's.
