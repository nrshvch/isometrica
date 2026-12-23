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
