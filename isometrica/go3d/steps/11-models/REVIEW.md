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

## Round 2 (commit a35a5bc)

**FAIL**, on one thing: a farm changes in front of the player as the camera
moves out, its green lot turning to bare concrete (finding 1). Near, the
farms, animals and cars are right, and round 1's must-fixes are fixed.

Looked at: 15 farm looks at levels 0 and 1 from two sides, 12 close-ups
and sites, the animals' 16 poses and 19 car views on the models page; every
look there painted by 2D's generator from its boxes (`gen/houses`,
`isobox`) for comparison; the game on seeds 9, 1 and 14 at 1000x700,
software GL. The unit tests of `src/view` and `src/view3d` pass (246).

### Round 1's findings

| finding                 | now                                                                                                                                                                                                       |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mirrored world          | fixed: cars keep right                                                                                                                                                                                    |
| cars' shadows           | fixed: they cast, and stand in trees' shadows. A car under a cloud's or a hill's shade: not caught                                                                                                        |
| emblems                 | fixed: orchard van and truck read the same way on both sides                                                                                                                                              |
| ridge board             | fixed: a low cap that follows the slopes, on every house and barn seen                                                                                                                                    |
| pickup seam, crease     | fixed                                                                                                                                                                                                     |
| croft detail far off    | partly: windows, doors and shadows stay; the lot does not (1)                                                                                                                                             |
| police band             | sides only (should fix, 5)                                                                                                                                                                                |
| a leaving car dissolves | works: `review2-car-leaving.jpg`, held at 100, 75, 50, 25 and 5%. The game's own `leave()` ran the same way, and 9 to 15 cars a start left by themselves in 45 s. Its shadow stays whole until it is gone |

### Models

| model              | reads as                                        | triangles 0 / 1 / 2 (report's) | defects | verdict  |
| ------------------ | ----------------------------------------------- | ------------------------------ | ------- | -------- |
| 4012 farmstead     | a cottage with its barn, field or sheep         | 701-1233 / 304-382 / 12        | 1, 3    | FAIL (1) |
| 4013 croft         | the same, longer lot                            | 713-1363 / 304-407 / 12        | 1, 3    | FAIL (1) |
| 4531 side croft    | the same, along the street                      | 671-1331 / 290-393 / 12        | 1, 3    | FAIL (1) |
| 4022 farm          | two cottages, or a farmyard                     | 891-2404 / 296-763 / 12        | 1, 3    | FAIL (1) |
| 4023 long farm     | the same, longer                                | 1101-2604 / 308-813 / 12       | 1, 3    | FAIL (1) |
| 4032 wide farm     | three cottages, or a farmyard                   | 951-3280 / 330-1118 / 12       | 1, 3    | FAIL (1) |
| sites 1, 2         | footings; walls, rafters, scaffold (4012, 4032) | not measured                   | none    | PASS     |
| farm rubble        | flat coloured slabs                             | not measured                   | 4       | see 4    |
| burnt-out farm     | a plain grey box                                | 12                             | 2       | see 2    |
| cow, brown cow     | a cow, at once, near and at the opening zoom    | 180                            | none    | PASS     |
| sheep, black sheep | a sheep                                         | 136                            | none    | PASS     |
| ten cars           | as round 1                                      | as round 1                     | 5       | PASS     |

Level 0 against 2D: the same houses, walls, roofs, yards, pens, hens,
hives, troughs and chimneys in the same places; thatched houses have no
chimney in both. Nothing floats, sticks out or fails to join. Windows,
shutters, beams and doors lie in the wall.

Animals: `view/herds.js` steps, waits, turns and keeps apart by 2D's
rules, read line by line; the differences are the ones the report lists.
In 15 s 17 to 22% of them moved, 0.31 tiles at most.

### Must fix

1. **Farms lose their lot, roofs and trunks at level 1**
   (`review2-farm-levels.jpg`; top: nothing forced, seed 9's town, yaw 225,
   tilt 30, the eye 27.4 then 28.7 tiles off; bottom: one camera, level 0
   and 1 forced). A whole chunk changes at once:
   - the green lawn and brown yard go. The report says the ground shows;
     on a sloped lot it is the pale concrete foundation that shows, and 33
     of seed 9's 38 farms stand on one, so green turns to near white;
   - sheds lose their slate roof and become plain brown cubes;
   - the lot's trees lose their trunks, and the crowns hang in the air;
   - timber framing, chimneys, fences and the field's rows go.

   The level starts 19.2 tiles from the eye to the chunk's box at 700 px,
   so it is in the first view: seeds 1 and 14 show level 1 chunks with the
   eye 24 tiles off. Least fix: keep the lawn and yard as flat faces, the
   shed's roof and the trunks. Level 2 starts at 91 tiles and has the same
   bare concrete round its box.

### Should fix

2. **A burnt-out farm is a flat grey box** over the whole lot, its animals
   gone (`review2-ruin.jpg`; state set by hand). 2D gutted it, left its
   walls standing or let it fall in, by what it was built of
   (`c/ruin.js`). The ledger has it as differing; the step's report does
   not list it. I leave it out of the verdict as a state, not a model
   named for this step.
3. **Level 2 is one mixed-colour box**, for three houses too. Forced near,
   it is a different thing; at its own distance (seed 1, 120 tiles) it is
   small, and the concrete is what is seen.
4. **Rubble reads as coloured rugs**: whole roof slabs lying flat on a
   tidy lawn (`review2-rubble.jpg`). 2D drew one heap a building. I put
   the rubble down by hand on every tile of the lot; in play the yard's
   tiles get none, and I did not catch it there.
5. **Police band across under the screens**: missing at the front and
   back. In 2D it is a line one pixel high under the glass. Not a must:
   the car reads as police from every side.
6. **Thumbnails** show the right model, but it fills about half of the
   picture's width, at 128 px without smoothing, so windows break up.

### Counts

Near (tilt 45, scale 20, town's middle, four yaws, 1000x700; play3d
measures at 640x400, so these do not test its bounds):

| seed | draw calls | triangles       | cars' shadows | animals' shadows | buildings' shadows, both levels |
| ---- | ---------- | --------------- | ------------- | ---------------- | ------------------------------- |
| 9    | 36-48      | 329,108-433,580 | 3,980-5,084   | 28,508-28,532    | 44,724-96,443                   |
| 1    | 40-53      | 408,207-524,130 | 3,016-4,120   | 54,036           | 40,133-115,309                  |
| 14   | 42-56      | 382,744-420,288 | 2,524-4,140   | 46,674-46,676    | 35,826-97,819                   |

- Cars' shadows: 6 to 9 calls, about 1% of the triangles. Worth it.
- Buildings' middle level: worth it, or shadows stop at a chunk's edge.
- **Animals: drawn when they need not be.** Their shadow costs the same at
  every yaw, so every animal within two regions is drawn, seen or not, and
  drawn again in the main pass: about 108,000 triangles on seed 1, a fifth
  of the frame. Leaving out those off the screen and far from it should
  give back most of what the bound was raised by. Do that before
  accepting 540,000.

### Different from 2D, for the owner

The report's twelve stand; I accept none for the owner. Not in its list:
the ruin (2), the rubble (4), and what level 1 drops (1; the report names
the lawn only). 2D drew one picture at every distance.

### Not checked

`play3d`, `test:3d` and `pan3d` runs; timings; the farms at levels 0 to 1
under snow and at night; an animal's shadow on a slope; a car in cloud or
relief shade; the catalogue card itself (only the picture it is given).

## Round 3 (commit dd00c2b)

**FAIL**, on a new fault: sheep are drawn twice, the second set frozen
(finding 1). It comes with the animals drawn by pen in sight. Round 2's
must-fix, the farms' levels, is fixed.

Looked at: the game on seeds 9, 1 and 14 at 1000x700, software GL; 35 lots
compared level against level; ruins of four farms each way on the models
page beside 2D's generator's; three ruins in the game; cars and sites
again. No code changed.

### Must fix

1. **Sheep doubled** (`review3-ghost-sheep.jpg`; right, the leftover pool
   hidden). When a herd's pool has to grow, the old one stays in the scene
   and goes on being drawn: frozen, over the walking ones, never culled.
   - Reproduce: seed 1, look close at a farm, zoom out over the town's
     middle to 48 tiles at tilt 45, yaw 225, turn to yaw 0. The sheep in
     sight pass 256 and a pool of 256 is left behind. It is still there
     after zooming in again; a minute later 106 of its sheep stood over a
     tenth of a tile from any real one.
   - Cause: `animals.js` `grow` takes `old = self.pools[p]` and
     `kind = old`, the same object, then sets `kind.pool`; so
     `old.pool.mesh.removeFromParent()` is called on the new mesh. The
     matrices are copied from the new pool to itself too, so by the code
     the animals written before the growth are missing for that frame.
     `cars.js` keeps the old pool and is right.
   - Not seen on seed 9 (192 animals) zooming out and in, without the turn;
     seed 14 not tried. The code is
     older than this round, but round 2 filled a pool in one go, before
     anything was drawn; now the number in sight changes as one looks.
   - It also costs 69,632 triangles a frame on seed 1. play3d's animals
     check did not catch it: it counts the current pools only.

### Should fix

2. **Police band is missing at the back** (`review3-police.jpg`: back,
   front). The report says both screens. `carmodels.js` drops a screen
   whose foot is more than 0.25 units from the band's; the rear one looks
   to be that.
3. **play3d's level bound holds for the first switch, not the second.** It
   measures one farm a town. By the same measure (lots alone, animals and
   cars out, 10% past the limit):

   | switch | lots | most changed | over 6%                      |
   | ------ | ---- | ------------ | ---------------------------- |
   | 0 to 1 | 35   | 1.6%         | none                         |
   | 1 to 2 | 35   | 14.8%        | 10, 9 of them on a still sky |

   The picture is still sound at that distance (a lot is 320-780 pixels):
   lawns, yards, roofs and walls hold (`review3-farm-levels.jpg`: levels
   0, 1, 2). What moves is a field: rows of gold go to one flat colour,
   olive in a two-field farm beside a tan one. Keep the field's own gold,
   and check several lots.

### Answers

- **Levels.** At the first switch nothing I can see changes on a farm, on
  sloped lots too. The stand-ins round them do change; out of scope.
- **Price.** Level 1 keeps 90% of level 0's triangles over the lab's looks
  (42,859 of 47,555), 89% on seed 1's town (58,157 of 65,459; level 2
  9,149). At its start 15% of level 1's triangles cover under a pixel
  squared even face on, and 14% are thinner than half a pixel (the two
  overlap): the thin sides of boxes `seen` keeps for their big face. So it
  keeps some that cannot be seen, but most of the cost shows. I would cut,
  in order: the leftover pool (1); those small faces; and let level 1
  chunks cast their shadow from level 2's shape. Then see whether 480,000
  holds again before settling on 510,000.
- Near at 1000x700 (play3d's window is 640x400): seed 9 38-48 calls,
  370,066-458,028 triangles; seed 14 40-52, 404,030-452,984; seed 1
  44-53, 528,359-604,274, which may include the leftover pool.
- **Animals by pen.** Over 160 camera steps a seed, panning, turning and
  tilting, no animal on screen was in a pen left out. The margin of a tile
  and a half covers shadows cast from off screen, by the code; I did not
  look at one. With the whole town in sight the culling saves nothing
  (350-359 of 364 on seed 1).
- **Ruins** match 2D's generator: walls broken off, beams within, roof
  gone, lot sooted (`review3-ruin.jpg`). Two differences below.
- **Rubble** is now a heap in stubs of walls, as 2D's "c". Clearing a farm
  in the game left none on any seed (the crew takes it whole), so I saw it
  on the models page only.
- **Thumbnails**: framed, smooth, right.
- **Passed before**: farms at level 0, sites, emblems, pickup, saloon and
  bus are as they were. Leaving cars not replayed: `cars.js` changed by
  one line.

### Different from 2D, for the owner

The report's 13 to 18 stand, none accepted by me. It lacks:

- a ruin's walls and roof keep their clean colours; 2D's were darkened
  and streaked;
- a trough's water burns to a black slab standing on it (walls-standing
  ruins). 2D's generator does the same; in 3D it is easier to see;
- the police band at the back (2).

### Not checked

`play3d`, `test:3d` and `pan3d` (the unit tests pass); timings; a real
fire or blast played to its ruin or rubble; rubble in the game; farms at
night; level 1 under snow; the catalogue card on its page.

## Round 4

Verdict: **FAIL**, on three small things: the wheat between 55 and 91
tiles, a large field still olive past 91, and a tree's crown in the air
over rubble. The doubled sheep, round 3's must-fix, are gone. Read at 9b91d57 on seeds 1, 9 and 14.

| Model          | Reads as                 | Defects                                 | Counts                                 |
| -------------- | ------------------------ | --------------------------------------- | -------------------------------------- |
| Farms, level 0 | farms                    | none new                                | about 1,000 triangles a look           |
| Farms, level 1 | farms                    | wheat rows turn to stripes and dots (1) | 76 % of level 0 (was 90 %)             |
| Farms, level 2 | farms                    | a large field olive (2)                 | 9 % of level 0                         |
| Rubble         | a heap in stubs of walls | crown floats above its trunk (3)        | -                                      |
| Ruins          | burnt farms              | none new                                | -                                      |
| Cows, sheep    | cows, sheep              | doubles fixed                           | pools grew to 128/512, 64/256, 128/256 |
| Police car     | a police car             | band fixed, front and back              | -                                      |
| Other vehicles | as before                | none new                                | -                                      |

### Must fix

1. **Wheat rows draw false patterns from about 55 tiles, then snap flat at
   91** (`review4-wheat.jpg`: level 1 above, level 2 below, at 45, 65, 85
   and 95 tiles). At 45 tiles the rows are right. At 60 they stand as
   upright stripes, at 80 as rows of black dots, near 90 as a few thick
   bands; then the field is one flat colour. Zooming out shows each in turn.
   - Reproduce: seed 9, 1000x700, pixel ratio 1, camera at 37781,30113,
     yaw 225, tilt 30, distances 45 to 100, clouds held.
   - Panning half a pixel a step, the field's pixels change by 17 to 25 of
     255 on average at level 1, against 3 to 7 at level 2; 25-32 % of them
     by over 25. The seed 1 field I measured is milder: 9 to 12 against 5
     to 9.
   - At pixel ratio 2 the rows hold at 60 tiles; the pattern begins about 80. The worst of it is on ordinary screens.
   - The rows are under a pixel apart there and the canvas has four samples
     a pixel. Probably cured by blending the field at its own nearer
     distance (about 50 tiles at ratio 1), or fading row into earth in the
     shader; not tried.
2. **A field is still olive at level 2** (`review4-olive.jpg`: levels 0, 1
   and 2 at 45 tiles). The large field of the 4023 farm at seed 9,
   37780,30113 goes from straw and shade, mean colour 160,144,93, to one
   flat yellow-green, 177,167,100; the fields beside it go to gold.
   Seen at 95 tiles too, where the level is in use. Probably `blended` in
   `models.js` mixes in the lawn under this field, not its earth; I did not
   trace it.
3. **A crown floats over the rubble's cut trunk**
   (`review4-rubble-crown.jpg`, left and middle). The trunk is cut short,
   the crown hangs above it with sky between. In the walls-standing ruin
   (right) it sits on its trunk. Reproduce: models page, farm/4012/ruin-c.
   2D's generator leaves a gap of one pixel at the same place, so it is
   inherited, but 3D shows it plainly. It was there in round 3 and I missed
   it.

### The 12 % bound

Not honest as it stands. `play3d` takes the six farms a town standing
furthest from other buildings, and the worst are not among them. My
measure, lots with their neighbours, share of pixels changed by over 42 /
mean colour of 255:

| Seed | Lots | First switch, most | Second switch, most                 | Over 12 % |
| ---- | ---- | ------------------ | ----------------------------------- | --------- |
| 1    | 17   | 1.6 %              | 19.1 % / 16.6 (4013 at 32650,22140) | 2         |
| 9    | 15   | 1.5 %              | 13.9 % / 12.5 (4023 at 37780,30113) | 2         |
| 14   | 17   | 0.2 %              | 13.1 % / 11.9 (4013 at 41274,16838) | 1         |

My rectangle can take in a neighbour's field, so the figures are not the
builder's to the decimal. The two worst lots I looked at, on seeds 1 and
9, are wheat. The first switch is not seen. Off the fields the second is
hard to see: walls keep their tone. Once (1) and (2) are fixed,
measure lots with fields and bring the bound down.

### The price

Level 1's price is right: of its faces none are under half a pixel squared
and 3 % are under one. Near at 640x400, four yaws:

| Seed | Calls | Triangles       | Town chunk | Of it farms   |
| ---- | ----- | --------------- | ---------- | ------------- |
| 1    | 41-44 | 439,121-468,024 | 100,515    | 53,223 (53 %) |
| 9    | 35-39 | 350,346-362,158 | 64,204     | 25,456 (40 %) |
| 14   | 37-40 | 441,272-446,372 | 67,691     | 39,285 (58 %) |

All within 46 calls and 490,000. But "a chunk of stand-ins, not the farms"
is wrong: farms are half of that chunk, drawn twice with the shadow pass,
about a quarter of seed 1's frame. It is the farms' level 0, drawn for a
whole chunk of 48 tiles because part of it is near. The model's own count
is fair; smaller chunks or a level by lot would be a step of its own.

### Checked and right

- **Sheep and cows**: pools cut to one and grown several times, 86 frames a
  seed: no double, no animal in sight missing in any frame, instances equal
  to those wanted. Cars' pools the same, grown to 2-4.
- **Police band** front and back, levels 0 and 1 (`review4-police.jpg`).
- **Ruins** sooted, rubble dusted, near 2D's (`review4-ruins.jpg`).
- Farms near, sites, emblems and cars as they were, on the models page. 275
  unit tests pass in `src/view3d` and `src/view`.

### Different from 2D, for the owner

The report's 13 to 24 stand, none accepted by me; 24 (rows alias, then one
colour) is must-fix 1. It lacks the crown's gap over rubble, wider to the
eye than 2D's pixel.

### Not checked

`play3d`, `test:3d`, `pan3d` and the engine's tests; timings; a real fire
or blast played to its ruin or rubble; ruins and rubble in the game; farms
at night or under snow; wheat on a real GPU (software GL here, four
samples); the overlays of step 10d, left to their review.

## Round 5

Verdict: **PASS**. Round 4's three must-fixes are fixed and nothing I
passed before is broken. Read on seeds 1, 9 and 14 at 7282e8e and cd344a5
(the same code).

| Model                         | Reads as                       | Defects                             | Counts                                               |
| ----------------------------- | ------------------------------ | ----------------------------------- | ---------------------------------------------------- |
| Farms, level 0                | farms                          | none                                | as round 4                                           |
| Farms, level 1                | farms, wheat even gold far off | none                                | seed 9's far chunk 12,474 of farms (level 0: 18,457) |
| Farms, level 2                | farms                          | walls paler than level 1's (note 1) | -                                                    |
| Ruins, rubble                 | burnt farms, heaps             | none; every crown on its trunk      | -                                                    |
| Cows, sheep                   | cows, sheep                    | none                                | pools grew to 128/512, 64/256, 128/256               |
| Police car, taxi, bus, pickup | what they are                  | none                                | -                                                    |

### Round 4's must-fixes

1. **Wheat: fixed** (`review5-wheat.jpg`: level 1 above, level 2 below, at
   45, 60, 80 and 100 tiles). No stripes, dots or bands at any distance I
   looked at, nor at a slant (six yaws, tilts 30 and 60), at pixel ratio 1
   and 2. How far a field's pixel moves under half a pixel of pan, of 255
   on average, the field's edges left out, six fields on three seeds:

   | Tiles | Level 1 | Level 2 |
   | ----- | ------- | ------- |
   | 45    | 2.7-4.2 | 1.3-3.2 |
   | 70    | 3.3-5.2 | 1.5-4.4 |
   | 90    | 4.1-6.8 | 2.1-5.6 |

   Round 4 gave 17-25 and 3-7 on the seed 9 field, over its edges too, so
   the two are not the same measure. At ratio 2, where half a pixel of the
   page is a whole one of the screen, 5.7-11.0 and 3.3-9.1.
   The mean colour of seed 9's field stays within 9 of 255 a channel from
   20 to 100 tiles at one level, and moves by 3-7 between levels.

2. **Olive: fixed.** The field at seed 9, 37780,30113 is gold at level 2:
   168,145,89 at 45 tiles against 164,141,88 at level 1. No other field I
   looked at is off.
3. **Crowns: fixed** on all six kinds' rubble (`review5-rubble.jpg`), one
   sample a kind from two sides; the builder's test covers every design.

**The switch at 19 tiles** (`review5-first-switch.jpg`, level 0 left):
rows with sides and dark gaps become a finer, flatter weave. Mean colour
moves by 6 of 255 at the most. Side by side it can be told; I do not
think a player sees it go by.

### The level check

Better, and its bounds catch the round 4 defect. Not all it says:

- It is not "every converted farm of a town". `farms(24)` keeps the 24
  standing clearest; I count 55, 38 and 60 round the towns of seeds 1, 9
  and 14 (sites, if any, counted too).
- Lots past its 9 % / 10 remain, by my measure:

  | Seed | Lots | First switch, most | Second switch, most                 | Over 9 % or 10 |
  | ---- | ---- | ------------------ | ----------------------------------- | -------------- |
  | 1    | 17   | 1.6 % / 2.2        | 12.3 % / 10.3 (4013 at 32650,22140) | 1              |
  | 9    | 15   | 2.9 % / 1.7        | 9.4 % / 8.4 (4012 at 37777,30110)   | 1              |
  | 14   | 17   | 1.1 % / 1.4        | 13.1 % / 11.9 (4013 at 41274,16838) | 1              |

  My rectangle takes in neighbours and stands 10 % past the limit, not
  2 %, so these are not its figures to the decimal. Seed 14's lot is what
  it was in round 4 to the decimal: it was never the wheat.

**Is it seen?** Hardly. Seed 14's lot at 90 tiles, enlarged six times,
is `review5-second-switch.jpg`: walls lose their dark windows and shutters
and go paler. At the game's own size I could not pick the farms out. The
stand-ins beside them jump from grey to white in the same frame and
drown it; they are not this step's.

### Notes, none a must-fix

1. Level 2's walls are paler than level 1's look from afar. When the
   stand-ins are gone this will be the biggest change at 91 tiles. Look
   again then.
2. Say "24 clearest" in the check, or take them all once.
3. Farms are still 40-58 % of the town chunk near the eye, as in round 4.

### Checked and right

- **Pools**: cut to one and grown, 86 frames a seed: no double, none lost,
  instances equal to those wanted; cars' pools grown to 4-8, right.
- **Near counts**, 640x400, four yaws: seed 1 39-40 calls and
  449,274-463,712 triangles; seed 9 35-39 and 349,508-362,038; seed 14
  37-42 and 439,368-447,212. Within 46 and 490,000.
- **Under a cloud** (`review5-cloud.jpg`: sun, a cloud's edge, its middle;
  the clouds put there by hand): farm, animals and cars darken together.
  Ground in an animal's shadow has 0.68 of the light beside it in the sun
  and 0.88 under the cloud; in a car's, 0.68 and 0.88. They fade alike.
- Police band front and back, ruins' soot, sites 1 and 2, taxi, bus,
  pickup, cow and sheep on the models page. 290 unit tests pass in
  `src/view3d` and `src/view`.

### Different from 2D, for the owner

None is mine to accept. The report's 1 to 12 are in its earlier lists;
13 to 26 as they stand now:

- **13, 22.** Small things go with distance: hens, flowers, sills, frames
  and thin edges from 19 tiles; windows, doors, shutters, beams, chimneys,
  trunks, fences and the scarecrow from 91. 2D drew one picture.
- **14.** Not a difference, and out of date: level 1 now saves a quarter,
  not a tenth.
- **15.** A ruin's lot is sooted grass; the charring while it burns is not
  done.
- **16.** Rubble heaps do not run into one another; rubble of what burnt
  first is not charred.
- **17.** The catalogue's picture: no perspective, plain sky, no parked
  cars.
- **18.** Stand-ins change at their switch (not this step's).
- **19.** Soot and dust are one shade a box; 2D's ran in streaks.
- **20.** A trough's water is a black slab in a ruin with its walls
  standing, as 2D's generator makes it.
- **21.** Past 91 tiles a wall is one colour.
- **23.** Not a difference a player sees: level 1 casts its own shadow.
- **24.** Gone.
- **25** (the report's round 4, "From 19 tiles"). A field is a flat slab
  with painted rows: no sides, no shade of one row on the next; two fields
  in one run are one slab over the strip of lawn between them. By about 45
  tiles at pixel ratio 1 the rows are hardly told apart.
- **26** (its "A ruin's tree"). A tree beside a ruin keeps its whole trunk;
  2D left a stub with the crown above it.

I found none that the report lacks.

### Not checked

`play3d`, `test:3d`, `pan3d`, the contract and the engine's tests; timings;
a real fire or blast played to its ruin or rubble; ruins and rubble in the
game; farms at night; a real GPU (software GL, four samples); clouds as
they drift, only three places of one; every design of rubble by eye; the
overlays, left to their review.
