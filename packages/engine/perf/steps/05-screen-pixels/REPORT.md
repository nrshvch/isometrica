# 05 - Pixels in proportion to the screen: adopt behind `screenPixels`, off until the owner's look and G

Zoomed out with the flag, the backing store is the page's pixels and the zoom, as p/q, goes into the projection; the camera moves q of its pixels at a time so pictures keep their place among the screen's. Every pass shades the screen's pixels at every zoom < 1; at ≥ 1 nothing changes.

| zoom (scene)  | base Mpx clear / quads / lit | screenPixels       | shaded × | hashes vs base   |
| ------------- | ---------------------------- | ------------------ | -------- | ---------------- |
| 1 (z1)        | 2.05 / 6.56 / 1.02           | 2.05 / 6.56 / 1.02 | 1.00     | equal (all 11)   |
| 0.667 (z0667) | 4.60 / 14.60 / 2.30          | 2.05 / 6.50 / 1.02 | 0.45     | differ, expected |
| 0.5 (z05)     | 8.19 / 24.86 / 4.10          | 2.05 / 6.21 / 1.02 | 0.25     | differ           |
| 0.333 (z0333) | 18.47 / 25.70 / 9.23         | 2.05 / 2.86 / 1.02 | 0.11     | differ           |
| 0.25 (z025)   | 32.77 / 25.70 / 16.38        | 2.05 / 1.61 / 1.02 | 0.06     | differ           |

C per drawn frame, `npm run perf -- --flags=screenPixels`; base equals `baseline.json` (z0667, z0333 added). U A/B, one process: 0.82-1.22×, no claim. V: `world:compare` IDENTICAL flag on vs off (`fingerprint.mjs --engine=`).

Minified pictures (glview `COVERED`; rendering camera.md "Zoomed out"): colour = mean of the opaque texels a pixel covers; silhouette, normal and height = the texel under its middle (a pick, never a mean). Dither, rain, x-ray checker and bolt width at the screen's pixels, laid from the world origin (whole by the snap); lamp blur mips `log2(unit)` finer; shadow map at screen pixels; turner heights upscaled back; words LINEAR-minified; hair lines stay gl.LINES.

Pictures (SwiftShader, generated town; base | flag, crop ×3): `C:\Users\Denis\AppData\Local\Temp\isometrica-step05\side-by-side\` `day-z0667`, `day-z05`, `day-z0333` (mid-turn zoom), `night-*` same, `day-z1`, `night-z1`, `pan-z05-0..3`, `day-turn`; raw frames one folder up.

- Drawbacks met: crisp pixel art instead of the browser's blur; the dither (lamp pools, fraying shadows, cloud edges) shows as a coarse screen-pixel pattern, strongest at night; grid hair lines a full screen pixel, darker than today's averaged half-pixel; the camera lands up to q/2 of its pixels (≤1 screen pixel) off where asked.
- Surprises: headless SwiftShader can't capture mid-turn (the turn ends first): `day-turn` is just after; the turn draws at z0333.
- Knowledge that no longer holds: glview refs past ~line 110 in `audit-isometrica.md`, `cost-model.md`, measuring.md (`986-1055`) moved +50-90 (gpuPhase 1009→1062).
- GPU questions: z0667, z05, z0333, z025 sustained and GPU ms, base vs screenPixels (perf:gpu runs it on zoom scenes; report.mjs answers).
- Next: the owner judges the pictures (kill criterion); if night dither reads as noise, dither the lit pass at the city's pixels averaged over the footprint, or a 2×2 pattern; then default on.
