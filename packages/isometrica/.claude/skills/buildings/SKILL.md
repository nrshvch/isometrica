---
name: buildings
description: Buildings and roads going up and coming down - sites, clearing and bulldozers, roadworks, surfaces, demolition, blasts and health, fire, ruins, rubble, replace - and the city they make (area, road network, people, jobs, water, the economy's rules, saves by region); the core's one clock, seeded chance, names that last and commands, and test:core; the world as a local server (core/server, mirror, serve, view/host, in the page or on a worker) and in shares on servers (core/share, sharehub, shareclient, test:shares). Load before changing core/city*, core/building*, core/logic, core/commands, what the world asks of its rules, core/construction, core/server, core/mirror, core/share*, core/persistence, view/host, client/buildman, demolition, explosion, fires, clearworks or roadworks.
---

# Buildings and the city

The world (`core/`) decides what stands, what state it is in and what is
saved; the client (`client/`) draws it going up and coming down. Everything
that plays out over time is worked out from the game's time and a start kept
in the save, so a reload lands where it would have been. The bulldozers are
the world's records (`core/works.js`), saved and brought up to date; what is
only drawn - crews, debris, dust, a demolition's falling floors - is never
saved.

## Where

`packages/isometrica/src/` unless a path says otherwise (`view/`,
`view3d/`: `packages/isometrica-view/src/`):

- What is done to the world, for nothing and asking no city nor rules (lint):
  `core/clearing.js` - ground cleared, a building demolished, a tile of it
  down (`planOf`, `carryOut`, `survey`, `tileDown`); `core/shaping.js` - the
  ground raised, lowered and pulled (`planGround`, `moveGround`), the rock dug
  and put back (`planDig`, `planFill`, `planShift`, `moveHollows`);
  `core/sites.js` (`world.sites`) - a building put up (`putUp`), out of a save
  and as its row (`restore`, `row`), in another's place once the ground is clear
  (`replaceLater`, `settle`), a road paved, rubble left. What goes up later or
  is left lying it tells of (`settled`), by the owner it was asked for - a number
  on the building (`owner`, null for nobody; not saved) the world only gives
  back: somebody's goes up as they ask for it, nobody's at a tick. What falls by
  itself is nobody's, whoever put it up;
  `core/blast.js` - blown up, hit, fallen by itself, set on fire (`explode`,
  `blast`, `falls`, `collapse`, `fireUp`).
- `core/city.js` - every change to a city, quoted and asked for, priced and
  paid, and then done as above: `clearTile`, `replace`, `upgrade`, `terraform`,
  `dig`, `explode`, `quoteFounding`.
- The economy - prices, money, people, jobs - is the game's, asked of the cities'
  rules (`CityService`; rules.md), the world knowing of neither. What a game adds to
  a world, any game: core.md, A game in it.
- `core/city/` - `citybuildings.js` (what stands in it, buildBuilding, its
  bill), `cityroads.js` (area, network, cut off), `citywater.js`,
  `citycommands.js`. `core/citysrv.js` - the cities, and what they add to the world
  (commands, network, digest row, the save's section, a building's tick).
- `core/building.js` - one building: `fire`, `health`, `down`, `yards`,
  `demolishing`, `ignite` / `burn` (BURNS, REMAINS, SMOULDERS),
  `damage`, `hazards`, `fallsLater`. What a tick of one is to the game played is
  one slot, `Buildings#ticked`, called within its tick. `core/burning.js` - what it burns down
  to. `core/construction.js` - going up, `awaitClearing`.
  `core/replacement.js` - what may go up in its place and turned which way.
  `core/levels.js` - a block of flats or offices a level, a storey, higher
  (going-up.md, Upgrades).
- `core/works.js` - the bulldozers as records: clearing, sweeping a site,
  bringing a demolition down a tile at a time; stepped, saved, caught up.
- `core/fire.js` - a building's fire to fight (`Fire.of`, `fight`: in time
  or too late; coming-down.md Fire). `core/responders.js` - the fire
  engines and police called out to it, records as the bulldozers are, with
  `core/closures.js` (roads shut), `core/networks.js` (whose roads they go by: the
  game's to add, a city's its own) and `core/congestion.js` (how busy the
  roads are): the traffic skill, cars.md (Called out).
- `core/surface.js`, `core/rotation.js`, `core/terrain.js` (`beingCleared`,
  `REGROWS`, `bareFor`), `core/persistence/` (saves, by region:
  saves.md).
- `core/logic.js` (the clock: `advance`, ticks, `catchUp`, `away`; `chance`,
  `name`, `command`), `core/commands.js` (what is done to it by a word, as plain
  objects: the game adds its own).
- `core/server.js`, `core/mirror.js`, `core/serve.js`, `view/host.js` (and
  the game's worker, `apps/city-sim/src/server.worker.js`) - the world as a local server: commands in,
  frames out, a copy the client reads (server.md).
- `core/share.js`, `core/sharehub.js`, `core/shareclient.js`, `view/host.js`
  OnServer - the world in shares, a server each: subscribed by rings,
  bulldozers handed over (shares.md).
- `view/orders.js` - what a tool sends (quotes, build/clear/found
  commands, error words, a one-way road's flow), shared by 2D's buildman
  and `view/tools.js` (the tools over the view contract: the 3D view's);
  `view/selection.js` - a selection of footprints (2D's areaselector's
  model). See `packages/isometrica-view/docs/view.md`, Tools.
- `client/buildman.js` - building views and their lifecycle on screen
  (`found`, `hold`, `demolitionOf`, `onDemolish`, `explode`, `fireUp`,
  `replace`, `showConstructionCost`). Hub: read in ranges.
- Going up: `client/buildingview.js` (addFoundations),
  `compoundbuilding.js` (parts, sites), `siterenderer.js`, `worklights.js`,
  `roadworks.js`, `roadman.js`, `roadview.js`.
- Coming down: `client/clearworks.js`, `felling.js`, `demolition.js`,
  `explosion.js`, `collapse.js`, `fires.js`, `ruin.js`, `burnt.js`,
  `rubble.js`, `yards.js`.
- Painting they use: `shared/gen/sites.js`, `foundations.js`, `stones.js`
  (rubble, pile), `smoke.js` (dust, debris), `trees.js` (FALLS),
  `vehicles.js` (bulldozer, excavator, lorry), `isobox.js` (setRuin).
- Words over the world: `view/tools.js` (inspecting), `view/labels.js`; what
  they are, the rules'.

## Must hold

- core stays headless: nothing in `core/` imports the client nor reaches for
  a browser, and it goes on in node (`npm run test:core`; core.md).
- One clock: what plays out over time goes by `Logic#clock` (or the game's
  time it ticks), never `Date.now`; chance in the world by `Logic#chance`,
  never `Math.random`; what the player does by a command, through the
  host (core.md) - the client never writes to the world itself
  (server.md).
- Being demolished, a building is the bulldozers' alone: no blast, no fire,
  no hazards; a fire on it is put out; only Replace and Demolish offered.
- A building put up waits for its ground to be cleared (at most a tenth of
  the way up till then); one put up by Replace starts on cleared ground.
- Saved: the world's `seed` and last name given (`named`); a building's `id`,
  `fire`, `health`, `down`, `yards`, `demolishing`, `surface`, `look`,
  `level`, how far along an upgrade is; the
  terrain's `bareFor`; the bulldozers out and the tiles waiting for them (`works`) - by region, so whatever
  changes any of it marks its region (`Logic#touch`; saves.md). Not saved:
  the city's area and network (worked out again), anything only drawn.
- What a bulldozer does - a tile cleared, a tile of a building down - is
  done by its record (`core/works`), seen or not; a view may only say how
  long what it shows takes.
- A surface: flat for a building, flat or a ramp for a road; concrete under
  it a step deep at most, never under the ground, never in the water, flat
  on the shore. Roads join only where they meet level.
- Turning the camera, whatever is coming down is down at once.

## Testing

- The lab benches that ran the 2D client (buildings, demolition, replace,
  explosion, fire on `lab/bench/world.js`) were deleted in go3d step 08;
  city-sim's `npm run test:play3d` plays building, roads and demolish on 3D.
- What plays a town on the game's economy is in `packages/city-sim-rules/tools`;
  here `core/rules.test.js` plays one on an economy that asks nothing,
  `core/game.test.js` a game with no city, `core/deeds.test.js` a world with no game.
- `npm run test:cities` opens generated cities in the real core (cut off,
  wants, network). `npm run test:core` plays one in node, twice the same,
  saved by region and put together the world to the byte, and over the
  protocol (in this thread, and on a worker thread). `npm run test:shares`
  cuts it into shares, two clients subscribed, bulldozers over an edge.
  `npm run test:earth`: these on the ground players stand on
  (`fixtures/earth.js`), what comes of each town held by value.
- In the game: city-sim, tap a building - Upgrade (flats, offices), Replace,
  Demolish, Blow up, Fire up.

## More

- [going-up.md](going-up.md) - sites, clearing and the bulldozers as
  records (core/works), upgrades, roads being laid, surfaces,
  shaping the ground, work lights.
- [coming-down.md](coming-down.md) - demolition, blasts, collapse, fire,
  ruins and rubble, health.
- [core.md](core.md) - the core in node: one clock, seeded chance, names
  that last, a game in a world, commands; `test:core`.
- [server.md](server.md) - the world as a local server: the host in the
  page or on a worker, frames, the copy the client reads.
- [shares.md](shares.md) - the world in shares, a server each: what a
  share is, commands over an edge, bulldozers handed over, clients
  subscribed by their rings, a little behind; `test:shares`.
- [city.md](city.md) - founding, area and network, people, jobs, water,
  services, catching up, the clock, saves.
- [rules.md](rules.md) - the economy, as the cities ask for it: every call and
  who asks, what they go on with.
- [saves.md](saves.md) - a save a region at a time: the header and the
  regions' records, what marks a region changed, the rows, the cars, an
  older save moved over, the server's whole save.
