# 10-world - review

Verdict: **FAIL**. The kerb fix brought shadow acne onto every lit roof
and wall at the zoom the game opens at. The worker, the cache, far trees
and edits are sound. Panning over unseen ground leaves the screen blank.

How: this commit beside its parent (2e6c0a9), Vite dev, headless Chromium,
seeds 9 and 14, zooms 85 to 7.15, tilts 30 to 90; pans by wall clock.

## Must fix

1. **Shadow acne on buildings** (`buildings.js:105`, `shadowSide = DoubleSide`).
   Flat roofs and lit walls are stippled diagonally at scale 21.5 (start)
   and 14. Repro: seed 9's town, yaw 45, tilt 45, scale 14. Setting
   `buildings.material.shadowSide = null` removes it
   (`review-acne-s9.png`: left null, right this commit;
   `review-acne-town-s9.png` at 21.5). Seed 14 at start zoom, the same
   (`review-acne-s14.png`, parent left). The rewritten golden shows it
   too: the hatching on its right-hand flat roofs is acne, not cloud.
   Unseen at 85, where the report looked. 2D had none.
2. **Panning over unseen ground shows empty sky-blue** (`review-pan-s9.png`,
   top-left). Start zoom, 90 tiles/s (a screen in half a second): 92% of
   the wanted chunks are missing on average, the whole view is blank, and
   it fills 2.9 s after the drag stops. At 45 tiles/s: 24% missing on
   average, 67% at worst. Furthest zoom, a screen in 2 s: 66% missing,
   11 s to fill. Fine at 20 tiles/s and back over ground already seen.
   The worker's own cost, not software GL: in node `chunkOf` on fresh
   ground is 392 ms a chunk (worst 980), so one worker makes ~2.5 a
   second where a brisk drag wants ~6. The parent froze instead (0.9-2 s
   frames). Better, but the owner's first drag off the town is blank; 2D
   never showed missing ground. Needs a cheap stand-in for a missing
   chunk (the Earth's rough heights and kinds) or more workers.

## Lesser

- Kerb smear: gone (`review-kerb-s9.png`, left without the fix). Rays
  toward the sun from that pavement (seed 9, 37770,30113) hit the
  terrace, whose wall faces away from the sun, so the dark there is right.
  The sliver left is the lit kerb top and a gap at the crossing: real sun.
- 09c/09d picture holds: ground, shore, grid, light, snow, roads and cars
  match the parent. Mottling and cloud shadows moved. No repeat or
  banding at the furthest zoom or from straight down.
- Far trees: no line at level borders. Forcing level 1 everywhere changes
  under 0.3% of pixels, and the colour is the same to the fog
  (`review-far-trees-s14.png`). On seed 9's snowy peak the trees now cover
  snow that showed bare before (`review-far-snow-s9.png`, parent left).
  The world has snowspruce there; the parent just stopped trees at 80.
- Worker = page: 92 of 92 kept grounds and 60 of 60 tree sets are the
  same to the byte as the page's `chunkOf` and `treesOf`. Seams between
  page-made and worker-made chunks: 392 vertex pairs, difference 0.
- Edits: a 2x3 Raise across two worker chunks' edge marked both touched
  at once and re-meshed them in 2 frames. The seam stays 0 and the trees
  are cleared (`review-edit-s9.png`). `touched` covers all the save
  state chunkOf and treesOf read; no gap found.
- No coarser far ground: sound. At the furthest zoom the ground is the
  same in both commits (40 to 48 calls). The whole rise is trees to the
  fog: 55 to 77 calls and 258k to 344k triangles (yaw 45), 57 to 95 calls
  and 211k to 388k (yaw 200, tilt 30). The bounds of 130 calls and 560k
  triangles are justified.
- Memory: an Earth is ~70 MB in node, two before meshes. No phone run.

# Round 2 (HEAD 45bfc25)

Verdict: **FAIL**, on one new defect: sky shows through slits between a
stand-in and a real chunk. Both round 1 findings are fixed.

1. Acne: fixed. At scale 14 the stipple is gone and roofs look as they
   did before the step (`review2-acne-s9.png`: parent, round 1, now).
   Roof noise is 63.5 against 60.1 before the step and 72.2 in round 1
   (scale 14); at 21.5 it is 52.0 against 52.4. I checked seeds 9 and
   14 at 14, 21.5, 30, 60 and 85, yaws 45, 160 and 290, and from
   straight down. I also set a low sun by hand (dir -0.9, 0.2, -0.35):
   long shadows, no stipple (`review2-lowsun-s9.png`, `-s14.png`).
   - normalBias is 0.078 at zooms of 21.5 and out, 0.025 at 85. Shadows
     still meet the feet of buildings and trees at 14 and 21.5; I saw no
     peter-panning.
   - The kerb at 85 is the same as in round 1, still clean. The golden's
     roofs are clean.
2. Holes: fixed, none seen. Drags by wall clock at 45 and 90 tiles/s,
   a screen in 2 s and a screen in 0.5 s at the furthest zoom: 0 frames
   with a hole on seeds 9 and 14 (`review2-pan-n90-s9.png`). The swap
   from stand-in to real ground took 1.4 to 7 s at the start zoom and
   13 to 19 s at the furthest on this slower machine.
   - A stand-in never stays: each was replaced.
   - Over the town, a jump back gives 4 of 5 chunks as stand-ins for 3
     frames, then the real ground. Buildings stand on the unshaped sheet
     only that long.

## Must fix

- **Slits where a stand-in meets real ground** (`review2-slit-s9.png`).
  A light-blue line of sky (174,200,220) runs along a chunk edge. It was
  in 3 of 19 shots taken during seed 9's pans: the 90 tiles/s drag and
  the furthest zoom. Cause: the skirt hangs only down from the stand-in's
  edge. Where the real chunk's edge is higher, nothing fills the gap.
  Measured in node on 36 fresh chunks: the real edge is above the
  stand-in's at 574 of 1764 edge points, by more than a step at 83, and
  by up to 8.5 steps. A skirt that also rises, or a skirt on the real
  chunk, would close it.

## Lesser

- Stand-ins where the real ground differs most:
  - Sea ice: the stand-in is all open dark sea, and the real ground has
    white floes (`review2-standin-ice-s9.png`, 47427,24537). Seed 14's
    fast pan north showed dark-blue squares against ice for 19 s.
  - Snow: the stand-in is plain green where a snow band and rock come in
    (`review2-standin-snow-s9.png`).
- At the furthest zoom the forest arrives as squares of trees over bare
  grass, one chunk at a time, for 13 to 19 s (`review2-pan-far-s9.png`).
  It is honest about what one worker can do, but plain to see.
- test:pan3d's ground bounds at 18 / 32 ms: acceptable. They pay for
  stand-ins instead of blank ground (about 8 ms a frame at 60 Hz, more
  on a slow device: STAND_SHARE goes up to 100 ms). The bound now covers
  the plain phases too, so a regression there would pass unseen. A bound
  of its own for the phases with no stand-ins would keep 8 / 16.

# Round 3 (0884873; later commits change docs only)

Verdict: **FAIL**. The skirts close the slits, and the stand-in's ice and
snow are right. But at a cliff that runs along a chunk edge the new
skirt is drawn on the rock wall.

## Must fix

- **The skirt shows on cliff walls at chunk edges**
  (`review3-skirt-cliff-s14.png`, `review3-skirt-cliff2-s14.png`: left
  45bfc25, right now).
  - Repro: seed 14, camera at 41376.01,16775.5 (also 41424.01,16752.5),
    yaw 270, tilt 30, scale 60.
  - The rock wall at the edge gets vertical streaks of green grass and
    white snow: the skirt is coloured and lit as its top vertex.
  - Cause: the skirt hangs in the same plane as the wall and fights it.
    It reaches 16 steps; this wall is 7-10.
  - 2,978 to 3,795 pixels change against round 2 at yaw 270; 0 to 38 at
    other yaws.
  - How often (in node, 480 x 480 tiles round each place): 8 edge tiles
    on 4 chunk edges round seed 14's town, about 160 tiles from it; none
    round seed 9's town or massif. Rare, but rock that turns green is
    plain to see.
  - Possible fixes: no skirt along an edge tile that has a wall, or hang
    it from the lower side of the break.

## Checked and right

- Slits: gone. Seed 9 drags, wall clock, 45 and 90 tiles/s at the start
  zoom, a screen in 2 s and in 0.5 s at the furthest: 0 holes, and 0
  sky-coloured pixels below the fog in all 22 shots (round 2: 174 in one
  of them).
- Stand-in ice and snow:
  - Ice: at 47427,24537 the stand-in now shows ice floes, as 8-tile
    squares against the real ragged edge (`review3-standin-ice-s9.png`).
  - Snow: the snow band now shows on the stand-in
    (`review3-standin-snow-s9.png`).
  - Shore: on the stand-in the water is a little lighter than on the
    real ground, with a straight edge, until the swap.
- Skirts elsewhere: no wall shows between two real chunks, at a shore,
  through water, or from tilt 30 at 4 yaws. Lowering 2x3 tiles 4 times
  across two worker chunks' edge gives slopes and no wall; the seam is 0
  (245 pairs).
- No regression: seed 9's town at 14, 21.5, 30, 60, from straight down,
  at 9, and under a low sun. Each shot differs from round 2 in at most
  21 of 625,000 pixels. Acne stays gone and the kerb stays clean.
- test:pan3d's "pan near, back" at p99 8.2 ms (6.3-6.8 before skirts):
  a real but small cost of the skirt. That phase applies chunks from
  the kept, and the skirt adds 768 vertices (about 18 KB) to each one
  uploaded. A 12 ms bound is acceptable; 10 would leave less room.

# Round 4 (3ad4739)

Verdict: **PASS**. The streaks on cliffs are gone, the slits stay
closed, and nothing else moved.

- Cliffs on chunk edges: no streaks. I used the repro (seed 14,
  41376.01,16775.5 and 41424.01,16752.5) at yaws 0, 90, 180 and 270,
  tilt 30, scale 60 (`review4-cliff-s14.png`: left 45bfc25 with no
  real-chunk skirts, right now). Against 45bfc25 each shot differs by 0
  to 333 pixels; round 3 differed by up to 3,795.
- Slits:
  - Drags: seed 9, 45 and 90 tiles/s, a screen in 2 s and in 0.5 s at
    the furthest zoom. 0 holes, 0 sky pixels below the fog in 20 shots.
  - A forced checkerboard (every other chunk kept as its stand-in) near
    seed 9's massif, at tilt 30 (yaws 0 and 45), 88, and a camera
    looking straight along a chunk edge: 0 sky pixels, and no dark line
    between a stand-in and a real chunk (`review4-checkerboard-s9.png`,
    trees hidden).
- Nothing else moved: 12 shots of seed 9's town (14 to 85, from
  straight down, low sun) differ from round 3 by at most 33 of 625,000
  pixels. Acne stays gone.

Lesser:

- A 1-pixel green line shows down a dark cliff wall when the eye sits
  almost in a chunk edge's plane. It appeared with the set-back skirt
  and was not in round 3 (`review4-edgeon-line-s14.png`). Repro: seed 14,
  41376.01,16775.5, yaw 180, tilt 30, scale 60. This needs a yaw of
  exactly 0, 90, 180 or 270 with the eye within about 0.1 tile of an
  edge plane. Rare and thin; it can wait.
- test:pan3d's "pan near, back" at p99 10.3 ms, worst 17.2: the skirt
  costs more than I judged in round 3.
  - In node, meshing a chunk whose blocks are already made takes
    11.2 ms, against 6.0 in round 1.
  - The machine is about 1.4 times slower today (the Earth took 9.3 s
    against 6.2; trees 14.3 against 10.5 ms). That leaves about 3 ms a
    chunk for the skirt: on a touched chunk meshed on the page, and in
    each upload.
  - Not a blocker: the page meshes one touched chunk a frame. But it
    should not grow again. The 24 ms bound is loose; the cheaper route
    is a skirt only beside a stand-in, or a faster `topAt`.
