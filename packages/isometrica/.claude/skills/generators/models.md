# From boxes to a 3D model

What to check, and what failed before: the skill `modelling`.

A generator's boxes are the specification (what 2D painted); the 3D view
makes a model of them, never draws the boxes as they are. Two rules, one
for what drives and one for what stands. See every model on the lab's
models page (`apps/lab/models`, a turntable, by level, with counts) and as
sheets: `node tools/go3d/turntable.mjs [--model=<part of an id>]
[--out=<dir>] [--cell=300x225]` (from `packages/isometrica/`; one picture:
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
- **Levels**: 0 whole. 1 and 2 are level 0 less what cannot be seen
  from where each starts (`FAR_PX`: 1.56 and 0.33 pixels a unit, from
  buildings.js' limits): boxmodel `seen` keeps a box whose biggest face
  covers `SEEN` (2) pixels squared there, weighed by how far its colour
  is from the box it lies on, and nothing finer than half a pixel; of a
  kept box, `model` (`least`, `fine`) draws no face under a pixel squared
  or half a pixel thin. What is dropped is mixed into what it was on
  (boxmodel `tinted`: a wall takes its windows' and beams' colour by
  cover), so a lot's colours hold across a switch. Level 1
  drops hens, flowers, sills, frames and unseen edges (a quarter of the
  triangles); level 2 is the lot's ground, walls, roofs, sheds, crowns
  and fields (a tenth). Round things stay round while 4 pixels across.
  Never choose a level's boxes by rank ("the n biggest"): a farm lost
  its lot and roofs that way. Both levels cast shadows up close
  (buildings.js `shadowLevels`), each its own: level 2's boxes are not
  inside level 1's shapes, so they cannot cast for it. Budgets in
  `models.test.js`: 1000, 650, 120 triangles a tile of footprint.
- **A field's rows** are boxes at level 0 only. From level 1 a field is
  one slab (`fieldsOf`: rows of like colour within `ROW_GAP`), its top's
  detail cell saying rows (`rowsCell`: direction, pitch, phase, duty; the
  top's period through boxmodel's `tops`), and the material draws them
  (`detail.js`): the share of each pixel the rows cover, exactly, from the
  pixel's size in the pattern (`fwidth`), so rows fade to their mean as
  they close up - `duty + (1 - duty) * ROWS_GAP` of the rows' colour, the
  gap being the earth in the rows' shade. Never draw as geometry what
  repeats finer than a pixel in a level's range (level 1 runs from 19 to
  91 tiles: rows 2.6 units apart are under a pixel there, and drew false
  stripes and dots). Tests: `models.test.js` (a field's colour against
  level 0 from above, every design and layout), play3d "farm levels"
  (every farm of a town across both switches, a field under half a pixel
  of camera).
- **Burnt down and come down** (`lookModels(look, 0, ruin)`,
  `rubbleModel`): 2D's own generator (`isobox.js` `ruined`: "k" gutted,
  "s" walls standing, "b" fallen in - which one by `core/burning`
  outcome - and "c" come down, the rubble, cut a tile at a time with
  isobox `clip`), with the lot's ground put back sooted under a burnt one
  (`sooted`: the generator burns the lawn away, and a sloped lot's
  foundation would show). What the generator marks `finish.worn` takes
  its soot or dust (`worn`: 2D's painter's `wear`, one shade a box).
  A crown the generator leaves whole over a trunk it broke off gets its
  trunk back (`propped`): 2D's picture had two pixels of air there.
- **A building's look** (`buildings.js` `lookOf`, `models.js`
  `lookModels`): the one the core keeps on it (`building.look`, as 2D
  picked and kept it: `shared/gen/houses` `lookFor`) or, none kept, one of
  its footprint's designs and options by its tile and code; every house of
  the look (`housesOf`) in its place on the footprint, one model. Going
  up: the houses' frames (`frameOf`) at stage 1 or 2. Its picture in
  the catalogue: `view3d/thumbnail.js` (`meshFor`, framed without
  perspective to fill it).
- Converted so far (`view3d/buildings.js` MODELS, by code): the village's
  six farms - farmstead, croft, croft along the street, farm, long farm,
  wide farm - in every design, layout (barn or cows, field, sheep), wall
  and roof. A building is added there by its footprint, then looked at.

## Animals (`view3d/animalmodels.js`, `view3d/animals.js`, `view/herds.js`)

The farms' cows and sheep and the wild bears are the generator's boxes as they are (blocky is
2D's own look for them). A herd (cows; sheep; polar
bears; brown ones) is one geometry and one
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
out none is stepped or drawn. Only the pens in the camera's sight (a
pen's box, `herds.boxes`, against the frustum, a tile and a half out for
shadows cast into the picture: `sight`) are written to the pools, so the
shadow pass draws no more than the picture needs. A pool that fills is
replaced by engine-three's `InstancePool#grown` (the cars' too): never
make the bigger pool by hand - an old mesh was left in the scene that way.
The wild bears (`herds.roam`, a region's of those near) have the ground
handed to `Herds` as `land` (`landOf`: a tile's zone, whether people cleared
it, whether it is dry, how high it is); each is culled by itself, its range
being a whole region.

## Nature (`view3d/plantmodels.js`, `treemesh.js`, `trees.js`)

Every plant and stone as a model out of its own generator's plan: a tree's
`model(name)` (shared/gen/trees: its limbs and its crown's lumps), stones'
`layout(name)` (shared/gen/stones), 2D's sizes and colours. No three in
`plantmodels.js` and `treemesh.js`: the chunks' worker makes them too.

- A round crown (oak, beech, ash, alder, birch) is one skin round all its
  lumps (`shared/skin`), few faces, each toned by how open it is to the sky
  (`openness`, 2D's); a pine a bare red trunk, its branches, a tuft each; a
  spruce three three-sided pyramids stacked, each pulled down over the one
  under it, on a tall one of a trunk seen below them, all at one turn (the
  owner's words, before 2D's shape); dead
  wood tapered tubes and stubs; a cactus ribbed tubes; a prickly pear pads;
  stones six-sided domes.
- Four levels (`plantModel(name, k)`): the first without the undersides no
  one sees of a tree that stands (`wholeModel` has them, for one that falls),
  the second without what is under a
  pixel there (twigs, flecks, roots), the third its shape in as few faces as
  keep it (a spruce is the same tree at all three: nothing changes at the
  switches), the last its silhouette, for a tree some twelve pixels tall. A
  crown or a stone of fewer faces is widened till it looks as big from round
  it (`seenOf`), far stones and saguaros till they take as much of the
  picture (`coverOf`, `sized`). The tests hold each within its triangles, as tall, as wide,
  of one colour (`meanColour`), wound as it is lit; play3d counts each
  kind's own pixels across every switch.
- From the second level on `castModel` casts, not what is seen: slimmed, no
  thin trunk far off, nothing for what lies low. A mesh holds it after its
  own faces (`cast`) and draws it for the shadow map alone.
- A far spruce is one pyramid (3 triangles, MATERIAL.TIERS) its three tiers
  and trunk are in (`ENVELOPE`): `tiered` in `trees.js` finds, for each
  pixel, which of them the look through it meets first, and takes that
  one's colour, snow and light; past them all it is cut away (alpha to
  coverage, the last level's own material, `Trees#far`). Change `TIERS` or
  `TRUNK` and the shader follows. What casts for it is a plain pyramid.
- What is finer than a face is the material's (`snowy` in `trees.js`), by a
  vertex's detail (MATERIAL): a birch's flecks, a cactus's ribs, a log's
  moss, each running out into its mean where it is under a pixel.
- Snow lies from the top of each tier, tuft, crown, stone and log down to a
  ragged edge. A vertex says how high it is on what the snow lies on (0 at
  its foot, near 1 at its top, over 1 under the tier above); the shader
  brings the edge down to 0.95 (1 - sqrt(share)), which leaves as much of
  the leaves white as 2D's share, at most 0.7 (`evened` sets a crown's
  heights so at every level). None on trunks.
- A chunk is one mesh a level (`treesOf`): its plants, planted trees and
  those a blast knocked down, and the stones. The nearest level is cut in
  3 by 3 cells, each at the first or second level by its own distance
  (`Trees#cut`), so a level never changes a whole chunk at once in front of
  the player.
- `felled` lays a tree over by an angle, along a slope; `plantedAt` is a
  ghost's and the catalogue's picture. What is being felled is
  `felling.js`'s (skill `buildings`, going-up.md).
- A new kind: its plan in the generator, a branch in `plantModel`, looked at
  on the lab's models page (`nature/<name>`, four levels, snow).
