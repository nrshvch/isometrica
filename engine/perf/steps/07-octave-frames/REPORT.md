# 07 - Zoomed out by octaves: frames at a power of two, resampled: adopt (owner's look pending)

`octaveFrames` (default on): below zoom 1 the frame is u = 2^floor(log2(1/zoom)) city pixels a pixel (1 above 0.5, full sprites; halves from u 2), camera snapped to u, resampled by k = zoom × u × ratio - enlarged as before, k < 1 a new box-filter shrink (SHRINK_FS, 3×3 texelFetch). Targets 2× CSS per axis at dpr 1 (`Viewport#roomWidth`), made on a resize only.

| scene (dpr 1 unless said)       | config          | axis              | before      | after         | Δ                    |
| ------------------------------- | --------------- | ----------------- | ----------- | ------------- | -------------------- |
| z1, z15, z2, z05, z025 (any dpr) | sp,pz,hs → +oct | picture           | -           | -             | equal                |
| zoom-10k-z0667                  | "               | Mpx shaded / Mtex | 7.52 / 9.57 | 17.94 / 30.74 | frame 2.25×          |
| zoom-10k-z0333                  | "               | Mpx shaded / Mtex | 3.88 / 5.93 | 9.75 / 22.55  | frame 2.25× (u 2)    |
| zoom-10k-z0667-dpr2             | "               | Mpx shaded        | 11.62       | 21.02         | blit → sharp pass    |
| pinch-10k / -dpr2               | "               | Mpx shaded        | 5.50 / 9.10 | 9.66 / 12.75  | canvasSizes, reallocs 0 |

- Drawbacks met: mid-octave up to 4× the CSS pixels (0.667: 2.25×, full sprites supersampled) plus a 9-fetch full-canvas shrink; at dpr < 2 every target is 4× the area at every zoom - zoom 1 too, where the light map's clear and mips and the stencil clear cover all of it; the dither smooths between octaves (agreed).
- Surprises: none - exact 0.5, 0.25 and every zoom ≥ 1 draw the same picture at every dpr (call hashes differ only by the scissor and the sharp pass's new `top` uniform, outside the picture); base equals the baseline. SHRINK_FS checked in headless Chromium against a CPU box filter: within half a level, nothing read past the frame.
- Knowledge that no longer holds: camera.md "squashed NEAREST", "slight shimmer mid-pinch" (flag off only; updated). Refs moved: viewport setSize ~560-680, octaveOf ~712; glview begin ~1505-1600, present ~1665-1775; lighting begin ~323-363; frames.js:63; glsink begin ~605-660, present ~813.
- GPU questions: frame and GPU ms through a pinch 1 → 0.25 (pinch-10k, z0667, z0333), dpr 1 and 2, octaveFrames off vs on (queued in `gpu/run.mjs` PLAN); zoom 1 dpr 1 GPU ms for the 4× targets.
- Next: scissor the light map's and stencil's clears, mip only the frame's share; LOD paintings at 0.25 as an octave.
