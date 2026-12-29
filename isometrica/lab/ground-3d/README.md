# The ground in three axes: the prototype

What the owner chose (2026-12-29) for the game's ground: today's mesher and
look kept ("Surface Nets, 3D"), with everything dug and heaped in one field.
A prototype of the mesh alone, for the work on `claude/ground-3d` to read;
nothing of the game uses it.

## Running

From the repository's root, after `npm install`:

    node isometrica/lab/ground-3d/run.mjs <scene> [--pictures] [--scale=2]

Scenes (`scenes.json`: what is dug, the views): `untouched` (also compared
with today's mesh), `place` (tile 35142, 32887: a tunnel with a roof a step
thick, a ball in a cliff, a cave, a roof heaped over a gap, a tunnel under a
gentle slope), `wall`, `ceiling`, `pits` (balls of radius 8, 5, 3 in a block
of rock heaped for them), `off-grid` (balls with their middles off the grid).
Pictures go to `out/` (git-ignored).

- `hooks.mjs` - the prototype: text put in place of the game's as the files
  are served (`terragen/solid.js`, `view3d/solidmesh.js`, `view3d/ground.js`).
  Made against d7614e0; it throws where a text has changed.
- `check.mjs` - open edges, triangles piercing one another, two meshes compared.
- `run.mjs` - the game served with it, headless.

`reference/<scene>.json` is what a mesh of the scene is to be; a run is held
against it (`--write` writes it anew). In it, over the 3 x 3 chunks round the
place, skirts left out: `triangles`, `openEdges`, `piercings`; `chunks`, each
with its corner, its triangles and their `hash` (`check.mjs` `hashOf`: in any
order, to a thousandth of a tile, so another mesher's can be the same); `balls`,
each dug ball's facets and their angles, and those of its cut by the wall
x = its middle (`ballOf`). Where a hash differs, `--mesh=<file>` writes the
mesh and `missing` counts the triangles two of them do not share.

## The rules, as they are in the code

1. **The field** is today's: a column a tile, sampled at the tile's middle, a
   sample a whole step (a quarter of a tile) up; `shared/voxel` `surface`
   meshes it. The map's ground: rock below its top, a sample at the top is air.
2. **A layer of rock has its lower bound in it, not its upper one.** A roof
   from 6 to 7: the sample at 6 is rock, at 7 air. So a roof a step thick has
   a sample. In the code a ceiling's own sample is set just over 0 (1e-4).
3. **What is dug is rounded to whole steps as it is written**, a tile at a
   time: its floor and ceiling in the tile's middle. Without that a thin roof
   over a ball falls between two samples.
4. **Each surface has the four corners of its tile** (`skin`, `own`), as the
   map's top has. A box: its flat bounds. A surface is told by the interval
   between samples it lies in, not by the field's value (rule 2 bends that).
   Digging raises no corner over the map's own; a ceiling's corner is no higher
   than the top over it, so a roof tapers to nothing at a mouth.
5. **Vertices** are placed by today's `place`, unchanged: on the tiles'
   corners, at their heights, a wall's a storey (a tile) apart between.
6. **A ball's corners** (`band`), by how far (d) the corner is from its middle
   across, r its radius:
   - d up to r / sqrt 2 (45 degrees): the ball's own height at that corner, to
     a whole step. Each corner by itself, no mean of the tiles round it.
   - further out: a storey, a whole tile up - the one nearest to the ball's
     height in the tile's middle, of those where its round is within 3/4 of a
     tile of the corner (`storey`).
7. **The ball's steep side** (`toBall`): past 45 degrees a vertex goes sideways
   to the ball's round at its height, by quarters of a tile, 3/4 at most (4
   quarters where it goes along an axis). Along the axis it lies further out
   on, so two side by side come to one point and the step between them closes;
   moved straight out from the middle they left small folds. Only where one of
   the four tiles is dug by that ball within half a storey. Of several balls,
   the one whose round is furthest out.
8. **The carving noise** (`view3d/carve`) is on everywhere, dug walls too; a
   vertex a ball has moved is not carved as well.
9. **Looks**: every facet with a dug vertex is lit flat. A facet dug all over
   is bare rock: it says so by its colour (wood and dry both full, which no
   ground has), read in `ground.js`, so its normal stays true.

Angles along the grid: 14.04, 26.57, 36.87, 45 (1 to 4 steps a tile), then
53.13, 63.43, 75.96, 90 (a tile up, 3 to 0 quarters aside), and the same
mirrored in an overhang. A small ball has fewer, and one between (radius 3:
59.04). Facets lying diagonally have others.

The digging trial taken out of the game (395897c: `bandAt`, `ball`) is where 6
and 7 come from. As it was it does not do for larger balls: its floors rise 4
steps a tile at most, so from radius 5 up they left the ball and saw teeth
stood round its middle.

## Measured

- `untouched`: 47,999 triangles over the 3 x 3 chunks round the place, not one
  different from today's.
- No open edges and no triangles piercing one another in any scene.
- Triangles of half a ball in a wall: radius 8 696, 5 276, 3 92. Vertices lie
  0.04-0.06 of a tile off the sphere on average, half a tile at most
  (`off-grid`: 0.6, and one facet at radius 8 turned the wrong way).

## Loose ends

- **Only the mesh.** How edits are stored and saved, the core's heights
  (`tileCorners`, floors to stand on), picking, walking, the Feed, building on
  dug ground: none of it is here. `core/hollows.js`, its `CRUST` rule and
  `view3d/hollowmesh.js` are not used and not taken out.
- **Every chunk is meshed out of the field**, also one with no cliff nor edit
  (`walled` is off). The result is the same; the cost was not measured. Nor was
  anything else's: the edits are gone through for every column.
- **Skirts are left out**: they would hang through a tunnel over a chunk's
  edge. Today `crownOf` (hollowmesh) keeps them out of hollows.
- **A roof over one corner of a tile alone is lost**: nothing of it is over the
  tile's middle.
- **The lower-bound rule is not symmetrical**: a flat top over a slanting
  ceiling, half a step thick in the tile's middle, has no sample and would be
  lost. From the rule; not tried.
- **A lip a step high** where a cut tile meets one left whole (`place`, at the
  tunnel's mouth).
- **Balls off the grid** come out less even; with the middle on a tile's corner
  and a whole step there is none of that.
- **Not tried**: a heaped ball, tiles with corners of their own (`ledge.js`),
  buildings or roads by an edit, water let into what is dug, more than two
  balls over one another.
- The balls in `wall`, `ceiling` and `pits` are in a heaped block with the
  noise off: the cliffs there are about 4 tiles high.
- Some pictures of `place` from above show a dark ragged patch of shadow on the
  lower cliff, not in all of them. Not looked into.
