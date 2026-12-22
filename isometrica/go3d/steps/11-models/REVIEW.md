# 11-models - review (commit 1f6e0e8)

**FAIL.** The shapes are right: every car is one body with its glass and
trim lying in it, and the croft's windows lie in the wall. Three things
still fail: cars have no shadows in the game, firms' emblems are drawn
mirrored, and the croft has a board standing on its ridge. The mirrored
emblem comes from something bigger, which the owner should hear of first:
**the whole 3D world is a mirror image of 2D's, so the traffic drives on
the left** (finding 1; older than this step).

Looked at: my own turntables of all 14 models at three levels, close-ups,
2D's sprites painted from the generator, and the game (seed 9's town,
1000x700, software GL) near, at the opening zoom, far, on a slope and at
7:30, 12:00, 18:00 and 23:00. The three model test files pass. The farm was
not built: owed.

## Models

Size: length x height x width in units (32 a tile) at levels 0 and 1; the
length is the generator's for all ten, and the width is the generator's
plus 0.12 of tyre a side. Lean: widest line to roof, units. "All cars" =
findings 2 and 5.

| model                    | reads as, from all sides and above | size, lean                                     | triangles 0 / 1 / 2 | defects                                                   | verdict     |
| ------------------------ | ---------------------------------- | ---------------------------------------------- | ------------------- | --------------------------------------------------------- | ----------- |
| sedan                    | a saloon, at once                  | 13 x 6.6 x 6.24, 6.0 > 4.4                     | 224 / 200 / 68      | all cars                                                  | FAIL (2)    |
| taxi                     | a cab                              | 13 x 8 x 6.24, 6.0 > 4.4                       | 248 / 224 / 68      | all cars; sign gone at level 2                            | FAIL (2)    |
| police                   | a police car                       | 13 x 8 x 6.24, 6.0 > 4.4                       | 260 / 236 / 68      | all cars; 2D's dark band missing; lamps gone at level 2   | FAIL (2)    |
| hatchback                | a hatchback                        | 11 x 6.8 x 6.24, 6.0 > 4.4                     | 224 / 200 / 68      | all cars                                                  | FAIL (2)    |
| pickup                   | a pickup                           | 14 x 7.2 x 6.24, 6.0 > 4.4                     | 248 / 224 / 60      | all cars; hairline between body and bed walls (6)         | FAIL (2)    |
| van, plain and 5 firms   | a delivery van                     | 13 x 8.6 x 6.74, 6.5 > 5.8                     | 192 / 168 / 44      | all cars; emblem mirrored (3)                             | FAIL (2, 3) |
| truck, plain and 5 firms | a box lorry                        | 21 x 11.6 x 7.24, cab 7.0 > 6.5, box 7.0 > 6.7 | 228 / 192 / 52      | all cars; emblem mirrored (3)                             | FAIL (2, 3) |
| firetruck                | a fire engine                      | 24 x 12 x 7.74, 7.5 > 7.0                      | 412 / 376 / 72      | all cars; seen in the lab only (none is called out on 3D) | FAIL (2)    |
| lorry                    | a tipper with its load             | 17 x 10.4 x 7.24, cab 7.0 > 6.5                | 316 / 280 / 140     | all cars                                                  | FAIL (2)    |
| bus                      | a bus                              | 25 x 12 x 7.74, 7.5 > 6.3                      | 160 / 136 / 44      | all cars                                                  | FAIL (2)    |
| croft, thatch            | a timbered cottage and its field   | 1 x 3 tiles                                    | 1156 / 61 / 12      | ridge board (4); levels (7)                               | FAIL (4)    |
| croft, tile              | the same, red roof and chimney     | 1 x 3 tiles                                    | 1161 / 56 / 12      | ridge board (4); levels (7)                               | FAIL (4)    |
| croft site 1             | footings on bare ground            | 1 x 3 tiles                                    | 112 / 18 / 18       | none (lab only)                                           | PASS        |
| croft site 2             | walls, rafters, scaffold           | 1 x 3 tiles                                    | 374 / 18 / 18       | none (lab only)                                           | PASS        |

Counts match the report and are within its budgets (450 / 400 / 160 a car;
1200 / 70 / 20 the croft). Atlas 1024 x 828 RGBA, 3,391,488 bytes.

What the owner asked for is there: no pane, lamp, bumper or panel is a box
on a car; no ridge between cabin and body; screens and sides slope.
Pictures: `review-cars-turntable.jpg`, `review-cars-game.jpg`,
`review-hours.jpg`.

## Findings, by weight

1. **The 3D world is 2D's mirror image** (older than this step; for the
   owner and the orchestrator). In 2D +x runs up and to the right on the
   screen and +y up and to the left (`view/traffic/traffic.js` rightOf).
   3D puts the world's y on three's z, which turns the hand round. Seen
   from the same side (yaw 225, tilt 45), a tile's step along +x lands 17
   px left and 12 up, along +y 17 px right and 12 up. So cars that keep
   right in 2D keep left in 3D, and the croft's tree stands on the door's
   other side. `review-no-shadow-left-lane.jpg`, left: truck and car head
   left in the lower lane. Every step since the first shares this, so it
   wants a decision before more models and signs are made.

2. **Must fix: cars cast no shadow and take none.** On all nine types that
   were driving, the pool's mesh has `castShadow` and `receiveShadow`
   false: `view3d/cars.js` grow passes only `{colours: true}`. Trees and
   houses throw shadows and cars do not, so they look laid on the road; in
   a house's shade a white car stays bright. 2D: "every building, car and
   tree" is in its shadows (rendering skill light.md at 8032b30^). Older
   than this step and in the ledger, but the report's 2D list omits it, and
   **the lab page turns both on, so the sheets show shadows the game does
   not have**. To see it: tilt 75-80 over any road at the nearest zoom.
   `review-no-shadow-left-lane.jpg`, both halves.

3. **Must fix: firms' emblems are mirrored**, on both sides of vans and
   trucks. 2D painted each side to read left to right (vehicles.js
   livery). Orchard's truck is stripes then fruit in 2D, fruit then
   stripes in 3D; the leaning stripes of bolt lean the other way. The
   cause is finding 1's (`carmodels.js` finish turns two axes and swaps
   two): fixing the world fixes this; otherwise the side charts need it.
   To see it: models page, car/truck, orchard, yaw 15 and 195.
   `review-emblem-mirrored.jpg`: 2D on the left, 3D on the right.

4. **Must fix: a board stands on edge along the croft's ridge**, both
   looks. It is the generator's ridge box: 1 unit wide and 1.75 above the
   thatch's peak (1.25 above the tiles'), square, with a dark side. In 2D
   it was a line of pixels; in 3D it is a plank on the roof, the
   decoration sticking out that the owner named. The rule (`pressed`)
   takes only what lies on upright faces. A real ridge is a low cap
   following both slopes. `review-croft-ridge.jpg`.

5. Should fix: a car's glass shows a faint upright crease where the
   screen's section meets the roof's, on the saloon and hatchback's front
   and rear side panes (two faces, lit apart). Close up only.

6. Should fix: on the pickup a dotted hairline runs along the sides and
   tailgate where the bed's walls stand on the body, and up the tailgate's
   corners (the lorry's headboard has one too). Edges meet without shared
   corners. Seen in close-ups, not found at the game's nearest zoom.
   `review-pickup-seam.jpg`.

7. Should fix: the croft's level 1 loses windows, beams, door and the
   field's rows, and levels change by chunk of 48 tiles. At distance 55
   half of seed 9's town is at level 1 and half at level 0: fields plain
   on one side and in rows on the other, one half's houses without shadows
   (`review-croft-levels.jpg`). At the opening zoom (40) both chunks were
   whole. The levels are step 09's; the pop is still there. The croft's
   level 2 is one box without a roof or field (at distance 120).

Lesser notes:

- The fire engine's tail lamps are red on red and hardly seen; the colours
  are 2D's.
- Level 2 of a car ends in a dark skirt down to the road. It shows only
  past distance 110, where a car is a few pixels: not seen in the game.
- The taxi's sign is a big plain block. The size is 2D's.
- Cars follow the road's slope, wheels on it. The night's blue light
  reaches them; no lamp is lit.

## Differences from 2D, for the owner

Not in the report's list:

- the world mirrored, traffic on the left (1); emblems mirrored (3);
- cars without shadows, cast or received (2);
- a car that has parked and is leaving fades away in 2D
  (`CarAgent.fade`: opacity, dithered). 3D's cars.js reads neither, so it
  vanishes at once;
- indicators also blinked as hazard lights on a car broken down;
- a police car or fire engine threw its lamps' light round it at night.

In the report's list, checked and true: grille, door seams, wheel arches,
hub caps, the lorry's frame and sloped heap added; the police car's dark
band round the cabin's foot missing (it is in the generator and is only
paint); lamps not flashing; the taxi's sign not glowing; no indicators,
brake lights, headlights or breakdown smoke; no site machines; firms' trucks
and vans now in 2D's colours. The hubs and arches change the look most:
2D's wheels were plain black.

The croft: 2D had three yards (field, barn, sheep), four walls (white, log,
stone, ochre) and three roofs (thatch, tile, slate); 3D draws two of these.

Not a difference: exhaust puffs were switched off in 2D as well.

## Not looked at

Snow on the models, cars under a cloud's shadow, frame rates, and the fire
engine and the croft's site in the game.
