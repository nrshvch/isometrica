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
