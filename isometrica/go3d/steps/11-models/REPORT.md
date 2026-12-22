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
