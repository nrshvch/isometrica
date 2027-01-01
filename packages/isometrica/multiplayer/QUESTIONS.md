# Multiplayer - open questions

What is not decided yet. **For the owner** (O): product choices, the program
lays out the options and asks (`/multiplayer decide`). **For the program**
(R): it researches and decides in the design with its reasons, and the owner
may overrule. A question answered leaves this file: the owner's answer goes
into `INTENT.md` Decisions, the program's into the design of its layer
(`packages/engine/docs/multiplayer.md` or `packages/isometrica/docs/multiplayer.md`).

_blocks M1-M5_ marks what M0 must settle.

## For the owner

None of these blocks M1-M5: O1-O4, O6 and O9 are decided (INTENT.md).

### O5 - A lost private link

Until a login is linked, losing the link loses the profile. Is that fine for
now, with the game prompting the player to keep the link? One link on two
devices is one profile - meant to be shared only on purpose.

### O7 - How a run's work reaches main

A fresh session starts from main. Options: every run opens a pull request the
owner merges; the owner merges session branches now and then
(`npm run multiplayer:status` shows what is not merged yet either way).

### O8 - Looking at a city vs playing it

Is a city's address public - anyone can look - while only the private player
link can change it? Today the city's address is the only key there is.

## For the program

### R0 - What goes in which layer, and the transport contract _blocks M1-M5_

The engine owns the generic multiplayer (INTENT.md, Decisions); today all of
it is isometrica's - `core/server.js`, `mirror.js`, `share.js`,
`sharehub.js`, `shareclient.js`, `serve.js`, `client/host.js` - on
the package `world-sync` (`replica`, `shares`, `interest`, `schedule`). Settle:
which of it moves into the engine, which into `shared/`, what stays
isometrica's; the contract a transport fulfils (messages and bytes in and
out, connect, close, errors, back-pressure) and a host (in the page, a
worker, remote); which transports ship with the engine as web standards
(in-memory for tests, `postMessage`, a WebSocket client) and which are
always adapters outside it (Cloudflare, a Node server, a tunnel); where the
server's identity of a connection comes from (R5). The engine's own design
already points this way (`packages/engine/docs/world.md`, Threads: "the same
protocol - `postMessage` to a worker, or the network to a server"; Saving,
sending, deciding). The engine's facts to fit: plain ES modules imported
from source, no unit tests of its own yet, no import of `shared/` yet, and
the engine-perf program working in it (`knowledge/gaps.md`).

### R1 - The private key _blocks M1-M5_

Its format and entropy (crypto random, at least 128 bits, not `Math.random`),
stored hashed, taken out of the address once read, kept out of Referer
headers, logs, frames and saves. A public player id apart from it.

### R2 - Where profiles and the world's directory live _blocks M1-M5_

Durable Objects (a profile each? a directory a world?), D1, or KV - and how
they stay consistent with the shares that hold the cities.

### R3 - A city's totals over many shares _blocks M1-M5_

Money, research, people: one place for each city (shares.md, Not yet; world.md,
Still to come: sums kept by region up the tree).

### R4 - Where a city may be founded _blocks M1-M5_

A free-place check against the directory, a distance between cities, the
world's size (16-bit tiles) and the tile-index bug from y = 32768 (world.md,
Found on the way), which spread-out cities will reach.

### R5 - Who did it, on the wire _blocks M1-M5_

How the server stamps a command with its player (never trusted from the
client), how a refusal reaches the player and every copy stays the same, and
the frames' command ids (`who × 2^20 + count`, a socket counter today).

### R6 - Logins later

Telegram (Mini App initData, the Login Widget: HMAC checked on the server),
Google (OpenID Connect): how each links to a profile made by a private link.
Nothing built before M9, but M2's shape has to allow it.

### R7 - The Cloudflare design _blocks M1-M5_

The host is Cloudflare (O6, decided): set up everything needed there, and
decide the design and the services. Behind the engine's host contract (R0),
at the edge. Settle: which services for what - Workers, Durable Objects
(shares, profiles, a world's directory: R2), D1, KV, R2, Queues, rate limits;
one deployment for every world or one per game (worlds are pluggable, O1);
WebSocket hibernation, alarms to wake a share; what a player playing costs a
month; limits per address and per profile; how it is set up - declared in
`wrangler.jsonc` and shipped by the deploy workflow (it holds the account's
token, `.github/workflows/_deploy.yml`), and what needs the API or the
dashboard once.

### R8 - What others do

Persistent shared worlds with player-owned land - browser MMOs, multiplayer
city builders: claims, abandonment, griefing. Only what changes a decision
here.

### R9 - What a world instance is, and who picks it _blocks M1-M5_

Worlds are pluggable per game; isometrica does not own which instance it has
(O1, decided). Settle: what makes a world - an id, its clock (games sharing
one must agree: a tick is 5 game minutes in city-sim, 1 in food-rider,
`Game.tick`), its ground (the noise is seeded with constants today,
`core/terrain.js:34`, so every world has the same land), what may be built
in it (one game's catalogue or several), its rules (one city a player is
the owner's for city-sim, O3 - a world's rule or a game's?); who creates one and
hands it over (the game, its deployment); how a game names the world it
joins; how an offline world on a worker is one more instance (O2).
Since 2027-01-01 the rules are not among it: a world knows none (INTENT.md). Whatever
runs one is handed the game's `make(options)` (`serve`, `Share`, `ShareHub`,
`ShareClient`), which adds the game to it - so one city a player is the game's, run
by the server because it makes the same world. Left: the id, the clock, the ground.

### R10 - Borders the server can check _blocks M1-M5_

A player cannot affect anything inside another city's borders (O4,
decided), but a border exists only on screen: city-sim's client works out a
city's area to draw it (`packages/city-sim-rules/src/cityarea.js`, from the core's
`CityRoads.AREA`); the core keeps none ("there are no borders",
city-sim-rules `city/city.js`; old saves' bought land, `data.area`, dropped at
`:1450`). The owner's rules: what stands outside every city's borders is
nobody's, and claimed by the city whose borders grow round it (O9); one city
a player, whose centre and borders migrate with what it has, what is left
behind nobody's, earning nothing, to decay later (O3). Settle: the border as
the world's own state, kept by region and checked by the server; how it
grows, and what happens where two meet; what "affect" covers - build, clear,
demolish, terraform, a fire spreading, a blast's reach, a bulldozer crew
crossing, a road joined to it; what a city's centre is and when it moves;
which of it is the engine's hook or a game's (isometrica has no rules since
2027-01-01, INTENT.md: a border is a game's, run by the server, a refusal its
command's before the world does anything; the world carries an `owner` on a building,
gives it back and never reads it, and the game adds its own network, digest row and part
of the save). Decided by
the owner too: what a player builds away from the city is nobody's the
moment it stands outside the borders, and earns nothing. So settle how O3's
migration then happens - the centre and borders moving to where the player
has built far off, though what they built there was nobody's - and put the
mechanism to the owner if it changes how the game plays.
