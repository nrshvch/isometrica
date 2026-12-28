# 16-shaping - the ground shaped by hand

The owner, 2026-12-28, after playing 15-floors: digging by blocks and the cut
are not it. The ground's tool first; a tunnel later is the same tool on a
wall. Now:

- no Raise and Lower buttons: a picked cell is dragged up and down on the
  screen, sideways it moves; shown as it would be, done with the tick;
- a switch: the neighbours go along in slopes (as it was), or the cell alone,
  with a drop round it;
- one cell picked has a ball on each corner: pulled, that corner alone goes;
- the world is not cut open, and nothing is dug by the tool. Both stay in the
  code, off: `view3d.js` `CAVES`, `Tools#shape`.

## Open: the owner decides (2026-12-28)

The code so far is a draft, used by no tool. Measured on level ground: given a
tile's own corners, the cliffs' mesher draws it right raised or sunk whole, by
any height, carved as any cliff; one corner alone it does not show (it samples
a tile at its middle). Not measured on slopes and beside cliffs.

1. Own corners only for tiles shaped without smoothing?
2. One corner, sharp: only such tiles drawn apart (proposed); a finer mesher;
   or corners with smoothing only. The draft draws every own tile apart, with
   straight walls: to be cut down or taken out.
3. One corner at most 4 steps from those beside it, which then follow?

## The model (proposed)

A tile may **own its corners** (`Terrain#own`, by tile, sparse): four heights,
read by `tileCorners` before the grid points, which its neighbours go on by.
That is a ledge of any height, up or down. `planLevel(tiles, direction, how)`,
`how` {steps, sharp, corner}: sharp makes own corners, smooth moves grid points
and gives up those the tiles had.

## Steps

1. [ ] Core: own corners, `terraform` with `how`, saves by region.
2. [ ] Drawn: `solidmesh.js` leaves such a tile out of the skin and draws its
       top and walls to its corners.
3. [ ] The tool: drag, preview, balls, the switch, the tick and the cross.
4. [ ] The cut and digging off.
5. [ ] Reviewed by another model; the owner plays it.

Later, each with the owner: the same handles on a wall (a tunnel of any
length and height, out as well as in); a hole through the top, and closing
one; how a cave is looked into (a window through the rock, or a cut at the
ceiling - two prototypes to choose from).
