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
