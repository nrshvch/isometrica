# 05e - Pixel light: adopt behind `pixelLight` and `halfSprites`, off until the owner's look and G

`pixelLight` (with `screenPixels`): the frame at the page's CSS pixels at every zoom, on a device-pixel canvas, enlarged by `present`; sprites NEAREST; one shading and shadow march a pixel; targets fixed. `halfSprites`: zoom 0.5 and out, sprites from half-size variants made on the fly (shared/pixels halve), the full slot let go of. `mipSprites`, `texelLight` removed.

| zoom  | config | slots | area Kpx | page KB up | Mpx clear/quads/lit | Mtex | hashes vs base |
| ----- | ------ | ----- | -------- | ---------- | ------------------- | ---- | -------------- |
| 1     | all 3  | 853   | 3640     | 12655      | 2.05/6.66/1.02      | 9.7  | equal          |
| 0.5   | base   | 1002  | 4153     | 14413      | 8.19/25.8/4.10      | 38.1 | -              |
| 0.5   | sP+pL  | 1002  | 4153     | 14413      | 2.05/6.45/1.02      | 9.5  | differ         |
| 0.5   | +hS    | 1002  | 1158     | 3603       | 2.05/6.45/1.02      | 9.5  | differ         |
| 0.667 | sP+pL  | 988   | 4109     | 14263      | 2.05/6.68/1.02      | 9.8  | differ         |
| 0.667 | half   | 988   | 1145     | 3566       | 2.05/6.68/1.02      | 9.8  | differ         |
| sweep | sP+pL  | 1002  | 4153     | 14413      | 2.05/6.59/1.02      | 9.7  | differ         |
| sweep | +hS    | 1855  | 4797     | 23910      | 2.05/6.51/1.02      | 9.6  | differ         |

C: `npm run perf`, new `pages-10k-*` scenes (1000 pictures). Counts from a page model in the bench (`bench/pages.js`), not the real allocator - the bench can't import isometrica. Shadow marches: one a lit pixel. Sweep: 1002 variants made, 520 originals let go of and painted again; the model never evicts. Base = `baseline.json`; `--update` only for the additions (old values kept, dead `levels` dropped). Zoom 1 dpr 1 hashes equal base; 1.5 and 2 shade 4×. Pinch reallocs 0. Differential ok in every config.

V: perf:check clean; `world:compare` IDENTICAL flags off and on.

Game (city-sim build, SwiftShader): 2 → 1 → 0.667 → 0.5 → 0.333 → 2, a pinch's path: no GL errors, no holes; made 498 at 0.5, let go 495, painted again 169 at 2. Picks equal the full sprites' at ≥0.667, 98.5% at 0.5/0.333 (edges: the drawn mask is coarser).

**0.667 full vs half:** half is 28% of the area, 25% of the upload, same pixels and fetches; 1.5 texels a pixel against 0.75. G-quick (Chrome, not a claim) GPU ms: full 2.31, half 2.43; 0.5: base 12.4, sP 3.4, pL 2.7, hS 3.1. Default full (`halfFrom` 2).

**Design:** a Half is its own cache entry, four in a full slot; source x = page + HALF, FETCH halves the texel; zoomed in, the variant drawn stretched until the full one is painted again.

**To try:** debug panel, "Engine (on the next start)": `screenPixels`, `pixelLight`, `halfSprites` (+ `pinchZoom`, `devicePixels` to compare), or `?engine=screenPixels,pixelLight,halfSprites,pinchZoom`. A removed name warns and is left out.

- Drawbacks: zoomed in shades 4×; variants stay after a sweep until LRU evicts; margin capped at 2.5 frame pixels a city pixel; `halve` now straight (two of four there).
- Surprises: half sprites saved no GPU ms here.
- Stale refs: glsink header's glview begin ~1383→1497, gpuPhase ~1000→1103.
- GPU questions: frame/GPU ms at 0.5-2, pL vs hS, dpr 1.25/2 ± dP.
- Next: the owner's look; drop variants on zoom-in?
