# Going up

## Building sites

- Every building goes up on a site (`shared/gen/sites.js`): bare earth, on
  each tile one of an excavator, a lorry, a heap of sand, the site office or
  a tower crane, dealt out per building (`shared/gen/stacking.js`), a blue
  tarp fence round it all. A small building (park, village cottage or farm,
  a one-tile house or shop) has no crane and a low timber rail
  (`client/compoundbuilding.js` smallSite).
- A block of flats or offices grows its own structure from a quarter of the
  way, its lower storeys finishing under it from halfway; the crane (steel
  lattice mast sections) grows with it. The excavator drives, stops and
  turns to dig; the jib swings (`client/siterenderer.js`) - each heading
  drawn with the crane under it as one picture, so it stands and shadows
  from the crane's height (`compoundbuilding.js` jibFrame,
  `cachedsprite.js` footOf, the engine's lit pass, shadowed). Lorry and excavator are
  the vehicle generator's; the excavator never drives the streets.
- What it cost floats up over how far along it is
  (`client/buildman.js` showConstructionCost).
- While a selection is dragged about, its buildings keep their looks; only
  a selection of another size picks again. Any building turns four ways
  (`core/rotation.js`); blocks are painted from all four sides.

## Clearing ground

- Ground cleared (a `clear` command, `core/commands.js`, sent by
  `client/clearworks.js` clear; `core/city.js` clearTile)
  is gone from the world as soon as it is paid for; what stood on it in
  sight - trees, stones, a planted tree, a road - stays standing
  (`client/envman.js`, `buildman.js` hold; roads keep joining, `roadman.js`
  seenRoad) till a bulldozer gets there (`shared/gen/vehicles.js`
  bulldozer): then it goes in a cloud of dust (`shared/gen/smoke.js` dust)
  and the tile is bare earth. Out of view it just goes, pushed over by
  nobody.
- Tiles that hang together (corners touching) are one stretch, swept a row
  at a time along the longer way, a bulldozer to every six tiles or so,
  each backing up and pushing on over every tile; ground cleared next to
  ground being cleared is shared out afresh among the bulldozers already
  there. Bulldozers have an amber beacon, lamps after dark.
- A tall tree goes over (`client/felling.js`): shudders as the blade bites,
  falls the way it is pushed through the pictures of it going over
  (`shared/gen/trees.js` FALLS: `gen/trees/oak-1/r1/x+/1`..`/3`), a puff of
  dust along it, lies a moment, dithers away. A stump, wood, a stone just
  goes; seen from straight above or turned mid-fall, it is gone too.
- On 3D (go3d step 12): plants and stones are held, go over and are let go
  by `view/fells.js` (rows by tile; it listens to the core's events and to
  `core.works.view`: reaching, reached), the dust is `view/puffs.js`, both
  drawn by `view3d/felling.js`; the chunks' own plants leave out what it
  holds (`Trees#except`) and take it back (`touch`). A blast's trees wait
  for it (a fuse, then 144 ms a tile), go over and stay lying. A road or a
  building cleared, and the bulldozers themselves, are not drawn there yet.
- Till a bulldozer has been over it, a tile is being cleared
  (`core/terrain.js` beingCleared): nothing built, no road, no shaping.
- Cleared or reshaped earth lies bare for half a day of game time
  (`core/terrain.js` REGROWS, bareFor - saved), its edge churned over the
  grass (`shared/gen/terrain.js` earth), then grass spills back in a tile at
  a time (earth_regrowing; `view3d/chunkmesh.js` earthOf, `view3d/ground.js` regrown). A tile
  whose ground changes is drawn as it was till its new picture is painted,
  never black (`client/terrain.js` Meanwhile).
- What clearing cost floats up once, over all the ground picked.

## The bulldozers as records

- `core/works.js` keeps them: a row a bulldozer in a `shared/typed` Store
  (where it is, its heading, what it is doing - driving, waiting a tile off
  what is coming down, pushing over a tile, going off - and how far into
  it, how long it has been out, the tile it is on and the one it got to
  last, when it was last stepped), the tiles each has still to get to (a
  list by its row), and every tile waiting for one in a NumMap (till when
  none may drive onto it, once one has come up to it).
- `advance(slot, to)` brings one up to a time on the works' clock in one
  go, however long: each thing it does taken to where it ends, so stepping
  a frame at a time or a minute at once comes to the same place. What it
  does is done there and then: coming up to a tile (`KNOCK` off), what
  stands there comes down - the view in sight says how long it takes
  (`buildman` knockDown, a demolition's fall), else `KNOCK_MS` for a tile of
  a building, nothing for the rest; its blade getting there, the tile is
  done: `city.tileDown` for a building being demolished, `terrain.endClearing`
  - nobody needs to be looking.
- The works' clock is the world's (core.md): `Logic#advance` moves it on
  (`Works#tick`, which also brings any bulldozer not stepped for a second up
  to date, `DUE_EVERY`), in node as in the game; `client/clearworks.js`
  steps them by region with
  `world-sync/schedule` (not in a copy of a world on a worker, which its frames
  move on: server.md), on tilesman's levels as the traffic does (traffic,
  agents.md): FULL in view and near, every frame; COARSE in the coarse ring,
  every 250 ms within half a ms a frame; DORMANT beyond - left to `tick`,
  so what one does out there is done within a second. A region woken has
  its bulldozers brought up to date at once. A GridIndex of them by tile
  (cells a chunk) gives a region's. With none out, nothing is stepped.
- Views: a bulldozer's game object is made only while its region is in view
  and put where its record is each frame (`place`); its dust, the puffs as
  it comes and goes, and a tile's burst are only let out in view. Debug
  panel: `clearworks` (section), `dozers`, `dozer views`.
- Saved with the city (`works`: every bulldozer not leaving, and the tiles
  waiting with how long till they may be driven onto); opened again, the
  tiles waiting are being cleared again and the works brought on by the
  time since the save (a day at most), any tile no bulldozer is on its way
  to any more cleared; a building being demolished with tiles no bulldozer
  is coming to (a save from before they were kept) has them sent. A
  building site waiting for its ground is not kept
  waiting after a reload, so its tiles are let go of at once (builtOver).
- `world:works` (a job watched, the camera away, saved halfway) was 2D's,
  deleted in go3d step 08; `test:core` keeps works saved and played.

## A building waits for its ground

A building put up is not put up till its ground is cleared, bare or not
(`core/city/citybuildings.js` buildBuilding, `core/construction.js`
awaitClearing; bulldozers sent there too, `Works#sweep`). Nothing of
it is drawn but how far along it is, which runs on by its time but stops at
a tenth till the bulldozers are done. Put up by Replace, its ground is
cleared already. Demolished or replaced while it waits, it is called off for
nothing, its ground cleared all the same (`city.js` demolitionOf). After a
reload it goes on from as far along as it was.

## Upgrades

- A block of flats or offices (`data/flats.js`, `data/offices.js`) has a
  level (`core/levels.js`), a storey each: level 1 is two storeys high, the
  top one (MAX, 10) eleven. It goes up at its kind's height - the
  catalogue's are 3 to 6 storeys, levels 2 to 5 - and is upgraded a level at
  a time: the `upgrade` command, `City#quoteUpgrade` / `upgrade`
  (CANT_UPGRADE, TOP_LEVEL, NOT_ENOUGH_RES); city-sim's Upgrade button.
- The first upgrade costs half its price, each after twice the one before
  (FIRST, GROWS: counted from the level it went up at); each takes half its
  constructionTime on the world's clock (TIME).
- Meanwhile it stands as it was, its people and jobs in it, making what it
  made (`Building#upgrade`, `upgrading`, `upgradeProgress`); `Buildings#due`
  finishes it (`Building#dueAt` and `finish` cover going up and upgrading
  both), a level up. Set on fire or demolished, the upgrade is off, its
  money gone; none while one goes on, or while it is not standing finished.
- A level up holds a storey's worth more of what its kind holds at its own
  height - people, jobs, the money it makes (`Levels.scaled`, `share`;
  `Building#bedsAtLevel`, `jobsAtLevel`, which `citizenCapacity`, `jobs`
  and `produce` go by).
- Saved: `level` on its row once above the one it went up at, and
  `upgrade` (how far along) while one goes on - its region made again every
  save meanwhile (saves.md). Rubble and a wreck keep the level of what they
  were of (`look.of.level`).
- Drawn: the look kept is the one it went up with; for each level more
  `CompoundBuilding.atLevel` (`shared/gen/stacking` atStoreys) lays its top
  storey again under its roof - wherever it is drawn: its view, its copy
  looked at, its rubble. Being upgraded (`buildingview.js` drawUpgrade,
  `stacking.js` upgradeTiles): fenced round, the crane on a yard of it a
  couple of storeys over the new top, its other yards the site's lots; its
  storeys with the new one's frame on top, the roof off, then from halfway
  (UPGRADE_STAGE) finished under the roof. "L3 40%" over it (`serviceman`).
- Nothing else has levels; a building replaced by a better one of its kind
  as it is upgraded is still to come.

## Roads being laid

- A road takes `constructionTime` (`data/buildings.js`), in two stages: the
  earth dug out over the first half, a bed of crushed stone rolled in over
  the second (`client/road.js` stage, `shared/gen/roads.js` works, "dug" and
  "bed"). Nothing drives on it and it is no part of the network
  (`core/city/cityroads.js`) till finished (`client/roadman.js` keeps the
  roads being laid apart).
- Each stretch that hangs together is a section closed off with barriers -
  striped boards, an amber lamp blinking each end - where it meets a
  finished road and across its ends (`client/roadview.js` barriersOf).
- A crew per section (`client/roadworks.js`), one to every six tiles or so
  of a long one: the excavator end to end, stopping each tile to turn and
  dig, a lorry a tile behind; then back, the lorry ahead tipping stone, the
  excavator spreading it. Positions come from how far along the road is -
  the same after a reload.
- A run the player drags is laid at once (`Road.plan`): each tile gets the
  surface that joins up most - with the run and with roads already there
  (which stay as they are; those dragged over count double) - and then the
  least concrete. Across a slope it levels, up a slope it ramps, onto a
  levelled road it climbs, alone it follows the ground. Deterministic, so
  the preview is what gets built.

## Surfaces and foundations

- Every building and road stands on a surface of its own (`core/surface.js`:
  heights at corners A, B, C, D of a tile), saved with it. A building's is
  flat at the highest corner under it - allowed while the ground falls no
  more than a step anywhere under it (`core/buildings.js`). A road's is flat
  or a ramp (one side a step over the other).
- Where a surface is over the ground it stands on concrete
  (`client/buildingview.js` addFoundations, `roadview.js` addBase,
  `shared/gen/foundations.js`), picked as the tile is seen so it turns with
  the camera. Never in the water; on the shore flat only, the base marked
  where the water stands (wet below, weed, tide mark). A shore road is
  always levelled on such a base.
- Roads join, and cars cross, only where they meet level all along the edge.
  A road up on concrete is drawn among the buildings, not under them
  (`roadview.js` SINK).
- Raising and lowering land (`core/city.js` terraform; `Terrain#planLevel`,
  `#planMoves`): the tiles moved, those round them only once an edge is over
  `MAX_SLOPE` - the generator's own rule - and a wall is no rope; `sharp`,
  the tiles alone, whatever the grid points shared with others say: such a
  tile keeps corners of its own (`own`, `ownCorners`; read heights by
  `tileCorners`, not the grid points). A wall of it gets scree and its brow
  comes down (`core/scree.js`: `lean`, isometrica-view's docs/view.md), gone where something is
  built. A tile is paid for by the steps its furthest corner goes. OpenTTD-style:
  whatever stands stays where its surface still fits the new ground, the
  concrete taking up the difference; anything that would not fit (under the
  ground, over a step above it, in the water, a ramp on the shore) is in the
  way: what was pulled (`moves`) is torn off it, a step's `direction` refused.

## Work lights

`client/worklights.js`: amber beacons on site and road-work machines, their
work lamps after dark, floodlights by a site's office and sand, a red light
on a crane's peak and a floodlight under its cab. Each is a pixel or two
glowing whatever the light (the engine renderer's GLOW), hidden behind what is
in front, lighting round it at night (`client/lighting.js` workLight). The
light format is documented at the top of `worklights.js`.
