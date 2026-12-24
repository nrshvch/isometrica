# Roads, vehicles, animals, smoke

## Roads (`shared/gen/roads.js`)

- Out of boxes: a piece for every way a tile joins its neighbours, a ramp for
  every slope under a straight one. Four ways: plain (asphalt, gravel edges,
  a dashed line - the country), paved (kerbs, pavements round the corners,
  zebra crossings over junctions - a street with buildings on it), gravel (a
  village lane, paler where wheels go), cobble (setts between darker
  gutters - the old town) and cobble-paved (with pavements of stone flags).
- One-way: an arrow down a straight piece instead of the line (white on
  asphalt, darker stones on gravel, paler among cobbles), no dashes up a
  ramp.
- Street lights are sprites of their own (tall, drawn among buildings and
  cars): an arm over asphalt, a lantern on a cast-iron post along cobbles. A
  light on every other tile, on one side's pavement in the world (so it stays
  put as the camera turns), in the corner on a bend or junction with its arm
  over one road - painted per side, corner and arm, `client/roadview.js`
  picking the one for the camera.
- Bus stop shelters: glass, a bench, the sign on a post, one each side;
  green cast iron on cobbles, wooden on a gravel verge.
- Which piece: `client/road.js` / `client/roadman.js` paved - paved where
  the road is part of the city's network and has a building next to it,
  plain in the country or off the network, changing as buildings come and
  go.
- Being laid: the "dug" and "bed" works pieces (buildings skill).
- Town limit signs (townSign, `gen/roads/limit/in0`-`3`, `out0`-`3`): a pair
  on grey steel posts on the verge at one side of a tile, a bus-stop-sized
  plate, no words. The way in on the right of whoever comes in (traffic keeps
  right): black houses and a spire on white; the way out on the other verge,
  struck through red. A game says which roads have them and on which side
  (its play's `townSignsOn`, `client/roadview.js` townSignsOf) from what it
  last worked out - never working anything out as a road is drawn, nor while
  the preloader looks out another side. city-sim puts them where a road
  crosses its border.
- Units: a tile 32 (~10 m), asphalt 20 across (two lanes of cars, the way
  `view/traffic/cars.js` drives them), a step 8 high.

## Vehicles (`shared/gen/vehicles.js`)

Cars, vans, trucks, lorries, buses, and the site machines (bulldozer,
excavator, lorry) that never drive the streets; the fire engine drives only
on a call (`onCall`; the traffic skill, cars.md: Called out), and stands at
home on its firehouse's apron, a picture of its own (client/responders). A handful of boxes (body,
cabin, windows, wheels, lights) seen as the game sees the world, so every body
type comes in every colour lit alike. Painted eight ways: along x or y,
towards + or -, and the four diagonals (cutting a corner, pulling over) - a
truck driving away keeps its cab in front and the light on the same side. The
lit bits are laid over, one picture per flash. `describe()` also gives speeds,
pivots and where the exhaust smoke comes out. Units: a tile 32, a road about
20, a lane 10; a car 13 by 6.

On 3D a street type is one lofted body with these boxes' glass, lamps,
bumpers and liveries painted on it: its sections are data in
`shared/gen/vehicleshapes.js` (models.md). `PARTS` exports the colours
that tell a part (glass, tyre, chassis, headlight).

## Animals (`shared/gen/animals.js`, `client/herds.js`)

The farms' cows and sheep and the wild bears, live - no farm paints them any more. Out of
boxes, Minecraft-blocky, in the vehicles' frame (l from the nose back, w
across, z up) and painted by their raycaster (`vehicles.paintPlaced`) eight
ways round, from the side or above, lit alike: a cow (black on white, now and
then brown with a white face), a sheep (now and then a black one). Four
poses: standing, the two steps of walking (diagonal legs forward, the
forward one lifted), grazing (head down in the grass). `describe()` gives
each kind's length, width and speed in tiles, its call, and the picture and
pivot (its middle, on the ground) of every pose every way; names
`gen/animals/<kind>/<pose>/<dir>`.

- On 3D (go3d step 11): the records and the walking below are
  `src/view/herds.js` (no view; `herds.test.js`), the models
  `view3d/animalmodels.js`, the drawing and the farms' pens
  `view3d/animals.js` (models.md, Animals); `houses.js` gives a house's
  pens as `pensOf(id)`. The bears are there too (step 12: `roam`, `tame`,
  RANGES). What follows names 2D's
  files.
- Pens: a farm painted in `houses.js` says where its animals may walk -
  `pen(kind, n, rects)` beside the barn, the shed, the byre's hay plot, the
  farmyard; each rectangle kept off what stands in it by half the animal's
  length (KEEP_OFF), turned with the house (`sideways`), in `describe()` as
  `pens` per house id. `CompoundBuilding.pens` puts a building's together
  (its tiles, its rotation) as tiles from its first tile's middle;
  `BuildingView` turns them as the camera does and hands them to
  `vkaria.herds` (`penned`) while the farm stands, lets go (`release`) as it
  is cleared, demolished or goes.
- Herds (`client/herds.js`): the animals are rows of typed columns (where,
  where to, heading, kind, what it is doing, for how long), filled from the
  farm's tile (`shared/random` toss): the same ones in the same places each
  time it is drawn. Stepped once a frame only where a region is NEAR the
  camera: grazing (most of the time), looking about, or walking to a spot
  in its pen a little off (not through another, kept APART); in step with
  its speed (STEP_MS).
- Bears, wild (`polar`, `bear`): no pen - a range, the land of a whole
  region (24 tiles a side), rolled by its key once it comes to COARSE (the
  same bears each time), let go below it. RANGES says which climate zones
  each walks (polar bears the arctic and the north, over the ice too; brown
  bears the green, never on water or shore), never a tile people cleared or
  built on (core/terrain `clearedTiles`); their z follows the ground as
  they walk. No call of their own yet.
- Drawn in view as particles of the buildings layer (rendering skill,
  smoke.md): a draw list after the buildings, every pixel as near as it
  stands (over -1), so a barn in front hides it and nothing behind does.
- Their sound: `shared/gen/calls` (a moo, a bleat), played by the
  Soundman from `Herds#inView` - the ones in sight, each with its call
  (sound skill, in-game.md).

## Smoke (`shared/gen/smoke.js`)

On 3D so far the dust alone (go3d step 12): `src/view/puffs.js` has 2D's
numbers and sums (KINDS), `view3d/felling.js` draws them as soft puffs turned to
the eye (torn by a noise, lit and shaded as the ground under them);
a new kind is a row there. The rest of this names 2D's files.

A puff in frames 0..FRAMES-1 as it grows rising: "steam<f>" (white, a
chimney), "soot<f>" (black, an engine on fire, greyer higher up), "dust<f>"
(brown, ground being cleared, paler as it settles), "debris<f>" (grey, a
building coming down), "fire<f>" (a fireball, white-hot to orange to dull
red going to soot), "plume<f>" (black smoke off a burning building),
"cloud<f>" (the dust a blast raises, rolling down the streets). A soft round
lump, lumpy edge, lit from above-left, darker underneath, its edge broken up
every other pixel - thinner as it grows. Fading is not painted:
`client/smoke.js` fades it, grows it slower and slower and
drifts it with the wind (higher, more), worked out from where and when it
came out (rendering skill, smoke.md); a car's exhaust puff is bigger, out
three or more times as often, rising twice as fast. Chimneys smoke only
while a fire is going in the house - most houses mornings and evenings, few at midday or in the small
hours, each deciding every few minutes - one thin wisp at a time. Smoke is
dithered, not blended (a 4x4 pattern from the world's origin, the sprite
renderer's `dither`), and lit where it is in the air, by the sun and at night
a lamp near it (`over`).
