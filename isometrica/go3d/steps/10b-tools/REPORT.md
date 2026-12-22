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

## Review round 1 fixes

The review (`REVIEW.md`) failed the hours only. What was done to each
point, on top of 42e5142; shots `round2-*.jpg`.

1. **Tree shadows ended at a straight line far out.** The shadow's box
   was capped at 40 tiles round the point looked at. Now it is as wide as
   the fog's start at every zoom (`SHADOW_MAX` = the furthest zoom's 150
   tiles), so a texel of the 2048 map stays about a pixel of the screen
   whatever the zoom, and the shadow fades out radially over the last 30 %
   of the box (`sky.js skyFade`, put into three's own lights chunk for
   every lit material: ground, buildings, trees, cars). The reviewer's
   two views: `round2-box-top.jpg` (tilt 90, scale 6),
   `round2-box-55.jpg` (yaw 45, tilt 55, scale 10); the furthest zoom
   `round2-furthest.jpg`. Cost: pan3d's furthest zoom went from 75 calls and 396,468
   triangles to 80 and 430,624 (+5 calls, +34,000 triangles: the trees
   past 40 tiles now in the shadow pass; bounds 700 and 2.5 million). At
   the reviewer's place, 1100x700: tilt 90 scale 6, 36 calls and 203,366
   triangles. Not judged: how the wider box looks on a real GPU.
2. **Clouds lit the ground up at a low sun.** Under a cloud the sun's
   light is now `min(what it gets with no cloud, the cloud's share)`
   (`sky.js clouded`, the shader's line the same). So a cast shadow under
   a cloud stays a shadow (2D and round 1 lit it up to the cloud's share:
   "nothing casts under a cloud" is gone), and flat ground at a low sun is
   the same with and without a cloud - a cloud's shadow shows there on
   what faces the sun only. Unit test over every quarter hour, three
   norths, seven faces, sunlit and shadowed.
3. **The running day jumped once a tick.** The clock goes on between ticks
   by the page's time, as 2D's `lighting.clock` (`view3d.js clockHour`).
   It is stepped so as not to draw more than can be seen: one step about
   every pixel a low sun's shadow tip moves (`sunSteps`: 0.3 of a tile a
   tick times the zoom's pixels a tile, at most 60 a tick, one a tick deep
   in the night when the moon stands still). By that sum a running day
   asks for about 2 frames a second at scale 6, 7 at the opening zoom
   (22), 18 at scale 60, 29 at 96 (the nearest at 700 px high); held, none.
   Measured here only as far as software GL goes (it draws 1-2 frames a
   second with the suite running beside it): every frame it drew had a new
   hour, 17 in 10 s at scale 22, 23 at 96; held, 0 of 301 frames drawn
   over a wood. Over a town the cars already have every frame drawn. The
   real frame rates were not seen.
4. **Night too dark far out.** The moon up from (0.15, 0.19, 0.31) to
   (0.2, 0.26, 0.4), and the sky's own light by night no less than
   (0.15, 0.19, 0.31) (2D's 0.085, 0.1, 0.19 was for nights lit by lamps);
   the night sky a little lighter. `round2-night-far.jpg`,
   `round2-night-near.jpg`. The picture's mean over the town at night
   17.6 -> 26.9 of 255 (noon 54.7); far out over a wood 23.1. The grid is
   drawn pale by night (`grid.js ink`, `GRID_NIGHT`), blackish by day as
   before.

The lesser ones:

- **Words over a selection**: on a dark plate, 14 px higher (clear of the
  handles); a refusal stands over the middle one of the refused tiles, not
  the run's last (`round2-road-long.jpg`).
- **After Done**: when the order had anything in it that could go up, the
  build tool's selection, its words and the preview go out of sight and
  the hint says "Ordered! Tap the ground for the next, or leave." - the
  selection comes back when it is touched (`round2-road-done.jpg`). The
  tool stays up, as 2D's. The ground tool is as it was (its selection
  stays and is quoted afresh: it did not read as a failure).
- **Trees on a mountain's dark side**: found - a tree was lit by its own
  faces alone, so with no shadow cast by the relief it stood bright on a
  slope turned from the sun. Fixed cheaply: each tree's vertices carry the
  slope it stands on (the free half of `detail`), and the shader gives the
  tree the share of flat ground's sunlight that slope gets
  (`trees.js hillShaded`): none where the ground is dark
  (`round2-mount-evening.jpg`). No new attribute, no draw call.
- Not done: Done's pale hover (older CSS, as the review says), 2D's keys
  Q, E, T, N.

Goldens: `play3d-ground.png` rewritten (5.9 % of pixels differed): the
trees on the slopes turned from the ten o'clock sun are darker now, as the
ground under them. test:3d's four are unchanged.

play3d's new checks (88 in all, were 86): "a cloud never brightens the
ground" (flat open ground, the sky all cloud against none: Morning green
66.5 -> 64.1, Evening 59.4 -> 59.4, Noon 108.8 -> 66.3) and "far out at a
low sun the trees' shadows do not stop at a line; the wood at night not
black" (straight above a wood at scale 6, Evening: the shadows take 12.7 %
of the light within 34 tiles and 14.2 % past 44, the wood as thick in
both; the old box gave nothing past 40). The night check's bound moved
with the brighter night (under 0.6 of noon, over 12).

### Differs from 2D (round 2)

- Under a cloud cast shadows stay (2D: none under a cloud), and a cloud
  never brightens.
- The night's sky light is 3D's own, brighter than 2D's.
- After Done the selection is out of sight until touched (2D: it stayed,
  quoted afresh).

### Checks on the final code (round 2)

All run here on the final code, one after another (4 cores, software GL).

| check                           | result                                                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `npm run lint`                  | clean                                                                                                                          |
| `npm run format:check`          | clean                                                                                                                          |
| `npm test`                      | shared 222 of 222, engine packages 37 of 37, isometrica 139 of 139                                                             |
| `npm run bench`                 | ran, exit 0 (141 s)                                                                                                            |
| `npm run build`                 | built                                                                                                                          |
| `npm run build:lab`             | built                                                                                                                          |
| `npm run test:3d`               | box, city, detail, detail-near ok: goldens unchanged                                                                           |
| `npm run test:contract`         | all passed (32 checks, 115 s)                                                                                                  |
| `npm run test:core`             | all ok                                                                                                                         |
| `npm run test:cities`           | all ok                                                                                                                         |
| `npm run test:traffic`          | all ok                                                                                                                         |
| `npm run test:shares`           | all good                                                                                                                       |
| `npm run test:play3d -- --prod` | all parts passed: 88 checks, 0 failed (747 s, two parts at a time)                                                             |
| `npm run test:pan3d`            | all passed (605 s): the ground's part of a frame p99 3.8-10.3 ms, worst 17.9 ms; the furthest zoom 80 calls, 430,624 triangles |

The golden was written by `test:play3d -- --prod --update` (all parts
passed, 780 s) before the run above, which compares against it.

Not verified in round 2: real frame rates of a running day and of the
wider shadow box (software GL); the look on a real GPU or a phone; the
moon's and the night grid's strength are my choices.

### Review round 2 fix

After Done the hidden selection still took the pointer: `handling()` in
`view/tools.js` now asks whether it is out of sight - then a tap anywhere
(its own tiles too) puts it there and no drag is its own, so the map pans.
Unit test `src/view/tools.test.js` (both, and the shown selection as before).
