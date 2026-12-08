# 05f - Half sprites painted from the model; per texel in, crisp out: adopt

At zoom ≤0.5 (`halfSprites`), variants are painted by the worker at half scale: the same model on a grid half as big, every layer, no resampling. `pixelLight`, `devicePixels` and `shared/pixels` halve are gone. Flags left: `screenPixels`, `pinchZoom`, `halfSprites`.

| generator kind                                | half? | worker ms full / half |
| --------------------------------------------- | ----- | --------------------- |
| stones                                        | yes   | 190 / 50              |
| trees                                         | yes   | 32 / 8.2              |
| parks, houses, oldtown, shops, terrain        | yes   | 2.6-4.5 / 0.7-1.5     |
| utilities, civic, flats, offices, foundations | yes   | 0.6-2.0 / 0.2-0.6     |
| roads, smoke, vehicles, sites, animals        | yes   | 0.04-0.4 / 0.02-0.13  |

Node, 20-60 pictures a kind, all looks: half is 0.22-0.48× the time for 0.25× the pixels. Full scale is byte-identical to HEAD for all 17 kinds. In the game's worker, 300 half paints took 3.3 s against 12.8 s for 417 full.

- No variant: burnt composites (client/burnt works on full pixels), composites at a fraction of a pixel.
- Design: `gen/scale.js` holds the grid (scale and phase); pixel i's middle is at (i+0.5)/s − phase, and every painter sizes and samples through it. catalog `paint({scale, phaseX, phaseY})` fills a `%h` sheet. cachedsprite puts each part at `x>>1` (phase `x&1`) and halves heights and feet. A Half takes a quarter slot; the original is released.
- Flags now:
  - `screenPixels`: a device-pixel canvas made on a resize only. Zoom ≥1: a texel frame enlarged by zoom × dpr. Zoom <1: a CSS-pixel frame, sprites NEAREST, enlarged by dpr. Whole factors are NEAREST, fractions sharp bilinear.
  - `pinchZoom`: any zoom.
  - `halfSprites`: as above.
- Removed: `pixelLight`, `devicePixels` and the engineflags warning (back to 05d's rule), COVERED, MOST_IN, glsink MINI_FS, `halve` with its tests and bench.
- C: base equals `baseline.json` (`--update` only added `pages.halfPaints`). At zoom ≥1 with the flags (dpr 1, 1.25, 2, 3), pictures equal base; only the enlargement differs. pages-10k-z05 with halfSprites: page KB 14413 → 3603, 1002 half paints.
- V: perf:check clean (9 steps). `world:compare` IDENTICAL with the flags off and with `screenPixels,pinchZoom,halfSprites`. The game (SwiftShader, dpr 1 and 1.25, zooms 2 → 0.333 → 2, a pinch): 0 GL errors, no holes, 299 half paints, 858 originals let go. Picks match the full sprites 98-98.6% at ≤0.5 (edges) and 100% elsewhere.
- Drawbacks met: at dpr >1 the canvas is the device's size at every zoom.
- Surprises: under an emulated dpr, headless Chromium's device-pixel box is the CSS size, so the check used devicePixelRatio.
- Knowledge that no longer holds: 05e's per-page-pixel shading zoomed in.
- GPU questions: zooms 0.5-2 at dpr 1.25 and 2, base vs `screenPixels` (± `halfSprites`).
- Next: the owner's look, `?engine=screenPixels,pinchZoom,halfSprites`.
