# 16-shaping - the ground shaped by hand

The owner, 2026-12-28, after playing 15-floors: digging by blocks and the cut
are not it. The ground's tool first; a tunnel later is the same tool on a
wall.

- No Raise and Lower buttons: a picked cell is dragged up and down on the
  screen, sideways it moves; shown as it would be, done with the tick.
- One cell picked has a dot on each corner, flat and white as the other
  handles (the owner: no balls, no numbers on them): pulled, that point goes.
- The heights in numbers off, a switch in the game's menu: for debugging.
- **Nothing new in the ground**: the generator's own grid points and its own
  rule, `Terrain.MAX_SLOPE` (4 steps between two points side by side). A point
  goes alone until an edge is as steep as that; then the ground comes after
  it, as on a rope. "Exactly the same result" as the generator's, by hand.
- A switch, for whole cells: slopes (the rope), or a cliff: the points round
  are left where they are, and past 4 steps the edge is a wall, as the
  generator's are.
- The world is not cut open, and nothing is dug by a tool. The core's `dig` and
  `fill`, `Level`'s walls and the cutaway stay, unused, for the walls' tool.

## What follows from the rule (independent review, another model)

- A wall is no rope: only an edge that was a slope pulls. The foot of a cliff
  sinks and rises, its top stays, until the foot is over it.
- One cell sunk past 4 as a cliff takes the four beside it down, a plus of
  five: the generator has a broken cell keep to its lower side. A pit one
  cell wide it cannot make. To be told to the owner.
- A corner alone past 4 would vanish (the generator snaps the cell flat), so a
  corner is always on the rope, the switch or not.

## Known, for the owner

- A tap on another cell, or moving the selection, drops what was pulled.
- A cell raised to within a slope of a cliff's top beside it ends as a ramp up
  to it: the points are shared, the wall is gone.
- Ground pulled over the edge of two shares (the world on servers, not
  deployed) is levelled by each share by itself.

Turned down: corners of a tile's own, apart from the grid points.

## Steps

1. [x] Core: `planLevel(tiles, direction, how)`, `how` {steps, cliff,
       corner}; several pulls as one plan, `planMoves`.
2. [x] The tool: drag, preview, dots, the switch, the tick and the cross.
3. [x] The cut off (`view3d.js` `CAVES` 0); digging out of the tools.
4. [x] Reviewed by another model, twice (the plan, then the code): a pick
       across a cliff, the seam at row 32768, a late answer, moves checked.
5. [ ] The owner plays it.

Later, each with the owner: the same handles on a wall (a tunnel, out as well
as in); a hole through the top, and closing one; how a cave is looked into.
