# The view contract

What the world and a game ask of a view of the world, so that the view
can be put under city-sim without the world or the UI knowing how it
draws. Written in go3d step 04 from the census (`go3d/knowledge/seam.md`),
when a 2D view stood behind it beside the 3D one; since step 08 the 3D
view is the only one (the 2D view lives on in git history). The code is
`src/view/contract.js` (types), `src/view/pick.js`, `src/view/feed.js`
(kept code), `src/view3d/` (the view behind it: the ground from step 05;
buildings, roads, water, the grid and the tools from step 06; cars,
ground shaping and words from step 07). Tests: `npm run test:contract`
(Tests, below); city-sim plays on it at its plain address (city-sim's
skill `ui`).

The rule it is cut by: **the contract is the least a game and the kept
world must say to a view; everything a view does for itself stays in the
view.** Data the world already keeps (the core, the cars' records) is not
passed through the contract: a view reads it.

## Units

- Ground: `x`, `y` along the tiles, **tile (i, j) spans i..i+1, j..j+1**;
  grid point (i, j) is at (i, j) - shared/mesh's and the 3D lab's layout.
  A tile index is core/terrain's (`convertToIndex(floor x, floor y)`).
- Height `h` in the ground's steps (core/terrain heights, unscaled).
- Angles in degrees; screen points in CSS pixels from the canvas's top left.
- **Which way round** (2D's, go3d 10e): seen from above, `+y` is a
  quarter turn anticlockwise of `+x`; north is `+y`, east `+x`. From the
  opening side (yaw 225, the eye to the south-west) `+x` goes up and to
  the right of the screen and `+y` up and to the left; traffic keeps
  right (`(dy, -dx)` of its heading); a building unturned faces `-y`
  (`core/replacement.js`). These axes are left-handed and three's are
  right-handed: the 3D view writes the world as (x, h * STEP, y)
  everywhere and hangs it under one mirror at the scene's root -
  `src/view3d/space.js` is the one mapping (engine/three `left.js`,
  `Stage`'s `world`, `Orbit`'s `left`); nothing is flipped per part, and
  nothing is added to the scene but under `stage.world`.

## The calls

`View` (`src/view/contract.js` has the JSDoc; `conforms(view)` lists what
a view lacks):

| group     | call                                                     | 3D                                                       |
| --------- | -------------------------------------------------------- | -------------------------------------------------------- |
| lifecycle | `attach(el)`, `detach()`                                 | a canvas and one `Stage` (engine/three)                  |
| loading   | `progress() -> 0..1`                                     | chunks in the footprint meshed at their wanted level     |
| camera    | `getCamera(out) -> {x, y, h, yaw, tilt, scale}`          | `Orbit` numbers (engine/three `orbit.js`)                |
|           | `setCamera({x?, y?, yaw?, tilt?, scale?})`, `caps()`     | orbit target, yaw, tilt in its caps, distance from scale |
| screen    | `toScreen(x, y, h, out) -> [sx, sy, depth]`              | three's camera projection                                |
| picking   | `ray(sx, sy, out) -> [ox, oy, oh, dx, dy, dh]`           | the camera's ray                                         |
| streaming | `footprint(out) -> [x0, y0, x1, y1]`                     | the ground under the frustum to the fog's distance       |
| marks     | `highlight(tiles, style) -> token`, `unhighlight(token)` | a line and fill mesh per token over the ground           |
| input     | `setInput({click, doubleTap, drag, ..., camera})`        | pointer events the orbit did not take                    |
| previews  | `thumbnail(code) -> Promise<url>`                        | the model rendered offscreen once, cached by code        |
| tests     | `probe(tile) -> SHOWS flags`, `kind`                     | its chunk slots and marks                                |

Kept code, not the view's (`src/view/`):

- `pick(view, core.terrain, sx, sy, out) -> tile`: Picking, below.
- `new Feed(core)`: The world to a view, below.
- `Selection`, `orders`, `shaping`, `Tools`, `host`: Tools, below.
- The traffic is the world's (isometrica's `src/traffic/`): the cars' records, stepped by
  region and tier (The world to a view, below).

### Camera

- `x, y` the point turned about, mid-screen; `h` how high it rides - the
  view's choice, read only (The walker, below).
- `yaw`: the eye stands off toward (sin yaw, cos yaw) on the ground
  (x, y), as `Orbit`'s numbers and as 2D's `getCamera` had it: 2D's four
  sides are 225 (unturned, where the view opens), 135, 45, 315; from
  above, yaw 180 has north up. A drag's turn and two fingers' twist take the
  ground round with them (`Orbit#swing`). `tilt` over the horizon, 90 straight down. `scale`: CSS pixels a
  tile spans across the screen at the point - one unit for a pixel camera
  and a perspective one (3D: H / (2 tan(fov/2) distance)).
- `caps()` says `yawStep` (0: any yaw) and the tilts: `setCamera` snaps
  to what the view can show and `getCamera` says what it did. Tilt 30-90
  (Orbit's caps): free but for the lower cap, fixed at 30, which with the
  fog (Streaming) hides the horizon; the view from above is tilt 90; it
  opens at 30, 2D's (`OPENING_TILT`; the game keeps the one left), a tile
  45.25 px on screen whatever the window, 2D's zoom 1 (`OPENING_SCALE`). The
  eye 10 to 120 tiles from the point; a step 0.25 tiles high.
- The UI is told the camera moved by one plain function
  (`setInput({camera})`, a frame at most) and reads `getCamera`.

### The walker

The camera looks at somebody on foot (`view/walker.js`, no view in it): a pan
is their walk, tile edge by tile edge, on the floor they are on. At a wall
with a way in - a tunnel's mouth, `Terrain#beside` - they go in; at one
without, up on top. In a tunnel a wall stops them: they slide along it, and
only leaning on it for `PUSH` tiles comes up on top. `setCamera` with another
x, y puts them on top of the ground there (`cell`: on that floor); turning,
tilting and zooming leave them where they are. From further than `caves`
tiles off no cave is gone into - and that is 0 since step 16 (`CAVES`): the
walker stays on top and the world is never cut open, until the owner has it
otherwise (`view.caves` for the tests).

- Under the ground `h` is the floor's. On top it is the ground's or, if
  higher, what stands between it and the eye there (`view3d.js` `seenAt`):
  over a brow it is the brow that is looked at still, and one comes down as
  the ground at the cliff's foot comes in sight - no fall in one step.
- A wall that faces the eye is walked over, as far as it is high on the screen
  (`onWall`): the ground dragged stays under the finger, and halfway up one
  stays there, over a zoom too, until the camera is turned away from it. What
  else jumps (a wall behind the eye's back, a hole come out of) is caught up
  with over about a tenth of a second (`lift`), from `CATCH` tiles off at the
  most; never for a `setCamera`.

### The world cut open

While the walker is under the ground the world is open round them, 60 tiles
(`view3d/cutaway.js`; `cutAt()` says {x, y, r, h, floor}): every tile whose
lowest corner is over the cut - a little over two steps above their floor - is
gone down to it, with what stands on it. A slope through the cut's
height is flat from there up, and what stands on it stays. Under it nothing is: houses in a cave
and on the plain before the hill are drawn whole. One rule for the drawing and
the pick (`view/pick.js` `isCutAway`); the shader reads the tiles' lowest
corners from a texture (`cutTops`).

- The rock cut through is drawn where the look meets the inside of a skin -
  the back of a cliff or of a tunnel's wall, or a sheet under it all - as the
  cut's surface, the grid on it: one digs there by tapping it.
- A material (sky.js `lit`) is told what it is of: the GROUND, whose marks say
  what of it is dug, or a THING.
  The shaders have the cut only while it is open (`VIEW_CUT`), made ready once
  there are hollows. Lamps' light in there, whatever the hour. Shadow maps
  are never cut: the hill still shades.

### Picking

**The view owns the ray, kept code owns the answer.** `View#ray` is the
ray under a screen point from the eye. `view/pick.js` casts it over the
world's ground with `shared/tileray`: each tile its own four corners
(`core/terrain` `tileCorners`), tops split on the diagonal of nearer
heights, a wall belonging to the tile standing higher - exactly what
`shared/mesh` `ground()` draws, so what is hit is what is seen; 0.13 ms a
pick from 400 steps up (`npm run bench`).

A tap on a building picks what is drawn, as 2D picked by the sprite:
`view/solids.js` `castSolids` takes the ray before the ground - the
buildings standing on the tiles it passes over, each as boxes
(`shared/raybox`): a modelled building (a farm, a croft: `view/stands.js`
`MODELS`, the look `lookOf` gives it) its generator's own boxes turned as
it stands, any other its footprint as high as its storeys - and the
nearest met before the ground is the building; else the core's at the
ground's tile (`Tools#click`). Numbers only, no view in it.

What is hit is a **cell** (Floors, below): the ground's tile, or the floor of a
hollow seen through its mouth or in the world cut open. `castRay`'s hit says
more where asked (7 long): the wall's side, the height, and the air it was
seen from.

- Not yet in the cast: water's surface; a roof's slope and a round thing
  are the box round them.

### Marks: highlights, outlines, selectors

`highlight(tiles, style)` marks tiles and, with `style.outline`, the
set's border (a city's border). A token per call, `unhighlight(token)`. A
selection's model and drag rules are kept (`src/view/selection.js`, step
06); its handles are a highlight (`src/view/tools.js` `handleMarks`).

Marks are 2D's (go3d 10d): what it drew, when, in its colours, widths
and dashes. A style (all optional): `fill`, `border` (CSS colours,
`"none"`); `width` (the line's, in 2D's frame pixels: 1 a tile's, 2 an
outline's); `dash` (`[on, off]` along the line, `[4]`: 4 and 4);
`outline` and its `inset` (the line that far inside the set's edge);
`layer: "ground"` (on the ground under the roads and the buildings,
hidden by what stands in front: a city's border - without it over
everything, as 2D's tool marks were; `"covered"`: an outline's line
over everything but the one building it goes round, below); `lot` (an
outline round a building's lot); `underwater` (on the sea's bed:
without it a mark lies on the water as it is drawn, `outline.js` `SEA`);
`markers` (per tile: `[dx, dy]` an arrow that way, `0` a square, null
none - a handle's; `marker` their colour).

A frame pixel is 2D's at its zoom 1 (`src/view/frame.js`): a tile's edge
was 45.25 of them face on and 35.78 long as it lay on 2D's screen. A
width is its share of a tile (`wide`: 3 px is 0.066 of a tile), so the
line is 2D's size where a tile is and grows and shrinks with the ground,
as 2D's did with its zoom; a dash is its share of a tile's edge
(`along`), fixed to the ground. Words are sized by `wordZoom`: 2D's zoom
kept to its range (0.5 to 2).

How they are made: the outline of a set of tiles is traced by
`shared/outline` (rings along tile edges), put on the relief by
`src/view/outline.js` (each edge on its inside tile's top, inset; both
heights at a cliff), shapes draped by `src/view/relief.js`; lines are
ribbons from `shared/strokes` drawn by engine/three's `Lines` (one batch
a layer: a vertex shader gives each its width on the screen and undoes
the foreshortening, the fragment cuts the dash by the way along); fills
and handles one mesh each. `view3d/marks.js` keeps the tokens and makes
the batches again when one came or went or the ground under them
changed. Fills are drawn before lines in a layer.

The ground layer's lines are part of the ground (`Lines` `ground`): drawn
straight after it and its water and before everything that stands on it
(`marks.js` `GROUND_ORDER`; the view orders the ground before), tested
against the ground's depth from a little nearer the eye, so a slope never
swallows a line lying on it and whatever stands there covers it; lit as
the ground under it is (`Lines` `lit`, `sky.js` `lit` on its material as
on the ground's: the sun by the slope, what is cast, the clouds, the
relief's shadow, the fog; 2D lit its layers 0-4), so it falls in step
with it; never thinner than 1.5 px, 2D's border at its furthest zoom.
The marks over everything are unlit, as 2D's layers above were.

Where a building stands levelled up on its concrete the ground under it
is buried: a tile's own mark and an outline with `lot` lie on the lot's
top there (`view/solids.js` `lotHeight`, the base the view stands the
building on; `outline.js` `cornersOf` `lots`), an area's outline (a
reach, a border) on the ground all the way. The line round the building
looked at is `covered`: the tools give `ghost("looked")` that building
at opacity 0 - its depth alone, drawn after the ghosts' pass has
forgotten the world's - and the line is tested against it from 0.1 tile
nearer the eye (`marks.js` `COVERED_PULL`), so the building covers what
of the line lies behind it and no neighbour hides any, as 2D drew the
building once more over its line and both over the neighbours.

A view may also offer (2D's, used by the tools when there):
`ghost(key, items)` - buildings and road pieces drawn see-through at an
opacity, as they would stand (`view3d/ghost.js`: after everything else
of the world, see-through things too - its depth pass is in the
transparent list for that - on a cleared depth, a depth pass first so a
ghost blends evenly like a sprite; a road beside a planned run as it
would turn out is drawn in place, opaque, in the world's depth); `fade(map)` - buildings by tile drawn at an opacity
(`src/view/fade.js` the rings round a selection, `view3d/fade.js` a
texture of them read by the buildings' material).

### Tools (step 06)

What a player does is kept code over the contract: `view/selection.js`
(footprints, handles, move and pull; `grab`, `choose` from the finger's
way along the tiles, `dragTo`), `view/orders.js` (quotes, the `build`,
`clear`, `found` commands, error words, a one-way road's flow, the road
toggles and the green and red), `view/tools.js` (the placing flow, roads,
founding, inspecting, demolish, blow up, fire, upgrade, replace, shaping
the ground), `view/shaping.js` (clear, pull: quotes, commands,
refusals, the rings round the picked ground), `view/host.js` (where the
world runs: in the page, on a worker, a share on a server). Whose a building is,
what an order would come to, the words over it and a tower's reach they ask of the
game, by the `play` the tools are handed (`view/tools.js`; city-sim-rules
`play.js`): neither the view nor the world knows.
Through the contract only, plus what a view may offer: `Input.dragStart`
answering true to keep a drag from the camera (a selection held: the
camera still, but moved on under the drag at the canvas's edge, 2D's
edgePan), `say(x, y, text, colour)` (words floated up over the ground:
costs, errors, income; `tools.words` keeps the last for tests) and
`label(key, x, y, text, {colour, opacity, lift})` (words that stay: a
price tag over every footprint of a tool's selection, `tools.tags`; what
a building lacks over it, `view/labels.js`; a city's name).

The overlays are put away by a tap on nothing and come back as 2D's did
(`view/hidden.js`, `tools.hidden`: the next such tap, a tap on a
building, a tool starting, a press on the screens; never by moving
about): the words over the buildings (`view/labels.js`), and for the
game's part the grid, the city's border and the cities' names (city-sim
`ui/hold.js`).

What a tool shows (step 10b; 2D's `client/areaselector`): the selection
on the ground's relief, its handles round it - an arrow the way each
pulls, a square where it pulls more than one way - seen through what
stands over them; a dragged road's run as it would be laid
(`roadplan.js`: each new tile's surface, level across a slope on its
concrete, `tools.planned`); the cost and the first refusal over it. After
Done has ordered something the build tool's selection is out of sight
until it is touched again (quoted over what it has just put there it
stood red, as if the order had failed).

A selection's handles (`view/handles.js`, every tool's) each lie on the
plane of the picked tile they are beside - its height and tilt gone on, a
planned road's its surface - whatever ground is there: at a cliff's foot not
up on it, on its edge not down below, along a stepped one step by step
(`Style.tops`: per tile the corners it lies at). They are taken hold of where
they are drawn.

The ground's tool (go3d step 16) has no buttons for up and down: a ball
(`Style.ball`, a flat white disc from every side) stands over the middle of
the selection's box and all of it is pulled up or down by it, a step for as
many pixels as a step is high there (10 at the least, for a view from above);
dragged by its body the selection only moves. A cell alone has a dot on each
corner (`Style.dots`), pulled by itself. What was pulled is a list of moves
(`Shaping.pull`), shown as the ground would be (`Style.ground`:
`Terrain#after`; a tap lands on that ground too), quoted, sent whole with the
tick (`terraform`'s `moves`) and dropped with the cross, which leaves when
nothing is pulled. One switch, smoothing: on, the ground round comes along
once an edge is over `MAX_SLOPE`; off (`sharp`), the picked tiles alone move,
whatever is beside them (core: Terrain `own`). What is in the way - a building
that would not stand there after, a tile being cleared - stays, red, and the
ground is torn off it and goes on past it (`quoteTerraform`'s `held`; the
preview is the quote's own plan). Off, or at such a tear, walls are shown from
the ground as it was to the one there will be (`Style.sides`). The heights in numbers are for
debugging: `setNumbers`, off (city-sim's menu, Ground heights).

It works on a **plane** (`view/plane.js`): the ground one gets to from the
tile tapped with no wall to climb. Dragged at a cliff the selection goes on
into it at the foot's level, never up on top (down a drop it goes); tiles over
a wall from the rest are red, lie level with them and are left out of what is
sent. `Input.drag` answering false keeps the canvas's edge from moving the
camera under a pull.

A selection of what is built lies at a **level** (`view/level.js`): the
ground, or a height under it. What is tapped says which: the ground's top, or a
tunnel's floor. At a level the pointer drags over that height, rock or not, and
each tile is the cell there. (A wall tapped for the rock behind it, `walls`,
is for digging: no tool uses it since step 16, as nothing
digs but the commands `dig` and `fill`; to be the ground's tool on a wall.)

The grid is the game's switch, not a tool's (as 2D's): `setGrid(on)`,
off until asked for. Its numbers are `src/view/grid.js`: a line as wide
in the world as `GRID_PX` (3) pixels at the nearest zoom, so it scales
with the ground; blackish (pale by night, where the ground is as dark as
the line: `ink`), half see-through; a pixel takes the share of
it the line covers (never widened to a pixel), and it fades out where a
tile is under 8 pixels, gone under 4 (3D: in the ground's shader).

### The world to a view

**Events: the census found no world event over once a second; only the
camera and the pointer go per frame.** So:

| what                                                                                               | rate (census)           | becomes                                                       |
| -------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------- |
| buildings built/updated/removed/collapsed/demolished, ground edited, tile cleared, scenery removed | per build or edit       | `Feed` rows (below), read once a frame                        |
| `tick`, `advance`, city `update`, `cityNew`, `rename`, `tileMessage`                               | at most 1/s, per action | stay on the emitter: the UI and kept code listen as today     |
| camera `update`, `View.change`, viewport `resize`                                                  | per frame / per turn    | `setInput`'s `camera()`, then `getCamera`: one plain callback |
| pointer `inputMove/Click/Drag*/Pinch*`                                                             | per pointer event       | `setInput`: plain functions, one handler, no emitter          |
| `chunkLoad/Unload`, `buildingAdded/Removed` (buildman)                                             | per chunk / building    | inside the view (its chunk table)                             |
| cars, herds, bulldozers, responders, smoke                                                         | every frame             | not events: the view reads their typed-array records a frame  |

- `Feed(core)` listens to the core's events (the existing emitter, whose
  `once` was fixed in step 03) and writes rows - `tiles` (Int32Array, core
  indexes), `kinds` (Uint8Array, `CHANGE.BUILDING|GROUND|SCENERY`),
  `count` - growing by doubling, nothing allocated a frame. The view reads
  them once a frame and `clear()`s; what stands there now it reads from the
  core. Rows are by tile, not by chunk: the chunk size is the view's (48).
- What is shown a while after it is gone from the core - a tree standing
  till the bulldozer is there, one going over - is `view/fells.js`'s, told by
  the core's events and `core.works.view`, stepped by the view.
- No general emitter in `view3d`. Moving things are records the world
  keeps (the cars' by region and tier, herds', `core.works`, responders')
  and the view walks their arrays.
- The cars (step 07): isometrica's `src/traffic/` - `traffic.js` (Driver),
  `coreroads.js`, `cars.js` (CarAgent and the system: records by region
  and tier, kept, put out), `regions.js` (the regions round a view's
  `footprint`), `start.js` (the traffic for the view: the core's roads,
  the generator's body types). City-sim's `hold` steps it a frame;
  `View3D#drive(traffic)` hands it to the view, which writes every car
  whose region is in view into an `InstancePool` a body type
  (`view3d/cars.js`: the type's model - one lofted body, its glass and
  livery a texture, `view3d/carmodels.js` - every car at the one scale of
  a 32nd of a tile a unit, painted by its record; on the road's surface, turned by its heading, pitched up a
  ramp) - written and drawn only when one moved half a pixel.

### Streaming

`footprint(out)` is the tile box the view wants loaded. Kept code turns it
into regions (`world-sync/interest`, `traffic/regions`); which level of
detail a chunk shows is the view's alone (`ChunkLod` by distance). The box
is the chunks of 48 tiles the frustum covers out to full fog, which is
tied to the camera: radial from the eye, clear to 1.25 orbit distances,
closed at 2.6 (the far plane just past it), so no chunk is asked for
beyond it and the edge of what is loaded is never seen, from any tilt or
height. And by the ray: a fragment is as deep in the fog as its ray would
run to flat ground from the lowest tilt, where that is further than it is

- so what a ray near level meets is closed whatever it is, and high ground
  ahead never shows over the fog (on flat ground the picture is the same). At the lowest tilt one sees 2.6 x 120 = 312 tiles at the furthest
  zoom: 36-38 chunks of 48 meshed (`npm run test:play3d` prints the
  counts). `progress()` stays under 1 from a camera move until the view has
  asked for what the new camera needs (a frame), so "1" always means the
  ground now in sight is there. Ground and trees nobody touched are
  meshed on a worker (`view3d/remote.js`) and arrive a few frames after
  they are asked for. Until a chunk's ground comes the view shows its
  stand-in (`chunkmesh.js` `roughOf`: the Earth's unshaped heights every
  8 tiles, the climate's ground, snow, ice and rock by them, the sea; no
  trees; it and every chunk of ground hang a skirt just inside their edges, so
  the two never show the sky between them), made on the page
  the frame it is wanted, so a pan over unseen ground has no hole.
  `ground.covered()` is the share of the view with something to show,
  `progress()` the share that is the ground itself.

## The ground in three axes

The ground is the skin of the rock, not a height over a place: a cliff is a
wall of its own. Its top is shaped by its grid points; under it are hollows,
dug by blocks (Floors).

- Every edit of it is in one store, `packages/ground` (`Terrain#store`):
  grid points moved, corners of a tile's own, its lean, the air dug. Nothing is
  kept for ground nobody touched, nor for ground put back as it was, so the
  same ground is the same save and the same digest whatever came first. Its
  rows are read by `Terrain`'s methods alone (`tileCorners`, `ownCorners`,
  `plainCorners`, `leanOf`, `shapedHeight`, `isShaped`), never by hand.

- `packages/ground/src/field.js` `fill` says how solid each place x, y, z is, out of the
  store: rock up to the ground, air where it is dug. A voxel is a tile across,
  sampled at the tiles' middles, and a quarter of a tile high: a step of the
  map (`LAYERS`).
- `ground/mesh` `meshOf` makes a chunk out of that (`shared/voxel` surface,
  Surface Nets) where it has to be: a wall in it, a tile on corners of its
  own, or anything dug within two tiles. Any other keeps the tiles' mesh, the
  same ground and quicker on the page's thread. The two meet at the same
  heights; a skirt hangs under each edge for a stand-in beside it, down to a
  hollow's ceiling at the most.
- `view3d/fieldmesh.js` is all it is told of the world: what stands on which
  floor (its walls are held straight, by floor, not by tile), the rock's seed,
  the daylight. The page and the worker mesh by the same `chunkOf`
  (`view3d/chunkmesh.js`).
- What is dug says so by a mark a vertex beside its colour, an attribute of its
  own (`mark`: dug, daylight, a floor, dry land; a chunk with nothing dug has
  none): one material, whose shader makes it rock whichever way it looks, darker
  further in, its floor lighter and with the grid on it, and lit by lamps in
  the world cut open.
- After an edit the chunks within three tiles are meshed again, and by the
  daylight those within six of something dug (`view3d/ground.js` `read`).
- Every tile is drawn to its lines at its own corners (`packages/ground/src/mesh.js`
  `place`): the map's, and under what is built on it, whatever is beside it -
  or dug under it: where a ceiling and the ground share a point the ground says
  where, and the ceiling may be drawn up to a step high. What stands or walks
  goes by the store, never by the mesh.
  The heights the ground tool shows (`view/shaping.js` `heights`) are the same
  ones, both sides of a break. Only a cliff's cut corner goes in from them.
- One rule for ground and wall: two points of a surface side by side are four
  steps apart at most, a step a quarter of a tile. The ground's go up and down
  (`Terrain.MAX_SLOPE`, 45 degrees from edge to edge; steeper is a wall), a
  wall's sideways (`packages/ground/src/carve.js`). A broken tile lies as the side it
  keeps to, the rest a wall.
- A cliff's looks are `terragen/cliffs.js`, noise by the place, nothing kept:
  - `carvedAt`, `cornerAt`: a wall's points a storey apart go into the rock,
    to three steps; its foot where the ground there is level; and a cliff's
    corner is cut from foot to brow, two steps at most; none of it under what
    is built. A quarter of a tile is left of a ridge at the least. A drawing
    alone: the core's corners stay.
  - `leanAt`: the ground goes up to a steep step's foot and down from its top,
    a step or two each (27 degrees), in places - in the map's points, as
    `terragen/ground.js` works them out, so the core's too: a step of 4 can be
    an even slope two tiles long, one of 6 three. Only with level ground
    straight behind: a tile tilts by its edge, none sinks whole. The top goes
    down over the sea too, nothing goes up out of it.
- Walls made by hand look so too. A tile on corners of its own (`own`) is
  not in the field: `ledge.js` there draws every top and wall that has one of
  its corners, carved by the same rule (`carve.js`), and takes the
  skin's own vertices where the two meet. Scree and a brow come down
  (`core/scree.js`, the generator's patches, two steps at most, walls of 5
  steps and more) are laid on when a plan is done, not shown before: a tile's
  `lean`, over its corners and saved beside them. Every plan is made without
  it (`Terrain#plain`), so a wall let down leaves the ground as it was;
  none by the world's own cliffs, on what is built or into a cave's ceiling;
  what is built takes it away (`straighten`, `Surface.ground`).
- A tile with its corner cut (`Terrain#isCut`) is not whole: nothing is built
  on it. No building puts ground under itself: flat ground or a ramp, a step
  under it at a corner at most (`Surface.fits`).
- By the sea (`ground.js` `shoreHigh`): the beach is of the ground near the
  water's level, never of a cliff's top, and a cliff's wall is not carved
  below the water's line, so the water reaches it. The sea is a sheet at its
  level (`watered`), the bed drawn under it: the water hides it by how far the
  look goes through (`waterOver`). Its line is a B-spline of the grid points'
  heights, no tile's corner in it.

## Floors

A place has more than one floor: the ground, and hollows under it - tunnels
and caves (`core/hollows.js`), each with a floor and a ceiling of its own, four
corners each, steps. Sparse: a world without any pays nothing. The air is the
ground's (the store's spans); `Hollows` keeps the names of it and the rules.

- **A cell is a number**: the tile, and over 2^32 the floor's name (0: the
  ground, so a tile is a cell as it is). Everything that was kept by tile is
  kept by cell - buildings, roads, commands, saves. Go from one to another by
  `Terrain.off` and `Terrain.step` (the same name) or `terrain.beside(cell,
side)` (where one gets to over that side, the nearest in height, -1 for
  rock), never by adding to a tile. `Terrain.tileOf`, `isUnder`, `hasCell`,
  `tileCorners(cell)`, `ceilingOf`.
- Dug by blocks: a tile across, `ROOM` (6) steps of air, flat; floors a
  `STOREY` (8) apart. Rock is left over and between them, a step at the least
  in the tile's middle: a roof may come to nothing at a mouth. No two are one
  another's. Under ground that leans a step at every corner, for what is built
  takes the lean away. Commands `dig`
  {blocks: [tile, height], taller: cells}, `fill` {cells}; `terraform` of cells
  moves floors, and what joined them slopes. Every plan is looked over as a
  whole before it is done (`Hollows#check`): the ground's too, so no ground is
  lowered into a cave.
- What stands in a hollow needs its height (`core/levels.js` `heightOf`:
  NO_HEADROOM). A footprint of several tiles wants floors of one name; a block
  takes the name of the floor it goes on from.
- Drawn like a tunnel, not a hole, and part of the ground's one mesh (The
  ground in three axes): a flat floor and ceiling, its walls carved as a cliff's
  but by what stands on that floor, daylight fading in from the mouths.
- A mouth needs a wall 8 steps high: a cliff's. The ground's own tool makes
  slopes, not walls, so a tunnel is begun at a cliff or from another tunnel.
- Not yet: a share on a server refuses `dig` and `fill` (`core/share.js`).
- `npm run test:play3d -- --floors` plays all of it at a cliff of seed 9.

## Deliberately not in the contract

- The camera's gestures (drag, pinch, wheel, easing): the view's own.
- How it draws: light, weather, smoke, sea, night (the view reads the kept
  numbers - `view/weather.js`, `view/wind.js` - itself); it draws when its
  camera, Feed or records changed. The hours are the view's too, switched
  by the game: `setHours(cycle, hour)` (the light by the world's clock, or
  held at an hour, or with null at 2D's ten in the morning), `hours()`.
  With the day running the hour is continuous: light and shadows move
  every drawn frame; held, nothing is drawn for them.
- Words over the city: a 2D canvas over the GL one, drawn as 2D drew
  them (`view3d/words.js`: bold 16 px Courier New, a black stroke 4 wide
  with round joins, sized by `wordZoom`; `say` floats 16 world units a
  second for 1800 ms, no fade), each placed by `toScreen`; drawn again
  only when the camera moved, a word came or one is floating.
- Debug numbers: the view's `stats()` (city-sim's debug panel).
- Sound: `src/audio/soundman` was written against 2D's camera; it moves to
  `getCamera` and `toScreen` when the game plays sound again.

## Where things live, and who imports whom

All of it in this package, `packages/isometrica-view`; the world it is a view of
(`core`, `data`, `land`, `traffic`, `shared/gen`) is `packages/isometrica`.

- `src/view/` - the contract and the kept code over it: no view in it
  (`selection`, `orders`, `tools`, `host` from step 06;
  `shaping` from step 07; `weather`, `wind`).
  Imports `core`, `data`, `terragen`, `ground`, `world-sync`, `shared` -
  never `view3d/`, the engine, three (`eslint.config.mjs`).
- `src/view3d/` - the view: `view3d.js` (the contract on one
  engine/three `Stage` and `Orbit`, its own frame loop drawing only on a
  change), `ground.js` (chunks streamed and re-meshed from the Feed, smooth,
  the kinds of ground and the grid in its shader, the water's flat
  surface), `sky.js` (the light, the clouds' shadows, the fog), `shade.js` and
  `shadefield.js` (the relief's shadow from the heights, worked out on the
  worker) and `castmap.js` (a cliff's own cast shadow, a depth map of the
  walled ground: skill `rendering`, weather.md), `buildings.js` (stand-ins from `standin.js` at
  three levels through `ChunkLod` in the ground's chunks, sites, rubble,
  ruins; a chunk rebuilt from the Feed), `roads.js` (a road tile as 2D
  laid it: the generator's piece for its kind and joins - `buildings.js`
  `pieceAt`, 2D's `Road.profile`: joined where `roadrules.meets`, a ramp
  straight up its slope, paved by buildings in a city's network - on the
  road's own surface, concrete under it), `trees.js` (the
  plants and the stones), `felling.js` (trees going over, the dust),
  `thumbnail.js`
  (a code's stand-in rendered offscreen, cached), `marks.js` (highlights),
  `ghost.js` (what is being placed, see-through), `fade.js` (buildings
  faded round a selection), `cutaway.js` (the world cut open),
  `fieldmesh.js` (a chunk with walls or
  anything dug), `input.js` (gestures), `cars.js` (the
  traffic's cars), `words.js` (words over the city). Imports `src/view`, isometrica's `traffic`, `core` and `data`, `terragen`,
  `shared`, `engine/three`, three. It does not run the world's clock: the
  game does (city-sim `ui/hold.js`).
- `shared/tileray` - the cast, generic.
- city-sim imports the contract (`ui/session.js`; what the game does with
  the view beyond the contract in `ui/hold.js`).

## Tests

`npm run test:contract` (`apps/lab/tools/contract.mjs`; the page
`apps/lab/contract.html` on its own world, `apps/lab/contract/world.js`): a patch of
flat ground, a slope a step a tile and a cliff 8 steps up; the camera set
and read back at every yaw, the top and the scale caps, the point looked
at mid-screen; every tile's middle to the screen and picked again from
five sides (the tile, or hidden by a nearer one along the same ray: never
another); a highlight and an outline set and cleared; a building built
through the world's commands, in the Feed and shown. In CI after
`test:3d`. About 10 s.

`npm test` runs `src/view/*.test.js` (Vitest; `selection.test.js`: placing,
handles, moving, pulling, corners, a road's turn, choosing, rotating;
`relief.test.js`: marks on the relief; `grid.test.js`: the grid's width by
zoom, its cover and fade; `frame.test.js`, `outline.test.js`,
`hidden.test.js`, `fade.test.js`, `labels.test.js`: 2D's pixels as
shares of a tile, an outline on the relief, the tap that hides, the
rings of faded buildings, the words over a building).
`npm run test:play3d` (city-sim) plays the view through the game: the
cars, the ground shaped and built on, the words, the tools by hand (a
selection's handle and body dragged by mouse and by a finger, a road's run
previewed), the grid's width and switch, the hours (VERIFY.md L6), on three
starts (seeds 9, 1, 14: the first in full, the others the town, the fog, a
road and a car on it, the counts near and far).
