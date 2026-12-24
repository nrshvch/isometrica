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

## Round 2 (commit 751bec6)

**FAIL**, for one thing: spruces in the snow at the last level. The other
findings of round 1 are answered; the wood, the snow near by, the dust and the
trees on a slope read as what they are.

| Round 1 finding            | Now                                                                                                                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 snow in spots            | Fixed at the first three levels: from the top of each tier and tuft down to a ragged edge, more of it further north (`review2-snow-wood.jpg`). **Not at the last level, must-fix 1** |
| 2 dust as balls            | Fixed: soft and torn from its first frame, at 13 h and 19:20, by a blast and by a clearing; no hard cut where it meets a tree (`review2-dust.jpg`)                                   |
| 3 far switch, far crowns   | Fixed in the wood: crowns -4.8% and +0.5% of their own pixels at the second and third switch, they no longer lean. Deserts: should-fix 1                                             |
| 4 near bound passed        | Fixed: 389,854-597,824 near, 512,256-647,499 furthest (below)                                                                                                                        |
| 5 first switch, dark slits | Fixed: no spruce changes there; stones +5.0%, their colour 3 of 255                                                                                                                  |
| 6 the spruce               | Fixed, as the owner described it: three three-sided pyramids, one turn, each drawn over the one below, a three-sided trunk that shows, 12 triangles                                  |
| 7 the catalogue's claim    | Taken back                                                                                                                                                                           |

### Must-fix

1. **Snowy spruces change into something else at the last switch (88 tiles).**
   Up to there a spruce is striped, white and green by the tier. The far one is
   a single pyramid with all its snow at the tip: at full snow the white part is
   lost against the white ground and a dark tick is left; at light snow it is a
   dark cone with a white point. A share of snow and a mean colour that match
   (they do: 16,217 to 16,084 pixels, colour within 3) hide it from the test.
   Of the whole picture 15.3% changes at full snow and 37.1%, by a mean of 7.3
   of 255, at light snow, where the step's own bound for a wood is 9% and 6.
   Nothing need be forced to see it: at 7.4 px a tile the border between the
   two kinds of tree runs through the middle of the picture, and moves with the
   camera. `review2-far-snow.jpg`: the first row as the game draws it, then
   the two levels in one view.
   To see it: seed 9, 13 h, yaw 225, tilt 40, 7.4 px a tile (canvas 1000x640)
   at 34783,13726 and 39783,13326; `__n.from(place, 2)`, `to(2)`, `keep()`,
   `to(3)`, `diff()`. The far spruce wants its snow spread over its height as
   the tiers spread it (bands, or one even mix), and the switch check a snowy
   wood.

### Should-fix

1. **Desert plants and stones pass the step's own bound of 10%** and no test
   looks at them. By `own()` at 36383,33326, 14 h: stones +24.0% at the last
   switch (each heap one pale slab on its tile), cacti -21.3%. At the second
   switch the white stones lose their sunlit sides: pale pixels over 190 in
   the picture 965 to 402, the red ones turn from lumps to bricks
   (`review2-desert.jpg`). Panning at 21 px a tile I could not see a border,
   so it does not fail the step.
2. Wood stones at 37391,29911 are -12.8% at the second switch, also over the
   10%; the test's one place (the most stones) gives -7.1%.
3. The zoom between (tilt 45, 13 px a tile) has no bound and is the heaviest:
   636,183 here, 658,000 by REPORT. Give it one.
4. REPORT gives up to 50 draw calls near; the near bound is 46. I counted at
   most 32, from the camera's opening place. One of the two wants a word.

### For the owner

- Far trees are simpler shapes (four levels); 2D drew each tree whole at every
  zoom.
- Dust is soft puffs turned to the eye, not 2D's dithered pictures.
- Snow lies as a cap on each tier with a ragged edge; 2D strewed it by the
  pixel.
- The rest of round 1's list stands, but its first line: the spruce is now as
  you described it.

### Counts

640x400, 13 h, eight yaws, from the camera's opening place (REPORT's from the
town's middle), triangles and the most draw calls:

| Seed | Near (45, 20)        | Between (45, 13)     | 30, 7.4              | Furthest (30, 4.6)    |
| ---- | -------------------- | -------------------- | -------------------- | --------------------- |
| 1    | 502,504-597,824 / 32 | 514,792-636,183 / 46 | 406,152-538,291 / 65 | 536,573-631,769 / 106 |
| 9    | 389,854-485,401 / 27 | 313,546-497,738 / 40 | 353,126-454,993 / 62 | 512,256-598,420 / 100 |
| 14   | 449,496-572,884 / 32 | 429,324-480,756 / 36 | 361,777-538,774 / 60 | 533,718-647,499 / 106 |

Bounds 620,000 and 650,000 hold; the furthest by 2,501. Triangles by level are
as REPORT's table says for the 20 models I read (but `cactus-1`: 218, 69, 54,
12, more than the 158 given).

### Tests

- `src/view` and `src/view3d`: 393 pass, the three restored ones among them;
  read, they check what they say.
- `play3d --nature --seeds=9`: all pass (394 s).
- The switch checks do fail on the old models: e3ba4ef built aside and measured
  by the new `own()`: crowns -36.2% of their pixels and -75% of the sunlit ones
  at the second switch, stones -50.9%, against 10% and 25%.
- Felling, lying trees, steep ground, shore, low sun with shadows at the far
  levels, night, from above: nothing gone wrong.

### Not checked

`pan3d` and memory, the full play3d, `test:3d`; timings; a real GPU; the
frame where a level changes in motion (stills only); snow at a middle share
(0.35) by eye; seeds 1 and 14 by eye.

## Round 3 (commit aa0cbd0)

**PASS.** The must-fix of round 2 is gone and nothing new shows at a glance.

### The must-fix: spruces in the snow at the last switch

Seed 9, 13 h, yaw 225, tilt 40, 1000x640. No border between the two kinds of
tree at the game's own levels at 15, 10 and 7.4 px a tile, at any of the three
shares (`review3-snow.jpg`; its fourth picture is night). Across the switch,
one view:

| Place       | Climate's snow (on leaves, x0.7) | Second switch: changed, mean | Last switch |
| ----------- | -------------------------------- | ---------------------------- | ----------- |
| 34783,13726 | 0.42 (0.29)                      | 9.9%, 0.1                    | 6.7%, 0.8   |
| 39283,15100 | 0.45 (0.32)                      | 8.0%, 0.4                    | 8.6%, 0.9   |
| 39783,13326 | 1 (0.7)                          | 1.8%, 0.1                    | 2.3%, 0     |

The step's bound is 9% and 6. The second switch at the first place is over it
by its pines, whose thin snowy boughs become tufts; the mean does not move.

**The far spruce** (`review3-far-spruce.jpg`, near models left, far ones
right, forced side by side at 50 to 90 px a tile, five times closer than the
game shows them): the same tiers, trunk, snow and tone. Looked at from tilt 30
(the lowest) to 90, at five yaws, among other trees, behind a store and farms,
on the steep ground at 37489,29841, on the hill at 37543,29848 in fog, under
clouds, at 19:12 and at midnight: no halo, no hole, no wrong tree in front.
What differs is only seen that close: the trunk is a little lighter, the shadow
a plain triangle for a notched one, a thin dark line down a ridge.

**In motion**: nine steps of 0.6 tiles and 0.02 px a tile, in snow and in a
wood, chunks changing level at some of them: a step with a change differs from
the one before no more than a step without (67.8-68.5 and 15.1-15.7 of 255, the
move itself).

### Pines, logs and stones under a little snow

A player does not see it. By `own()` at 34783,13726:

| Kind   | Second switch                          | Last switch                |
| ------ | -------------------------------------- | -------------------------- |
| Pines  | +1.2% of their pixels, colour within 6 | the same pixels            |
| Logs   | 23 to 18 pixels, within 8              | 84 to 97 pixels, within 44 |
| Stones | none there                             | 71 to 74 pixels, within 21 |

The logs' colour moves further than REPORT's 22, but that is some 90 pixels of
the picture turning whiter on white snow. By eye only the pines show, held
still and side by side: redder trunks, a little less white. No fix asked.

### Round 2's should-fixes

1. **Desert** at 36383,33326: stones +2.8% and +4.7% at the second and last
   switch (was -5.5, +24.0), sunlit -18 and +6%; cacti -2.7% at the last (was
   -21.3). `review3-desert.jpg`. Fixed.
2. **Wood stones** at 37391,29911: -4.4 and +0.8% (was -12.8). Fixed.
3. **The zoom between** has its bound; see should-fix 1 below.
4. **REPORT's numbers** agree with mine but for that and the logs.

### The far pine's budget, 9 to 15 triangles

Justified. Two tufts could not carry four tufts' snow, the pixels at the last
switch are now the same, and the scene's bounds did not move for it: furthest
531,570-643,947 on seed 14 (647,499 before) under 650,000. There is under 1%
to spare there: the next thing added far off has to pay for itself.

### The memory change

Seed 9, 37784,30119: five trips (400 to 15,000 tiles off, out to 7.4 px, in to 80) and a rush of ten jumps, back each time to the same 6,593 plants, none
wrong against the core, the picture within 0.1% of the first (0.6% once, its
animals and clouds), shadows there. The same after felling a grove, after
three farms built in the wood, and after an oak planted; no page error.
`review3-back.jpg`: before, after the rush, the grove felled, the farms built.

### Must-fix

None.

### Should-fix

1. **The bound between (45, 13) holds only for play3d's way there.** Levels lag
   by where the camera comes from: on seed 1, yaw 45, from 20 px a tile out
   to 13 it is 673,172 at 32666.12,22138.74 and 656,103 one tile off; from
   far in, 617,206. The bound is 650,000 and REPORT's most 645,000. Measure it
   coming from the near side, and raise the bound to what is so or trim.

### For the owner

Nothing new; round 2's list stands.

### Counts

640x400, 13 h, eight yaws from the opening place:

| Seed | Near (45, 20)        | Between (45, 13)     | Furthest (30, 4.6)    |
| ---- | -------------------- | -------------------- | --------------------- |
| 1    | 502,504-597,824 / 32 | 491,994-636,814 / 46 | 522,011-619,712 / 106 |
| 14   | 449,496-572,884 / 32 | 400,643-460,029 / 36 | 531,570-643,947 / 106 |

Seeds 1 and 14 by eye, six views each (opening, middle, far, dusk, two places
elsewhere; 14 has the edge of the snow in sight): nothing wrong.

### Not checked

The far spruce's shader on a real graphics card, its cost and its edges there;
a canvas without samples, where its edges fall back to whole pixels; pan3d, the
full play3d and `test:3d` (run by the builder); seed 9's counts again.
