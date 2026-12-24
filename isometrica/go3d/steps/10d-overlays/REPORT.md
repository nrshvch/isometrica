# 10d-overlays - report

What 2D drew over the world, drawn by the 3D view: when it is shown and
hidden, its colours, widths, dashes and order are 2D's (`2D.md`, and
2D's code at `8032b30^` where that was short). 2D was run beside it for
the pictures (its game served from a checkout of `8032b30^`).

## Units: how 2D's pixels became 3D's

2D drew its overlays into the frame before it was enlarged, so a 3 px
line was 3 px at zoom 1 (a tile's edge 45.25 px face on), 1.5 px at its
furthest zoom and 6 at its nearest: a share of a tile, growing with the
ground. Dashes were cut along the line in the same frame, so they were
fixed to the ground too (a tile's edge lay 35.78 px long on 2D's
screen). `src/view/frame.js` keeps that as numbers: a width is
`px / 45.25` of a tile, a dash `px / 35.78` of a tile's edge. Where a
tile is as big on the screen as it was in 2D, a line is 2D's pixels
wide; elsewhere it scales as 2D's did.

Words: 2D's font was 16 px times its zoom, between 0.5x and 2x. 3D's
zoom range is wider, so `wordZoom` is the 3D scale over 45.25 kept to
2D's range: 8 to 32 px.

## What was built, by the brief's items

1. **The tap that hides.** `src/view/hidden.js` (the state and 2D's
   rules, `toggleLabels`), owned by the tools (`tools.hidden`). A tap on
   nothing, nothing looked at, no tool up: the grid, the city's border,
   the cities' names and the words over the buildings go. Back by the
   next such tap, a tap on a building, a tool starting, a press on
   anything of the page that is not the world (a capture listener on
   the document, as 2D's). Dragging, zooming and turning bring nothing
   back. Not saved. A tap on nothing while a building is looked at lets
   go of it and hides nothing (2D's order).
2. **Lines.** Generic: `shared/outline` (the border of a set of tiles as
   rings along tile edges), `shared/strokes` (lines as ribbons in typed
   arrays: the way across lying in the line's surface, mitred; how far
   along, for the dash), engine-three `Lines` (one batch a layer; the
   vertex shader gives a line its width on the screen and undoes the
   foreshortening of a line seen at a slant, up to 3x; under a pixel it
   stays a pixel and fades; the fragment cuts the dash by the distance
   along). `src/view/outline.js` puts a ring on the relief (each edge
   on its inside tile's top, inset; both heights at a cliff).
   `view3d/marks.js` rewritten over them: two layers - "ground" (tested
   against the depth, lifted 0.008 of a tile: under the roads' 0.02 and
   behind buildings) for the city's border, and over everything for the
   tools' marks, as 2D layered them. Per layer one draw for the fills,
   one for the lines; one more for the handles.
3. **The city's border** (`city-sim/src/ui/hold.js` `border`, ported
   from 2D's `client/cityborder.js`): white at 0.55, 3 wide, dashed 4
   on 4 off, its middle 3 inside the area's edge, on the relief; as it
   would be with what is being placed (2D's plan cache, once a frame);
   amber `rgba(255,190,70,0.9)` round what is placed or looked at that
   would stand apart; faint `rgba(255,255,255,0.25)` round parts
   already detached; put away with the tap.
4. **The tools' marks** (`src/view/tools.js`): a selection's tiles a
   line 2 wide on each tile's edge and 2D's fill (green 0.12 / 0.7, red
   0.25 / 0.7); handles their white arrow or square alone, at 2D's
   size (tip 0.11, base 0.11, half width 0.22 of a tile; square 0.11);
   the ground tool's picked tiles a white line 2 wide, three rings of 1
   px dashed [4,4] lines at 0.45, 0.25, 0.1, all on the sea's bed where
   it is shaped; the building looked at a white 2 px line round its
   footprint, and drawn once more over its neighbours; the buildings
   within 3 tiles of a selection see-through (0.2 under it, 0.4, 0.6,
   0.8: `src/view/fade.js`, `view3d/fade.js` - a small texture of
   opacities by tile read by the buildings' material, which is
   transparent only while a fade is on).
5. **The ghost** (`view3d/ghost.js`): what is being placed drawn as it
   would stand - the croft's model, a stand-in for the rest, on its
   base, turned - at 0.75, and 0.35 where it cannot go up. Drawn after
   everything on a cleared depth, a depth pass first, so it blends
   evenly like 2D's sprite and is seen over what stands in front. A
   road's run is the real pieces on the planned surfaces, joined to
   each other and to the roads there; a road beside the run that would
   change is drawn as it would become.
6. **Words** (`view3d/words.js`, now a 2D canvas over the GL one, drawn
   as 2D's `TextRenderer`): bold 16 px Courier New, black stroke 4 with
   round joins, centred. A price tag over every footprint of a
   selection ("-$8,250", red `rgb(255,64,64)`; grey `rgb(160,160,160)`
   when it cannot be paid or done); floating words rise 16 world units
   a second for 1800 ms, no fade (cost and refusals red, income green
   `rgb(96,224,96)`); money written "1,234" as 2D's. The words over the
   buildings (`src/view/labels.js`, 2D's `serviceman` refresh): what one
   goes without in red, a site's percent and an upgrade's "L3 40%" in
   white, a tile over the ground (a quarter over a site's pit), fading
   with a faded building, again every tick. A water tower's reach while
   it is placed or looked at: fill `rgba(0,160,255,0.35)`, line
   `rgba(0,192,255,0.9)` 2 wide dashed [6,4], inset 3.
7. **Keys.** N switches the day's cycle (`hold.js` `keys`). Q/E and T
   are not built: the owner, 2026-12-22, "no q/e, no top view ... all
   of this ok".

From 10e's review:

- **Reopens where left.** `city-sim/src/ui/session.js` `keepCamera`
  writes the save's view (`core.persistence.setView`: `at` the tile
  under the middle of the screen as 2D wrote it, `yaw` the free yaw,
  `turns` 2D's nearest quarter) 300 ms after the camera rests and when
  the page is hidden (`visibilitychange`, `pagehide`); `openWhereLeft`
  reads it on attach (`yaw`, or for a save of 2D's `225 - 90 * turns`).
  The tilt stays in the browser as 10e kept it, now also saved on the
  page being hidden. A generated town's save already holds a view (2D's
  citygen wrote one), so a new town opens there rather than over the
  middle of its buildings - as 2D's did.
- **A twist does not tilt.** `view3d/input.js`: the tilt comes only
  from what both fingers go up or down together since they came down
  (the less of the two; nothing when they go opposite ways), and is set
  from where the fingers found it, so nothing builds up at a cap.
- 10e's report said 2D kept nothing of the camera; corrected there.
  `2D.md` said neighbouring tiles' 2 px lines made 4 px inside a
  selection; they are drawn twice in the same 2 px band. Corrected.

## Measured (play3d, software GL, 640x400, seed 9)

Straight down, the frame with the marks against the frame without.

| What                             | Wanted                    | Measured                 |
| -------------------------------- | ------------------------- | ------------------------ |
| Border width, 32 px a tile       | 2.12 px                   | 2.04 px                  |
| Border width, 54.9 px a tile     | 3.64 px                   | 3.33 px                  |
| Its middle inside the edge       | 2.12, 3.64 px             | 2.17, 3.61 px            |
| Dash and gap together            | 7.16, 12.29 px            | 7.44, 12.88 px           |
| Share of the line drawn          | 0.5                       | 0.53                     |
| Its colour over grass (22,42,23) | white at 0.55             | (150,159,150) = 0.55     |
| Ground tool's line, 54.9 px      | 2.43 px, on edge          | 2.38 px, 0.03 px off     |
| Build tool's line, 54.9 px       | 2.43 px, on edge          | 2.35 px, 0.10 px off     |
| Build tool's fill                | green at 0.12             | (54,102,34)->(65,114,38) |
| Blocked fill                     | red at 0.25               | (68,80,70)->(107,85,77)  |
| Reach fill                       | blue at 0.35              | (48,97,32)->(31,119,110) |
| Price tag, 54.9 px a tile        | 16 x 1.214 = 19.43        | 19.43 px                 |
| Ghost                            | 0.75 / 0.35               | 0.75 / 0.35 (materials)  |
| Reopened                         | 37777.5, 30109.5, yaw 100 | the same                 |
| Twist of 30 degrees at tilt 30   | tilt 30                   | 30 (and 50 stays 50)     |

The nearest zoom on a 640x400 canvas is 54.9 px a tile, so the second
zoom is that and not 64. The widths come out 4-9% under the number
asked for (the sum of a line's cover over its fullest pixel); within
the half pixel the check allows, cause not looked for.

Draw calls: a town near 22-27, far 95-107 (bounds 42 and 130), as
before with the border's two.

## Pictures

Seven panes each: the border, hidden by a tap, a building looked at,
the ground tool, a road, a croft, a water tower.

- `near-2d.jpg`, `near-3d.jpg`: 2D at its zoom 1 (3x), 3D at 45.25 px
  a tile, yaw 225, tilt 30.
- `far-2d.jpg`, `far-3d.jpg`: 2D at its furthest (1x, zoom 0.5), 3D at
  22.6 px a tile.
- `opening.jpg`: the game as it opens (17 px a tile).
- `blocked.jpg`: a croft where it cannot go up: 0.35, red tiles.

The towns differ (2D's generator at that commit made another from the
same seed).

## Differences from 2D left for the owner

1. **Everything is thinner and smaller at the opening view.** Not a
   difference in the overlays: 3D opens at 17 px a tile, further out
   than 2D could go (22.6). The border there is 1.1 px, a tile's line
   0.76 px (drawn a pixel, fainter), words 8 px (2D's smallest). At
   2D's zooms they are 2D's sizes. Either the opening zoom or a floor
   on the widths is the owner's call.
2. **Words do not shrink below 2D's smallest or grow past its largest**
   (8 to 32 px), where 3D zooms further both ways.
3. **Fills are drawn before all lines of a layer.** 2D stroked and
   filled tile by tile; where a later tile's fill overlapped an
   earlier tile's line the result differs by a few levels of colour.
4. **A water tower's reach and the tools' marks are over everything**,
   as 2D's layers put them; in 3D that means over a tall building's
   walls too, where 2D's flat sprite had less wall to cross.
5. **The ghost has no snow and no parked cars**, and the stand-in
   buildings ghost as stand-ins (no time on placeholders).
6. **Roads beside a planned run are redrawn as ghosts at opacity 1 over
   everything**, not in place under what stands in front.
7. **The building looked at is drawn again over its neighbours** as
   2D's was; in 3D a neighbour in front of it is covered whole.
8. **The buildings round a selection fade per pixel by the tile under
   it**: a roof overhanging a neighbour's tile fades with that tile.
9. **Words over a building sit a tile above the ground**, 2D's number;
   inside a 3D building taller than that they are still drawn (words
   are over everything), but look lower on it than on 2D's sprite.
10. **Other cities' names are shown** (2D's city-sim showed none; kept
    from before this step), put away by the tap, and a tap on a name
    is not a tap on the hall.
11. **Not built:** town limit signs where a road crosses the border and
    the one-way arrow on a road's preview (road models: another
    builder's part); the preview grabbed by its roof; 2D's "Another"
    (shuffle) button; Q/E and T (the owner's word).
12. **The hint under a tool names the price** ("... resize! $8,500");
    2D's did not. From 10b, left.
13. **Pixel-art-specific, not replicated:** 2D's lines were drawn into
    the unenlarged frame, so at its nearest zoom a 3 px line was 6
    blurred screen pixels of 3 frame pixels; 3D draws it 6 sharp.

## Not verified

- On a GPU or a phone: everything was drawn by software GL in headless
  Chromium. The lines' shader uses `fwidth` (WebGL 2).
- The amber and the faint borders (APART, DETACHED) are ported and
  linted, not played: no check founds a part that stands apart.
- The reach of a tower looked at (the placing one is checked).
- The words over buildings but a site's percent ("no water" and the
  rest are unit-tested, not seen in the game).
- The border and marks across a cliff or under water, beyond the unit
  tests of `view/outline.js`.
- `pagehide` / `visibilitychange` saving: the code path is the one the
  300 ms timer runs, which is played; the events themselves are not.
- `test:pan3d` was not run (the brief's word).

## Checks

Run from the checkout's root on the shared machine (timings are not
evidence):

- `npm run lint`, `npm run format:check`: clean.
- `npm test`: shared 259, engine 46 (5 new for `Lines`), isometrica 248
  (new: `frame`, `outline`, `hidden`, `fade`, `labels`; `shared/outline`
  8, `shared/strokes` 9). `shared/interest`'s wandering-observers test
  ran over its 5 s limit in two of four runs while other builders'
  browsers were running, and passed alone and in the last full run; it
  is not touched here.
- `npm run bench`: 25 files (new: `outline`, `strokes`).
- `npm run build`, `npm run build:lab`: built.
- `npm run test:3d`: 5 scenes, no golden moved.
- `npm run test:contract`: all passed.
- `npm run test:play3d -- --prod --jobs=2`: all parts passed, 132
  checks; 20 of them new ("10d."), in `city-sim/tools/play3d/overlays.mjs`
  (run after the tools' scenarios; `-- --overlays` runs them alone), the
  twist in `play3d.mjs`, reopening and the words in `play3d/tools.mjs`.
  A twist of 30 degrees and back to 15: tilt 30 -> 30, and 50 -> 50.
- `npm run test:pan3d`: not run.

The golden `play3d-ground.png` moved by 1.14% of its pixels: the
border, solid and 1 px before, dashed and inset now; looked at, nothing
else differs.

Checks changed because the game now does what 2D did: a tap on nothing
in `handed.mjs` and `play3d.mjs` hides the overlays, so they are shown
again before the grid is measured; "a town, the camera over it" looks
where the save's view says (a generated town has one).

## Review round 1 fixes

What `REVIEW.md` found, and what was done. Before pictures are the
review's (`review-*.jpg`), after pictures taken at 1000 x 625, seed 9.

### Must fix

1. **Cars and animals vanished while something was placed**
   (`review-vanish.jpg` -> `after-vanish.jpg`). The ghosts' depth pass
   cleared the depth at the end of the opaque pass, so every see-through
   thing drawn after it (the faded buildings, the roads) lay over all
   else. The pass is now in the transparent list, after all of it by its
   order; `view3d/ghost.js` says what must be drawn before what. Checked
   with a selection among farms: cows, sheep, cars, trees, water and the
   words stay.
2. **The border over trees and buildings** (`review-border-over-trees.jpg`
   -> `after-border-under-trees.jpg`). The same cause, and more: the
   border is now part of the ground - drawn straight after the ground and
   its water and before everything that stands on it (engine-three
   `Lines` `ground`, `marks.js` `GROUND_ORDER`), so whatever stands there
   covers it, ghost or no ghost.
3. **A building looked at was a slab without its line**
   (`review-looked-at-slab.jpg` -> `after-looked-at.jpg`). The copy drawn
   over everything is gone: the building as it stands, its animals with
   it, the white line over everything. The LEDGER row is now `differs`
   (2D's copy was a sprite).
4. **A tap missed the building** (`review-barn-tap.jpg` ->
   `after-barn-tap.jpg`). `Tools#click` now takes the ray against what
   stands before the ground: `shared/raybox` (a ray against boxes, a box
   cut by planes; 9 tests, a bench: 5 us a ray against 400 boxes),
   `view/solids.js` over it (a farm or croft its generator's own boxes,
   roofs under their slopes, turned as it stands; a stand-in its walls
   and roof; the concrete under one on a slope), `view/stands.js` the
   numbers the view and the pick share (`MODELS`, `lookOf`, `storeys`,
   moved out of `view3d/buildings.js`, which re-exports them). A new
   play3d check taps points where a building's own triangles are the
   nearest thing drawn, in two poses, three in four by mouse and one by a
   finger: the numbers are under Checks.
5. **The border missing over water** (`review-border-water.jpg` ->
   `after-border-water.jpg`). A mark not asked under water lies on the
   water as it is drawn (`view/outline.js` `SEA`, 0.3 of a step), not at
   height 0 under it.

### Should fix

6. **Sinking into slopes.** The ground's lines are tested against the
   ground's depth from 0.15 of a tile nearer the eye (the same pixel, so
   nothing floats). On 27 sloped stretches of the border, two sides each,
   the ground alone drawn: 0.4% of the line's pixels hidden on average,
   3.3% at worst; without the pull 8.7% and 20.4%.
7. **A building gone stays looked at.** Let go of each tick once the
   world's building on its tile is another (2D `refreshInfo`).
8. **The border ignored the light** (`review-night.jpg` ->
   `after-night.jpg`). Lit as flat ground is - the ambient and the sun on
   what looks up, no brighter than white - so it is dim by night. Tool
   marks and words unlit, as 2D's layers over the lit ones.
9. **Differences not in the report.** Words float over the middle of a
   footprint; what went up floats its cost (it did not at all: the
   LEDGER's `same` was wrong), a site's from a tile up; a storey more
   floats its cost; a building stays looked at after Fire up and after a
   storey more, without the reach it no longer has; a road beside a
   planned run is shown in place, opaque, not as a ghost; a one-way
   road's hints are 2D's. The Turn button: 2D showed none where the
   road's toggles are (`canRotate(!roadTools && ...)`), so 3D's is 2D's;
   the LEDGER row is `same` now.

### The opening

It opens with a tile 45.25 px on screen whatever the window, 2D's zoom 1
(`OPENING_SCALE`; measured 45.25 at 640 x 400, 844 x 390, 1000 x 625 and
1920 x 950: `after-opening-1920x950.jpg`), and the border is never drawn
under 1.5 px, 2D's at its furthest zoom, nor fainter for being thin.
play3d's checks written at the old opening (40 tiles off) set that
scale themselves now; pan3d sets it before it measures (not run).

### Left for the owner

- **After Done the selection goes out of sight** ("Ordered!"); 2D's
  stayed. Not changed: step 10b's second review round made it so on
  purpose (quoted over what it had just put there it stood red, as if
  the order had failed), and the LEDGER has the row as `differs`.
- **A stand-in's chimney and roof unit are not in the pick**, nor a
  round thing's shape (its box is): a tap on one may go to what is
  behind. Stand-ins were not given more than picking needs.
- **The zoom is not kept on reopening**, nor was 2D's.
- Still missing, as before: town limit signs, the one-way preview
  arrow, "Another".

### Checks (round 1 fixes)

On the shared machine, from the checkout's root:

- `npm run lint`, `npm run format:check`: clean.
- `npm test`: `shared/interest`'s wandering-observers test ran over its
  5 s limit in the full run (the machine: other builders' browsers) and
  stopped the chain; alone with a longer limit it passed (7 of 7), and
  the rest run by workspace passed: shared 271 of 272 in the full run
  (the one above), engine 48, isometrica 284. New: `shared/raybox` 9,
  `view/solids` 9, `Lines` 2 more, `outline`'s water.
- `npm run bench`: 26 files (new: `raybox`).
- `npm run build`, `npm run build:lab`: built.
- `npm run test:3d`: 5 scenes, no golden moved.
- `npm run test:contract`: all passed.
- `npm run test:play3d -- --prod --jobs=2`: all parts passed. New
  checks: "it opens with a tile 45.25 px on screen" and "a tap on a
  building drawn picks it, by mouse and by a finger": 102 taps (77 by
  mouse, 25 by a finger; 45 on farms and crofts, 57 on stand-ins), 101
  right, 1 a neighbour, none nothing, none hid the overlays. Its bound
  is 90% right of each kind and none hiding: the boxes are not the
  drawn triangles (a round thing's corner, a stand-in's chimney), and
  the review's 144 of 352 is far under it. The taps keep to the band of
  the canvas clear of the screens' panels.
- `npm run test:pan3d`: not run.

The golden `play3d-ground.png` moved by 0.58% of its pixels and was
written again: the border alone, now under the trees and lit; looked at.

## Review round 2 fixes

### The line round a building looked at (must fix)

2D (`client/serviceman.js` `raise`): the white line round the lot over
the neighbours and any reach, then the building drawn once more over
the line. So the line is hidden only by its own building, never by a
neighbour in front. Done so:

- The line lies at the height the lot stands at: the building's own
  surface, or the highest corner of the ground under it - the base the
  view stands it on (`view/solids.js` `lotHeight`; `view/outline.js`
  `cornersOf` and `rings` take `lots`). `view3d/marks.js` gets the lot
  of what stands on a tile from the view.
- It is covered by its building: a new set of lines, `covered`
  (`style.layer`), drawn after the ghosts' depth pass. The tools give
  `ghost("looked")` the building at opacity 0, which draws its depth
  alone once the world's depth is forgotten (`view3d/ghost.js`), and the
  line is tested against that from 0.1 tile nearer the eye, so the lot's
  own lawn does not swallow it. No neighbour hides it. A site, or a
  block a storey more is going up on, has nothing to cover it with and
  keeps the line over everything, as 2D's had no copy.
- The copy takes the building's own look (`standing(..., look)`), so
  the depth is of the houses that stand there.
- Other marks on a standing building's lot: a tile's own mark (a tool's
  red tiles over a building in the way) lies on the lot's top too. An
  area's outline (a tower's reach, a border, the ground tool's
  selection) stays on the ground all the way: it is not a lot's. The
  fade draws no line of its own (it is the buildings' opacity).

Measured by the new play3d check, "the line round a building looked at
on a raised lot", on six farms and crofts of seed 9's town that stand
on sloping ground, from two sides, a tile 45.25 px: every pixel of the
line within 2.5 px of the lot's edge at its height (the furthest 2.16:
the line's half width, 1 px, its rim and a pixel's corner), 0 to 5 of
400 to 730 pixels over the building's own triangles (its rim), 73% to
104% of the edge's length drawn (the rest behind the building).
Picture: `after-outline-raised-lot.jpg`.

### The line's middle, the tap by the bar

The middle of a tool's line was the weighted middle of every pixel
within 8 px of the edge once the tint's change was taken off. What is
left beside the line after that - the ground's grain under the tint, a
few levels a pixel, on the tile's side only - pulls it: 3% of the
line's fullest over 8 px is 0.4 px. It differs run to run because the
ground under the tile does (the place the tool finds, the shadows by
the clock). Now only pixels a tenth of the line's fullest and more
count. The check prints both: in three runs -0.049, -0.045 and -0.038
with it, where the old way gave 0.108 and 0.293 on the same pixels of
the last two (a ground tool's line, no tint: -0.025 both ways). The
bound stays 0.4.

The tap check's points are in rows y 168 to 264 of 400: 80 px and more
over the tap that went to the City button (at y 344), and under the top
panels.

### GL warnings

play3d's "no console errors" now fails on a console line of any level
with `GL_INVALID_`, `GL_OUT_OF_MEMORY`, `WebGL: `, `GL ERROR` or
`CONTEXT_LOST` in it. None in the runs below.

### The merge

`origin/claude/beautiful-pasteur-4f8cho` (6540cf2, then 97eb222: notes and patches only) merged into
`fix10d`. Only the golden conflicted (theirs taken, then drawn again);
`view3d/buildings.js` merged without one - the models' round 3 did not
touch the numbers moved to `view/stands.js`. Looked at for breaks in
meaning, none found:

- the border's light reads `lights(sky).ambient` and `.sun`, both still
  there;
- the ground's cast map draws only what is on its own layer
  (`castmap.js` `CAST_LAYER`): no mark, no ghost, and the ghosts' depth
  clear does not run in it;
- nothing of this step holds an `InstancePool`'s mesh across `grown`.

For the owner: a cloud's shadow does not dim the city's border (it is
lit as open flat ground is everywhere); the ground under it is dimmer.
(No longer so: Review round 3 fix.)

### Checks (round 2, the merged tree)

- `npm run lint`, `npm run format:check`: clean.
- `npm test`: passed in one run, no timeout: shared 275, engine 49,
  isometrica 288 (new: an outline round a lot, `lotHeight`).
- `npm run bench`: 26 files.
- `npm run build`, `npm run build:lab`: built.
- `npm run test:3d`: all scenes ok, no golden moved.
- `npm run test:contract`: all passed.
- `npm run test:play3d -- --prod --jobs=2 --update`, then plain: all
  parts passed both times, 163 ok lines, none failed.
  The golden was drawn again (the light step's clouds and this step's
  border in one picture) and looked at.
- `npm run test:pan3d`: not run.

## Review round 3 fix

### The city's border takes the ground's shade (should fix)

- engine-three `Lines` has a `lit` option: a Lambert material with the
  ribbon and its dash put into three's own chunks, a normal a vertex from
  `shared/strokes` (the surface the line lies in). Shadows are asked at
  the ribbon's own place, not at the one pulled nearer the eye.
- The `ground` layer's lines go through `view3d/sky.js` `lit`, the hook
  the ground's material uses: slope, the sun's map, the ground's depth
  map, the relief's field, clouds, fog. The flat light `marks.js` set is
  gone. Tool marks and words are not lit.

New play3d checks compare the line's light with the ground's beside it,
in shade over in light (`step` 1 is in step; bound 5%, the pixels'
middle half within 10%, 200 pixels at least):

| Where                          | pixels | ground | line  | step  | before       |
| ------------------------------ | ------ | ------ | ----- | ----- | ------------ |
| under a cloud                  | 321    | 0.536  | 0.531 | 0.997 | 1.575        |
| a mountain's shadow, from noon | 2403   | 0.400  | 0.405 | 1.017 | (no reading) |

On the build before the fix both checks fail; the second finds none of
the pixels it looks for there, so it has no number for before. Picture,
before on the left (near the town, under clouds, in a mountain's shadow
at 20 h): `after3-border-shade.jpg`.

### CI: `test:play3d` red on a slow runner

- The golden 0.245% off: stale since a merge. Drawn again: 1150 pixels
  (0.449%) differ from the old one, in three wheat fields and along the
  border.
- "words" income null: the word's 1.8 s were over within two of the
  runner's frames. The check now holds and moves the page's clock.
- "10d. reloaded" at an older pose: a race in the check (800 ms slept,
  the camera is kept 300 ms after its last frame), now waited for. Under
  it a small real loss: a move no frame had drawn yet when the page went
  away was not kept. `session.js` now keeps the camera as the page is
  hidden or unloads, always.
- "animals" moved 0: their time goes on 100 ms a frame at most, and 12 s
  by the wall were a few frames. The check steps them itself, and asks
  that frames step them too.

The same kind found and cured: quick finger taps read as a double tap;
the tilt's drag started on the top bar once the funds had grown wide;
waits of 60 and 90 s too short for a slow page; the frames counted while
the animals' pool grows. `--overlays` did not reach the seeds'
processes and ran everything.

Time: nearly all of CI's 2070 s was frames drawn in software and not
looked at (farm levels 644 s, taps 403 s). The checks now settle without
drawing, and look for a road's place in one question to the page instead
of one a frame. No check dropped.

`--slow=<n>` slows the page's processor. At 4 times, three runs side by
side: seed 1 in part passed; seed 9's play and tools passed after the
tilt's drag and the waits above were cured. At 6 times the page did not
open within the 90 s then allowed; not tried again.

### Checks (round 3 fix; other work ran on the machine)

- `npm run lint`, `npm run format:check`: clean.
- `npm test`: shared 275 of 277, `interest` and `tileray` each one test
  over its 5 s; those two files alone with `--testTimeout=30000`: 16 of 16. Engine 50, isometrica 290.
- `npm run bench`: 26 files. `npm run test:3d`, `npm run test:contract`:
  passed, no golden moved.
- `npm run test:play3d -- --prod --jobs=2 --update`, then plain: all
  parts passed both times, 168 ok lines each.
- Not run: `npm run test:pan3d`; CI itself.

## Review round 4 fixes

Three play3d checks that had come to prove less, mended. Each was run
against a build broken on purpose (the farms read once only; the camera
kept after 1500 ms and saved every 20 ticks; the worker asked for ground
60 tiles round) and failed there.

- The farms read again by the view itself (`tools.mjs` `animalsRead`): the
  camera 200 tiles off and back, the page's clock held and moved on 1000
  ms through the view's own frames, `read` never touched. Let go of far
  off, none out at once on return, out after it. On the broken build the
  farms are never let go of, and the checks that force the read pass.
- The camera at rest: kept within 500 ms of its last frame (300 is its
  own), asked by a timer of the page's set after the keeping's, so a slow
  page delays both alike; in the save within 5 of the world's ticks. The
  wall clock is a hang's guard only.
- Opening (the start, reloaded, a new town): the time is printed, 300 s
  stays as the guard, and the work is bounded: chunks in sight (3 to 4,
  bound 8), each meshed once, blocks of ground from the worker (7 to 13,
  bound 24), its answers (3 to 9, bound 18) - the same at 1, 4 and 8 times
  slower. No bound on frames or ticks: fewer frames go by the slower the
  page (37, 26, 24), and the world's clock is the wall's. So the same work
  done slower does not fail; it shows in the printed time.
- The catalogue: at most 30 frames from the press to its cards (2 to 8
  measured, at 1 and 4 times slower), the time printed.
- Found on the way, round 3's: the border's white is asked in clear
  light, and a cloud drifting over the line, lit since round 3, failed it
  in one run. Measured with no cloud now; with the sky wholly clouded by
  hand it passes so and fails without.
- Also found, with `--overlays` alone at 4 times slower: the only word
  "a press on the screens brings them back" looks for is the site's just
  laid, which was built, its word rightly gone, before it asked. The world
  is held from the laying to the end of that check.

Checks (other work ran on the machine): lint and format clean. play3d on
the production build: `--prod --jobs=2` plain, seeds 9, 1, 14, all parts
passed (before the last item above); with it seed 9's tools plain and
`--slow=4`, and `--overlays --slow=4`, passed. Seed 1 `--brief --slow=4`
passed before the last two items, which it does not run.
