# 05c - A pinch zooms the camera: adopt behind `pinchZoom` (with `screenPixels`), off until the owner's look on a phone and G

With the flag a pinch sets the camera's zoom every move (still pulled onto 0.5, 1, 2 within SNAP) and, let go, eases it to the nearest step in 180 ms - no page scaling. The canvas and every target are the page's size, made only on a resize. In the sweep, target reallocations go from 416 to 0. At the steps the frame is today's.

| phase (scene)          | config (sP = screenPixels, pZ = pinchZoom) | reallocs / 60 frames | Mpx clear/quads/lit/blit a frame | at the step vs without pZ        |
| ---------------------- | ------------------------------------------ | -------------------- | -------------------------------- | -------------------------------- |
| sweep 0.4-2.4, settle  | base                                       | 416                  | 3.34/9.68/1.67/0                 | -                                |
| (pinch-10k)            | sP / sP+mip+texel                          | 236                  | 1.41/4.30 (4.49)/0.70/0          | -                                |
|                        | sP+pZ / sP+mip+texel+pZ                    | **0**                | 1.41/4.30 (4.49)/0.70/0.49       | -                                |
| 0.5, 0.667, 1 (zoom-*) | sP±pZ, sP+mip+texel±pZ                     | 0                    | 2.05/6.21-6.90/1.02/0            | counts and hashes equal          |
| 1.5 (zoom-10k-z15)     | sP+pZ                                      | 0                    | 0.91/2.97/0.45/1.02              | pictures equal (+1 blit), = base |
| 2 (zoom-10k-z2)        | sP+pZ                                      | 0                    | 0.51/1.63/0.26/1.02              | pictures equal (+1 blit), = base |

C: `npm run perf`; base = `baseline.json` (new: `canvasSizes`, `reallocs`, `blitPixels`, pictures; scenes `zoom-10k-z15`, `-z2`, `pinch-10k`). "Pictures": countinggl's hash of the picture as it reaches the page (the `screen` target taken for the canvas, its NEAREST whole-frame blit for the page's stretching). V: perf:check clean; `world:compare` IDENTICAL with `screenPixels,mipSprites,texelLight,pinchZoom`. In the game (SwiftShader, a ctrl+wheel pinch 0.85-2.5, let go → 2): canvas 1280×800 throughout, no GL errors, the tile under the pointer the same throughout; frame targets made again: 0 (128 without pZ). Quick G (Chrome, Iris Xe; not a claim): sweep 26.3 / 6.4 / 4.2 ms a frame (GPU 7.4 / 6.8 / 4.7), base / sP+mip+texel / +pZ.

**Design**: Viewport `anyZoom`: backing store = the page at every zoom, `canvas.width` set only when it changes. Zoomed out: the `screenPixels` path at any zoom (not a p/q: `snap` 1/zoom, whole frame pixels). Zoomed in: the frame (camera's pixels) drawn in the targets' corner, cleared within a scissor, lit into `screen` and blitted NEAREST onto the canvas (glview `present`, from Lighting end). The lamps' light is read through `fit`.

**To try**: `?engine=screenPixels,mipSprites,texelLight,pinchZoom` on the game's address (or the debug panel's switches, then restart), pinch.

- Drawbacks: zoomed in, one copy of the page's pixels a frame (1.02 Mpx); one more page-sized RGBA8 target. Mid-pinch below 1 a frame pixel isn't a whole number of texels: uneven pixels, a slight shimmer, and the dither may slip a pixel. At 1.5 and 2 the lamps' widest glow is blurred from a page-sized map, so it can differ a little near the top and right edges.
- Surprises: countinggl hashes objects by creation id, so `screen` is made after the lazy programs. A pinch in the game can still re-make the sprite pages (a 1024² renderbuffer) when new pictures arrive. That is not a frame target.
- Stale refs: `audit-isometrica.md` glview (begin 1383→1730, light 1775→2288, readHeights 1438→1822); measuring.md gpuPhase 986→1252.
- GPU questions: frame and GPU ms mid-pinch (pinch-10k), base vs sP+mip+texel vs +pZ (perf:gpu runs it).
- Next: the owner pinches on the preview, then a full G run. Then turn it on by default with `screenPixels`. The deferred core can keep these fixed targets and the final enlargement.
