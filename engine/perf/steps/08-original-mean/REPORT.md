# 08 - Half sprites gone; zoomed out, the original supersampled: adopt (owner's look pending)

`halfSprites` and everything behind it are gone: the flag, canvascache Half/variant/letGo, cachedsprite's half placement and drawn/shown, spritecache halfSheet, generator `halfPainted`, generatorcore's scaled lightsOf, `shared/gen/scale.js` and every painter's scale path (back to pre-05f), glview HALF, the bench's half model. With `octaveFrames` at u >= 2 every sprite is drawn from its own full slot: glview MEAN makes the colour the mean of the opaque texels of the u x u block, clamped to the sprite's rect; shape, normal, height and the night's shine stay the texel at the middle (a light on or off). u 4: the full 4 x 4; u 8+: 4 x 4 spread over the block. Lit and plain sprite passes; xray and stamp still pick.

| check                                          | result                                          |
| ---------------------------------------------- | ----------------------------------------------- |
| lint, format:check, npm test                   | clean (138 tests)                               |
| gen pictures, HEAD vs now (1160, all 17 kinds) | IDENTICAL                                       |
| world:compare, defaults / flags off            | IDENTICAL / IDENTICAL                           |
| game 2 → 0.25 → 2 + a pinch (SwiftShader)      | 0 GL errors, no holes, 0 evictions (HEAD 1048)  |
| glsink MEAN shaders in Chromium                | compile and link                                |
| C / U (perf, perf:check)                       | not run (owner tests)                           |

- V by eye (`%TEMP%/isometrica-08/*-mid.png`): z0.5 - the same picture as 05f's halves, colours a touch softer at edges; z0.333 - same composition, trees and roofs slightly smoother, outlines as crisp.
- Bench: pages.js models full slots only (slots, area, bytes); glsink draws u >= 2 with lazily made MEAN programs, `fetches` = means². Scene `pages-10k-z0667-half` removed; the GPU PLAN drops the halfSprites configs.
- Baseline: left alone (CI doesn't read it). The next `npm run perf` reports `pages.made/halfPaints/letGone/repainted` gone and `pages-10k-z0667-half` unrun until `--update`.
- Drawbacks met: up to 16 fetches a pixel (17 with the pick) in the sprite pass at u >= 2; full-slot page memory at every zoom.
- Knowledge that no longer holds: camera.md Half sprites, the rendering must-hold note, generators Painting at a scale, light.md, engine CLAUDE Zoomed out, measuring.md PLAN (all fixed). LEDGER R9/R10, BACKLOG B18, PRIORITIES still name halves (the gate's).
- Refs moved: glview MEAN 117, batch 2150; lighting means 339; glsink MEAN 110-185, begin 710.
- GPU questions: R12's pinch questions without halves - sprite-pass GPU ms at z0.333 and z0.25 (MEAN) against 07's, dpr 1 and 2.
- Next: the owner's look on the phone.
