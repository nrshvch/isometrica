# 05b - Zoomed out, a pixel its texels' average: inconclusive - both flags off, the owner's look and G next

`mipSprites`: two mip levels per slot (shared/pixels `halve`: premultiplied mean, renormalised normals, nearest depth), sampled by coverage. `texelLight`: the dither at its expected value, four shadow taps marched together. Zoom ≥ 1: counts and hashes equal base.

| zoom  | config (sP = screenPixels) | Mpx clear/quads/lit | Mtex  | quick G ms (GPU), Chrome, Iris Xe |
| ----- | -------------------------- | ------------------- | ----- | --------------------------------- |
| 1     | all four                   | 2.05/6.56/1.02      | 9.63  | - (hashes equal)                  |
| 0.667 | base                       | 4.60/14.60/2.30     | 21.50 | 5.42 (6.29)                       |
| 0.667 | sP                         | 2.05/6.50/1.02      | 24.17 | 4.37 (3.33)                       |
| 0.667 | sP+mip                     | 2.05/6.90/1.02      | 16.84 | 5.42 (6.79)                       |
| 0.667 | sP+mip+texel               | 2.05/6.90/1.02      | 49.61 | 43.38 (7.88)                      |
| 0.5   | base                       | 8.19/24.86/4.10     | 37.15 | 10.42 (10.39)                     |
| 0.5   | sP                         | 2.05/6.21/1.02      | 34.12 | 4.27 (3.11)                       |
| 0.5   | sP+mip                     | 2.05/6.69/1.02      | 16.41 | 4.69 (4.58)                       |
| 0.5   | sP+mip+texel               | 2.05/6.69/1.02      | 49.18 | 5.03 (5.23)                       |
| 0.333 | base, sP, +mip, +texel     | quads 25.70, 2.86, 3.22, 3.22 | 53.4, 31.6, 9.5, 42.3 | -          |

C: base = baseline.json (new keys `fetches`, `levels`). Levels: +5/16 page memory, 0.16-0.43 ms CPU a slot at upload. Mtex: glsink's declared fetches, texelLight's an upper bound. V: perf:check clean; `world:compare` IDENTICAL flags off and on; no GL errors headless. No pictures (owner: preview).

**To test**: `?engine=screenPixels,mipSprites,texelLight` on the game's URL (`screenPixels,mipSprites` = sprites only), zoom below 1; `mipSprites` must be there at load.

- Drawbacks: quads padded half a pixel (+6-12 % quad pixels); pages pack looser (gap 4, flag on).
- Surprises: separate shadow taps cost ~3× the lit pass - marched together instead. Quick G: mip +1.5 ms GPU at 0.5 (expected ~equal); z0667 texelLight 43 ms is an outlier.
- Stale refs: glview's line numbers moved +190-290 (begin 1719, batch 2122, light 2180).
- GPU questions: zoomed-out frame and GPU ms, sP vs +mipSprites vs +texelLight (report.mjs answers).
- Next: the owner on the preview (thin detail, shimmer in a pan); a full G run; then default on.
