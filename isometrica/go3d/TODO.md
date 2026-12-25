# go3d - to do, from the owner's look of 2026-12-25

The owner played this branch after the light, overlays, models and nature.
Their words are in `.claude/skills/go3d/CONSTRAINTS.md` (last section);
this is the same, structured, for later sessions. Nothing here is built.
"Note" lines are the orchestrator's, from the code, not the owner's.

## Liked: keep

- The light; mountains' shadows appearing and falling.
- The city's border, its thickness above all: "exactly what I expected".
- The models as a whole, the cars, the trees, the cacti, the north, the
  dust.

## To change

### 1. Grid: only round what is being edited

- The grid over the whole world is no longer needed: the world is now
  smooth and does not read as tiles. Off by default; the switch stays as
  an option, to compare.
- When a road or a building is placed, the ground is shaped, or something
  is chosen to be demolished, a grid is drawn **round that place**: about
  4-5 tiles out from the chosen tiles, fading smoothly to nothing.
- Its lines as thick as the city's border.
- Why: to see where one is and how a building will join its neighbours.
- Note: the grid is in the ground's shader (`ground.js` `grid()`, its
  numbers in `view/grid.js`); a mask by the distance to the selection
  would do it. The owner remembers 2D drawing such a grid when raising
  and lowering ground; a quick search of 2D's code did not find it.

### 2. Farms: no plate under them

- Take away the mint-green base the farm stands on: the world is grass
  already. The farm stands straight on the world's ground.
- If a building needs other ground, the **tile's own ground** changes:
  grass on sand in a desert, ploughed earth spread on grass under a farm,
  with a soft edge into the tiles round it, as a bulldozed tile turns to
  earth and runs into the grass.
- Two such lots side by side: a harder border between them, or a soft one
  on the tiles' line. Open: to be tried.
- Note: bulldozed earth is there to build on (`chunkmesh.js` `earthOf`,
  `ground.js` kinds mixed from a map of tiles). Most farm lots stand on a
  raised foundation, whose top the plate covers today: what is seen there
  has to be decided too.

### 3. Animals: one body

- The "wolf" has false roundings made of steps; at the tail another block
  seems to push out. Make the trunk one block; do the rest with simple
  textures and bump maps.
- Note: the game has no wolf, so this is most likely the brown bear
  (`shared/gen/animals.js` `bear`: body, hump and rump are three boxes).
  That it reads as a wolf is a fault of its own.

### 4. Bus: a rounded roof

- A panel with a hard rim seems to stand on the roof. Wanted: a rounded
  roof, the rest by texture and bump.
- Note: the generator's roof box, inset 0.6 and 0.6 high (`vehicles.js`
  bus), and the section's small cove (`vehicleshapes.js` `tall`).

### 5. Light: mountains at noon

- At 12, the sun overhead and the camera looking down, a mountain is not
  always seen to be one: even light, no shadow.
- Ideas to try, none chosen: the noon sun a little lower; more contrast by
  slope; darker hollows (openness to the sky); tone by height.

### 6. Fog: the other way round

- Today it comes nearer when zooming in and goes away when zooming out:
  unnatural. The more air between the eye and the ground, the **less**
  should be seen.
- Note: the fog starts at 1.25 and closes at 2.6 times the eye's distance
  (`view3d.js` FOG_NEAR, FOG_FAR), hence this. The ground is streamed only
  to where it closes, so changing it changes how many chunks are drawn:
  measure near, where the fog would open up.

### 7. Camera: a light perspective

- Try a camera not orthographic but in perspective, at angles that make it
  almost orthographic - a slight perspective.
- Note: it is a perspective camera today, 40 degrees (`view3d.js` FOV).
  "Almost orthographic" is a narrower one from further away. Make 2-4
  angles to choose from in one round. Fog, levels, shadow box and
  streaming all go by the eye's distance: they move with it.

### 8. Performance: the camera does not turn smoothly

- Sometimes it stutters as other chunks come into sight; it seems to
  weigh on the main thread. Spread the work over threads and optimize.
- The owner has told another session about this: look there first, so as
  not to do it twice.

## Settled: no work

- Animals walk through buildings: fine.
- No stumps after felling: fine. No wind in the trees: fine for now.
- Trees are not planted by the player, only cleared.
- The pale night grid: falls away with 1.

## Not answered yet

- "Done" hides a tool's selection (the reviewer would keep it so).
- The features dropped as pixels' own (LEDGER.md, "dropped"): the list was
  given to the owner on 2026-12-25; a verdict is awaited.
