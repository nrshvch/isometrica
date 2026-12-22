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
