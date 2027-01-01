---
name: city
description: The city builder's cities in isometrica's world - founding, area and road network, what is cut off, people's beds and jobs, water, every order quoted, paid and done (build, clear, replace, upgrade, terraform, dig), what they add to a world (commands, network, digest row, the save's section, a building's tick), what the view asks of them (play), and the economy's rules call by call. Load before changing src/city, src/world.js, src/play.js, cityarea, or what the cities ask of the economy.
---

# The city

The cities of the game, played in isometrica's world, which knows nothing of them:
it does what is done to it for nothing (its skill `buildings`), the city asks
whether it may be, pays and takes it on.

## Where (`src/`)

- `world.js` - `newWorld(options)`: a world with cities in it on the economy;
  `citiesOf(world)`, the only way from a world to them; `playOf(cities)`.
- `city/citysrv.js` - `CityService`: the cities, and what they add to the world
  (isometrica's skill `buildings`, core.md, A game in it): the commands, a network
  and a digest row a city, the save's section (the first's), `buildings.ticked`.
  `#of(building)`: the first, whoever put it up - so beds, jobs and the treasury a
  second city's buildings go by are the first's. Kept as it was.
- `city/city.js` - every change to a city, quoted and asked for, priced and paid,
  then done by the world: `clearTile`, `replace`, `upgrade`, `terraform`, `dig`,
  `quoteFounding`; `missing`, `bedsOf`, `jobsOf`; `save`, `load`.
- `city/` - `citybuildings.js` (what stands in it, buildBuilding, its bill),
  `cityroads.js` (area, network, cut off), `citywater.js`, `citytilesparams.js`,
  `citycommands.js` (the ten words a player has; isometrica's core.md, Commands).
- `play.js` - what the view asks (isometrica-view `view/tools` play): whose a
  building is, what an order would come to, the words over it, a tower's reach.
- `cityarea.js` - the border's tiles.
- The economy they are on: [rules.md](rules.md), call by call; how it goes, the
  skill `economy`.

## Must hold

- Paid before anybody is told: a demolition, an upgrade, a road paved over; after:
  ground cleared and moved, digging, a new building. `deeds.test.js` holds it, and
  which refusal comes first.
- Who is told of a tick first (`order.test.js`): `City` starts its services in it.
- No question takes a name (`Logic#name`).

## Founding

A town is founded with whatever goes up first (`City.quoteFounding`,
`client/buildman.js` found): the player puts it down, names the city, and it
goes up out of what the city starts with. Before that, a roll of the dice
takes the camera to another spot with room for a town hall
(`client/cityman.js` roll). It puts up a town hall once grown into a town.
It has no borders: all land is the city's (`CityService#of`: the
first, of a building wherever it stands).

## Area and road network (`city/cityroads.js`)

- Every building has an area round it: within RADIUS (two tiles,
  middle to middle, rounded - along a row two out and one to either side of
  those, corner to corner one) - AREA. Where two areas share a tile they
  hang together (REACH): three tiles between two buildings along a row and
  they do, four and they only touch. A village holds together by its houses;
  a road reaches what stands further off.
- A road has no area of its own: only where a way along it (tiles side by
  side, never over a tile twice) goes from one building's area into
  another's does it have one, each tile as a building's (prune, by the
  blocks of a graph of roads and buildings, ringsWith); both branches
  between two villages count. Out in the country, outside every area, a road
  is the city's only on the shortest way between two villages (country).
  A road leading nowhere is abandoned; a lane into the country is the city's
  to the edge of the last house's area, the area going on two tiles along it.
- Only finished things hold it together (not a house going up, a road being
  laid); a tree is the world's.
- Of the parts that hang together, the city is the one with the town hall,
  else the bigger (road tiles plus building ground), then more people, then
  the oldest building (`CityRoads#detached` the rest). Its roads are the
  road network. Worked out again whenever anything goes up, comes down or is
  finished - never saved; `CityRoads#plan` for what would hang together with
  something put down, without putting it down.
- Every building wants to be part of it (#linked). One that is not is cut
  off: costs and earns nothing, waters nothing, its people move out, "cut
  off" over it, its power off (no window lit, no warning light: rendering
  skill, light.md). A road a building wants (`data/buildings` requires) must be
  right alongside, no tile between - and may need to be cobble or asphalt
  rather than gravel; off them a town house holds nobody
  (`City#bedsOf`).
- A game draws the border itself (city-sim does), told what is being put
  down (its play's `placing`) and looked at (`inspecting`); outlines come
  from `client/components/tileareaborderrenderer.js`. The city's name hangs
  over its town hall or its middle (`City#center`).

## People, jobs, water

- People and jobs are the game's, asked of the rules (rules.md; how the city
  builder's come, leave and work: `skill `economy`).
The world's is the room there is: a house's beds and a business' jobs by its
level (`City#bedsOf`, `#jobsOf`), none while it is going up, cut off
  or without the road or water it wants.
- `city/citywater.js`: a tower waters everything within its radius
  (its building data, also shown while placing). Coverage only, nothing
  banked. A building counts by the tile it was put down on.

## Services on screen

`client/serviceman.js`: a red word over what goes without, "no road" before
"no water" (the least road wanted on its card, city-sim-rules `card.js`);
a tower's reach outlined when tapped, and following one being placed; a
tapped building outlined and what it is worth handed to the game's screens
(its play's `inspecting`). Labels live and die with the building views. A
tap on nothing, nothing looked at, puts the words and the grid away; the
next brings them back.
