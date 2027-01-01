# The city out of the world: the plan of phase 9

The owner's word, 2027-01-01: the world knows nothing of rules, it just is; games are built in it, and the city uses the world.
Branch `claude/packages-9`, after phase 8 is accepted. Read at `96dd6df4`; paths under `packages/isometrica/src/core/` unless
said. Must hold: the game, its saves, frames, digests and every pin the same, old faults too; nothing new. The owner picked
design B, into `city-sim-rules`; of the questions at the end 2 and 3 go as recommended, 1 is left to the multiplayer program.

## Whose is what, in the code (lines with their comments)

- `city.js`, 1,854. The world's as they stand, 817: `demolished demolitionOf`(but its price) `clearedBy demolish tileDown hashOf
nearest nearBuilding blast treesIn bringDown explode falls hit collapse fireUp tooHigh screed quoteReshape reshape stepsOf
rises planRound`. Three of them name money, a line or two each.
- To be cut in two, 512 - what can be done is the world's, what it costs and whether it is allowed the city's: `quoteClear
clearTile quoteReplace quoteUpgrade upgrade terraform quoteTerraform quoteDig dig quoteFill fill`.
- The city's, 525: `rulesOf City init missing getBuildingIncome getBudget getHousingSlots getMissingServices onTick withoutMoney
replace id name tile center save saveHead load toJSON quoteFounding establish`.
- `city/citybuildings.js`, 1,017. The world's, 476: `variantOf variantIn restore row leaveRubble leaveFallen leaveWreck
replaceLater settle goUp footprint`, what waits to replace. In two, 332: `init upgradeOf upgrade buildBuilding quote
clearingCost buildTest`. The city's, 209: its list, its town hall, `quoteSelection`. Nobody calls `buildRoad`,
  `destroyBuilding`, `dropReplacing`: left out, named in the commit.
- The city's whole, 1,285: `cityroads.js` (area, parts, which part is the city: by hall, size, people), `citywater.js`,
  `citytilesparams.js`, `citysrv.js`.
- `commands.js`: of 13, `look release adopt` are the world's, ten the city's. `replacement.js`: what fits where: the world's
  whole. `congestion.js`: the world's but `busyOf` (people to a road).
- `persistence/`, 2,537: the world's ground, buildings and bulldozers by region; the city's part, its name, its money made while
  away. "One city a save" is a game's.
- Effects on tiles (`world/tileparams*`, `tileEffect`): a fact of a building, kept by the world; only the city reads the sum.

## Where the world reaches a city, and what instead

| where                                                                                       | asks for                                        | instead                                                                                            |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `building.js` hazards, fallsLater; `works.js` reach                                         | `city.collapse`, `city.tileDown`                | the world's own deeds                                                                              |
| `building.js` citizenCapacity, jobs                                                         | `city.missing`                                  | the city's `bedsOf(b)`, `jobsOf(b)`; `bedsAtLevel`, `jobsAtLevel` stay                             |
| `building.js` onTick                                                                        | `world.rules.tick(b)`                           | one slot, `buildings.ticked`, called where it is now, filled as the first city comes               |
| `construction.js` getCity                                                                   | the first city there is                         | gone; the game's `cities.of(b)`, the first still                                                   |
| `responders.js` look, sendEngine                                                            | each city's buildings                           | the world's, in the order put up                                                                   |
| `responders.js` roads; `congestion.js`; `traffic/coreroads.js`; `view3d/buildings.js` paved | `networkTiles inNetwork version`, people        | `world.networks`, a list the game adds to: `{id, tiles(), has(tile), version(), busy(), center()}` |
| `traffic/cars.js` ensureStops                                                               | first city's buildings, roads, middle           | the world's buildings; the network's and its `center()`                                            |
| `commands.js`                                                                               | city, `prices`                                  | `world.commands`, a set the game adds its own to, by the same words                                |
| `server.js` digest                                                                          | a row a city                                    | `world.digests`, a function a row, added by the game: id, money, people, buildings                 |
| `citypersistence.js`, `regions.js` gather                                                   | `cityNew`, `saveHead`, `save`, residents, money | one section (`persistence.keep`, `opens`): head, whole, load, numbers by region, made while away   |
| `logic.js`; `share.js` (3 worlds), `serve.js` (1)                                           | `new Logic` with `rules`                        | `make(options)`, the game's maker of a world                                                       |
| `isometrica-view`: `orders tools shaping labels`                                            | quotes, `rules.want`, `rules.costOf`            | `play`, the object the game hands it already                                                       |

Of no city already: `terrain hollows scree surface closures fire burning levels roadgraph`. `citygen` imports none (`roadrules
surface terrain` alone): it makes a save. Outside isometrica some 70 lines say `.cities` or `getCity()`, 30 of them play3d's
tools. A building carries an opaque `owner`, a number the world gives to the rubble and to what replaces it, and never reads;
not saved, as the save never said it.

## Where the city goes

Into `packages/city-sim-rules/src/city/`, entry `city-sim-rules/world`, beside the economy. Who needs it has that package
already: the game, the server, its tests; the lab is let in to one entry more. The view is not, and does not have to be
(`play`). The traffic's test needs roads, not a city. A package of its own between the two would have one user today; the city
keeps taking the economy as an argument (`new City(cities, rules, ...)`), so that a second game can have it cut out later by
moving one folder. `citygen` stays the world's: it builds land, roads and houses, asks no rule. `freerules` and
`core/rules.test.js` went with the city; isometrica gets `fixtures/freegame.js`, a small game with no city.

## How it is put together

    newWorld(options):  world = new Logic(options)      // ground, buildings, works, clock
                        cities = new Cities(world, economy)  // adds commands, networks,
                        return world                         // rows, the section, the tick

- As it is: `newWorld` gives back the world itself, since `make` has to be one function from options to a world for everybody
  who runs one; whose cities are in it is asked of `citiesOf(world)`.
- The save's section is the first city's made once the saving is on; what puts it back is set before there is any.
- Made after `Logic`, before `start` and the save's opening: the city hears a tick after the clock and the saves, as now.
  `options.rules` and `world.rules` are gone.
- The page (`ui/session.js`), its worker's entry and `apps/server` each call it; `serve(post, timer, make)`, `Share`,
  `ShareHub`, `ShareClient`, `copyOf`, `wholeSave` take `make`, after the options. No function is posted: the worker
  is built with its own, as today.
- A command goes as the same JSON, in the same frame; the world looks its word up in the set. A word nobody added throws, as an
  unknown one does. Copies and mirrors play it through a world made the same way.
- A world with no game: ground, weather, bulldozers, fires, and no commands but its three. What can be done to it is there as
  functions, for nothing.

## Designs

|                  | A. City moved as it is                                                 | B. Cut in two, recommended                                                                                                                                                                       | C. B, and nothing of the word left             |
| ---------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| how              | the files go; the seams above call back                                | the deeds (blast, clearing, sites, shaping) stay as `core/{blast,clearing,sites,shaping}.js`                                                                                                     | also the saves, citygen, the view's city tools |
| leave isometrica | 4,300 lines                                                            | 2,600                                                                                                                                                                                            | 8,100, and 2,600 of the view                   |
| rewritten, about | 500                                                                    | 900, and 1,700 rearranged inside the world                                                                                                                                                       | 2,500                                          |
| still of a city  | nothing by name; but no blast, no digging, no falling ruin without one | the save's word `city` and its fields in `regions.js`, file names in `persistence/`, `plan`'s four command words in `share.js`, catalogue facts (`townHall`, `requires`, `waterRadius`), citygen | the catalogue                                  |
| risk             | small, but every other game writes the blast again                     | middle: order and refusals                                                                                                                                                                       | large: old saves, the multiplayer design       |

What A leaves undone is what the owner asked for (a world to build games in), and what C adds waits for what a shared world's
save is (R2, R3, R9).

## Hazards

- The order of a tick: clock, saves, stats, population, sites (`settle`), city, then each building: burn, fall, pay. So paying
  is a slot inside a building's tick, not a pass after, or a house fallen later in the list changes what one before it paid. The
  sites are the world's but settled in that place: the city calls `sites.settle()` there; alone, the world calls it itself.
  `cityNew`: saves first, then the page.
- `settled` (today's `new`) is told after `buildingBuilt`, and after the money for what is built: the city takes a building on
  then, not sooner; rubble and replacements the same way.
- Names (`Logic#name`): a building's first, then the bulldozers sent to it. No question may take one. Chance has no order (seed,
  tile, name, clock, salt): keep the salts 1-4, 7, 11+.
- Which refusal comes first when several hold: room after "not available" and the hall but before money, in `quoteReplace`.
- The sites are the world's, one list, but each city settles its own in its place in the tick and as a tile is done with
  (`sites.settle(owner)`): of two cities the first's go up first, whoever asked first (pinned). Nobody's (owner null) go up
  after the tick, by the world itself: no listener for it, or `order.test.js` would have one more.
- A building carries its `owner` from `sites`, before anybody is told of it. Two things are not its: the rubble of a blast is
  whose the blast was; and what falls by itself leaves rubble of nobody, whoever put it up, which the first city takes on
  (`settled` with owner null) - so a second city's ruin becomes the first's, as it did.
- What goes up is told of by the world (`settled`) only where nobody has it in hand: rubble, what goes up in another's place. A
  building put up or out of a save is handed to who asked, who pays and takes it on.
- Whose beds and jobs are in use is asked of the first city, whichever asks (`City#bedsOf`, `#jobsOf`), and its treasury is
  paid by every building: `CityService#of`, one place for the old fault, kept.
- The networks' fires go a network at a time, its own buildings in the order they were put up (`networkOf`), or the calls of two
  cities come in another order, with other names.
- The world needs its buildings in a list, not an object by name: in a share names go up by 65,536 and pass 2^32, where an
  object's keys lose their order.
- Prices are whole numbers, so a bill may be summed in another order; `sub` of nothing in a city with no money written is not (rules.md).
- Frames hold no version or hash of the protocol: only the pins of their bytes would tell. A save: `city.buildings` and
  `population.residents` stay where they are, keys in the same order; the header's fields by the same list, or an old save keeps
  what it used to drop.
- Hot: `ticked`, `has(tile)`, `missing` (each house, each tick). One plain call each, as now; no events, no new objects. Timed
  before and after: a big city's tick, the traffic's.
- First load: `/prices`, `/worth`, `/start`, `/replacing` and the index must not reach `src/city`.
- No circle: isometrica never imports the city (lint); `Core.City*` leaves the namespace. Two tests of the view have a city in a
  `Logic` with rules (`tools.cost`, `host`): `play` and `freegame` stand in, their expectations unedited.

## Steps, each green by itself

1. [x] Pins, no code moved. Held before: who is told first (`order.test.js`), bills, two towns and 40 minutes of a player by
       value, frames on worker and shares, 12 Earth cities, the saves' hashes. Now, in `city-sim-rules`: every command's whole
       answer and every quote, by value, where several refusals hold; a blast by distance, a building fallen by itself; names
       given and bulldozers out, and the money gone, whenever anybody is told of anything (`deeds.test.js`); the save's rows
       byte by byte, an old save's too; pace by hour, bus stops, which roads are a city's; what was made while away; two cities
       in one world as it is today (`kept.test.js`).
2. [x] Inside isometrica, the deeds cut out of `City` and `CityBuildings`, a file a commit; `City` asks and pays.
       `core/clearing.js`, `shaping.js`, `sites.js`, `blast.js`: each a plan (what is in the way, how much there is to pay for)
       and the doing of it, for nothing. Lint keeps the city out of the rest of `src/`, and cities and rules out of those four;
       `core/deeds.test.js` does it all in a world with no city.
3. [x] The seams, with the city behind them still in isometrica: networks, tick, rows, section, commands, `owner`. `getCity`,
       `citizenCapacity`, `jobs` left `Building`; the city's methods that only passed a deed on are gone. A world with no game
       is whole (`core/deeds.test.js`): what fell only for a city falls.
4. [x] `make` in place of `rules`; `city-sim-rules/world`, the economy's own entry gone with its last reader; `Logic` makes no
       cities and knows no rules. Page, worker, server, lab, tools through it.
       Lint: nothing of `src/` but the city's files has a `cities`, `getCity` or `rules`. `fixtures/freegame.js`, a game with
       no city, and `core/game.test.js` came here, with what they try.
5. [x] The view asks `play` (`src/play.js` playOf: mine, ownerOf, standing, quoteBuild, quoteClear, quoteGround, costOf, wantOf,
       reachOf, watered); `world.cities` is gone. Nothing of the game hangs on a world: `citiesOf(world)` tells its cities, a
       WeakMap in `citysrv.js`, as copies and shares are made by `make` and have cities too. The page's `world3d.cities`.
6. [x] `git mv` to `city-sim-rules/src/city`, the imports' paths and the old global names no one read; lint (isometrica and the
       view may not name it, nor have a `cities`, `getCity` or `rules`). `rules.test.js`, `freerules.js` and
       `ground.mirror.test.js` went with it; that isometrica has no price stays there (`core/prices.test.js`). The traffic's
       towns are opened by `freegame`.
7. [x] Notes: the skill `city` in `city-sim-rules` (area, water, rules.md), the maps, `INTENT.md` (the owner's word, dated), R9, R10.

Still of a city in the world, by design B: the save's word `city` and its fields (`regions.js` headerOf, splittable, assemble), a
share's `header.city.tile`, the names in `persistence/`, `plan`'s four command words in `share.js`, catalogue facts
(`townHall`, `requires`, `waterRadius`, `jobs`, `citizenCapacity`, `servicecode.js`, two error codes), `initialcity` and
`options.initialCity`, `persistence.cityId`, `caughtUp.money`, the traffic's `cityTiles`, `cityRoads` and `citySet`, the `city`
field of the view's commands, `citygen`. And a world with no game cannot be saved till `persistence.keep` is called with a
section: left as it is.

A verifier compares: every pin unedited; `test:earth`, `core`, `cities`, `shares`, `traffic`, `server`; saves and frames of both
builds byte by byte, old saves in new code and back; play3d by check name; first load and bundles; the tick's ms; and breaks on
purpose: two listeners swapped, pay after the pass, a name taken by a quote.

## The multiplayer program

- Decided by this: a border, one city a player, what is nobody's, decay are a game's rules (R9's and R10's "whose"), run by the
  server because it makes the same world. The world carries an owner and offers the places to ask. A refusal has its place: the
  game's command, before the deed.
- It changes `INTENT.md` (isometrica builds on it "cities, their owners") and M4 ("borders the world keeps"); M2's test with no
  game imported needs `freegame`, or the city as a game.
- Left open: borders kept by region or worked out, a blast or a crew crossing one, a city's money over shares (R3), its number
  there, the directory (R2), a world's id, clock and ground (R9), who sent a command (R5).

## For the owner

1. Who guards a city's borders on the server, now that the world knows no rules? Recommended: the game's own code, running on
   the server; a player's page is never trusted with it.
2. Does the maker of ready towns stay with the world? Recommended: yes, for now: any game may want a town standing in its land.
   Moving it later is moving one folder.
3. May the save go on calling its part `city`? Recommended: yes: nobody sees it, and every city saved so far opens by it. A save
   for a shared world is the multiplayer program's to design.
