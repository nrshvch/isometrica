# What multiplayer is missing

The gap between the code and the owner's intent (`../INTENT.md`): the code
of the world's step 9, as it stood when the program began. File:line refs
are from there; the status script's Freshness says when what it rests on has
moved. Every line is _read in the code_ unless it says otherwise.

Read at: `9622889` (2026-12-01). Watches: `engine/engine`,
`engine/docs/world.md`, `shared/replica`, `shared/shares`, `shared/interest`,
`shared/schedule`, `isometrica/src/core`, `isometrica/src/client/host.js`,
`isometrica/src/client/server.worker.js`, `isometrica/src/client/player.js`,
`isometrica/src/client/buildman.js`, `isometrica/src/client/serviceman.js`,
`isometrica/src/client/carman.js`, `isometrica/.claude/skills/buildings`,
`isometrica/docs/world.md`, `city-sim/worker`, `city-sim/src/game.js`,
`city-sim/src/ui/session.js`, `city-sim/src/ui/bridge.js`,
`city-sim/src/ui/city/CityScreen.jsx`, `city-sim/src/client/terrainman.js`,
`city-sim/src/client/cityarea.js`, `city-sim/src/client/cityborder.js`,
`city-sim/docs/multiplayer.md`, `food-rider/src/game.js`,
`food-rider/src/client/deliveryman.js`.

## What there is to build on

- **A server for the world, deterministic, by region.** Commands in, frames
  out (`core/server.js`), copies that play them to the byte (`core/mirror.js`),
  in the page, on a worker or on a server (`client/host.js`). isometrica's
  skill `buildings`, server.md.
- **The world in shares.** 16×16 regions each, a `Logic` each, commands
  planned over shares' edges, bulldozers handed over, clients subscribed by
  their rings (`core/share.js`, `sharehub.js`, `shareclient.js`; shares.md).
  `npm run test:shares` passes (8 of 8 checks, run 2026-12-01).
- **A Durable Object a share**, run locally only (`city-sim/worker/shares.js`,
  `?server=on`, never deployed; city-sim's skill `ui`, server.md).
- **One ground for everyone.** The terrain, climate and woods noise are seeded
  with constants (`core/terrain.js:34`, `climate.js:74`, `woods.js:188`): every
  city already stands on the same world, 65536 tiles each way (16-bit tile x
  and y; `city-sim/src/ui/world/WorldMap.jsx` WORLD).
- **Cities placed apart.** A blank or generated city goes somewhere random
  near the camera (`city-sim/src/ui/session.js:461` startFreshCity, `:508`
  startGeneratedCity); the initial city still opens where it stands.
- **A player, in name.** `client/player.js` - `city()` is city 0, `name()` is
  "unnamed". Nothing uses it for identity.

## The engine: nothing multiplayer yet

The owner's layering (INTENT.md, Decisions): the engine owns the generic
multiplayer, transport-agnostic; isometrica builds its world on it.

- **The engine has none of it.** No server, copy, command, host or transport
  in `engine/engine/` (grep for socket, postMessage, replica, server,
  command: nothing). It does not import `shared/` yet.
- **Its design points there already** (`engine/docs/world.md`). Threads:
  playing alone and with others are "the same protocol", `postMessage` to a
  worker or the network to a server, the same code in both (`:264`). Saving,
  sending, deciding: keyed by region, "how and where is the game's" (`:387`).
  Still to come: "the hooks for saving, sending and deciding; and the
  simulation on a worker" (`:421`).
- **What is generic today lives in isometrica**, over `shared/` libraries
  that are generic already (`replica`, `shares`, `interest`, `schedule`):
  `core/server.js` (fixed steps, commands, frames), `core/mirror.js` (a copy
  playing them, a digest), `core/serve.js` (a server behind messages),
  `core/sharehub.js` and `core/shareclient.js` (shares, subscriptions,
  handing over), `client/host.js` (in the page, a worker, a server). Each is
  bound to isometrica's `Logic` and commands in places; how much is the
  candidates' list for R0.
- **Transports are built into the hosts**: `client/host.js:123` makes the
  Worker, `:309` the WebSocket from a URL. A transport handed in from outside
  is what the owner asked for.
- **Vendor code is at the edge already**: Cloudflare only in
  `city-sim/worker/` (`shares.js` the Durable Object); none in isometrica or
  `shared/`.
- **The engine is plain ES modules, imported from source**, nothing built,
  importable in Node with no `window` (`engine/CLAUDE.md`; main's `95a1b7e`,
  which replaced AMD and r.js). It has no unit tests of its own yet;
  `npm run perf:check` (`engine/perf/check.mjs`) runs the repository's
  checks after an engine change. New engine parts are plain modules and
  bring their tests.
- **The engine has another program in it**: `engine-perf` works on the
  engine's frame (`engine/perf/STATE.md`). A multiplayer step that changes
  `engine/engine` reads that state first, so the two do not collide; this
  program does not change engine-perf's files.

## One world with many cities

- **The server's world is one city's.** Shares are named `<city id>:<share>`,
  the directory `<city id>:home`, the route `/api/worlds/<city id>/shares/…`
  (`city-sim/worker/shares.js:28`). A shared world needs a world id, with
  cities inside it.
- **A city's totals are each share's own** (money, research, people):
  shares.md, Not yet. With many cities a share holds parts of several, and a
  city near an edge is in several shares.
- **City numbers count per `Logic`** (`city-sim-rules/src/city/citysrv.js:110` nameCity). Shares
  are separate `Logic`s, so two cities founded in two shares get the same
  number (world.md, Found on the way: "two players' cities would count from
  the same 0").
- **No directory of cities.** Nothing lists a world's cities (where, what
  name, whose) without opening their shares - wanted for a map, for picking a
  place, for a profile.
- **Founding checks nothing.** `found {tile, name}` (`city-sim-rules/src/city/citycommands.js:148`)
  → `City.establish` (`city-sim-rules/src/city/city.js:838`): no distance to other cities, no
  "is this place free".
- **The page draws one share's world.** The next share's ground is the
  noise's, not what was done there (shares.md, Not yet; world.md, Still to
  come: copies that take state by region). Neighbours across an edge are
  unseen.
- **Half the world is unsafe.** A tile's neighbour by index arithmetic is
  wrong from y = 32768 and at x = 65535 (world.md, Found on the way). Cities
  spread over the world will land there; the default spot for a generated
  city is x 32768 (`session.js:510`).
- **The clock is the game's.** `Game.tick` is 5 game minutes in city-sim, 1 in
  food-rider (`city-sim/src/game.js`, `food-rider/src/game.js`); the share
  server takes it from city-sim's `Game` (`city-sim/worker/shares.js:26`,
  OPTIONS). A world shared by two games needs one clock: the world's. Worlds
  are pluggable per game (INTENT.md, O1), so the clock, and whatever else
  makes a world, belongs to the world instance (QUESTIONS R9).
- **Every world has the same land.** The ground's noise is seeded with
  constants (`core/terrain.js:34`, `climate.js:74`, `woods.js:188`): a
  game's own world would be the same country unless a world can give the
  noise its own seed (R9).
- **The whole share ticks**, not the regions awake (world.md, Still to come).
  Fine for a few cities a share; it grows with what a share holds.
- **Cars are each page's own** (traffic, agents.md): two players see
  different traffic. The owner decided (INTENT, 2026-12-07) that it is not
  acceptable in the end: every car is to be the world's agent, the true
  traffic model where somebody watches, congestion where nobody does. The
  fire engines and police already are (core/responders,
  `docs/decisions.md`); the rest is still each page's.

## Players and profiles

- **No identity anywhere.** The address `/<id>` is a city's save id: 12
  characters from `Math.random` (`core/persistence/citystore.js:25`, `:601`).
  Whoever has it can read and overwrite the save (`city-sim/worker/saves.js`:
  GET/PUT for any well-formed id) and connect to its shares.
- **No profile** - no player name, no list of a player's cities, no record
  to hang a Telegram or Google login on later.
- **Frames name sockets, not players.** A command's id is `who × 2^20 +
count`, `who` a counter of sockets in the Durable Object
  (`city-sim/worker/shares.js:33`, `core/shareclient.js`).
- _Inferred_: a private key in the address leaks through history, Referer
  headers, screenshots and logs unless it is taken out of the address once
  read and never echoed. `Math.random` is not a source for it.

## Ownership and who may do what

- **Commands carry no actor.** The server does any well-formed command; the
  only refusal is `release`/`adopt` from a client (`core/share.js` plan).
- **A command without a city is the first city's** (city-sim-rules `citycommands.js`
  cityOf → `getCities()[0]`).
- **Buildings carry an owner** (`Building` owner, a number the world never reads; the
  game goes by the first city: `CityService#of`), roads too. The ground
  does not: whoever clears may clear anything standing, there are no borders
  (`city-sim-rules/src/city/city.js:250` quoteClear). Trees, cleared and shaped ground are nobody's.
- **Borders are only drawn.** The owner's rule - nothing inside another
  city's borders (INTENT.md, O4) - needs borders the server keeps. Today
  city-sim's client works out a city's area to draw its line
  (`city-sim-rules/src/cityarea.js`, drawn by `city-sim/src/ui/hold.js`), from the rules'
  `CityRoads.AREA` (tiles within reach of a building,
  `city-sim-rules/src/city/cityroads.js:26`); nobody keeps any, and old saves' bought
  land (`data.area`) is dropped on load (`city-sim-rules/src/city/city.js:761`). QUESTIONS R10.
- **A centre that moves exists already.** `City#center` (`city-sim-rules/src/city/city.js:648`)
  is the town hall if one stands, else the middle of what is linked to the
  city by road (`roadService.linked`), else of all it has built, else where
  it was founded - so the owner's migrating centre (INTENT.md, O3) has a
  start. The founding tile (`City#tile`, `:633`) never moves, and the
  cities are looked up by it (`city-sim-rules/src/city/citysrv.js`, `_citiesByTile`). "Linked"
  against "standing apart" is the rules' (`cityroads.js`); city-sim draws
  both (`cityarea.js`).
- **The game's rules for this exist on paper only**: city-sim's
  `docs/multiplayer.md` (one player one city, played or abandoned, joining
  roads only to an abandoned city, decay). They are city-sim's; the world
  has the place for a game to plug such rules in since 2027-01-01 (skill
  `buildings`, core.md, A game in it).

## Saves and single player

- **Saves are a city's**, in localStorage first and on the saves server
  (`CitySaves`, a Durable Object per city id), merged when they clash
  (`core/persistence/citysync.js`) - an offline-first game. On a shared world
  the shares are the authority and the page's copy saves nothing (city-sim
  server.md, Not yet).
- **The server is city-sim's.** `WorldShare` imports `../src/game.js`, runs in
  city-sim's Worker, and is opened from a city's first save. Not deployed; no
  alarms, no reconnecting, no limits on sockets, a rebase reloads the page.
- **Existing players' cities** live in localStorage and `CitySaves`, every
  one opened where it was made - many of them on the same spot (the initial
  city).

## The client's "the city"

`getCity(0)` or `getCities()[0]` stands for "the player's city" in 13 places:
isometrica `client/serviceman.js:112`, `client/carman.js:2766`,
`client/buildman.js:1917`, `:1926`, `:2371`, `client/player.js:6`,
`core/commands.js:14`; city-sim `src/ui/city/CityScreen.jsx:157`,
`src/ui/bridge.js:236`, `src/ui/session.js:389`, `:426`,
`src/client/terrainman.js:159`; food-rider `src/client/deliveryman.js:141`.
With many cities in one world, "mine" has to come from the player.

## The games

- **city-sim**: founding, the city screen, the HUD's menu of new cities
  (`Hud.jsx`), the debug world map - the screens for a profile, renaming, and
  picking a place will be its own.
- **food-rider**: plays alone on Peepstown (`data/initialcity`) in
  localStorage. In a shared world a courier is a player with no city - a sign
  that a player must not need a city to be one.

## Tests to build on

`npm run test:core` (the town over the protocol, twice the same),
`npm run test:shares` (shares in one thread, two clients), city-sim's
`npm run test:server` (the Durable Object run locally, two pages). Multiplayer
needs the same kind of test with players in it: two profiles, a refused
command, a rename seen by the other, two foundings at one spot.
