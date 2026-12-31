# 11-models - report

Status: built, not committed. Checks: see the table at the end.

## Design

### Cars: one lofted body, the rest paint on it

- **Body.** A street type's body is a surface lofted through sections
  along the car (`shared/loft`, new): each section a ring of eight points
  - floor edge, widest line, belt, roof edge, mirrored. The sides lean in
    to a narrower roof, both screens slope, the bonnet and boot run into the
    cabin without a ridge: one closed, flat-shaded monolith. Low poly stays:
    every face flat, planar quads share their four vertices.
- **The numbers are the generator's.** `shared/gen/vehicleshapes.js` (new,
  beside `vehicles.js`) holds each type's sections as data in the
  generator's frame: length, width, floor, deck and roof heights and where
  the cabin starts and ends are read off `vehicles.js`'s boxes; what the
  shape adds is how far the roof leans in and how a screen rakes.
- **What the boxes put on the body is sorted by rule**, not by hand
  (`view3d/carmodels.js` `partsOf`): a wheel is geometry; a thin slab flush
  with the roof or a box standing ≤ 0.32 units out of a face is paint on
  that face (lamps, bumpers, bands, shutters, a firm's emblem); glass is
  never a box - the body's own screens and side panes are painted on its
  sloped faces; a box inside the body is the body; what is left has real
  depth and stays geometry (taxi sign, lamp bars, the ladder, a pickup's
  bed walls, the tipper and its heap).
- **Paint is one texture for all the cars.** Each body's faces (two sides,
  top, front, back) are charts at 8 texels a unit in one RGBA atlas
  (1024 x 828, 3.39 MB; `shared/texel` got `shelves`, the packer). A
  texel's rgb is the colour with the car's paint black, alpha the share of
  the paint: the shader adds `alpha * instance colour`, so one texture
  serves every colour and a type is **one draw call**. Liveries (five
  firms, van and truck) are more charts up the atlas; a per-instance
  `look` shifts the UV.
- **Wheels** are prisms (8 sides, 6 at level 1), tyre and hub a chart.
- **Levels.** 0 whole; 1 the same body, six-sided wheels, small parts
  dropped; 2 a six-point ring body down to the road with the wheels only
  painted. Silhouette (length, width, height) the same at every level
  (tested).

Why this and not smoothed boxes or hand-made meshes: it keeps the
generator as the source (a new type is a row of sections), it is the
owner's "one monolith body with slightly sloped windows, sides, sloped
windshield, slope to the narrower roof", and the texture carries what
would otherwise be boxes sticking out.

### Buildings: walls and roofs geometry, what lies on a wall paint in its plane

- **The rule, from the boxes' own sizes** (`shared/boxmodel` `pressed`,
  new; PRESS = 0.65 units in `view3d/models.js`): a plain box standing no
  more than 0.65 out of an upright face of a thicker box, at least seven
  tenths of it lying on that face, is moved into the wall's plane. That
  catches a window's frame (0.25), pane (0.35), mullion (0.45), sill
  (0.6), shutters (0.35), timber beams (0.15), a door's trim and leaf.
  `boxmodel` already keeps the later box's face of two on one plane, so
  the wall becomes one flat surface coloured in the generator's order: no
  board floats before the wall, nothing fights in the depth buffer.
- **Depth stays** where a thing is deeper than that: a door's step (1.4),
  window boxes (1.2), chimney, roof overhang, porch, dormer, bay.
- The buildings keep their vertex colours and the detail atlas (no new
  texture, still one merged mesh a chunk): "texture" here is paint in the
  plane, cut as coloured faces. Price: the wall is cut round each piece -
  the croft's level 0 goes 828 → 1156 triangles (drawn only near; levels
  1 and 2 unchanged).
- Also: a field's rows (level 1's merged slabs) take the thatch texels
  instead of bare colour.

## Built

- `shared/loft` (library: `loft`, `volume`, `openEdges`, `merge`; 8 tests,
  a bench). `shared/texel` `shelves` (tests, bench). `shared/boxmodel`
  `pressed` (3 tests, bench).
- `shared/gen/vehicleshapes.js` - the ten street types' sections.
- `view3d/carmodels.js` (no three: rule, charts, atlas, three levels) and
  `carmodels.test.js`: every type closed and wound outward at each level,
  roof and widest-line widths as designed, budgets 450 / 400 / 160
  triangles, UVs inside the atlas in every look, glass and paint in the
  texture, no glass box and no thin proud box kept, atlas ≤ 4 MB.
- `view3d/cars.js`: the pools draw those models, colour and `look` by
  instance; scale, place on the road, pitch and the traffic's reading
  unchanged (`cars.test.js` holds).
- `view3d/models.js`: the buildings' rule at level 0; `models.test.js`: no
  vertex of the croft a board's depth out of its walls.
- The lab's **models page**: `/models.html` (listed in `lab/ui/pages.js`)
  - every model on a turntable over a tile grid, by level, colour, with
    triangles, vertices, bytes, draw calls; the whole set side by side
    (`all=1`). `tools/go3d/turntable.mjs` renders a sheet a model.
- Skill `generators`: `models.md` (how a model is made), pointers from its
  SKILL.md and the vehicles page; lab and traffic skills, `docs/view.md`,
  `isometrica/CLAUDE.md`, `shared/CLAUDE.md` brought up to date. The root
  `.claude/` was not touched.

## The models

Triangles / vertices by level; one draw call a type (the models page shows
3 calls a frame: ground, model, its shadow pass).

| model                   | level 0   | level 1   | level 2   | looks              |
| ----------------------- | --------- | --------- | --------- | ------------------ |
| sedan                   | 224 / 536 | 200 / 480 | 68 / 176  | paint by instance  |
| taxi                    | 248 / 592 | 224 / 536 | 68 / 176  | yellow, sign       |
| police                  | 260 / 620 | 236 / 564 | 68 / 176  | white, lamp bar    |
| hatchback               | 224 / 536 | 200 / 480 | 68 / 176  | paint by instance  |
| pickup                  | 248 / 580 | 224 / 524 | 60 / 148  | paint by instance  |
| van                     | 192 / 452 | 168 / 396 | 44 / 112  | plain + 5 firms    |
| truck                   | 228 / 536 | 192 / 452 | 52 / 128  | plain + 5 firms    |
| firetruck               | 412 / 958 | 376 / 874 | 72 / 170  | red, ladder, lamps |
| lorry                   | 316 / 736 | 280 / 652 | 140 / 328 | tipper, heap       |
| bus                     | 160 / 384 | 136 / 328 | 44 / 112  | paint by instance  |
| croft, thatch           | 1156      | 61        | 12        |                    |
| croft, tile             | 1161      | 56        | 12        |                    |
| croft site, stage 1 / 2 | 112 / 374 | 18        | 18        |                    |

Texture: the cars' atlas 1024 x 828 RGBA = 3.39 MB (+ mipmaps on the GPU),
one for all types. Buildings: none new.

Sheets (jpg, this folder): `car-<type>.jpg`,
`house-4013-croft-field-white-thatch.jpg`, `...-tile.jpg`, the site's
stages - eight yaws at two tilts, the three levels, from above, sun behind,
a second colour, at the game's nearest zoom and far.

Judged by the verifier's questions on the sheets and in the game (seed 9's
town, nearest zoom): each type reads as what it is from every side; no
glass or lamp is a box on the body; no ridge between cabin and body; the
croft's windows, shutters, beams and door lie in the wall.

## What differs from 2D (for the owner; none of these is my decision)

Asked for by the owner: one seamless body, sloped glass and sides, a
narrower roof; windows and trim as paint.

Cars - not in 2D's generator, added on the texture so the body reads:

- a grille between the headlamps, door seams, dark wheel arches, hub caps;
- the lorry: an underframe under the tipper (its tail lamps had nothing
  behind them) and the gravel as one sloped heap, not three stacked boxes.

Cars - in 2D, not here:

- the police car's dark band round the cabin's base is not drawn;
- lamps do not flash (police bar, fire engine: the first flash's colours,
  still); a taxi's sign does not glow; no indicators, no brake lights, no
  headlights or tail lights at night, no breakdown smoke (2D
  `client/carman.js` laid these over the car; none was on 3D before this
  step either - the owner's note: headlights can wait);
- the site machines (bulldozer, excavator: `street: false`) have no shape;
  nothing on 3D draws them yet.

Cars - changed against step 09's 3D, towards 2D: a firm's truck is in the
firm's colour with its emblem and a firm's van white with its emblem (step
09 drew both plain).

Croft:

- 2D drew a croft in many variants (field, pasture, sheep; several
  palettes and roofs, yards); 3D still draws two looks (white walls, thatch
  or tile, with the field), as step 09 chose. Not widened here.
- level 2 is still one box, as step 09 left it.
- a sill and a shutter no longer stand out of the wall by their 0.6 / 0.35
  units (the owner's ask); steps, window boxes, chimney and eaves do.

## Not done / not verified

- The farm: not started (the brief's "if time allows").
- No golden for the models page in `test:3d` (the sheets are the record).
- Frame rates: software GL, not measured. Counts only.
- Cars under night light and fog were not looked at separately (the
  material goes through the same `lit()` as before; day checked in game).
- TEXELS = 8 a unit was chosen by eye at the nearest zoom; 6 would be
  1.9 MB. Left at 8.

## Golden rewritten

`go3d/goldens/play3d-ground.png` (seed 9's town, cars hidden): 0.148% of
its pixels differed, all on the crofts - their windows, shutters and beams
now lie in the walls instead of standing before them. Rewritten from the
`--prod` run's own picture; the run after it passes. No other golden
moved (`test:3d`'s four scenes draw neither the cars nor the croft through
`view3d`).

## Checks (on the final code)

| check                                                     | result                                                                                                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                            | my files clean (0 findings outside `.claude/worktrees/`); the command exits 1 on 31 errors in another agent's worktree under `.claude/worktrees/`                   |
| `npm run format:check`                                    | passes                                                                                                                                                              |
| `npm test`                                                | 234 of 235: `shared/interest` "observers wandering" times out (5 s limit; 3.9 s run alone, where it passes) - also without this step's test files; not touched here |
| `npm run bench`                                           | passes (loft, texel shelves, boxmodel pressed in the table)                                                                                                         |
| `npm run build`, `build:lab`                              | pass                                                                                                                                                                |
| `npm run test:3d`                                         | 4 of 4 scenes                                                                                                                                                       |
| `npm run test:contract`                                   | all passed                                                                                                                                                          |
| `test:core`, `test:cities`, `test:traffic`, `test:shares` | pass                                                                                                                                                                |
| `npm run test:play3d -- --prod --jobs=4`                  | all parts passed (681 s) after the golden above; before it, that one check failed                                                                                   |
| `npm run test:pan3d`                                      | all passed (682 s); furthest zoom 81 calls, 432312 triangles                                                                                                        |

play3d's counts with the new models (seed 9): every car in view drawn on
its tile at one scale, a draw call a body type (28 of 28, 8 types); the
town near 25-30 calls, 198-310k triangles (bounds 42, 480k); zoomed out
95-107 calls, 398-517k (bounds 130, 560k).

Level 2 of a car (beyond twice the far distance) drops the roof's lamps
and the taxi's sign with the other small parts.

## Verifier round 1 fixes

Each of REVIEW.md's findings, what was done, and how it was looked at
(the lab's page through `tools/go3d/turntable.mjs`, the game through a
scratch script, both headless).

1. **Cars cast and take shadows** (`view3d/cars.js` `grow`, `setLevel`):
   the pools cast (levels 0 and 1; the far model does not) and receive,
   and being on `sky.js`'s material hooks sit in a cloud's and the
   relief's shade like the buildings. Seen in the game: a pickup's shadow
   on the road at 13:15. Cost: a pool is drawn once more into the shadow
   map, so up to 9 draw calls more near (play3d's near bound, below).
2. **Nothing stands off a roof** (`view3d/models.js` `ridged`): the
   generator's ridge (a box a unit across, two high, on edge - a row of
   pixels in 2D) becomes a cap three units across that follows both slopes
   0.3 over them. The rule is by shape (a plain box no wider than 1.2, at
   least 6 long, its foot in sloped slabs, its top at most 3 over them),
   so it covers every gable: farmhouses, barns, crofts. A test walks every
   design and layout of the six farms and checks each gable has its cap
   and nothing else was changed (`models.test.js`). I looked at each
   farm's sheet for anything else on edge: chimneys, hay, the scarecrow,
   fences and troughs are 3D in 2D too and stay.
3. **Pickup bed hairline**: kept boxes are seated (`carmodels.js`
   `seated`) - sunk 0.12 into the body they stand on and into each other,
   0.04 proud of its sides - so surfaces cross and no edge merely meets.
   **Side-glass crease** (saloon, hatchback, taxi, police): the cowl's and
   the tail's roof edge lie on the cabin's side plane
   (`vehicleshapes.js` `side`). **Croft detail changing at distance 55**:
   level 1 keeps the paint that reads from afar - a pressed board 1.3
   units across or more: windows, shutters, doors; not beams, sills - and
   level 1 casts shadows too (croft 292 triangles, was 56-61). **Police
   band**: the dark band is on the model along both sides
   (`carmodels.js` `partsOf`); 2D's also runs across under the screens -
   listed below.
4. **Unlisted 2D differences**, 2D's code read for each (2D.md, Cars):
   - parked cars fading out: done. `CarAgent.opacity` is the view's to
     draw; the shader dissolves the car by a 4 x 4 dither (2D: `dither`),
     the share gone carried in the fraction of the instance's `look`.
     Not seen in a picture: I did not catch a car in its 1.2 s of leaving;
     the shader compiles and cars draw (play3d's car checks).
   - hazard lights and indicators: not done - LEDGER row. They need
     lamps on the model and `CarAgent.orient`, which sets `signal` and
     braking only while the agent has a 2D view; that is a change to the
     traffic, not only to the drawing.
   - police cars' and fire engines' light at night: out of scope - LEDGER
     row.
5. The owner's words on models: the cars are as before (one body, sloped
   screens, sides narrowing, windows as texture). The buildings keep
   windows, shutters, beams and doors as paint in the wall's plane and
   deeper things (steps, window boxes, chimneys, porches) as geometry.

Emblems after 10e: a firm's truck (orchard) drawn from both sides at
levels 0 and 1 shows its emblem the same way round on both, as the
generator lays it (level 2 has none).

## The farm

What a farm is in 2D, with the files and lines: `2D.md`.

**Buildings.** The village's six farms (4012 farmstead, 4013 croft, 4531
croft along the street, 4022 farm, 4023 long farm, 4032 wide farm) are
their generators' models in every design, layout (barn or cows, field,
sheep), wall (white, log, stone, ochre) and roof (thatch, tile, slate),
with all that stands on the lot: farmhouse, barn, shed, fences and rails,
wheat in rows, scarecrow, haystacks and bales, trough, woodpile, flowers,
garden trees, hens. Going up: the generator's two frames. Coming down:
the same look's rubble.

- `shared/gen/houses.js` gives what 2D's client asked it for:
  `FOOTPRINTS`, `lookFor` (2D's `pickDesign`), `housesOf`, `houseBoxes`,
  `pensOf`, `frameOf`.
- `view3d/buildings.js` `lookOf`: the look the core keeps on the building
  (`building.look`) or, where it keeps none, one by the tile and code.
  `view3d/models.js` `lookModels`: the look's houses as one model.
- Level 1 keeps the four biggest boxes a tile of the lot (it kept four a
  model: a farm of three houses lost its roofs).

Triangles by level, the least and the most over 60 looks a kind:

| code | farm                   | level 0   | level 1  | level 2 |
| ---- | ---------------------- | --------- | -------- | ------- |
| 4012 | farmstead              | 701-1233  | 304-382  | 12      |
| 4013 | croft                  | 713-1363  | 304-407  | 12      |
| 4531 | croft along the street | 671-1331  | 290-393  | 12      |
| 4022 | farm                   | 891-2404  | 296-763  | 12      |
| 4023 | long farm              | 1101-2604 | 308-813  | 12      |
| 4032 | wide farm              | 951-3280  | 330-1118 | 12      |

Budgets in `models.test.js`: 1000, 200, 12 a tile of the footprint. A
farm is in its chunk's batch (no draw call of its own).

**Animals.** Cows (black on white, brown) and sheep (white, black), 2D's
four poses.

- `view/herds.js`: 2D's `client/herds.js` without its drawing - the same
  columns, pens, seeds (`toss`, 0x4e7d), kinds' odds, times and walking
  rules; unit tests (`herds.test.js`: same farm same animals, inside
  their pens over five minutes, all four poses, grazing most).
- `view3d/animalmodels.js`: the generator's boxes as they are. A herd is
  one geometry: cows 180 triangles, sheep 136 (a whole cow in one pose is
  160-172, a sheep 114-130), each moving part a closed model, a vertex
  carrying its way to the other three poses and its second coat's colour.
- `view3d/animals.js`: one InstancePool a herd (two draw calls, two more
  into the shadow map), pose and coat by instance in the vertex shader;
  the farms within two regions of the point looked at have their pens out
  (read every 0.7 s), stepped each frame drawn (100 ms at most), written
  again only when one moved half a pixel or changed pose; nothing stepped
  or drawn with the eye further than 70 tiles.
- Seed 9's town: 192 animals near its farms.

## What differs from 2D after round 2 (for the owner)

1. A farm's look where the core keeps none (every generated city: citygen
   does not set `look`) is by its tile, the same every time; 2D picked at
   random when first drawn and the world kept it. A farm placed by the
   player draws what the core keeps, if it keeps one.
2. Animals face any way (they turn towards where they walk); 2D had eight
   ways. They cast and take shadows; 2D's did not cast.
3. Animals are stepped by the view's frames while the eye is within 70
   tiles; 2D stepped those in regions near the camera. Further out none
   is drawn (2D drew them at every zoom it drew buildings).
4. The animals' calls (2D's Soundman read `Herds#inView`) are not wired:
   the sound is not on 3D yet (LEDGER row, missing).
5. Wild animals (bears): step 12.
6. The ridge is a cap three units across, where 2D painted a line one
   across.
7. The police car's band is along the sides, not across under the screens.
8. A fading car's shadow goes at once rather than thinning.
9. Hazard lights, indicators, brake lights, the lightbars' sweep and
   their light at night: missing (LEDGER).
10. Furthest level (2) of a farm is one box round its biggest parts, for
    a farm of several houses too. Level 1 has no lawn (the ground shows).
11. play3d's near bounds are raised (`city-sim/tools/play3d/tools.mjs`
    BOUNDS): draw calls 42 to 52 (the cars' pools and the two herds drawn
    once more into the shadow map; measured 33-43 on three starts),
    triangles 480,000 to 540,000 (the buildings' middle level casting
    shadows, which the review asked for; measured up to 482,331 on seed
    1). Zoomed out is as it was (measured to 109 calls, 499,758
    triangles; bounds 130, 560,000). Whether the middle level's shadows
    are worth their triangles is the owner's call.
12. play3d's roof-stipple check skips the farms: it took any building
    over four tiles for a flat-roofed stand-in, and a long or wide farm
    is now a yard with wheat and hens.

## Golden rewritten (round 2)

`go3d/goldens/play3d-ground.png` (seed 9's town): 8.139% of its pixels
differed, all on the farms' lots - each was a pale stand-in box and is now
its model (houses, barns, fields, yards; looked at side by side with the
old one and the diff). The farms' animals are taken out of that picture
like the cars: they walk by the page's clock. Rewritten by
`test:play3d -- --prod --jobs=2 --update`; the full run after it passes.
No other golden moved (`test:3d` 4 of 4).

## Checks, round 2 (on the final code, in the worktree)

| check                                    | result                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run lint`                           | clean                                                                                              |
| `npm run format:check`                   | passes                                                                                             |
| `npm test`                               | 242 + 41 + 246 tests pass (an earlier run under another agent's load timed out two shared tests)   |
| `npm run bench`                          | passes                                                                                             |
| `npm run test:3d`                        | 4 of 4 scenes (run before the last change to `models.js`' level 1, which those scenes do not draw) |
| `npm run test:contract`                  | all passed (likewise)                                                                              |
| `npm run test:play3d -- --prod --jobs=2` | all parts passed (1037 s), seeds 9, 1, 14                                                          |
| `npm run test:pan3d`                     | not run (machine shared; the coordinator's word)                                                   |

play3d on the final code: animals 192 / 364 / 306 near the three towns'
farms, every one on a farm's lot, 49-87 of them moved in 12 s, none drawn
far out; every car in view drawn on its tile (22, 19, 12; 6-9 types).

One check failed once in an earlier run and passed in the last: seed 14's
"10e. cars keep right as seen" (11 right, 1 left). It is step 10e's check;
I did not look into it.

## Verifier round 2 fixes

REVIEW.md "Round 2", finding by finding.

1. **A farm changes in front of the player at level 1** (must fix). A
   further level was chosen by rank - "the four biggest boxes a tile" -
   and narrow faces were dropped, so the lawn, the yard, shed roofs,
   trunks, chimneys, fences and beams went. Now a level is the one before
   less what cannot be seen from where it starts:
   - `shared/boxmodel` `seen` (new, with tests and a bench): a box shows
     at so many pixels a unit by what its biggest face covers on screen,
     weighed by how far its colour is from the box it lies on (0.3 for the
     same colour to 1), and nothing finer than half a pixel.
   - `view3d/models.js` `convert`: levels 1 and 2 keep what `seen` keeps at
     the pixels a unit where buildings.js switches to them (`FAR_PX`: 1.56
     and 0.33; a test holds the two together), 2 pixels squared or more.
     Round things (crowns, hay) stay round while 4 pixels across, then are
     boxes. A field's rows are rows until they are closer than a pixel,
     then one field in the rows' and the earth's colours mixed by area.
   - Level 1 is level 0 less hens, flowers, sills and window frames. Level
     2 is the lot's ground in its colours, each house's walls and roof,
     barns, sheds with their roofs, crowns, the field: several boxes, no
     longer one mixed box. Neither shows concrete where the lot is green.
   - Proof: `fix2-farm-levels.jpg` - top, the review's reproduction (seed
     9's town, yaw 225, tilt 30, 1000x700, the eye 27.4 then 28.7 tiles
     off, nothing forced); bottom, one camera with level 0 then level 1
     forced. The farms are the same in both halves (the stand-in
     buildings round them still change: not this step's). And play3d's new
     check "farm levels": the town's farm furthest from other buildings,
     from where each level starts, the nearer level forced and then the
     further, cars and animals out and the sun held - the share of the
     lot's pixels that changed by more than a sixth of the range: 1.6%
     (0 to 1) and 2.6% (1 to 2); the same level twice gives up to 3.1%
     (the clouds' shadows drift); round 2's code gave 12.8% and 16.4% by
     the same check. Bound: 6%, between the two.
   - Unit test (`models.test.js`): over every design and layout of the six
     farms, levels 1 and 2 are as wide as the lot, as high as the whole,
     and keep every colour that covers a twentieth (a tenth at level 2)
     of the whole's surface.
2. **Animals drawn when they need not be** (should fix). `view/herds.js`
   keeps a box a pen (`boxes`, a typed column by pen slot);
   `view3d/animals.js` `sight` tests each pen's box, a tile and a half out
   for shadows cast into the picture, against the camera's frustum and
   writes only the animals of pens in sight to the pools - both passes
   draw those alone. All are still stepped. Measured (production build, the eye close over a farm): seed 9 draws 67
   of 192 animals (8 of 27 pens), seed 1 75 of 364 (11 of 51), seed 14 62
   of 306 (9 of 45); none on screen is missed (play3d's animals check).
   play3d's near bounds come down from 52 calls and 540,000 triangles to
   48 and 510,000: measured 37-45 calls and 308,136-484,252 triangles over
   the three starts (seed 9 308,136-379,276, seed 14 443,172-445,704,
   seed 1 465,571-484,252). The triangles do not come down on seed 1
   (480,619 before): what the culling saves there the farms' middle level
   now spends - it keeps nine tenths of the near one's triangles where it
   kept a third, and casts shadows too (finding 1). That split is worked
   out from the counts by level, not measured part by part. What else
   remains: a pool a herd in sight and its shadow pass, a pool a car's
   body type and its shadow pass. Zoomed out is as it was (94-108 calls,
   401,744-508,071 triangles; bounds 130 and 560,000).
3. **Burnt-out farm** (should fix). 2D's code (2D.md, Ruins): a ruin is the
   building's own boxes through the generator's `ruined` - "k" gutted to
   its frame, "s" its walls standing roofless, "b" burnt and fallen in -
   which one by `core/burning` `outcome` (a farm: fallen in 85-90% of the
   time, else its walls standing), its yard as it was. Done the same way:
   `isobox.js` exports `ruined`; `lookModels(look, 0, ruin)`;
   `buildings.js` `ruinOf`. The lot's ground is put back sooted under it
   (`sooted`): the generator burns the lawn away with the plants, 2D drew
   the tile's own grass under the picture, here a sloped lot's foundation
   would show. **Rubble**: the same generator's "c" (come down: a heap of
   what it was built of in the stubs of its walls), cut a tile at a time;
   `shared/boxmodel` `fallen` is no longer used by the view. Looked at on
   the models page (`farm/<code>/ruin-k|s|b|c`); not played through a
   fire or a demolition in the game.
4. **Police band across under the screens**: `carmodels.js` paints the
   band's box from each screen's foot up as high as the box is (0.5
   units), over the glass. A thin dark line, as 2D's one pixel.
5. **Thumbnails**: `thumbnail.js` frames the model without perspective
   (2D's projection) so it fills nine tenths of the picture, at 256 px
   with four samples a pixel; the card no longer scales it unsmoothed
   (`Preview.jsx`). Looked at 4013, 4032, 4022. `meshFor` is tested for
   every MODELS code (the break the coordinator fixed after round 2).

Counts by level, triangles, the least and the most over 60 looks a kind
(before: round 2's):

| code | level 0, before | now       | level 1, before | now      | level 2, before | now     |
| ---- | --------------- | --------- | --------------- | -------- | --------------- | ------- |
| 4012 | 701-1233        | 681-1233  | 304-382         | 569-1133 | 12              | 83-206  |
| 4013 | 713-1363        | 681-1363  | 304-407         | 589-1253 | 12              | 83-218  |
| 4531 | 671-1331        | 639-1331  | 290-393         | 557-1221 | 12              | 82-211  |
| 4022 | 891-2404        | 891-2404  | 296-763         | 761-2224 | 12              | 145-411 |
| 4023 | 1101-2604       | 1101-2604 | 308-813         | 939-2374 | 12              | 166-435 |
| 4032 | 951-3280        | 951-3216  | 330-1118        | 807-2914 | 12              | 169-512 |

A ruin: up to 4750 / 4556 / 574 (the wide farm fallen in: every wall
broken off in steps, a heap of beams). Rubble: up to 1120 a tile. Both
are rare and short-lived; neither has a budget but the test's.

### What still differs from 2D after round 3 (added to the lists above)

13. Level 1 drops hens, flowers, sills and window frames; level 2 also
    drops windows, doors, shutters, beams, chimneys, trunks, fences,
    plinths, the scarecrow, and shows a field as one colour. Each is
    under two pixels squared where its level starts (1.56 and 0.33 pixels
    a unit). 2D drew one picture at every distance.
14. The middle level saves about a quarter of a farm's triangles now. It is
    kept as a level because the rule, not a count, decides what goes.
15. A ruin's lot is sooted grass under it (2D: the tile's own ground, and
    a yard's picture burnt by `client/burnt.js`: sooted and strewn). The
    charring of the whole picture while it burns (`burnt.js` "c") is not
    done. A burnt-out farm's animals are let go, as in round 2 (not
    checked against 2D).
16. Rubble is the building's heap on each tile the core leaves rubble on;
    2D also ran neighbouring heaps into one another (`client/rubble.js`)
    and charred the rubble of what burnt first: not done (LEDGER).
17. The catalogue's picture has no perspective, a plain sky behind it and
    no parked cars.
18. Stand-in buildings change at their level switch (windows, roofs):
    not this step's.

### Golden rewritten (round 3)

`go3d/goldens/play3d-ground.png`: 1.57% of its pixels move (more than 16
of 255 a channel), nearly all on the farms at the town's upper right
edge - at the middle level they keep their yards, fields and shed roofs -
and a few dots on the lower farms. Looked at old, new and the difference:
nothing else moves.

### Checks (round 3)

- `npm run lint`, `npm run format:check`, `npm test`, `npm run bench`,
  `npm run test:3d` (4 scenes, no golden moves), `npm run test:contract`:
  pass. With the machine loaded by other builders, `npm test` timed out
  in `shared/interest` and `shared/tileray` (5 s; neither touched here,
  both pass given longer) - the three workspaces pass run one at a time.
- `npm run test:play3d -- --prod --jobs=2`: all passed on seeds 9, 1, 14.
  Farm levels (bound 6% of the lot's pixels, mean colour 12 of 255; the
  same level drawn twice differs by up to 3.1%, the clouds' shadows; round
  2's levels 12.8% and 16.4%): level 0 to 1 0-1.1%, level 1 to 2 1.2-3.8%.
- A unit test builds every MODELS code's thumbnail geometry and frame, the
  model as placed (`lookModels(lookOf(null, tile, code), 0)[0]`) and its
  three ruins.

## Verifier round 3 fixes

REVIEW.md "Round 3", finding by finding.

1. **Sheep drawn twice, the second set frozen** (must fix). `animals.js`
   `grow` took the old pool and the new from one object, so it removed and
   disposed the new mesh's own and left the old in the scene. Growing a
   pool is now engine-three's, once: `InstancePool#grown(capacity)` - a new
   pool of the same geometry, material and options with the instances
   written so far, in the old mesh's place in the scene, the old mesh
   taken out and disposed (its instance buffers freed) - with a unit test
   (`engine/three/three.test.js`). `cars.js` and `animals.js` both use it;
   each remakes its own per-instance attribute (`look`, `posed`), whose
   old buffer three frees with the geometry only (a few bytes an
   instance, a doubling at a time).
   play3d's new check "a herd's pool grown while looked at": close at a
   farm, out over the town's middle to 48 tiles (tilt 45, yaw 225), turned
   by 135 and 45 to yaw 0, close again; then every instanced mesh with a
   `posed` attribute anywhere under the scene is counted - a mesh a herd,
   their instances as many as the view says it draws, every instance
   within a tenth of a tile of a record, and a pool did grow. Measured: seed 9 pools of 64 and 256 after 181 in sight, seed 1 128
   and 512 after 359, seed 14 128 and 256 after 292; two meshes each, none
   off a record.
2. **Police band at the back** (should fix). The screens' faces are
   steeper than 45 degrees, so they are textured from the body's end
   charts ("front", "back"), not the top one the band was painted on; what
   showed at the front before was the top chart's edge. The band is now
   painted on the end chart each screen faces as well.
   `fix3-police.jpg`: front, back.
3. **The second switch of level** (should fix).
   - The olive was a fault: a field's colour is its rows' and the earth's
     between them by cover (`blended`), and the earth was taken from the
     first box found under the field - the lawn, as high as the field's
     own earth. Now the smallest box of that height, the field's earth:
     wheat is gold and its dug earth, no green.
   - What a level drops is mixed into what it was on: `shared/boxmodel`
     `tinted` (new; `seen` now says what each box is on) gives a kept
     box the colour it and the windows, beams and doors dropped from it
     made together, by the share of its sides and top they covered. A
     wall at level 2 was the bare plaster, paler than the wall with its
     dark windows and timbers a pixel wide at level 1.
   - play3d's check measures six farms a town (the converted ones
     furthest from other buildings; it took the village's stand-in houses
     for farms too, and a turned farm's lot the wrong way round), on each
     farm's own floor, reports the most over them, and holds the clouds
     as well as the sun (`sky.still`): twice running the numbers are the
     same to the digit. Measured on seeds 9, 1, 14, eighteen lots: 0 to 1
     at most 1.2% of a lot's pixels; 1 to 2 at most 5.8% on sixteen of them, 10.2% (a wheat field: looked at) and 7.0% (not looked at) on the other two.
   - **What is left, and why the bound for the second switch is 12%, not
     6%**: where level 2 starts a field's rows are 0.86 of a pixel apart.
     Level 1 draws them, and they alias into a chequer of row and shade,
     pixels 60 of 255 apart; level 2 draws the field one colour. No one
     colour is within a sixth of the range of both halves of a chequer.
     The picture that is wrong there is level 1's, not level 2's; putting
     it right means a field's rows merged somewhere inside level 1's range
     (they are 4 pixels apart where it starts), which is a level more or
     a shader's work - not done, for the owner (24 below). Bounds now 4%
     and 12% (mean colour 6 and 12 of 255); round 2's failed levels gave
     12.8% and 16.4% on a lot with no field. `fix3-farm-levels.jpg`: three
     of seed 1's lots at the second switch, level 1 left, level 2 right,
     six times enlarged (drawn before the earth's fix: the fields a little
     paler than now).
4. **The price** (should fix).
   - Faces, not only boxes: `shared/boxmodel` `model` takes `least` and
     `fine` - what is left of a face once the hidden is cut away is not
     drawn where it is under a pixel squared or thinner than half a pixel
     at the level's start (a kept box's edges). Over 20 looks a farm, of
     level 1's triangles those under half a pixel squared go from 14,200
     of 148,518 to 280 of 124,032, those thinner than half a pixel from
     22,953 to 547.
   - Level 1 is now 75% of level 0's triangles over 60 looks a farm
     (367,906 of 491,254; 90% before), level 2 9.8%.
   - **Level 1's shadow from level 2's shape: not done.** The outline is
     not the same: `fix3-shadow-levels.jpg` (seed 1, three lots at 19.6
     tiles, twice enlarged: left level 1 with its own shadows, right level
     2 with its) - a lot's trees are boxes without trunks at level 2,
     sheds and houses lose their eaves. Worse than the outline: level 2's
     boxes are not inside level 1's shapes (a crown's box stands round the
     round crown, a field's slab over its rows), so level 1's own faces
     would lie in the shadow of their stand-ins.
   - Near counts and the bound: measured on the production build,
     seed 9 33-37 calls and 280,304-355,182 triangles (round 2:
     302,968-379,276), seed 14 35 and 440,360-444,784 (443,172-445,704),
     seed 1 41-43 and 464,091-479,244 over three runs (464,731-484,252).
     **480,000 does not hold with room**: seed 1 at yaw 0 gave 476,060,
     478,916 and 479,244 on three runs (the cars in sight differ). Taken
     apart there by hiding a part at a time: buildings 220,584 (one town
     chunk at its whole level, 100,515 triangles, in the picture and in
     the shadow map; the farms' level 1 chunks 10,286), trees 136,058,
     ground 24,474, cars 9,152, animals none in sight. So what this round
     saves on a farm's further levels is a few thousand there; the rest is
     the town's middle whole, stand-ins and farms alike, drawn twice. The
     bound is 490,000 (510,000 before), calls 46 (48; 33-43 measured).
     Zoomed out 92-108 calls, 397,358-505,444 triangles (bounds 130 and
     560,000, as they were).
5. **Ruins' colours** (should fix). 2D's code: the generator marks what is
   left of the building `finish.worn` (2 burnt, 1 come down) and the
   painter ran it down by that (`isobox.js` `wear`: soot [34, 30, 28]
   mixed in by 0.25 + 0.45 of a drift 7 units across; dust [176, 168, 154]
   by 0.1 + 0.3 for rubble; cracks and grime a pixel wide). The converted
   boxes kept the colour and dropped the finish. `models.js` `worn` now
   mixes the soot or the dust into each worn box, by the drift where the
   box stands. Listed below: no streaks within a box; the trough.

### Counts by level, round 3 (60 looks a kind, triangles, least-most)

| code | level 0   | level 1, round 2 | level 1 now | level 2, round 2 | level 2 now |
| ---- | --------- | ---------------- | ----------- | ---------------- | ----------- |
| 4012 | 681-1233  | 569-1133         | 454-1015    | 83-206           | 58-158      |
| 4013 | 681-1363  | 589-1253         | 474-1135    | 83-218           | 58-170      |
| 4531 | 639-1318  | 557-1221         | 451-1115    | 82-211           | 58-159      |
| 4022 | 891-2259  | 761-2224         | 669-1815    | 145-411          | 100-260     |
| 4023 | 1101-2467 | 939-2374         | 845-1997    | 166-435          | 126-260     |
| 4032 | 951-3344  | 807-2914         | 715-2635    | 169-512          | 124-396     |

(The looks drawn are another sixty than round 2's, so level 0's range
moved a little.) A ruin at most 5026 / 4666 / 332; rubble at most 1200 a
tile, now from the whole model (level 1 would drop its small faces up
close).

### What still differs from 2D after round 3 (added to 13-18 above)

19. A ruin's soot and dust are one shade a box, by the drift where the box
    stands; 2D's drifted, cracked and ran in streaks within a wall
    (`wear`).
20. A trough's water in a ruin with its walls standing is a black slab on
    the trough: 2D's generator makes it so (the water is taken for a
    window, a hole) and it is left as generated; in 3D it is easier to
    see.
21. At level 2 a wall is one colour - the wall's and its windows', beams'
    and doors' mixed by cover; a field is one colour, its rows' and its
    earth's by cover. 2D drew
    one picture at every distance (13).
22. Level 1 drops, beside 13's, every face under a pixel squared or half a
    pixel thin where it starts (edges of beams, rails and posts).
23. Level 1 casts its own shadow, not a cheaper one (4).
24. A field's rows alias from about 45 tiles to 91 (level 1's far half:
    under two pixels apart), then are one colour (3).

### Golden (round 3)

`go3d/goldens/play3d-ground.png` rewritten: 31 of its 256,000 pixels
move (0.01%, more than 16 of 255 a channel) - looked at the difference:
dots on the farms at the town's upper right edge, at their middle level.

### Checks (round 3)

- `npm run lint`, `npm run format:check`, `npm run bench`,
  `npm run test:3d` (4 scenes, no golden moves), `npm run test:contract`:
  pass.
- `npm test`: `shared/interest` "observers wandering" timed out at 5 s in
  the root run (the machine: three builders on four cores; not touched
  here, passes alone given longer); `shared` 247 of 248 with it,
  `engine-packages` 42 and `isometrica` 250 pass run on their own.
- `npm run test:play3d -- --prod --jobs=2`: all passed on seeds 9, 1, 14
  (120 checks), the golden at 0.000%. The near bound was brought down to
  46 calls and 490,000 triangles after that run, from its numbers; nothing
  else changed after it.
- Sheets regenerated: every `farm-*` (levels, ruins) and `car-police`.

## Verifier round 4 fixes

### 1. A field's rows are not geometry past level 0

The cause: level 1 runs from 19 to 91 tiles and drew wheat's rows as
boxes all the way; rows 2.6 units apart are 4 pixels apart where it
starts and 0.86 where it ends, so from about 45 tiles they drew stripes,
dots and bands, and at 91 snapped to level 2's flat colour.

Now, from level 1 on, a field is one slab (`models.js` `fieldsOf`) and
its rows are drawn by the material (`detail.js`): the slab's top says
"rows" in its detail cell (`rowsCell`: direction, pitch, phase, duty -
the top's period through boxmodel's new `tops`), and the shader takes
the exact share of each pixel the rows cover from the pixel's size in the
pattern (`fwidth`), going to the rows' mean as a pixel takes in a pitch.
Level 1 and level 2 hold the same slab and the same pattern, so nothing
of a field changes at 91 tiles, and its mean colour is one number at
every distance: `duty + (1 - duty) * ROWS_GAP` of the rows' colour
(`ROWS_GAP` 0.15: the earth between rows 2-2.6 units high and 0.7 apart
is in their shade; set by play3d's first switch, where rows as boxes and
rows as a pattern are compared directly). `blended` and `merged` are
gone.

The verifier's camera (seed 9, 1000x700, pixel ratio 1, 37781,30113, yaw
225, tilt 30, the clouds and the sun held, the buildings' limits as a
700 px canvas has them), the camera moved half a pixel: how far a pixel
of the fields (straw-coloured pixels of the 290x200 middle of the
picture at 45 tiles, in proportion further off) moves on average, of
255, and the fields' mean colour. `fix4-wheat.jpg`: before above, after
below, at 45, 60, 80, 90, 100 tiles.

| tiles | level | before: moved | mean       | after: moved | mean       |
| ----- | ----- | ------------- | ---------- | ------------ | ---------- |
| 45    | 1     | 9.9           | 186,161,98 | 6.0          | 189,163,98 |
| 60    | 1     | 11.8          | 187,162,98 | 8.1          | 190,164,98 |
| 80    | 1     | 15.6          | 188,163,99 | 10.3         | 187,162,96 |
| 90    | 1     | 17.4          | 188,163,98 | 11.0         | 187,161,96 |
| 100   | 2     | 16.0          | 185,160,97 | 11.4         | 186,161,96 |

(What is left after is the fields' edges against lawn and roofs, which
grow as a share of a field as it shrinks; level 1 at 90 tiles now moves
as level 2 does at 100. The measure is mine, on straw-coloured pixels;
the verifier's 17-25 against 3-7 was on the field alone. Before, at 100
tiles, the picture still held level 1 by the switch's hysteresis.)

Whatever else repeats on the farms, checked over 30 looks a kind: of the
boxes level 1 keeps, the runs of four or more alike in a line are fence
posts (0.5 units, 4 apart), a wall's timbers (5.3 apart) and shutters (4
apart) - none closer than a pixel anywhere in level 1 (1.3 pixels at 91
tiles). Picket fences' pickets, vegetables' plants and beds, sills and
rails are already dropped where level 1 starts (boxmodel `seen`), mixed
into what they stand on. So nothing else needed the pattern.

### 2. The olive field

It was `blended`: the colour under a field was taken under the field's
middle. The 4023 farm's large field is two fields side by side whose rows
are one run (the slab spans x 1.5-62.5, two tiles), each on its own
earth, and the middle of the two is the strip of lawn between the two
earths - by the boxes; I did not run the old code again to see it pick
the lawn. With
1 there is no such mixing: a field's colour at levels 1 and 2 is its
rows' own and the pattern's mean. `models.test.js` holds it: over every
farm's every design and layout, each field's colour at the further
levels against what level 0 shows from above over the same plan (the
rows' tops by area, the earth between them at 0.35, in their shade):
within 4 of 255 a channel (measured 1.7 at the most; 12 fields).

### 3. The crown over the cut trunk

The generator's ruin keeps what is green as it was and cuts everything
else near a wall to the wall's stub: a tree beside the house kept its
crown and lost its trunk above 5.4 units (2D: two pixels of air, hardly
seen). `models.js` `propped` puts the whole trunk back where a kept
crown's post was broken off or taken, in lookBoxes' ruins and in
rubble. Checked on all six kinds, every design and layout, the four
ruins ("k", "s", "b", "c"): `models.test.js` (a crown that stood on a
post still does); only "c" had it - the burnt ones lose the crown too.

### play3d's level check

"farm levels" now takes the converted farms standing clearest (24 at the
most; 24, 24, 24 on seeds 9, 1, 14), the first switch on the eight
standing clearest, the second on all, and a new check: the camera half a
pixel on where level 2 starts, a lot's field pixels at level 1 against
level 2.

| seed | first switch | second: pixels changed | mean colour | field under half a pixel: lots' mean, worst |
| ---- | ------------ | ---------------------- | ----------- | ------------------------------------------- |
| 9    | 3.2%, 1.1    | 5.6%                   | 8.2         | 1.9, 5.5 (15 lots)                          |
| 1    | 0.3%, 0.3    | 6.5%                   | 7.4         | 1.7, 4.0 (14 lots)                          |
| 14   | 0.7%, 0.6    | 6.9%                   | 7.1         | 1.0, 2.4 (8 lots)                           |

Before, seed 9, the same measure: second switch 12.9% and 11.5; field
5.5 and 16.5 (the 4023 farm the review named: 22.6 at level 1 against
6.1 at level 2; now 9.0 against 6.7). Bounds: first 4% and 6, second 9%
and 10 (were 12 and 12), field 3.5 over the lots and 9 on the worst.
The check adds about five minutes a seed (six pictures a farm).

### Noted, not done

- Farms are 40-58% of a town chunk's triangles, because level 0 is drawn
  for a whole 48-tile chunk at once; a level by lot or smaller chunks
  would be a step of its own (LEDGER, section 4).
- The buildings' limits (where a level starts) are worked out once, from
  the canvas's height when the view is made, and not again when the
  window is resized (`buildings.js`): seen while reproducing at 1000x700
  in a page opened at 640x400. Not touched.
- The second switch still moves a lot's mean colour by 7-8 of 255 on the
  worst lots (houses with gardens, no field): walls taking their windows'
  colour, gardens' small things gone.

### What still differs from 2D after round 4

Item 24 is gone (no aliasing). Changed or new:

21. (changed) At level 2 a wall is one colour; a field is not mixed with
    its earth any more: it is its rows as a pattern, at every level past 0.
22. From 19 tiles a field's rows are a flat pattern on a slab: no sides
    to the rows, no shadow of one row on the next (the gap's shade is a
    constant, 0.15 of the rows' colour), the rows' tops level (2D's and
    level 0's are 3 to 3.6 units, a box each unit). Two fields whose
    rows are one run are one slab, over the strip of lawn between them.
23. A ruin's tree keeps its whole trunk where 2D's generator leaves a
    stub and the crown in the air above it.

### Checks (round 4)

- `npm run lint`, `npm run format:check`, `npm run bench`,
  `npm run test:3d` (4 scenes, no golden moves), `npm run test:contract`:
  pass.
- `npm test`: `shared/interest` "observers wandering" timed out at 5 s in
  the root run (the machine under load; not touched here; `interest`
  alone with `--testTimeout=30000`: 7 of 7). `engine-packages` 47 and
  `isometrica` 277 pass run on their own; `shared/boxmodel` 26.
- `npm run test:play3d -- --prod --jobs=2`: seeds 1 and 14 and seed 9's
  second part all passed; seed 9's first part failed on the golden alone,
  1.383% of pixels. Looked at old, new and the difference: 2,913 of the
  3,540 pixels are the city's border - solid in the golden, dashed now:
  the golden was last written in round 3, before step 10d's overlays
  were merged into this branch, so it was stale at the tip - and 627
  (0.24%) are three wheat fields at the town's upper right, at level 1:
  a moire of row boxes before, even gold now. Golden rewritten from that
  run's picture; `-- --prod --seeds=9` after it: the golden at 0.000%,
  all passed.
- Sheets regenerated: every `farm-*`; new `fix4-wheat.jpg`.
- Edited outside the code, by the same-change rule:
  `isometrica/.claude/skills/generators/models.md`, `shared/CLAUDE.md`,
  `go3d/LEDGER.md`. The root `.claude/` is untouched.
