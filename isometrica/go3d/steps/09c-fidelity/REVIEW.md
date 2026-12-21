# 09c-fidelity - review

**Verdict: FAIL** - one fault in the owner's own complaint ("roads don't connect properly") is still there, and one tree misreads. The rest of the scope holds when measured in the running game.

Looked at: the city-sim dev server; seeds 9 and 1 in pictures, 14 in numbers; straight down, tilt 30-60, zoom 7-85, at 1x and 2x pixel density. Roads were laid through the UI (Road, a tap, a drag, Done) on seeds 9 and 1: a straight road, a T, a cross, a bend and dead ends.

## Findings, most serious first

1. **Dark dotted seams across raised roads at every tile joint.** A dark
   line goes across the road's top, the concrete top and down the concrete
   side where two raised (concrete) road tiles meet. It shows at 1x at
   close zoom (`review-seams.png`, seed 1 at 32666,22106, yaw 270, tilt 30,
   zoom 85) and more clearly at 2x (`review-seams-2x.png`). About half of
   the town roads are raised (62 of 106 / 141 / 131 tiles on seeds 9 / 1 /
   14), so a player sees this on most hillside roads. Likely cause: `skirt`
   (`src/view3d/roads.js:327-351`) draws a wall on every edge where the
   surface is above the ground, including the edges shared with a raised
   neighbour. That leaves dark inner walls, back to back, on the joint
   plane, and they show through the cracks where the two tiles' top
   rectangles meet at different points along the edge. The builder saw
   this and did not follow it up. 2D: the foundation was one sprite under
   the piece, with no seam.
2. **Dead trees (snag, deadtree, snowsnag) are dark needles.** Each is one
   three-sided pyramid: 30 units tall, a 2-unit base, coming to a sharp
   point, bark 117,110,100 (`trees.js:63`, `:296-299`). It reads as a spike
   standing in the grass and is plain on snow, where snags are common
   (38 in a 30x30 patch of deep snow on seed 9: `review-snags-snow.png`;
   also among the firs in `review-town-road-s9.png`). 2D
   (`shared/gen/trees.js:500-545`, `:767+`): a grey trunk (146,138,126 in
   the light) 18-26 units tall, broken off at a slant with a flat top,
   with 3-4 branch stubs; snowsnag had a little snow (0.1).

## Checked and right

- **Cars: one scale.** Every instance's axes measured 1 within 2e-8, for all 9 body types in view. Each model is the generator's size +0.4 units (bus 25.4x8.1 against 25x7.5). On 15 cars on seed 1, the height above the road's surface was 0, except on ramps (0.03 and -0.13 steps). Cars stay inside their lanes.
- **Roads level across and joined.** On seeds 9, 1 and 14, no ramp faces across its run and no surface lies below the ground. The player's 20 tiles are level across, with ramps only along the run (`review-built-roads-s1.png`). On every joined edge (106, 141, 130), the top heights match at 32 points along it. The only differences are pavement ends between paved and plain roads, and cobble meeting asphalt, both 2D's `Roadman.paved` rule. T, cross, bend, dead end and the dug and bed stages look clean (`review-built-roads-s9-top.png`, `review-cross-s1.png`).
- **Firs, oaks and shadows.** Each fir has one turn for all its tiers, each oak one crown, and fir shadows show the stacked tiers (`review-trees.png`). No level-of-detail line seen at zoom 30-40.
- **Snow on trees** follows `Climate.snowAt` in the shader. At the snow zone's edge (snowAt 0.25-0.5, 64% of the spruces in snow on seed 9), trees on white ground show only white tips (`review-snow-edge.png`). This is not a departure: 2D's rule (up-facing leaves, threshold 1 - 0.7 x snow) gives a steep fir face just as little.

## Outside scope (one line each)

- The light is flat and cool, with weak shadows (hemisphere 1.4 against sun 1.6); the ground's faceting, the hard edge of the snow zone, the dark wood-floor squares, the transitions, ice and cloud shadows - all 09d.
- Roads take no packed snow or drifts, which 2D's lit pass gave them.

## Second review (after f107759)

**Verdict: FAIL** - the seams are fixed; the dead trees' new trunks are
inside out on about half of them.

1. **Dead trees' trunks are culled from some sides: they show as floating
   grey branch stubs.** Seed 9, the road at 37742,30116 (yaw 160, tilt 40,
   zoom 85): two to three grey wedges hang over the grass with no trunk.
   With the tree material made double-sided, the trunk is there
   (`review2-snag-inside-out.png`: left as drawn, right double-sided). I
   measured with a throwaway Vitest run of `tree()`, since deleted:
   **422 of 800** snags and deadtrees have at least one trunk side wound
   inward (its normal points to the axis). Likely cause: `away`
   (`trees.js:291-311`) turns each face outward against the point
   `(x, y + tall/2, z)` (`:356-359`). A tapered side's normal tilts up, and
   its vertex is `tall/2` below that point. That vertical term outweighs
   the trunk's 2-unit radius and flips the sign. 2D drew the dead tree
   whole from every side. Apart from this the shape is now 2D's: a grey
   trunk broken off at a slant, with stubs and snow on its top
   (`review2-snags-snow.png`).

Checked and right:

- **Seams.** My view from round one (seed 1, 32666,22106, yaw 270, tilt
  30, zoom 85) is clean at 1x and 2x (`review2-seams.png`,
  `review2-seams-2x.png`; before: `review-seams*.png`). I also looked at
  2x at yaws 20, 90, 160 and 270 and straight down, at zoom 85. Clean on
  seed 1 (the hill road, the cross, the ramps), seed 9 (the main road's
  ramps, the cobble square, the raised dead end: `review2-raised-s9.png`,
  `review2-town-road-s9.png`) and seed 14 (two streets). A raised tile
  meeting one on the ground, and ramps against flat tiles, show no gap.
  The player's roads on seed 1 (relief 4), laid again through the UI, are
  clean too: a T, a cross, a bend and dead ends on concrete
  (`review2-built-roads-s1.png`).
- **Nothing that passed before broke.**
  - The road joins measure as in round one: 106, 141 and 130 joined
    edges, and 10, 4 and 4 differences, all pavement ends or cobble
    meeting asphalt.
  - Roads stay level across: no ramp faces across its run, and no surface
    lies below the ground.
  - The player's 20 tiles have the same surfaces as before.
  - Car scale is 1 within 3e-8 on all 9 types.
  - Car heights equal the road surface (one 0.066 on a crossing).

## Third review (after 876a606)

**Verdict: FAIL** - the stubs and the lower half of each trunk side now
face out, but the upper half of a side still faces in where the tree leans.

- **Measured.** With a throwaway Vitest run of `tree()` (since deleted),
  1200 dead trees (400 each of snag, deadtree and snowsnag, level 0):
  - Stubs: 0 of 12000 faces point inward. Each stub was checked against
    its own centroid.
  - Trunks: **586 of 1200** still have an inward side. It is always the
    upper triangle of a side, faces 1, 3 and 5. I measured against the
    trunk's own axis, which runs from the foot's centre to the centroid
    of the top corners. My second-review count (0 of 800, now) judged
    from the foot's axis with no lean, so it shared the code's blind spot.
  - Cause: `bare` judges each face from `(x, h, z)`, the foot's axis
    without the lean (`trees.js`, the two `away` calls in its side loop).
    The lean is up to ±0.06 x size tiles, about 1.9 units, on each axis.
    The top's half-width is 1.5 units, so near the top that point can lie
    outside the trunk on the side it leans to.
- **Seen.** Seed 9, 37742,30116, yaw 160, tilt 40, zoom 85, 2x, drawn
  single-sided: the near dead tree's trunk narrows to a spike, and its
  broken top floats detached above it. Double-sided, it is a whole trunk
  (`review3-trunk-gap.png`: left as drawn, right double-sided;
  `review3-town.png`). On snow at yaws 120, 250 and 340
  (`review3-snow-y*.png`) most trunks read whole at a glance; some show
  the notch.

## Fourth review (after 7f1e03b)

**Verdict: PASS for the whole step.**

- **Dead trees, by count.** I rebuilt 1200 dead trees with `tree()` in a
  throwaway Vitest file, since deleted: 400 each of snag, deadtree and
  snowsnag, at level 0. None faces inward, by any of three checks:
  - each trunk side's normal against the leaned axis at the face's
    height: 0;
  - all 7 trunk faces against the trunk's own centroid: 0;
  - the 12000 stub faces, each against its own stub's centroid: 0.
- **Dead trees, seen.** Seed 9, 37742,30116, yaw 160, tilt 40, zoom 85, 2x:
  - The trunk drawn single-sided is the same as double-sided
    (`review4-trunk.png`: left single, right double; `review4-town.png`).
  - Single against double-sided, no pixel differs on a dead tree. What
    differs is the cars that drove on between the two shots and thin edges
    on the firs.
  - On snow at yaws 120 and 250 (`review4-snow-y*.png`), every dead trunk
    is whole: a broken top, its stubs, and snow on the top.
- **The rest of the step.** 7f1e03b touched only `view3d/trees.js` and its
  test. So nothing has changed since round two checked the road seams,
  the road joins and levels, and the cars.
