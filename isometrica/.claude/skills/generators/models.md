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
- A new type: its sections in `SHAPES` (start from `car()`, `tall()`), its
  boxes in `vehicles.js` as before; look at its sheet from every side.
  `carmodels.test.js` holds it closed, wound outward, its widths as
  designed, its glass and paint in the texture and no thin box left out.

## Buildings (`view3d/models.js`, `shared/boxmodel`)

Walls and roofs are geometry; what lies on a wall is paint in its plane.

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
- Level 0 only; levels 1 and 2 are the big boxes, as before. The price:
  the wall's face is cut round each piece (the croft 828 → about 1160
  triangles at level 0; `models.test.js` budgets 1200, 70, 20).
- Converted so far: the croft (4013: its two looks and its site). A
  building is added in `view3d/buildings.js` MODELS, then looked at.
