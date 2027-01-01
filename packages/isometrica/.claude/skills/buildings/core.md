# The core: one clock, chance, names, commands

`core/` is the world with no browser in it: `npm run test:core`
(city-sim-rules' `tools/coretest.mjs`: on the game's economy) runs it in node - a generated town opened, the clock
moved on a frame at a time for game hours with commands sent on the way,
twice, and the two saves the same to the byte; saved by region on the way
and put together again the world to the byte, opened again from its
regions the same, a save of one row moved over (saves.md), a site waiting
for its ground still waiting when opened again, a block upgraded twice on
the way and one opened again halfway still upgrading, sites paced as a bench
paces them with the heap of due times kept small, fires answered by the
world's own fire engines and police (put out in time; a kind that keeps off
the roads sent too) the same both times - and fails if
anything of `client/`, or `window`, `document`, `localStorage`, is reached
for, by any file of `src/`. `-- --earth`: towns on Terragen's Earth, each save
held by its hash. `--hours` is 32 or more: the commands go on till 320 s, a tick a
second, and what they start takes its time.

## One clock

- `Logic#clock`, ms, moved on by `Logic#advance(ms)` and nothing else. In
  the game only the server does (`core/server.js`, server.md): by real
  time, in fixed steps of 50 ms, however few frames there are -
  `client/vkaria.js` CoreClock, the first thing stepped every frame, hands
  the host the real ms since the last (a lab bench, `frameClock`, the
  engine's frame time and its speed); on a worker, its own timer. With
  nobody driving it (`Logic#driveBy` not called) the world's own timer
  moves it a tick at a time; a node tool moves it as fast as it likes.
- On it: a building going up (`core/construction.js` `_startedAt`, `_dueAt`;
  finished by `Buildings#due`, a `shared/typed` Heap of when and the
  building's name - one live entry a building (`queued`): one due later
  since is pushed again when its entry comes up, one due sooner pushed anew,
  and the stale entries dropped once as many as the live (`compact`), so a
  bench setting a site's time every frame does not grow it);
  a tile being cleared (`core/terrain.js` startClearing, CLEARING_MOST);
  research (the rules' `lab.due`); the bulldozers (`Works#tick`, moved
  on by `advance` - `works.clock` is their count of it, kept apart only so a
  save opened again can bring them on alone); the fire engines and police
  out (`Responders#tick`, its own `clock` the same way; caught up with
  `Responders#catchUp`, opened from a save by `Responders#load`; the
  traffic skill, cars.md: Called out) and the roads they shut
  (`Logic#closures`, saved with them).
- A tick of the world (`events.tick`: VTime, the cities, saving) every
  `Config.tickDelay` of the clock - none while paused (`Logic#pause`: the
  page out of sight, a bench), though the clock still goes on if moved.
- Real time only says how long the world was away: `Logic#realNow` (Date.now,
  or the `now` option), for `pause`/`resume` and a save's `savedAt`. Back in
  sight, `resume` plays the ticks missed (a game whose city goes on,
  `catchUp`, a day at most), moves the clock on the rest of the time
  (what was going up goes on as it would have), and brings the bulldozers on
  (`Works#catchUp`) - before step 6 they stood still while the page was
  hidden. Opened from a save, `CityPersistence` catchUp plays the ticks with
  the clock a tick at a time between them (`Logic#catchUp`), the bulldozers
  brought on by `Works#load`. Either way the tiles still being cleared are
  counted from then (`Terrain#restartClearing`).
- More than 5 s at once (a page held up) is made up for as time away is
  (`Logic#away`: what `resume` does). Before step 7 the clock went by the
  engine's frame time, capped at 200 ms: under 5 frames a second (headless, 2) the world went slower than real time.

## The game's time, catching up

- `core/vtime.js`: the game's time moves a tick every second of the world's
  clock (`Logic#advance`, core.md) - five minutes a tick in city-sim (a day
  in under five minutes).
- `core/logic.js` catchUp (city-sim only): opened again or back in sight,
  the world plays out the missed ticks at once - as many as seconds went by,
  a game day at most - by the shorter of the browser's and the server's
  clock (`CitySync#awayFor`); back in sight, what was going up and the
  bulldozers are brought on by all of it (core.md).
- `data/initialcity.js` (Peepstown, denied for reading - 179 KB): built
  entirely of generated buildings, each facing its street.

## Chance

- `Logic#chance(where, what, when, salt)`: `shared/random` toss of the
  world's seed, a tile, a record's name and a time - the same played again,
  in any order. Used for a building's hazards (`building.js`: tile, name,
  game time; salts 1 collapse, 2 fire), a variant picked in the world
  (`core/sites` variantIn, salt 3: buildBuilding, replace, rubble) and a
  rubble pile (`blast.js` bringDown, salt 4).
- The seed (`Logic#seed`) is saved with the city (`seed`); a save without
  one, and a new city, take it from the save's id (FNV-1a,
  `citypersistence.js` seedOf), so it is the same every time it is opened.
- Left on `Math.random`, as the player's or the drawing's, not the world's:
  what the client picks and sends (a variant and a look for a building
  about to go up, `buildman`, `compoundbuilding`; a new city's name and
  spot, `cityman`); the save's id (`citystore` newId); the traffic
  (`carman`: cars are the client's records still, reading the world); and
  everything only drawn - dust, debris, sparks, fires, a demolition's
  falling floors, the delay of a fall after a blast, lamps' phases, sounds.

## Names that last

- `Logic#name()` gives the next name, counting on from `Logic#named`, which
  is saved with the world (`named`); `keepName(n)` keeps one given before.
  Every building (`Construction` init) and bulldozer (`works` row `name`,
  saved as its 11th field) has one; a save's are kept, and saves from
  before (no `id` on a building row, no `named`) get new ones, saved from
  then on.
- A city's id is the world's own count from 0 (city-sim-rules `CityService#nameCity`),
  saved with the city (`id`): saves from before are city 0, as the client's
  `getCity(0)` expects.

## A game in it

`new Logic(options)` is a world and no game: ground, what stands on it, the
bulldozers, fires, clock and chance - whole by itself (`core/deeds.test.js`). A game
is played in it by whoever makes it, adding before it is started what is the
game's own; the world asks for nothing else:

- `commands.add(words)` (below); what they do to the world is its deeds, for
  nothing (`sites`, `clearing.js`, `shaping.js`, `blast.js`), and whether it may be
  and what it costs is asked there, before.
- `networks` - a road network a whoever (`core/networks.js`).
- `buildings.ticked` - one function, what a tick of a building is to it.
- `digests` - a function a row of what a copy is checked by (server.md).
- `persistence.opens` and `keep` - its part of the save (saves.md).
- listeners, told in the order they came: after the clock's and the saves'
  (`city-sim-rules` `order.test.js`). `sites.settle(owner)` is its to call.

All of it in one function, `make(options)`, which gives back the world: who runs
a world is handed it (`serve`, `Share`, `ShareHub`, `ShareClient`, `copyOf`,
`wholeSave`), so the copies are the same. The city builder's is
`city-sim-rules/world` (`newWorld`: cities on its economy, which `citiesOf(world)`
tells and the world does not; `playOf`, what the view asks of them); `fixtures/freegame.js`, a game
with no city, is the least (`core/game.test.js`). A world with no game throws at a
word it does not know and at a save with a city.

## Commands

- **A cell, not a tile**: whatever says `tile` in the core is a cell - a tile,
  or a floor of a hollow under it (`core/hollows.js`; isometrica-view's `docs/view.md`, Floors).
  Over 32 bits: no `|0`, `^`, `>>` on it, no adding `dy` - `Terrain.off`,
  `step`, `terrain.beside`; `Terrain.tileOf` for its place.
- What is done to the world by a word goes through `Logic#command({type,
...})`, a set of its own (`core/commands.js`). Three are the world's: `look`
  (tile, look: a block's parts picked, a bus stop), `release`, `adopt`
  (shares.md). The rest the game adds (`Logic#commands` add); a word nobody added
  throws, on a worker too. The city's (`packages/city-sim-rules`, skill `city`, `citycommands.js`): `build` (code, tile, rotation, look,
  surface), `clear` (tiles: ground and buildings, the bulldozers sent;
  gives `{cleared, cost}`), `replace` (tile, code, rotation, look), `explode`
  (tile, yards: the tiles that are only yards, as drawn), `fire` (tile),
  `upgrade` (tile: a block a level up, going-up.md),
  `terraform` (tiles, direction), `dig` (blocks: [tile, floor's height],
  taller: cells), `fill` (cells), `found` (tile, name); `city` names the city,
  the first otherwise. Plain JSON, sent as such through the host (`view/host.js`,
  server.md), done in the page there and then, on a worker a frame later.
- The client sends them with `host.command(c, done)`: `buildman` (build,
  replace, demolish, explode, fireUp, upgrade, founding),
  `clearworks.clear(command,
done)` (sends and lets out the dust of what had no view), `vkaria.look`
  (compoundbuilding, carman), city-sim's `terrainman` (clear, terraform),
  the lab's bench. What it asks of the world without changing it (quotes,
  `core/blast` blast, falls) it reads off the world (on a worker, the page's copy).
- A site waiting for its ground has the bulldozers sent by the core
  (`sites.js` putUp sweeps; before step 7 buildman did, so in
  node nobody did). Its row says so (`clearing`), so opened again it still
  waits (`restore`); before, the bulldozers brought back let its tiles go.
