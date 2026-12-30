# 05d - The device's pixels, never finer than a texel: adopt behind `devicePixels`, off until the owner's look and G

Canvas at device pixels (the device-pixel box, else `devicePixelRatio`; re-read on change), CSS size unchanged, targets fixed. Zoom × ratio < 1: the zoomed-out path on device pixels. ≥ 1: the frame in texels, lit per texel, enlarged by glview `present` - NEAREST blit by a whole factor, else sharp bilinear (SHARP_FS).

| dpr  | zoom        | Mpx clear/quads/lit + present, pZ → +dP | enlarge          | texel frame   |
| ---- | ----------- | --------------------------------------- | ---------------- | ------------- |
| 1    | all, pinch  | same (1.5: blit → sharp)                | as before        | equal         |
| 1.25 | 0.5 / 0.667 | 2.05/6.7/1.02 → 3.20/10.3/1.60          | none             | finer         |
| 1.25 | 1 / 2       | + sharp 1.60                            | sharp 1.25 / 2.5 | equal         |
| 2    | 0.5 / 0.667 | → 8.19/24.9/4.10; 4.60/14.6/2.30 + 4.10 | none / sharp 4/3 | finer         |
| 2    | 1 / 2       | + blit 4.10                             | NEAREST 2 / 4    | equal         |
| 3    | 0.5 / 0.667 | → 8.19/24.9/4.10; 4.60/14.6/2.30 + 9.22 | sharp 1.5 / 2    | finer         |
| 3    | 1 / 2       | + blit 9.22                             | NEAREST 3 / 6    | equal         |

C: `npm run perf`, all with sP+mip+texel; scenes `zoom-10k-z*-dpr{125,2,3}`, `pinch-10k-dpr2` added, base = baseline.json. Pinch reallocs 0. V: perf:check clean; `world:compare` IDENTICAL with all five flags. Game (emulated phone): canvas fixed, no GL errors, pointer scale right. G-quick (Chrome, Iris Xe, not a claim), GPU ms pZ → +dP: dpr 1.25 z1 2.1 → 2.8; dpr 2 z05 5.2 → 11.2 (base 10.5), z0667 8.3 → 6.4, z2 0.6 → 0.4.

**Fixed too, the owner's 0.667 lighting:** with `mipSprites` at 0.667 a pixel's way mixed level 0 (black = up) with level 1 (up as a vector): flat ground tilted, roads lit oddly, lamp pools cut. Ways now from lod ≥ 1 (glview `meanWay`); checked in the game.

**To try:** debug panel, "Engine (on the next start)": `screenPixels`, `mipSprites`, `texelLight`, `pinchZoom`, `devicePixels`, Restart - or `?engine=screenPixels,mipSprites,texelLight,pinchZoom,devicePixels`.

- Drawbacks: pixels ∝ device pixels (dpr 3, 0.5: 4× step 05's); a present pass when enlarged; hair lines a device pixel zoomed out.
- Surprises: an emulated screen's devicePixelRatio isn't its pixels; the ratio comes from the box.
- Not fixed: R7's lamp glow - targets stay device-size, so it now applies at zoom 1 on dpr > 1 too.
- Stale refs: glview begin 1730→1763, present 1869→1907.
- GPU questions: frame/GPU ms at dpr 1.25 and 2, zooms 0.5-2, pZ vs +dP.
- Next: the owner's look; a full G run; on by default.
