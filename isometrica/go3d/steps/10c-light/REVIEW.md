# 10c-light - review

**Verdict: FAIL.** The hanging tree is gone and the day runs smoothly, but two faults of the new relief shadow show at a glance: clouds are pale blotches inside a mountain's shadow, and shaded cliffs
have sunlit lines down them. Looked at commit f097a42, development build, software GL.

## Findings, by weight

1. **A cloud lights up a mountain's shadow.** Its "shadow" there is a pale blotch, on water and on grass, at 7:00, 10:00 and 20:00 (`review-cloud-pale-in-mountain-shadow-10h.jpg`, `-20h.jpg`,
   `review-cloud-pale-bay-7h.jpg`, `review-cloud-wood-with-without.jpg`). Same frame, clouds on against off, the pixels a cloud brightens by 8 levels or more (seed 1, blue): 86.9 against 64.3 at
   10:00, 73.5 against 60.8 at 20:00, 81.0 against 64.0 at 7:00. Seed 9, 20:00, worst pixel, green: 94 against 67. It breaks "open ground under a cloud never brighter than without". Cause: `sky.js`
   `lit`, `skyOpen` leaves `skyRelieved` out, so at a low sun the cloud gives back all the sun the mountain took. 2D's rule (no shadow under a cloud) was for shadows 2 tiles long; it had no mountain's
   shadow. Cure: count the relief in `open`; trees' and buildings' shadows still go under a cloud. play3d tests only ground out of the relief's shadow, so it passes.
2. **Sunlit lines and teeth on shaded cliffs.** Seed 1, 31925,22290, 7:00 and 20:00: bright vertical lines the height of the cliff, one at most folds, and a lit scalloped strip of water along its foot
   (`review-cliff-slivers-20h.jpg`, `-7h.jpg`). With the relief left out the same faces are lit whole, so the shadow covers them but for the edges. Likely cause (from the code, not proved): the ground
   reads its depth from a texel a corner, read between; at a cliff the top corner is 0 deep, the foot many tiles, so the wall fades to lit near the top's corner. Walls could go by their own height
   against the shadow's top, as trees do.

## The owner's four

1. Clouds over cast shadows: cured. A wood on seed 9 at 7:00, noon and 20:00, near and far: the shadows take 2-10 % of the light with no cloud, 0 under a full one. Open ground: finding 1.
2. The cloud's shadow by the sun: slides the right way, towards the sun, as 2D (`review-cloud-slide.jpg`; cover raised, trees hidden). 9:00 to 17:00 it is 2D's distance; see the differences for a low
   sun.
3. The hanging tree: cured. 12 places, seeds 9 and 1, 7:00 and 20:00, trees with shadows thrown 18-78 tiles. The mountain's shadow is plain, not subtle, and the trees' are a fringe on its edge
   (`review-mountain-7h.jpg`, `review-mountain-20h.jpg`).
4. The running day: no jump found. 100 frames of 5 game seconds each (the day's speed at 60 a second), clouds held still, fields waited for. Mean change a frame, median / most: far 7:00 0.192 / 0.204,
   far 20:00 0.116 / 0.131, near wood 0.004 / 0.007, mid 19:00 (40 frames) 0.074 / 0.094. A new field coming in makes no spike.

## Smaller

- Panning over an anchor line (every 64 tiles, `SHADOW_ANCHOR`) shadow edges are sampled afresh once: 43,993 pixels change by over 6 levels in that frame, about 17,500 in those beside it. Under a
  texel; look for a flick on a real GPU.
- Raised ground casts no relief shadow (12 steps up, seed 9): it does not look wrong, the hill's own dark side carries it (`review-raised-hill-20h30.jpg`). Its slopes are a step a tile, so it would
  cast only at the ends of the day. Not tried: ground raised or cut inside a mountain's shadow, where the old heights still rule.

## Differs from 2D - for the owner

- Not in the report: at a low sun a cloud's shadow falls further than 2D's. 2D eased the slant on the screen's pixels, 3D on the ground: lower layer 30.6 tiles against 22.1 at 6:00 and 20:30, 26.5
  against 21.7 at 7:00, 29.1 against 22.2 at 20:00 (worked out from both codes).
- Not in the report: 2D dropped cast shadows once the sun was weak (`lum(sky.sun) < 0.1`: dusk, overcast north); 3D keeps them.
- The report's list of eight stands; each is still his to decide.
- The sun's side (step 10e): at the opening view (yaw 45) the noon sun stands behind the scene, so the sides seen are the dark ones; in 2D it stood on the viewer's side and lit both. 10e must bring
  the sun back to the viewer's side as well as undo the mirror, and check it at the opening view.

## Seen outside the step

- A blue triangle of water hangs on the cliff's foot at the same place.
- The sky stays a full day's blue at 21:00 over a dark ground.

## Costs

`test:pan3d` run twice: 81 and 80 calls, 432,000 and 431,508 triangles at the furthest zoom (report: 81, 430,780). Its timing did not pass: run 1 failed "pan far, out" (p99 22.3 ms, bound 18), run 2
passed that and failed "pan far, back" (p99 32.4) and a far drag's holes (2 of 3 frames). Other browsers held the machine meanwhile (load 3.5-7.5 on 4 cores) and the failing phase changed, so this
shows neither a fault nor a pass: run it again alone.

## Not checked

Real frame rates, a phone, a real GPU's shimmer. How long new ground stays unshaded: here the field fell behind a 60 tiles a second pan and took 15 s to settle, but at 2-3 frames a second that is no
evidence; by the code a field reaches 32 tiles past the view and fades in over 400 ms. The clock between real ticks (too few frames; the code is 2D's scheme). Dawn. The grid was seen in every shot, no
fault; the tools, the shadow box's edge, stand-ins and chunk seams were not tested for themselves. play3d and unit tests not run again.

## Round 2 (f90904e)

**Verdict: FAIL.** Both round 1 faults are gone, but the cure for the cliff lines draws false shadows on cliffs the sun is on: rows of dark spikes, seen at a glance.

1. **Must fix: dark spikes on sunlit cliffs** (seed 1; `review2-sunlit-cliff-fangs-10h.jpg`, at the opening view's yaw and the hour the light is held at by default;
   `-7h.jpg`). Each fold has a dark wedge, wide at the foot and narrowing up the wall, and dark teeth on the water below. I traced a ray from points on the drawn
   walls to the sun against the drawn ground: the first four rows' shaded points have nothing in the sun's way, not one.

   | place, hour, yaw      | wall points facing the sun | falsely shaded now | at 5d490d6 |
   | --------------------- | -------------------------- | ------------------ | ---------- |
   | 31875,22305 7:00 315  | 2241                       | 450 (20 %)         | 140 (6 %)  |
   | 31875,22305 8:30 315  | 2241                       | 876 (39 %)         | -          |
   | 32210,22375 10:00 225 | 1767                       | 450 (25 %)         | 120 (7 %)  |
   | 32290,22370 20:00 135 | 1072                       | 53 (5 %)           | -          |
   | 32210,22375 17:30 225 | 1217                       | 192 (16 %)         | -          |

   Side by side with 5d490d6: `review2-sunlit-cliff-now-and-before.jpg` (left now, right before; a few dark stripes were there already, and I missed them in round 1).
   Likely cause (from the code, not proved): the shadow's height at a fold's inner corner is the cliff's, at its outer corner the foot's, and the shader reads a straight
   line between the two, which on the wall is a wedge. The unit test looks at corners, not between them. Test it on a wall between two corners, in the game too.

### Round 1's findings

- **A cloud in a mountain's shadow: cured.** Cliff, bay and wide view, seed 1, 7:00, 10:00, 20:00, sky 0.35, 0.7 and all cloud: 0 pixels brighter than with no cloud once trees'
  shadows are left out (`review2-shaded-cliff-clouds.jpg`).
- **A wood under a cloud at a low sun**: it reads as a cloud, not as a fault. Up to 53 levels on a pixel (the report says 38), but over a whole wooded view 81.8 against 87.9 at 7:00, 84.6
  against 106.2 at 10:00, 71.1 against 69.3 at 20:00. Only near sunset is it paler, faintly (`review2-wood-under-cloud.jpg`). 2D's rule; the owner's to know.
- **Lines on shaded cliffs, lit water at the foot: cured.** At 31925,22290, 7:00: 1493 wall points rightly dark, 30 wrongly lit, no line to see. The paler scallops still at the foot are
  not sunlight (the same with the sun off): shallow water's colour.
- **Weak sun**: no pop. Shadows go between about 21:05 and 21:20, back with the moon from about 22:00; the picture only darkens to 22:20, then the moon lifts it. About 21:20-22:00 has no shadows.
- **Cloud's distance at a low sun**: 2D's: 22.1 tiles at 6:00 and 20:30, 21.7 at 7:00, 22.2 at 20:00.
- **The anchor line: my round 1 reading was wrong.** The jump is still there with the hour held, and at a tile border off any anchor line too: the camera's own height steps there
  (9.063 to 8.688 tiles at x 37600, 7.125 to 6.813 at 37605). Not the shadow's.
- **Night at the opening view**: walls and roofs toward the viewer are the lit ones, shadows fall away; it reads as a blue moonlit night, trees and roads told apart (`review2-dusk-night.jpg`).
- **Not broken by the fixes or 10e**: mountains' shadows with the trees' as a fringe (`review2-mountain.jpg`); tree shadows under a full cloud 0 at 7:00, noon, 20:00; the running day at 7:00
  (40 frames) and through moonrise, no spike.

### Differs from 2D - for the owner

The report's 9 to 13 hold as written, but for the 53 levels above. Nothing new found.

### Outside the step

- Panning over sloped ground the camera hops up or down at tile borders (the numbers above).
- The blue triangle of water at the cliff's foot is still there.

### Not checked

A real GPU or phone; timings and `test:pan3d`; play3d and the unit tests not run again; sunlit cliffs on seed 9 or inland; ground the player shaped; dawn; the running day near and far as widely
as in round 1.

## Round 3 (e1fc43d)

**Verdict: FAIL, on one narrow thing.** The dark spikes on sunlit cliffs are gone and everything away from cliffs is as in round 2. But at a low sun the shadow a cliff's fold throws on
the wall beside it ends in a staircase, on fold after fold, and it can be seen at the opening zoom.

"Truth" below is the same frame with the drawn ground casting in three's own shadow map; counts are rays from the drawn picture to the sun, every 8 pixels.

1. **Must fix: stepped shadows on folded cliffs at a low sun** (`review3-stepped-fold-shadow-20h.jpg`: top left ours, top right the truth, below as played, zoom 22 and 30; seed 9,
   37095,29334 yaw 45 and 37459,30642 yaw 225, 20:00). The truth is a wall dark to a thin lit lip; ours is a lit block at the top with square steps down its side.
   - The band alone I would let go: it reads as sun catching the cliff's top. The steps are what reads as a bug, and up close as big blocks.
   - Wall points in shade shown sunlit: 26 of 81 and 37 of 89 there; 44 of 140 at 37459,30642 7:00 yaw 45. At 10:00, the default hour, 4 of 6 there and 24 of 46 on seed 14 (40903,16161): looked at, not seen.
   - Round 2's code had smooth edges here, though wrong ones (`review3-folds-round2-and-now.jpg`, left then, right now): the steps are new.
   - Likely cause (from the code, not proved): the march looks at fixed steps of 0.3 tile and one height a tile, the mean, so the shadow's top jumps where a step enters the next tile and
     stands lower than the fold's edge. Taking the distance at which the ray really crosses into a tile, and the tile's edge height there, should cure both.
2. **Should fix: the new check cannot see round 1's fault.** On the shaded cliff where I found the lit lines (31925,22290) `walls.mjs` gives the build that had them (5d490d6) 51 of 1404,
   3.6 %: under 20 % and under 12 % alike, for the lines are thinner than its points are apart. Now it is 0 of 1404. play3d's own place on seed 1 has no shaded wall at all, so nothing is asked there.
   20 % does stop that build on seeds 9 (49 %) and 14 (26.5 %), so the bound is loose but not empty. Wanted: that cliff as a second place with a bound near 1 %, and 12 % or less
   for the rest once finding 1 is cured (now 15.5 % on seed 9, 7.3 % on 14).

### What was asked

- **Sunlit cliffs: cured.** Falsely shaded wall points: 6 of 1736 (31875,22305 7:00), 7 of 1715 (8:30), 1 of 2318 (32210,22375 10:00, yaw 225, tilt 30), 28 of 1551 (17:30), 0 of 1585
  (32290,22370 20:00). Side by side with the truth a player could not tell them apart (`review3-sunlit-cliffs-ours-truth.jpg`). Inland on seeds 9 and 14, six places, four hours, two yaws: 0 or 1
  a view. One open place I could not settle: seed 14, 41127,16453, 20:00, yaw 225, 455 of 5074 ground points dark where my rays find nothing in the way. My rays see only the ground drawn,
  the field also the rough heights past it, so it may well be right; it looks like a mountain's shadow, not a fault. At 17:30 the folds' dark edges are finely toothed; seen only close up.
- **Shaded cliffs: no lit lines**, 7:00 and 20:00 (`review3-shaded-cliff-ours-truth.jpg`). At 20:00 the lit teeth on the rim hang a little lower than the truth's.
- **Shadow edges at cliffs stepping a tile at a time**: scalloped on the water where the truth is straight; it was so in round 1. Not a fault at a glance. **Over-shade beside folds**: not seen.
- **Away from cliffs: unchanged.** Six views on seed 9 (7:00, 10:00, 20:00, 20:48, 1:00) against f90904e: mean difference 0.000-0.003 levels, 14 at most. Mountains' shadows with the trees' as a fringe
  (`review3-mountain-20h.jpg`); a cloud brightens 0 pixels with trees' shadows left out; tree shadows under a full cloud 0 at 20:00.
- **The running day**, 70 frames a view: a mountain at 20:00, mean change 0.307, 0.330 at most; two cliffs 0.180 / 0.222 and 0.257 / 0.407. No jump as a new field comes.
- **Cost**: calls and triangles the same as f90904e (15 and 165,670 at a cliff, 57 and 395,758 far out). A frame in software GL, medians of 5, before / after: 339 / 342 ms at a cliff,
  937 / 813 far out: the machine's noise is larger than any difference, so it shows no large cost and proves no small one.

### Differs from 2D - for the owner

Nothing new; 9 to 13 of the report stand (53 levels, not 38, in 9).

### Not checked

A real GPU or phone (the added fetches matter there); `test:pan3d`; play3d and unit tests not run again; ground the player shaped; dawn; a wood at 7:00 run through the day; cliffs with houses or roads beside them.
