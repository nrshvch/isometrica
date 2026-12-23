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
