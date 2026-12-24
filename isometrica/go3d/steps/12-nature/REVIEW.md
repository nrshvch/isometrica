# 12-nature - review

## Round 1 (commit e1b3668)

Verdict: **FAIL**. The kinds, their places, the bears, felling, saving,
light and picking are right, and a wood at the opening zoom is a wood. Three
things would be called wrong at a glance: the snow, the dust, and the switch
to the far level.

Judged on the models page (38 kinds and stones, eight yaws at two tilts near,
eight yaws at the middle and far levels, and under snow), in the production
build on seed 9 (1000 by 640) with counts on seed 1, and beside 2D itself at
the same tiles, run from its last commit.

### Must fix

1. **Snow on trees is white spots, then dark holes** (`review1-snow.jpg`:
   2D left, 3D right, the same tiles; the last row 3D at the nearest zoom).
   Seed 9, yaw 225, tilt 30.
   - At 34783, 13726 (little snow), at 45 px a tile, spruces are green cards
     with round white blots; at 90 px a tile it is a cow's hide.
   - At 39783, 13326 and 39283, 11726 (all of it) they are white cards with
     round green holes, tips often green, and hardly told from the ground.
   - 2D has the same share by the same sums, but in clumps two or three
     pixels across, broken again by the shading of each needle: frost on
     branches. Here a clump is about an eighth of a tile, hard-edged, and a
     spruce's flat side takes it evenly from tip to foot, so nothing lies on
     anything. Broadleaf crowns do the same on the models page.
   - Wanted: the same share, laid where snow lies - on top of each tier and
     each tuft and running down to a ragged edge, the lower edges and
     undersides green; or 2D's finer grain. At 20 px a tile and out it is
     right already.
2. **Fresh dust is a string of beige balls** (`review1-dust.jpg`: a blast 0.3,
   0.5, 0.8 and 2.3 s after the first trees land, then two moments of a clearing).
   House at 37743, 30117, yaw 225, tilt 35, 70 px a tile; the clearing at
   37777, 30122, 75 px. For about the first second each puff is an opaque
   round lump the size of the stones beside it, with a crisp rim, five in a
   row along each trunk; only by two seconds is it dust. Its numbers are
   2D's (5 units wide, 0.9 thick), but there a puff was a ragged dithered
   picture. It needs to come out soft or flat and wide, or many small ones
   run together.
3. **The switch to the far level is seen, and broadleaf trees go out at it**
   (`review1-switch.jpg`: middle level left, far right, camera held;
   `review1-levels.jpg`: near and far from eight sides).
   37951, 30222 and 37784, 30119, tilt 40, 13.6 px a tile.
   - The far broadleaf crown is a slanted wedge on a spike: from most sides
     it leans, no two sides alike, and it is smaller and darker than the
     middle one. Pixels as light and yellow as a birch's or an ash's leaves
     fall from 2164 to 709 in the one wood and from 4353 to 2098 in the
     other: the light trees that break up a spruce wood sink into the grass.
   - The far spruce is a plain wedge without tiers; spruce-dark pixels rise
     by 11 and 13%, so the wood thickens.
   - A chunk of 48 tiles does it at once, half way up the screen as one zooms
     out. Stones fade with it.
   - play3d's check passes this (1.3% changed, mean 2.8 of 255) because it
     averages over a picture that is mostly grass and spruce.
   - Wanted: far crowns upright, as wide and as light as the middle ones; and
     the check to count a kind's own pixels.

### Should fix

4. **The near bound is already passed.** Seed 1, the town's middle, yaw 225,
   tilt 45, scale 20, 640 by 400, 13 h: 657,795 triangles against 640,000
   (REPORT: 601,632 at most). Either the bound or the cost has to move; see
   Counts for where.
5. **The first switch**, 26 tiles from the eye, runs through the upper half of
   the opening view. Mostly quiet (1.8% of pixels), but the dark line under
   each spruce tier goes out over 16 tiles at once, and round stones turn
   into square posts.
6. **REPORT says a spruce is "five three-sided pyramids ... the owner's
   rule"**. It is four tiers, and a trunk that no view shows. His words were
   two or three, on a tall trunk seen under the lowest. It reads well as a
   spruce and is nearer 2D; it is his to accept, so say it as it is.
7. **REPORT says "their picture in the catalogue"**. The game's catalogue does
   not list trees, in 2D either (their class is hidden), so a player can
   neither see the picture nor plant one. The code for both works.

### The three things asked about

- Dust as boulders: **confirmed** (2).
- Blotchy snow on spruces: **confirmed** (1).
- Far crowns like leaning cut gems: **confirmed** (3). Near and middle crowns
  are upright; an ash is lopsided, as in 2D.

### Models

| Model                    | Reads as                                      | Defects               | Triangles by level         | Verdict |
| ------------------------ | --------------------------------------------- | --------------------- | -------------------------- | ------- |
| oak, beech               | a round low-poly tree                         | snow; far: leans      | 64 / 26 / 13, 10           | FAIL    |
| ash                      | an open, lopsided tree                        | snow; far: leans      | 82, 74 / 26 / 10           | FAIL    |
| alder, birch             | narrow; the birch by its trunk                | snow; far: a splinter | 68 / 26 / 10               | FAIL    |
| pine                     | a pine at once, all levels                    | snow: least of all    | 144 / 63 / 15              | FAIL    |
| spruce                   | a fir                                         | snow; far: no tiers   | 19 / 15 / 3                | FAIL    |
| snag, dead tree          | a dead trunk, twigs                           | none                  | 31-73 / 13-34 / 7-19       | PASS    |
| stump, log, logs (dry)   | what they are; moss as 2D's                   | none                  | 28-50 / 12-24 / 8-16       | PASS    |
| saguaro                  | a cactus at once                              | none                  | 218, 158 / 69, 51 / 54, 39 | PASS    |
| prickly pear             | a prickly pear; far, a green lump             | none that shows       | 84, 42 / 60, 30 / 32, 24   | PASS    |
| stones, four and mirrors | boulders, 2D's layout and colour              | far: small spikes     | 90-135 / 39-65 / 9-15      | PASS    |
| bears                    | a bear on the page, a brown brick in the game | none against 2D       | one level                  | PASS    |

No part floats, no face is wound wrong, trunks meet crowns, feet are in the
ground on the steepest tiles there are near the town (five steps across a
tile: 37391, 29911; 37489, 29841).

### Played through

- **Places**: the savannah at 36383, 33326 holds the same cacti, pears, dead
  trees and stones on the same tiles as 2D's; so do the woods and the north
  (beside 2D at four places; `review1-wood.jpg`, 2D left). Drawn equals the core's on seeds 1, 9 and 14
  (7220, 7673, 6401 things). Mountain top 37543, 29848 and shore 37748, 30016
  looked at: right.
- **Bears**: 292 stepped 300 s over 972 regions: none on a cleared tile, a
  brown one never on water, none out of its zone or region. 7% of the
  temperate regions and 27% of the cold ones have any (0.1 and 0.3, less
  those with no place to stand).
- **Bulldozer**: 11 trees and stones stand, shudder, go over, lie, dissolve;
  earth only where it has been. **Blast**: 11 trees go over in a wave, away from it,
  within a second, and lie; all 11 lie the same way after a reload.
- **Reload in the middle of a clearing** (11 tiles waiting, 2 bulldozers out):
  opened again with the ground bare and the bulldozers done, by the core's own
  catching up. The page's clock had been moved on ten minutes, so a reload
  within the second was not seen: by the code what waits is then grass with no
  tree on it, as in 2D.
- **Planted**: ghosts of alder, pine and spruce and an oak planted; a tap on
  its crown picks the ground behind.
- **Light**: 7, 19.5, 20.5 and 0 h, and under a cloud: trees, stones and
  ground darken together, shadows long at a low sun, none odd.

### Counts

Plants alone, the eye's pass, thousands of triangles:

| seed, view  | frame (all) | plants | of them stones and dead wood | spruce | pine |
| ----------- | ----------- | ------ | ---------------------------- | ------ | ---- |
| 1, near     | 658         | 191    | 49                           | 82     | 42   |
| 1, opening  | 495         | 123    | 33                           | 51     | 28   |
| 1, furthest | 664         | 369    | 113                          | 149    | 69   |
| 9, near     | 532         | 195    | 51                           | 61     | 55   |
| 9, furthest | 520         | 263    | 78                           | 82     | 60   |

- Spent well: pines and crowns near; they are what the owner missed.
- Spent where no one sees it: stones and dead wood take a quarter near and a
  third far out. A heap of five is 65 triangles at the middle level, a few
  pixels wide, and 15 at the far one. About 25 and 5, and four for a far log
  or stump, give back some 70,000 on seed 1 furthest and pay for better
  far crowns (three to six triangles a tree on the broadleaf ones only).
- Next: the middle pine's 63.
- Memory: 89.4 of 96 MB is REPORT's figure, not measured again. It leaves 7%
  for every step to come, and the plants hold two levels for each near chunk.

### Tests

`shared/skin` and `isometrica`'s `view` and `view3d` pass; play3d
`--nature --brief` passes on the three seeds. Proven before and not now:

- A spruce's tiers sit one inside another and narrow upwards (only their one
  turn is held).
- Winding once a tree is put on its tile and turned, on 400 tiles; now only
  the model's own faces. The slope is new too, and untested.
- The climate's share of snow reaching a tree's leaves: `treemesh.test.js` has
  no snow in it.
- The mountain's shadow on a line at 20 h with trees standing. Leaving them
  out is fair; the bounds are unchanged.

### Differences from 2D, for the owner

REPORT's list, corrected and added to:

- A spruce is four flat-sided tiers, its trunk hidden (you said two or three
  on a tall trunk).
- Crowns are one faceted lump of one green; birches are less bright than 2D's.
- **Not in REPORT**: snow lies in larger clumps than 2D's (to be fixed, 1).
- **Not in REPORT**: far trees are simpler shapes; 2D drew every tree whole at
  every zoom.
- **Not in REPORT**: stones follow the slope they lie on and are drawn out by
  it on the steepest; 2D's lay flat.
- Plants stand in the middle of their tile, not its near corner.
- A tree goes over smoothly, seen from any side; 2D in three pictures.
- Dust is round puffs, not dithered pictures (to be fixed, 2).
- Trees further than 90 tiles from the point looked at go without falling.
- Not there yet: bulldozers and their dust, so trees fall with nothing
  pushing them; a blast's fireball and dust, so a house is rubble about a
  second before the trees round it move; roads and buildings standing till a
  bulldozer comes; a burnt yard's own trees.
- As 2D: two kinds of wild animal, no heed of roads or houses, silent, a
  quarter of a tile long (20 px at the nearest zoom, in a wood nearly never
  found); no stump left; no wind in the trees; every tree in one of four
  turns; no tree in the catalogue.

### Not checked

`pan3d` and memory; the whole of play3d, `test:3d`, the contract; timings;
shimmer as the camera moves (stills only); a real GPU; seeds 1 and 14 by eye;
stumps, logs and stones in the way of a blast; falling snow over the trees.
