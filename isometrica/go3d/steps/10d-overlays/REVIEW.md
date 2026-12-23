# 10d-overlays - review (commit 37c8420)

**FAIL.** Most of it is 2D's: the tap's rules, dashes, colours, tags, ghosts, amber and faint lines, handles, reopening, the twist. But looking at a building or placing one near others visibly breaks the picture, and a tap on a building often hides the overlays. Played on seeds 9, 1, 14 at 1000x700 beside the running 2D game (8032b30^).

## Must fix

1. **Cars and farm animals vanish while something is placed near buildings**; only their shadows stay (`review-vanish.jpg`). Cause, proven: `view3d/ghost.js:42`, the depth-only material is not `transparent`, so it draws at the end of the opaque pass and its `clearDepth` comes before the transparent things: the faded buildings and roads (`fade.js`) then draw over all else. With `depth.transparent = true` set in the page the cars and animals came back. 2D kept them.
2. **The city's border is drawn over trees and buildings** whenever a ghost is up, so also when a building is only looked at (`review-border-over-trees.jpg`). Same cause. 2D: under them (layer 1).
3. **A building looked at shows as a slab without its white line** (`review-looked-at-slab.jpg`, 2D left). The raised copy brings its foundation's walls, cutting across the road and neighbours, and covers the line: 8-19 px of 640-790 left on 8 farms and crofts. Its animals go too. 2D: a clear white line, no walls.
4. **A tap on a building often misses it, and now hides everything.** `Tools#click` picks the ground behind (`tileAt`), not what is drawn. Of 352 taps on drawn buildings (seed 9, 45 px a tile, tilt 30): 144 right, 109 a neighbour, 99 nothing. A tap on a long farm's red barn puts grid, border and words away, by mouse and by finger (`review-barn-tap.jpg`). 2D picked by the sprite (`buildman.pickBuilding`): 7 of 7 right. The picking is older; the hiding makes it look broken.
5. **The border is missing over water** (`review-border-water.jpg`: as is, depth test off, from above). `marks.js` lifts it 0.008 of a tile; the sea is drawn 0.075 up (`chunkmesh.js` SHORE_WATER 0.3 x STEP). 2D's rode the water. Shown with a set of tiles laid across the coast in the border's own style.

## Should fix

6. **On sloped tiles the border sinks into the ground**: dashes taper to nothing, even from above. Trees and buildings off, 24 spots on seeds 9 and 1: 2-17% of it hidden, about 7% on average. 2D: "never broken on a slope".
7. **A building that is gone stays looked at.** A croft looked at, then burnt and blown up (sent as commands): it still stands whole among the rubble, its panel at 100% (`review-gone-still-looked-at.jpg`). 2D let go of it each tick (`serviceman.refreshInfo`).
8. **The border ignores the light**: bright at night and in shade (`review-night.jpg`). 2D lit layers 0-4, the border with them: barely seen at night.

## The owner's complaints, at the view the game opens on

- "disappears on tap": answered, but for 4.
- "dashed ... thicker than the grid": answered at 2D's zoom; thin at the opening in a small window. The report's 17 px a tile is a 500 px high window. 3D opens at a fixed distance, so it goes by the window's height: 13 (844x390), 24 (700 high), 29 (390x844), 33 (1920x950), 45 (1300 high). The border is then 0.9, 1.6, 1.9, 2.2, 3 px (`review-opening-1920x950.jpg`: seen, dashed, slight). 2D opened at 45.25 everywhere: 3 px.
- tools' tiles "similar, not dashed, filled in": answered.

**Recommendation:** open at 2D's 45.25 px a tile whatever the window, and never draw the border under 2D's smallest, 1.5 px (words already stop at 2D's smallest). Leaving it risks "1 pixel" again on a laptop or a phone held sideways.

## Checked and right

- Tap on nothing hides; the next tap, a press on a panel and a tool starting bring it back; drag and wheel do not; with a tool up it does not hide; with a building looked at, the first tap only lets go.
- Border while placing: amber round what stands apart, faint round what already does, amber when that is looked at. "cut off" and a site's percent over buildings.
- Handles pulled by mouse and by finger; a road's run over a slope; red where refused; the ghost turned; rings at the coast; a pump station's reach.
- Reopened at the same place, yaw and tilt, also when reloaded 60 ms after moving. Fresh: tilt 30, yaw 225. Twists at 30 and 50, and round a held thumb: the tilt does not move; both fingers down 60 px: 50 to 68.
- Draw calls, seed 14: 34 near, 54 opening, 93 far; the border is one of them.
- `shared/outline`, `shared/strokes`, `Lines`: tests and benches there, nothing of a package in shared; `src/view` imports no view. 318 unit tests and lint pass.

## Differences from 2D not in the report, for the owner

- 1-8 above. The zoom is not kept on reopening (nor did 2D's save hold it).
- After Done the selection goes away ("Ordered!"); in 2D it stayed for the next.
- Read in code: a one-way road has no Turn button nor its own hints; a storey more floats no cost; after "Fire up" or an upgrade the building is let go of (2D kept it looked at); floating words stand over a footprint's first tile, not its middle; a road laid again shows as a ghost, not in place.
- The report's 12, and its three not done: town limit signs (2D's seed 9 town had two), the arrow on a one-way preview, "Another".

## Not checked

A phone or GPU; 2D's widths measured in pixels (compared by eye, `near` zoom only); a word's rise; "no water" words; a border on a cliff (none near); founding a city; double tap; play3d, contract, 3d and pan3d suites and the benches (not rerun).

## Round 2 (commit 39d7920)

**FAIL, on one point.** Round 1's findings are fixed but for the look of a building looked at, which its fix changed into another fault. Replayed on seed 9 beside 2D; picking and slopes on seeds 1 and 14 too.

### Must fix

1. **The white line round a farm or croft runs across its houses** (`review2-outline-on-raised-lot.jpg`, 2D left). It is laid on the ground's relief, which is buried where the lot is levelled up on its concrete, and drawn over everything (`marks.js`, `over`, no depth test). So its back edge crosses the barn's roof and its front edge crosses sheds and the yard, 9.8 px off the lot's edge at 45 px a tile; which croft was chosen is hard to tell. In seed 9's village 37 of 48 farm lots stand on such ground. 2D: the line follows the foot of the lot in front and is hidden behind the building. Suggested: lay it round the lot's own top, or its foot, and let the building looked at cover its far side.

### Fixed, checked

- **Nothing vanishes** with a croft's ghost, a road's run, a selection, a building looked at: cars, cows, sheep, trees, words, shadows stay, and the sea behind a ghost (`review2-nothing-vanishes.jpg`). Car pixels with a road tool up and without: 1439/1439, 1503/1502, 1733/1730, 2584/2521. The 0.75 and 0.35 ghosts read.
- **Border**: under trees and buildings; on the sea (`review2-border-water.jpg`); 10 spots a seed, tilts 30 and 88, ground alone drawn: 99.2% or more of it seen everywhere. Dim at night, clear by day.
- **Let go of** when blown up; kept after Fire up and after an upgrade.
- **Picking**, points on drawn buildings, building picked: seed 9 tilt 30 414 of 430, tilt 55 576 of 582, tilt 88 643 of 650; seed 1 637/668 and 611/628; seed 14 584/605 and 631/644. Most misses looked at lie on a lot's edge. Seven real taps, by mouse and finger, right; 14 taps on ground between buildings picked nothing. A tree in front picks the building behind, as in 2D. A tool among tall buildings took the ground tile under the pointer.
- **Opening**: 45.25 px a tile at 844x390, 390x844, 1000x700, 1920x950, 2D's zoom 1. The border reads as 2D's, no longer "1 pixel" (`review2-opening-2d-3d.jpg`). Furthest zoom at 1000x700 still 8 px a tile, 95-101 draw calls (93 on seed 14 in round 1).
- **Costs** float on a build (a tile up), a road and a storey more, over the footprint's middle. A road beside a run is drawn in place, joined (`review2-road-run-joined.jpg`).

### The tap at 104,344 (640x400): not a fault

The point is 6 px left of the City button (110-215). A mouse there reaches the canvas and later taps work. A finger is moved by Chromium to the nearest button: City opens, and its screen covers the world. `elementFromPoint` knows nothing of that. The bar's CSS is unchanged from 2D. The check should keep a finger's width off the bar.

### Differences from 2D, for the owner

- The line above. No raised copy of the building looked at (the builder's choice; the LEDGER has it as `differs`).
- **After Done the selection hides.** Recommend keeping 3D's: "Ordered!" is clear, and by step 10b's review a selection kept there stood red, as if the order had failed. The cost is one more tap for a row of houses.
- Zoom not kept on reopening (nor in 2D); town limit signs, the one-way preview's arrow, "Another" still missing.
- Round 1 was wrong on one thing: 2D has no Turn button for a one-way road either.

### Not checked

A phone or GPU; a tap on a moving car; the cost words caught in a picture as they float (read from the calls); night beside 2D again; a border behind a sharp ridge (by the code only one thinner than 0.15 of a tile could let it through); the suites, lint and benches (not rerun).

## Round 3 (commit 14cdf41, the merged tree)

**PASS.** The line round a building looked at is right, and rounds 1 and 2 still hold with the light step in. One should-fix, not worth holding the step for.

### The line round a lot

- Farms and crofts, every kind in seed 9's village (31 poses, four sides, tilts 30, 45, 65) and four each on seeds 1 and 14: no pixel over 3 px from the lot's edge at the height it stands at (furthest 2.6). 0 to 6 of 470 to 1450 pixels lie on its own houses, once 13 of 1085 (`review3-outline-four-sides.jpg`).
- Village lots are raised one step at most. A croft I built on a 3-step slope: right too, as a site and finished (`review3-outline-steep-lot-site.jpg`).
- A site and a block gaining a storey: over everything, as 2D. A tool's red tiles lie on the lot's top (`review3-storey-more-red-tiles.jpg`). Nothing left after letting go.

### Should fix

1. **The city's border takes no shadow.** Under a cloud the ground falls from 113 to 43 (0-255) and the line only from 166 to 128, so it stands out more there; the same on a mountain's dark side (`review3-border-under-cloud.jpg`, `review3-border-mountain-shade.jpg`). 2D lit the border's layer with the ground (`lighting.js` 293-300), and its dashes darken in shade. It should take the cloud and the relief's shade as the ground under it does. It reads well meanwhile, and is dim at night.

### Still holds

- Nothing vanishes with a ghost by the sea, on a steep hillside, among trees; the border on the sea, on slopes, under trees; a ridge hides its far side.
- Picking: seed 9 414/430 (tilt 30), 519/525 (tilt 55); seed 1 637/668; seed 14 584/605: 95-99%.
- Tap hides, the next brings back, by mouse and finger; a tool starting brings back. Opening 45.25 on seeds 1 and 14; reopened at the same place, yaw and tilt.

### Differences from 2D, for the owner (the step's list)

- The border and shadows, above.
- A building looked at is not drawn over its neighbours, only its line: behind a taller house you see the line cross that house, and now and then a short piece of it alone on a roof.
- After Done the selection hides ("Ordered!"); recommend keeping it.
- Still missing: town limit signs, the arrow on a one-way preview, "Another".
- As 2D, no change asked: a building finished while looked at keeps the line across it until tapped again; the zoom is not kept on reopening.

### Not checked

A phone or GPU; a sheer cliff beside a ghost (the steepest found was a 6-step tile); a burning building's line; the suites, lint and benches (not rerun).
