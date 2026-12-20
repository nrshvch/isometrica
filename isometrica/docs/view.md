# The view contract

What the world and a game ask of a view of the world - today's 2D one or
the 3D one the go3d program builds - so that either can be put under
city-sim without the world or the UI knowing which. Written in go3d step
04 from the census (`go3d/knowledge/seam.md`); the code is
`src/view/contract.js` (types), `src/view/pick.js`, `src/view/feed.js`
(kept, both views), `src/client/view2d.js` (2D behind it),
`src/view3d/` (3D behind it: the ground from step 05; buildings, roads,
water, the grid and the tools from step 06; cars, ground shaping and words
from step 07). Tests:
`npm run test:contract` (Tests, below); city-sim plays on either by
`?view=3d` (city-sim's skill `ui`, The 3D view).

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
- 2D's world units (`tileSize` 45.255 a tile, `tileZStep` 9.238 a step,
  tile centres at whole multiples) and its viewport pixels
  (`pixelSize` CSS pixels each) never leave `client/`: the adapter converts
  (x = X / tileSize + 0.5, h = Y / tileZStep). 3D's scale is view3d's own.

## The calls

`View` (`src/view/contract.js` has the JSDoc; `conforms(view)` lists what
a view lacks):

| group     | call                                                     | 2D today                                                                                           | 3D                                                       |
| --------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| lifecycle | `attach(el)`, `detach()`                                 | city-sim `ui/session.js:342-356` (canvas, `createViewport`, `setCamera`, ResizeObserver)           | a canvas and one `Stage` (engine-three)                  |
| loading   | `progress() -> 0..1`                                     | `SpriteCache#progress` (`client/spritecache.js:677`), city-sim `Splash.jsx:40,49`                  | chunks in the footprint meshed at their wanted level     |
| camera    | `getCamera(out) -> {x, y, h, yaw, tilt, scale}`          | camera transform (`camerascript.js` `where` L289) + `getWorldToScreen`                             | `Orbit` numbers (engine-three `orbit.js`)                |
|           | `setCamera({x?, y?, yaw?, tilt?, scale?})`, `caps()`     | `lookAt` L653, `zoom` L702, `Vkaria#turnView` L205, `setTopView` L219                              | orbit target, yaw, tilt in its caps, distance from scale |
| screen    | `toScreen(x, y, h, out) -> [sx, sy, depth]`              | `getWorldToScreen` (`engine cameracomponent.js:154`)                                               | three's camera projection                                |
| picking   | `ray(sx, sy, out) -> [ox, oy, oh, dx, dy, dh]`           | sprite masks: `terrain.js:982` `tileAt` -> `groundchunk.js:407`; `buildman.js:1646` `pickBuilding` | the camera's ray                                         |
| streaming | `footprint(out) -> [x0, y0, x1, y1]`                     | `tilesman.js:204` `footprint` (its `seen`)                                                         | the ground under the frustum to the fog's distance       |
| marks     | `highlight(tiles, style) -> token`, `unhighlight(token)` | `HiliteMan#hilite/disable` (`hiliteman.js`), `TileAreaBorderRenderer` (city-sim `cityborder:58`)   | a line and fill mesh per token over the ground           |
| input     | `setInput({click, doubleTap, drag, ..., camera})`        | `camerascript.js` events L9-21 via `Events.on(cameraScript, ...)`                                  | pointer events the orbit did not take                    |
| previews  | `thumbnail(code) -> Promise<url>`                        | `CompoundBuilding.preview` (city-sim `catalogue/Preview.jsx:23`)                                   | the model rendered offscreen once, cached by code        |
| tests     | `probe(tile) -> SHOWS flags`, `kind`                     | `terrain.drawn`, `buildman.getBuilding(tile).view`, hiliters                                       | its chunk slots and marks                                |

Kept, the same for both (`src/view/`):

- `pick(view, core.terrain, sx, sy, out) -> tile`: Picking, below.
- `new Feed(core)`: The world to a view, below.
- `Selection`, `orders`, `shaping`, `Tools`, `host`: Tools, below.
- `traffic/`: the cars' records, stepped by region and tier (The world to a
  view, below).

### Camera

- `x, y` the point turned about, mid-screen; `h` how high it rides - the
  view's choice (2D: `groundLift`, camera.md Riding the ground; 3D the same
  rule or the ground under it), read only.
- `yaw`: the eye stands off toward (sin yaw, cos yaw) on the ground, as
  `Orbit`. `tilt` over the horizon, 90 straight down. `scale`: CSS pixels a
  tile spans across the screen at the point - one unit for a pixel camera
  and a perspective one (3D: H / (2 tan(fov/2) distance)).
- What 2D's sides map to (measured by the tests): the four quarter turns
  are yaws 45 + 90k (turns 0 = 225; `turnView(1)` takes the yaw by -90),
  tilt 30; the view from above is tilt 90, yaw 0 (north up). `caps()`
  says `yawStep` 90 and `tiltSteps`: `setCamera` snaps to the nearest it
  can show and `getCamera` says what it did. 3D: `yawStep` 0, tilt 30-90
  (Orbit's caps): free but for the lower cap, fixed at 30, which with the
  fog (Streaming) hides the horizon; the view from above is tilt 90. Its
  eye 10 to 120 tiles from the point; `h` the ground under it (its tile's
  corners' middle); a step 0.25 tiles high.
- `View.turns()` and its `change` event (11 listeners) are 2D's own and
  stay inside `client/`; the UI is told the camera moved by one plain
  function (`setInput({camera})`, a frame at most) and reads `getCamera`.

### Picking

**The view owns the ray, kept code owns the answer.** `View#ray` is the
ray under a screen point from over the ground (2D: from 512 steps above the
camera's lift, along its view; 3D: from the eye). `view/pick.js` casts it
over the world's ground with `shared/tileray`: each tile its own four
corners (`core/terrain` `tileCorners`), tops split on the diagonal of nearer
heights, a wall belonging to the tile standing higher - exactly what
`shared/mesh` `ground()` draws, so in 3D what is hit is what is seen. Both
views give the same tile for the same ray, whatever they draw; 0.13 ms a
pick from 400 steps up (`npm run bench`).

- Measured against 2D's own pick by sprite pixels (test, five sides): the
  same tile on all flat ground; near a cliff seen from its high side, the
  2D pick gives the lower tile behind where the cast gives the cliff's top
  in front - likely 2D's ground drawn in an order, not by depth (camera.md,
  Ground and frames; not checked on a picture) - and the one
  transitional tile beside the cliff differs. These are 2D's to keep:
  while 2D lives its tools (`areaselector`, `serviceman`, `buildman`) keep
  their own pick; P8 moves them onto the kept one.
- Not yet in the cast: buildings (P4 adds their boxes from the core's
  footprints and storeys, so a tall building's face picks the building, as
  `pickBuilding` does), water's surface (P2, with Terragen's rivers).
  Today a building is the core's at the tile picked
  (`core.buildingService.get`).

### Marks: highlights, outlines, selectors

`highlight(tiles, style)` covers both of 2D's: per tile (HiliteMan: fill,
border, width, dash, `underwater` for shaping under water) and, with
`style.outline`, the set's border (`client/tileoutline`, a city's border).
A token per call, `unhighlight(token)`. A selection's model and drag rules
are kept (`src/view/selection.js`, step 06); 2D's `AreaSelector` is its
picking, handles and edge-pan over it; on 3D the handles are a highlight
(`src/view/tools.js`).

### Tools (step 06)

What a player does is kept code over the contract: `view/selection.js`
(footprints, handles, move and pull; `grab`, `choose` from the finger's
way along the tiles, `dragTo`), `view/orders.js` (quotes, the `build`,
`clear`, `found` commands, error words, a one-way road's flow, the road
toggles and the green and red - shared with 2D's `buildman`, which keeps
its own placing flow and previews: too tied to its sprites to move
whole), `view/tools.js` (the placing flow, roads, founding, inspecting,
demolish, blow up, fire, upgrade, replace, shaping the ground on any view;
the 3D view's), `view/shaping.js` (clear, raise, lower: quotes, commands,
refusals, the rings round the picked ground - city-sim's 2D terrainman
draws the same with its hilites),
`view/host.js` (where the world runs; 2D's `client/host.js` adds its Stats).
Through the contract only, plus two things a view may offer: `setGrid(on)`
(3D: a shader over the ground) and `Input.dragStart` answering true to keep
a drag from the camera (a selection held), and `say(x, y, text, colour)`
(words floated up over the ground: costs, errors, income; `tools.words`
keeps the last for tests).

### The world to a view

**Events: the census found no world event over once a second; only the
camera and the pointer go per frame.** So:

| what                                                                                               | rate (census)           | becomes                                                       |
| -------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------- |
| buildings built/updated/removed/collapsed/demolished, ground edited, tile cleared, scenery removed | per build or edit       | `Feed` rows (below), read once a frame                        |
| `tick`, `advance`, city `update`, `cityNew`, `rename`, `tileMessage`                               | at most 1/s, per action | stay on the emitter: the UI and kept code listen as today     |
| camera `update`, `View.change`, viewport `resize`                                                  | per frame / per turn    | `setInput`'s `camera()`, then `getCamera`: one plain callback |
| pointer `inputMove/Click/Drag*/Pinch*`                                                             | per pointer event       | `setInput`: plain functions, one handler, no emitter          |
| `chunkLoad/Unload`, `buildingAdded/Removed` (buildman)                                             | per chunk / building    | inside each view (2D: as today; 3D: its chunk table)          |
| cars, herds, bulldozers, responders, smoke                                                         | every frame             | not events: the view reads their typed-array records a frame  |

- `Feed(core)` listens to the core's events (the existing emitter, whose
  `once` was fixed in step 03) and writes rows - `tiles` (Int32Array, core
  indexes), `kinds` (Uint8Array, `CHANGE.BUILDING|GROUND|SCENERY`),
  `count` - growing by doubling, nothing allocated a frame. The view reads
  them once a frame and `clear()`s; what stands there now it reads from the
  core. Rows are by tile, not by chunk: the chunk size is the view's (2D 12
  or 24, 3D 48).
- No general emitter in `view3d`. Moving things are records the world
  keeps (carman's by region and tier, herds', `core.works`, responders');
  their kept halves leave `client/` for `src/view/` in the phase that draws
  them (P5, P6) and the view walks their arrays.
- The cars (step 07): `view/traffic/` - `traffic.js` (Driver),
  `coreroads.js`, `cars.js` (CarAgent and the system: records by region
  and tier, kept, put out; 2D's `client/carman` is its views and its tick
  on the engine's loop), `regions.js` (the regions round a view's
  `footprint` for a host with no tilesman), `start.js` (the traffic for the
  3D view: the core's roads, the generator's body types). City-sim's
  `hold3d` steps it a frame; `View3D#drive(traffic)` hands it to the view,
  which writes every car whose region is in view into one `InstancePool`
  (`view3d/cars.js`: a box sized by body type, on the road's surface,
  turned by its heading) - written and drawn only when one moved half a
  pixel.

### Streaming

`footprint(out)` is the tile box the view wants loaded. Kept code turns it
into rings (`shared/interest`, `tilesman`) and ground worked out ahead
(`groundahead`); which level of detail a chunk shows is the view's alone
(3D's `ChunkLod` by distance). 2D's box is its frustum's (`tilesman.js:204`,
plus Terragen's margin); 3D's the chunks of 48 tiles its frustum covers out to full fog, which is
tied to the camera: radial from the eye, clear to 1.25 orbit distances,
closed at 2.6 (the far plane just past it), so no chunk is asked for
beyond it and the edge of what is loaded is never seen, from any tilt or
height. At the lowest tilt one sees 2.6 x 120 = 312 tiles at the furthest
zoom: 36-38 chunks of 48 meshed (`npm run test:play3d` prints the counts). `progress()` stays under 1 from a camera move until the
view has asked for what the new camera needs (a frame), so "1" always
means the ground now in sight is there.

## Deliberately not in the contract

- The camera's gestures (drag, pinch, wheel, edge turns, easing, zoom
  snaps): each view's own. `zoomStep` and the 2D ZOOMS stay 2D's; the
  UI's +/- buttons set `scale`.
- How it draws: light, weather, smoke, sea, night (P7 reads the kept
  numbers - `lighting.js`'s hour, sun, dark, weather - itself); frame
  pacing (`Frames`, `pace`): 2D's; view3d draws when its camera, Feed or
  records changed.
- Words and lines over the city: each view's. 3D's are DOM over the
  canvas placed by `toScreen` (`view3d/words.js`: `say`, `label`), placed
  again only when the camera moved or a word came, floating by CSS.
- Debug panels (`lighting.passes`, `EngineFlags`, `Stats`): per view.
- Sound: `soundman` reads the camera; it moves to `getCamera` and
  `toScreen` when 3D needs it (P8).
- `client.prepare` (painting sprites before the game): 2D's start-up.

## Where things live, and who imports whom

- `src/view/` - the contract and what both views share: no view in it
  (`selection`, `orders`, `tools`, `host`, `server.worker` from step 06;
  `shaping`, `traffic/` from step 07).
  Imports `core`, `data`, `terragen`, `shared`, `events` - never
  `client/`, the engine, three (`eslint.config.mjs`).
- `src/view3d/` - the 3D view: `view3d.js` (the contract on one
  engine-three `Stage` and `Orbit`, its own frame loop drawing only on a
  change), `ground.js` (chunks streamed and re-meshed from the Feed, the
  water's flat surface), `buildings.js` (stand-ins from `standin.js` at
  three levels through `ChunkLod` in the ground's chunks, sites, rubble,
  ruins, roads as strips; a chunk rebuilt from the Feed), `thumbnail.js`
  (a code's stand-in rendered offscreen, cached), `marks.js` (highlights),
  `input.js` (gestures), `cars.js` (the traffic's stand-ins), `words.js`
  (words over the city). Imports `src/view`,
  `core`, `data`, `terragen`, `shared`, `engine-three`, three. Never
  `client/` nor the 2D engine (`engine`). It does not run the world's
  clock: the game does (city-sim `ui/hold3d.js`).
- `src/client/view2d.js` - 2D behind the contract; dies with `client/`.
- `shared/tileray` - the cast, generic.
- city-sim imports the contract and picks a view by `?view=3d`
  (`ui/session.js`; what each view does beyond the contract in
  `ui/hold2d.js`, `ui/hold3d.js`);
  the kept halves of `client/` hubs move into `src/view/` as each 3D phase
  needs them (P2-P7), never copied.

## Tests

`npm run test:contract` (`tools/go3d/contract.mjs`, `--view=2d|3d`; the
page `lab/contract.html` on the bench's world, `lab/bench/world.js`, on 3D
its 2D client drawing out of sight under view3d): a
patch of flat ground, a slope a step a tile and a cliff 8 steps up; the
camera set and read back at every yaw, the top and the scale caps, the
point looked at mid-screen; every tile's middle to the screen and picked
again from five sides (the tile, or hidden by a nearer one along the same
ray: never another); 2D's own pick compared (asserted on flat ground);
a highlight and an outline set and cleared; a building built through the
world's commands, in the Feed and shown (both views, a check). In CI after `test:3d` (needs
`npm run build -w isometrica` for the 2D view's pictures). About 30 s.

`npm test` runs `src/view/*.test.js` (Vitest; `selection.test.js`: placing,
handles, moving, pulling, corners, a road's turn, choosing, rotating).
`npm run test:play3d` (city-sim) plays the 3D view through the game: the
cars, the ground shaped and built on, the words (VERIFY.md L6).
