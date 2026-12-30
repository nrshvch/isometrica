# 15-floors - building, shaping and looking at several heights over a tile

The owner, 2026-12-26. One task in three parts:

1. **The grid has three axes.** A house or a road under an overhang or in a
   tunnel, and another on top of it, on the same tile.
2. **The ground tool picks a cell in three axes**: the top, a tunnel's floor,
   and a cell **on a wall**. No "click and something is dug somewhere".
3. **The camera is a walker.** Panning walks it over the ground: into a cave
   where there is a way in, up on top only when it runs into a wall. A drop is
   glided down, never one jump. What stands between the eye and what is looked
   at is cut away: in a cave, zoomed out, the inside is seen.

And of caves: not a ball dug out of a wall but a metro tunnel - a flat floor,
straight walls, a square section or a vault.

The trial at `395897c` (strokes, balls, `aim`) is not brought back.

## The model

**Hollow**: a cell of air under the map's ground. Terragen's map stays a
height over a place; hollows are extra floors under it, kept sparse.

- A hollow = tile, name, floor (4 corners), ceiling (4 corners), steps.
  `core/hollows.js`, typed arrays by row, a Map tile -> rows.
- Blocks: 1 x 1 tile x a storey, `STOREY` 8 steps (2 tiles): `ROOM` 6 of air,
  `CRUST` 2 of rock at the least up to the next floor or the ground. The one
  digging lines up with the floor it is dug from, not with the sea.
- Rock left is the rule: a dig that would leave less than CRUST under the
  ground, or under another floor, is refused with a word. So is lowering the
  ground onto a hollow (`planLevel`, `terraform`).

**Cell**: the address of a floor. `cell = tile + name * 2^32`; name 0 is the
ground on top, so **every tile index in the code and in saves is a cell
already**. `extractX`, `extractY` work on cells as they are (they take the low
32 bits); `Terrain.tileOf(cell)` is `cell | 0`, `Terrain.floorOf(cell)` the
name. A hollow's name is its floor's height when dug, + NAME_BIAS, and never
changes after.

Traps: `| 0`, `>>> 0`, `^`, Int32Array, `(y << 16) ^ x` drop the floor;
`TileIterator`, `Terrain.min/max`, `convertToIndex(x + dx, ...)` rebuild a tile
on the ground. Each such place in the core and the view's tools is gone over.

**Beside**: `terrain.beside(cell, side)` - the cell over that side whose air
meets ours along the whole edge, the nearest in height, or -1 (rock); and the
rise at the edge, to which each caller applies its own reach (a road's
`meets`, a walker's STEP_UP). One rule for roads, cars, the camera and marks.
Two grounds always meet: a cliff is a rise.

`tileCorners(cell)` gives a hollow's floor; `ceilingOf(cell)` its ceiling
(Infinity on top). `Surface.fits`, `Buildings.test`, quotes, road plans and
marks then work on cells. New in the test: a building's height must fit under
the ceiling (`ErrorCode.NO_HEADROOM`, "too low"). Under a roof nothing grows,
there is no water and no deposit, no clearing.

## Parts, in order; each is committed and pushed by itself

A. **Core.** `core/hollows.js`, cells in Terrain, `beside`, commands `dig`
and `fill`, the crust rule, `buildings`/`surface`/`citybuildings` by cell,
roads' `next` instead of `tile + d[2]` in roadrules, cityroads, closures,
responders. Saves: a region record HOLLOWS and a building's floor; old
saves read the same. Unit tests; `test:core` with a house in a tunnel and
one over it, saved and loaded.
B. **Hollows drawn.** `view3d/hollowmesh.js`: own explicit geometry, not Surface
Nets - floor, walls where `beside` is closed, a vault (or flat, `square`)
across the tunnel, a frame at each mouth. The mouth is cut out of the
cliff's wall by taking the opening's prism away from the wall's triangles
(generic: `shared/mesh`). Tiles with a mouth count as built on for the
cliffs' carving, so the wall there is flat on the tile's edge. A material
lit by the ambient alone, daylight falling off from the mouth.
C. **Picking and the ground tool.** `castRay` returns a face: {cell, side
(top, ceiling, or the wall's 4), h}. Selecting: on a floor as now; on a
wall a rectangle of blocks along it and up it, with its depth into the
rock. Shown as an outline of the blocks. Tools: clear, raise, lower (as
now, on any floor), **dig** (the blocks behind the face go), **fill** (they
come back). After a dig the selection moves on to the new face, so the
same button goes on tunnelling. Dig on a floor of the open ground sinks a
storey with upright walls: a way to have a wall where the land has none.
D. **Building in there.** Selection, ghosts, quotes, road runs, marks, taps
on buildings, all by cell; roads and buildings drawn on their cell's floor.
E. **Traffic** drives by `next`; a car knows its cell (a tile is not enough
where a road crosses over a tunnel).
F. **Camera.** `view/walker.js` (no three, unit tests): the cell stood in and
x, y; `walk(dx, dy)` goes tile edge by tile edge through `beside`. A wall
met outside: up onto it. In a tunnel it slides along the wall, and only
PUSH (1.5 tiles) of leaning on it goes up on top. Entering a cave only
from nearer than ENTER_FAR. A jump (`setCamera` x, y) lands on the ground.
The height looked at eases to the floor's (about 250 ms), as does what is
cut.
G. **Cutaway.** All above a height gone inside a disk on the screen round what
is looked at: a fragment over the height whose sight line meets that plane
within r of the walker is dropped. On when the walker is in a hollow
(height: under its ceiling) or the ground hides it (height: over its
head). Rock cut through gets a dark cap per tile at that height. In every
material of the world (ground, buildings, trees, cars); picking goes by
the same rule. The debug slider goes.

## What the review of the plan changed (2026-12-26)

- Row 32767 + `Terrain.dy` is 2^31 + x: the right tile, but it would read as
  floor 1; so would the `>>> 0` tiles of `core/works.js`. Cells are made by
  `Terrain.cellOf` and stepped by `Terrain.step(cell, side)` only; names start
  at 16, and `floorOf` reads anything under that as the ground.
- A pit cannot be made of grid points (a 1x1 would sink 5 tiles, a 2x2 12). It
  is a tile's own corners, kept apart (`terrain.sunk`), read by `tileCorners`;
  what reads grid points raw follows it: solid.js `fill`, solidmesh `walled`,
  buildings `groundRange`, `planLevel`. Built last in C.
- A floor under a step over the sea is refused: 0 and less is water.
- A mouth is whole or not at all: a dig that would leave a sliver between a
  hollow and the air beside it is refused.
- Chunks' skirts (4 tiles down) would curtain tunnels: clipped to the crust.
- castmap draws faces turned from the sun only, so a hill's top casts nothing:
  hollows' ceilings and walls cast too.
- `chunkmesh` `touched()` asks for hollows as well (the page meshes them);
  the re-mesh round a mouth goes as far as the carving reads (3 tiles).
- Saves: cells never go into `clearedTiles` / `bareSince`; sorts tie-break by
  floor; HOLLOWS in regions' encode, empty, split, assemble, gather, before
  the buildings.
- Heights: `heightOf(data, level)` moves to the core (view/stands has them).
  ROOM holds every farm, croft, bus and new stand-in; 39 of 105 outgrow it
  upgraded, so the upgrade's quote asks as well.
- `dig` works through the mirror (it replays commands); refused in shares only.
- Every `setCamera` resets the height to the ground: only x, y handed from
  outside are a jump. Saves keep x, y: reopening lands on top.
- Cutaway: not `clippingPlanes`; in sky.js's wrapper round the materials, a
  separate compiled variant (idle `discard` costs early depth), measured on
  the X230. solids.js `castSolids` follows it.
- Traffic is the biggest part: a driver's tile is its rounded x, y and keys
  `index`; it gets a `cell` of its own, advanced from its waypoints.

## Not in it

Bridges and floors standing over the open ground; hollows across servers'
shares and the mirror (`dig` is refused there); water in hollows;
trees in caves; storeys of buildings as addresses.

## Checked by

- Unit tests by part (Vitest), `test:core`, `test:cities`, `test:traffic`
  unchanged where there are no hollows; `test:contract`, `test:play3d --tools`.
- New: a play3d scenario - sink a wall, tunnel through a hill, a road through
  it and one over it, a house in the cave and one above, a car through, saved
  and loaded; screenshots of each looked at.
- `test:pan3d` for the frame's cost. No hollows: no more draw calls, no slower.
- The plan by an agent that did not write it; so the finished diff.

## Built differently

Where this and `docs/view.md` differ, view.md is right.

- Square section only, no vault. No pits from open ground (`sunk`), no floors
  over the ground (bridges).
- The world is cut open only while the walker is under the ground. Behind a
  brow on open ground nothing is cut: the brow is looked at.
- A mouth is cut out of the cliff's skin in `solidmesh.js`, not by a library.
- `dig` and `fill` go through the server on a worker and its mirror; shares on
  a server refuse them, with a word.
- Reviewed by an agent of its own once built: replacing under a ceiling,
  filling under a bulldozer, taps on floors over the cut, the border dropping
  into a tunnel, the camera sliding up a wall by itself - all fixed, with tests.
