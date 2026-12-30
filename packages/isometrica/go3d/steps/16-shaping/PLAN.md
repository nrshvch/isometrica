# 16-shaping - the ground shaped by hand

The owner, 2026-12-28, after playing 15-floors: digging by blocks and the cut
are not it. The ground's tool first; a tunnel later is the same tool on a
wall.

- No Raise and Lower buttons: a white ball over the selection is pulled up and
  down, the picked cells with it, one or many; shown as it would be, done with
  the tick. The body only moves the selection (round two: one element did two
  things).
- One cell picked has a dot on each corner, flat and white as the other
  handles, no numbers on them: pulled, that corner goes.
- The heights in numbers off, a switch in the game's menu: for debugging.
- **One switch, smoothing.** On: the generator's own rule,
  `Terrain.MAX_SLOPE` (4 steps between two points side by side): the ground
  comes after what is pulled, as on a rope. Off: the picked cells alone, by a
  step as by nine; the slope before a cliff is the generator's rule, not the
  player's (round two).
- **A handle lies on the plane of the cell it is beside**, in every tool - the
  ground's, a road's, a building's - and cells gone into a cliff are red on the
  plane they came by, never up on its top; what is done at a foot does nothing
  on top.
- The world is not cut open, and nothing is dug by a tool. The core's `dig` and
  `fill`, `Level`'s walls and the cutaway stay, unused, for the walls' tool.

## How (planned and reviewed by another model)

- Grid points are shared by four tiles, so a cell alone up by one cannot be
  said in them: such a tile has corners of its own (`Terrain#own`, saved by
  region). `planLevel` goes by the corners tiles are drawn at; `settle` puts
  into the points what they can say and the rest into `own`, none left once
  the ground is back.
- Drawn by `view3d/ledge.js`: exact tops, walls carved as the cliffs' own and
  one with them. (The cliffs' own mesher, given such corners, loses a single
  corner and drags the neighbours: 38 scenes probed.)
- Scree and brow are an overlay (`Terrain#lean`), not the ground: levelled from
  leaned corners a pull came out a step or two off, and they added up.
- Torn by one plan with what is in the way put back after: held from the
  start, a street stopped the hill for good.
- A wall is no rope: at a cliff's foot its top stays, until the foot is pulled
  past it; then it comes along.

## Known, for the owner

- A tap on another cell, or moving the selection, drops what was pulled.
- The map of the world and the far shade do not show corners of a tile's own.
- Ground pulled over the edge of two shares (the world on servers, not
  deployed) is levelled by each share by itself.

## Steps

1. [x] Core: `planLevel(tiles, direction, how)`, `how` {steps, cliff,
       corner}; several pulls as one plan, `planMoves`.
2. [x] The tool: drag, preview, dots, the switch, the tick and the cross.
3. [x] The cut off (`view3d.js` `CAVES` 0); digging out of the tools.
4. [x] Reviewed by another model, twice (the plan, then the code): a pick
       across a cliff, the seam at row 32768, a late answer, moves checked.
5. [x] The owner played it; round two: one switch, the ball, cells alone,
       everything on the cell's plane (above).
6. [x] The owner played it; round three: walls made by hand look as the
       generator's once done - scree, the brow down, carved - and are shown
       plain before; a house in a hill's way tears it there, not refuses it;
       the lower edge seen for one corner too.
7. [ ] The owner plays round three.

Later, each with the owner: the same handles on a wall (a tunnel, out as well
as in); a hole through the top, and closing one; how a cave is looked into.
