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

### 9. Cars: turn smoothly, shake a little

- Cars can stand at any angle now but still turn in steps, at a bend or
  turning round. Make the turn fully smooth.
- An idea: a slight shake as they drive, the small cars most of all.
- Note: the angle drawn is the driver's own heading (`view3d/cars.js`, yaw
  from `driver.hx, hy`), unrounded, but its path is a line of straight pieces
  and the heading jumps to the next piece's at each point
  (`view/traffic/traffic.js` `aim`). Ease the angle drawn in the view and
  leave the driving's rules alone: they round the heading to four ways.
  The shake is the view's too, none while standing.

### 10. Building: what stands in front is cut away, not see-through

- While something is being built, what stands between the camera and the
  place aimed at is cut off, as an object is when a camera moves through
  it. Of a building in front only the base or the lowest floors stay, as
  far as that can be done.
- Note: replaces the fade (`view/fade.js`: within 3 tiles, whichever side;
  `view3d/fade.js`). The new rule goes by the line of sight, so it changes
  as the camera turns. To settle: a cut open building shows its inside
  (cap it, or close it with a flat colour); trees in the way; whether a
  tap goes through what is cut; its shadow, whole or cut.

### 11. Phone: turn the camera with one finger, from the edge

- A drag that starts at the screen's edge turns the camera, as in 2D: it
  worked well and was liked. Turning is done often, and the two-finger
  twist is awkward. The aim: **the game can be played with one hand**.
- Two fingers stay for zoom.
- Note: this takes back "no turning by drag from screen edge" (2026-12-22).
  2D: within 32 px of the left or right edge, half a screen a quarter turn
  (`8032b30^:isometrica/src/client/cameracontrol.js` 41-97); it settled on
  the nearest side, which a free camera has no need of. Mind the phone's
  own "back" swipe from the edge, and a selection dragged to the edge,
  which pans the map (`view3d/input.js` EDGE).

### 12. Zoom buttons, and switches for the controls

- Not decided: perhaps plus and minus buttons again, as another way to
  zoom beside the pinch (one hand again). They were dropped before.
- These controls (turning from the edge, zoom buttons) can be switched on
  and off in the settings, so they are in nobody's way.

## Settled: no work

- The 20 features dropped as pixels' own (LEDGER.md): the owner agrees with
  the list, but for what 9-12 take from it.

- Animals walk through buildings: fine.
- No stumps after felling: fine. No wind in the trees: fine for now.
- Trees are not planted by the player, only cleared.
- The pale night grid: falls away with 1.

## Not answered yet

- "Done" hides a tool's selection (the reviewer would keep it so).
- Zoom buttons: back or not (12).
