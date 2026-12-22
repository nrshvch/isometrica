# 10c-light - report

Result: done - a cloud hides what is cast under it (2D's rule), its
shadow falls where the sun puts it, the relief casts its own shadow, and
the running day moves light and shadows every frame. Not pushed. Shots
beside this file (800x520, the game at its plain address, seed 9,
software GL).

## 2D's behaviour, as found (before anything was changed)

Read from `8032b30^` (the commit before step 08 deleted it):
`engine/engine/render/shaders.js` (`litFS`), `isometrica/src/client/lighting.js`
(`weatherSky`, `clock`, `daylight`), `engine/.claude/skills/rendering/lit.md`.

- **A cloud over shadows.** `litFS`: `if (shadows && sun > 0.0 && under <
1.0) sun *= 1.0 - shadowed(px, n, b); sun = mix(sun, CLOUD_LIGHT * (0.75 +
0.25 * max(n.z, 0.0)), under);` - under a cloud the shadow march is not
  even run, no face is lit more for facing the sun, and 0.3 of the sun
  comes down all round, more on what looks up. `under` is 0 or 1 a pixel:
  a cloud's edge is dithered over CLOUD_SOFT, not blended. The comment:
  "Under one no sun comes through - nothing casts a shadow there".
- **A cloud's shadow by the sun - 2D already did it.** `weatherSky`: two
  layers, `CLOUDS = [{high: 450, speed: 1}, {high: 520, speed: 0.85}]`
  (pixels up the screen); each layer's shadow is moved along the way to
  the sun by `high * CLOUD_SLANT * tanh(along / up / CLOUD_SLANT)`,
  CLOUD_SLANT 2.2: under the cloud at a high sun, at most 2.2 heights off,
  "softly, never in a rush, the sun going down". The way to the sun was
  used whether or not it had light left. Step 09d migrated the clouds
  without this; it was not new work, it was dropped.
- **Object shadows.** A march a pixel towards the sun over the screen's
  height map: 32 steps of 2 pixels, so a shadow was at most about 64
  pixels (2 tiles) long, of anything, the ground included; dithered ends.
  2D had no long shadow of a mountain either.
- **The clock.** `Lighting#clock` went on between ticks by the page's
  time (continuous), and frames were asked for at the rate the shadows
  moved (`Frames.moves("daylight", pixels a second, levels a second)`).

## What was done

1. **Clouds hide what is cast** (`sky.js clouded(open, direct, shade, up,
dim)`, the shader's lines the same): under a cloud the light is 2D's
   share, capped by `open` - what the face gets from the sun with nothing
   in its way (10b's round 1 fix kept: never brighter than with no cloud).
   A tree's, a building's or a mountain's shadow under a full cloud is the
   ground round it; at the edge it fades with the cloud. 10b's `min(direct,
share)` is gone. Trees: the slope's share (`hillShaded`) is part of
   `open` (`skyHill`), so a tree on a dark slope is not lit up by a cloud.
2. **A cloud's shadow by the sun** (`sky.js slant`, `CLOUD_HIGH`,
   uniform `skySlant`, `skyUnder(vec3)`): 2D's slant and 2D's heights -
   450 and 520 pixels at 32 a tile: 14.06 and 16.25 tiles - and a place's
   own height counts: the cloud is taken `slant * (high - y)` towards the
   light. By night the moon's way. The wind drifts them as before.
3. **The relief's shadow** - design below.
4. **The day continuous** (the coordinator's added task): `dayClock`
   (no steps; `sunSteps`, SUN_STEP gone), `Sky#set` takes the hour as it
   comes and says "same light" only when it is (deep night: nothing
   drawn). The shadow map's box now stands a whole number of texels,
   across and up the light's view, from a world point every 64 tiles
   (`shine`, SHADOW_ANCHOR): texels stay on the ground as the camera
   moves and turn about a near point as the sun turns (it was not snapped
   at all: every pan re-sampled every shadow edge). The clouds' slant and
   the relief's shadow are continuous in the hour too.

## The mountain's shadow: design and why

Weighed: (a) ground chunks in a second, wide shadow map - a draw call
more a chunk a frame (10b measured +12 calls, +62,000 triangles for 25
chunks; the furthest zoom has about 130), acne and bias on grazing slopes,
and a mountain 100 tiles towards the sun must be loaded and in the box;
(b) a ray march over a height texture in the shader - 85-tile shadows are
tens of texture reads a fragment; (c) shade baked into chunks by the hour

- the day would re-mesh the world or step. Chosen: **the shadow's height
  worked out from the heights on the worker, into a texture every lit
  shader reads.**

- `shared/sunshade` `sweep` (new library, 6 tests, a bench): over a grid
  of heights and a light, how high the shadow stands over every point, in
  one pass along lines towards the light (a thin ridge keeps its height
  however far it is thrown; lit ground comes out its own height to the
  bit). 384² in 2-3.5 ms, 832² in 10-16 ms.
- `view3d/shadefield.js` (numbers, 4 tests): a field over the view's
  reach plus LONG (128 tiles) towards the light, into a 1024² RGBA8
  texture, a texel a tile corner, coming round with the world (no
  origin): how deep the ground lies in the shadow (16 bits, 1/64 tile),
  and how high the shadow stands.
- `world.worker.js` works it out from the heights as made: blocks it has
  already; where it has none (past the view, towards the sun) the Earth's
  rough height every 8 tiles - no block is ever worked out for a shadow.
- `view3d/shade.js`: two fields in two textures, the shaders mixing from
  one to the next. With the day running the next field is of the light a
  tick on (KEY) and the mix follows the clock: the shadow moves every
  frame, nothing is re-baked in visible steps. A field for a view moved
  on (32 tiles of margin), an hour set or new ground fades in over 400 ms.
- `sky.js skyRelieved`: the ground and water are shaded by how deep they
  lie (0 for lit ground exactly: no acne on slopes grazed by the sun, no
  bias to tune, nothing at chunk edges or skirts - it does not know about
  chunks, so a stand-in chunk and the real one are lit alike); trees,
  buildings, roads and cars by their own height against the shadow's top
  (a tree's crown over the shadow is lit). It multiplies the sun's light
  as a cast shadow does: a cloud hides it, and a tree's shadow-map shadow
  inside it falls on ground with no sun and is not seen.

Costs (software GL, 4 cores; counts are evidence, times are not):

|                                          | 10b (its report)             | 10c                                            |
| ---------------------------------------- | ---------------------------- | ---------------------------------------------- |
| pan3d, furthest zoom                     | 80 calls, 430,624 triangles  | 81 calls, 430,780 triangles                    |
| pan3d, the ground's part of a frame, p99 | 3.8-10.3 ms, worst 17.9      | 3.5-10.9 ms, worst 12.9 (bounds 12-18, 24-32)  |
| draw calls, triangles for the relief     | (+12, +62,000 if shadow-map) | 0, 0                                           |
| GPU memory                               | -                            | 2 x 4 MB textures                              |
| a field                                  | -                            | worker 15-40 ms; page: one 4 MB texture upload |
| re-meshing with the hour                 | none                         | none                                           |

pan3d's "ground's part" does not time the field's upload: see the running
day below, where it shows.

## The running day: what it costs now

Measured at scale 22 (640x400), 20 s each, the day at its speed (5 game
minutes a second); software GL draws about 3 frames a second here, so
frame counts say nothing of a real GPU.

|               | frames drawn | page's thread a frame (mean / p95) | calls, triangles | fields |
| ------------- | ------------ | ---------------------------------- | ---------------- | ------ |
| town, held    | 60 of 60     | 1.0 / 1.8 ms                       | 29, 292,870      | 0      |
| town, running | 58 of 58     | 2.1 / 6.3 ms                       | 29, 293,708      | 20     |
| wood, held    | 76 of 76     | 0.8 / 2.7 ms                       | 17, 211,396      | 0      |
| wood, running | 73 of 73     | 2.7 / 10.5 ms                      | 18, 217,408      | 20     |

- Every frame is drawn while the day runs, and each draws the shadow
  pass (three's shadow map: once a render). Held over a wood on a real
  GPU frames are drawn only as clouds or cars move; running, all 60.
  (Here "held" drew every frame too: at 3 frames a second the clouds move
  a pixel between any two.)
- The p95 is the field's 4 MB upload, once a second.
- What could cut it later without steps: upload only the field's
  rectangle (a view's worth is a tenth of 1024²); skip the shadow pass on
  frames where the sun's texel shift is under a share of a texel (the map
  re-used, the light still continuous); a 1024 shadow map on phones.
- play3d's new check (24 consecutive frames, a 60th of a second of the
  fastest day each, scale 22, a wood at 7:00): every frame another
  picture, shadow edges move 0.075 px a frame on average, p95 0.33,
  p99 1.35 (the p99 is mostly edges matched to a neighbour's).

**More shadow-casting lights (headlights), in this design**: the relief's
field is for one far light - a second far light (a moon beside the sun)
is 2 more textures and 2 reads a fragment; a near light (a headlight)
cannot use it and needs none of it. In three each shadowed light is a
shadow-map pass of its own over its casters (a spot's cone: few chunks,
so tens of calls, not the sun's), a sampler and a lookup in every lit
fragment, and a new program for every material when the count changes
(keep the count fixed: N slots, switched by intensity). At 16 texture
units and 5 used by a lit material now, about 8 shadowed lights is the
ceiling; beyond that, lights must be culled to the nearest few or drawn
deferred. `lit()` now takes the first directional light as the sun
(`directionalLights[0]`) when it hides shadows under a cloud, and treats
all direct light as the sun's: a second light needs its own term there.

## Tests

- Unit: `shared/sunshade` (6), `view3d/shadefield.test.js` (4),
  `sky.test.js`: clouds never brighten open ground, hide what is cast, the
  slant by hour and north (under at noon, opposite sides morning and
  evening, 2.2 heights at the most, the moon's by night), the running
  day's hour unrounded (21 in the file, were 16).
- play3d (91 checks, were 88), new: "a mountain casts its shadow" (seed 9,
  Evening, tile 37515,29890, 14.9 steps under the light's ray: lit by the
  sky alone - green 37.6 against the sky's 37.6; with the relief's shadow
  left out 42.5, 1.13 times); "no cast shadow under a full cloud" (a
  wood: the shadows take 11.8 % of the light with no cloud, 0 under one);
  "the running day's shadows move every frame". Kept: "a cloud never
  brightens" (same numbers as 10b).
- Golden rewritten: `play3d-ground.png`, 13.0 % of pixels - the clouds'
  shadows stand elsewhere (ten o'clock: 0.9 of a height towards the sun).
  test:3d's four are unchanged.

## Checks on the final code

| check                                      | result                                                    |
| ------------------------------------------ | --------------------------------------------------------- |
| `npm run lint`                             | clean                                                     |
| `npm run format:check`                     | clean                                                     |
| `npm test`                                 | shared 228 of 228, engine 37 of 37, isometrica 149 of 149 |
| `npm run bench`                            | ran, exit 0 (145 s)                                       |
| `npm run build`                            | built                                                     |
| `npm run test:3d`                          | box, city, detail, detail-near ok: goldens unchanged      |
| `npm run test:contract`                    | all passed (133 s)                                        |
| `test:core`, `cities`, `traffic`, `shares` | all exit 0                                                |
| `npm run test:play3d -- --prod`            | all parts passed: 91 checks, 0 failed (912 s)             |
| `npm run test:pan3d`                       | all passed (659 s); no timing bound failed                |

An earlier run of `npm test` failed on timeouts in `shared/interest` and
`shared/tileray` (not touched) while play3d ran beside it; alone it
passes. The golden was written by `play3d --prod --update` on seed 9's
play part, then the full run above compared against it.

## Differs from 2D (the owner's to decide, each one)

1. Under a cloud the share of the sun is capped by what the face gets
   with no cloud (10b's fix, kept by the brief). 2D gave the full 0.3 all
   round: at a low sun a cloud lit flat ground up. So at a low sun a
   cloud's shadow hardly shows on flat ground, and a cast shadow under it
   comes up to the sunlit ground's level.
2. A cloud's edge is a smooth blend, so a cast shadow fades with it; 2D's
   was dithered, a pixel under the cloud or not.
3. Cloud heights are 2D's numbers but over the sea's level, and the
   ground's own height counts (the brief): ground higher than a layer
   (over 14 tiles; seed 9 has 38 within 700 tiles of the start) takes its
   shadow from straight above. 2D ignored the ground's height.
4. By night the clouds' shadows fall by the moon; 2D kept the sun's way.
5. The relief's shadow is new: 2D's shadows were 2 tiles long at most.
   It reaches 128 tiles and is cut there.
6. It is soft-edged (about a tile); 2D's shadow ends were dithered.
7. With the day running every frame is drawn; 2D drew only as fast as
   the shadows moved a pixel. The clock itself is 2D's again (continuous).
8. From 10b, unchanged: night by a moon, the trees' share by their slope.

## Not done / not verified

- How strong the mountain's shadow reads is the light's, not this
  step's: at Evening (20:00) the sun on flat ground adds 13 % to the
  sky's light, and seed 9's slopes near the start are mostly gentler than
  the sun is high, so the cast shadow beyond a mountain's own dark side
  is small there (1.5-5 % of the ground in view; the before/after shots
  differ by a few levels). `steep-*.jpg` are the places within 900 tiles
  where it is largest at 7:00 and 19:00, with and without.
- Ground the player shaped is not in the relief's shadow (the worker's
  world is as made); nor are trees and buildings (the shadow map's).
- The lab's small worlds have no worker and so no relief's shadow.
- Past the view towards the sun the heights are rough (every 8 tiles):
  a far mountain's shadow can shift a little when its ground comes.
- A fast pan shows new ground without the relief's shadow for the time a
  field takes (worker 15-40 ms, then 400 ms of fade).
- Real frame rates, the look on a real GPU or a phone, the shadow map's
  shimmer as the sun turns: not seen (software GL, 3 frames a second).
- No tool was kept for the running day's measure (a scratch script).
- Touched outside the light: `remote.js` (+12 lines), `world.worker.js`,
  `trees.js` (one line). None of step 11's files.
