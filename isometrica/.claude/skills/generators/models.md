# From boxes to a 3D model

A generator's boxes are the specification (what 2D painted); the 3D view
makes a model of them, never draws the boxes as they are. Two rules, one
for what drives and one for what stands. See every model on the lab's
models page (`lab/models`, a turntable, by level, with counts) and as
sheets: `node tools/go3d/turntable.mjs [--model=<part of an id>]
[--out=<dir>] [--cell=300x225]` (from `isometrica/`; one picture:
`--one=<png> --yaw --tilt --d --x --z --level --shade`).

## Cars (`shared/gen/vehicleshapes.js`, `view3d/carmodels.js`)

One body, its glass and trim paint on it.

- **The body is lofted** (`shared/loft`) from sections along the car, each
  a ring of eight points: the floor's edge, the widest line, the belt, the
  roof's edge, mirrored. So the sides lean in to a narrower roof, the
  screens slope, and no part is a box on another. `vehicleshapes.js` has
  every street type's sections as data, in the generator's own frame and
  numbers (l from the front back, w across, z up, 32 a tile): the length,
  width, floor, deck and roof are the generator's; how far the roof leans
  in and where a screen starts are the shape's.
- **What the generator's boxes put on it is sorted by rule** (`partsOf`,
  in this order): a wheel (the tyre's colour, on the ground, across the
  car) is geometry; a thin slab flush with the roof, or a box standing no
  more than 0.32 out of a face of the body, is **paint** on that face;
  glass is never a box (the body's own screens and panes stand for it); a
  box inside the body is the body (the biggest gives its colour); what is
  left has depth and stays **geometry** - a taxi's sign, the lamps on a
  roof, a ladder, a pickup's bed walls, a tipper and its heap.
- **Paint is a texture**: every body's faces (two sides, top, front, back)
  a chart at 8 texels a unit in one atlas (`shared/texel` shelves; about
  1024 x 830, 3.4 MB). A texel's rgb is what it is with the paint black,
  its alpha the share of the instance's paint in it (the type built twice,
  white and black, says which): one texture serves every colour. A firm's
  livery (van, truck) is another chart above the first; a per-instance
  `look` moves the UV up to it.
- Wheels are prisms (eight sides, six further off), their face a chart.
- **Levels**: 0 whole; 1 the same body, wheels of six sides, small parts
  gone; 2 a body of six points a ring down to the road, no wheels (its
  texture has them painted). Budgets (`carmodels.test.js`): 450, 400, 160
  triangles. One draw call a type (`view3d/cars.js`).
- Kept boxes are seated (`seated`): sunk a little into the body they
  stand on and into each other, a hair proud of its sides - surfaces that
  cross, never edges that only meet (a hairline shows along those).
- The cabin's side is one plane from belt to roof edge (`car()` `side`),
  so a pane across two sections has no crease.
- In the game the pools cast and take shadows (not the far model), and a
  car leaving dissolves by a dither (`CarAgent.opacity`, in the fraction
  of the instance's `look`).
- A new type: its sections in `SHAPES` (start from `car()`, `tall()`), its
  boxes in `vehicles.js` as before; look at its sheet from every side.
  `carmodels.test.js` holds it closed, wound outward, its widths as
  designed, its glass and paint in the texture and no thin box left out.

## Buildings (`view3d/models.js`, `shared/boxmodel`)

Walls and roofs are geometry; what lies on a wall is paint in its plane;
nothing stands off a roof.

- **The rule, from the boxes' own sizes** (boxmodel `pressed`, PRESS 0.65
  units): a plain box standing no more than 0.65 out of an upright face of
  a thicker box, seven tenths of it or more on that face - a window's
  frame (0.25), its pane (0.35), a mullion (0.45), a sill (0.6), a
  shutter, a beam, a door's leaf - is moved into the wall's plane.
  `model()` keeps, of faces on one plane, the later box's: the pieces are
  one flat surface coloured in the order the generator laid them, nothing
  floating before the wall, nothing to fight in the depth buffer.
- **Depth stays where it is deeper than that**: a door's step (1.4), a
  window box (1.2), a porch, a chimney, a dormer, the roof's overhang.
- **A ridge is a cap** (`ridged`): the generator's ridge - a plain box a
  unit across, two high, on edge along the top of two slopes (a line of
  pixels on 2D) - becomes a cap three across following both slopes, 0.3
  over them. Any plain box no wider than 1.2, 6 long or more, its foot in
  sloped slabs and its top no more than 3 over them is one.
- **Levels**: 0 whole; 1 the big boxes and the paint that reads from afar
  (a pressed board 1.3 across or more: windows, shutters, doors - not
  beams or sills), a field's rows one slab in the thatch's texels; 2 one
  box. Level 1 casts shadows too (buildings.js `shadowLevels`). The price
  of paint in the plane: the wall's face is cut round each piece (the croft
  about 1160 / 290 / 12 triangles; `models.test.js` budgets 1200, 320, 20,
  and a farm 1000, 200, 12 a tile of its footprint).
- **A building's look** (`buildings.js` `lookOf`, `models.js`
  `lookModels`): the one the core keeps on it (`building.look`, as 2D
  picked and kept it: `shared/gen/houses` `lookFor`) or, none kept, one of
  its footprint's designs and options by its tile and code; every house of
  the look (`housesOf`) in its place on the footprint, one model. Going
  up: the houses' frames (`frameOf`) at stage 1 or 2. Rubble: the same
  look's boxes come down.
- Converted so far (`view3d/buildings.js` MODELS, by code): the village's
  six farms - farmstead, croft, croft along the street, farm, long farm,
  wide farm - in every design, layout (barn or cows, field, sheep), wall
  and roof. A building is added there by its footprint, then looked at.

## Animals (`view3d/animalmodels.js`, `view3d/animals.js`, `view/herds.js`)

The farms' cows and sheep are the generator's boxes as they are (blocky is
2D's own look for them). A herd (cows; sheep) is one geometry and one
InstancePool: each part that moves on its own (body, a leg, the neck, the
head) a closed model (boxmodel), a vertex carrying its way to each other
pose and its colour on the herd's second kind (`herdModel`: `to1`-`to3`,
`colorsb`), put on in the vertex shader by the instance's `posed` (pose +
4 x coat), in the shadow pass too. `animalModel(kind, pose)` is one whole
(the lab's page). Where they stand and walk is
`view/herds.js` - 2D's records and rules (roads-vehicles-smoke.md,
Animals) - fed a farm's pens by `animals.js` (`pensFor`: the look's
houses' `pensOf`, turned with the building) for the farms within two
regions of the point looked at, while the eye is within 70 tiles; further
out none is stepped or drawn.
