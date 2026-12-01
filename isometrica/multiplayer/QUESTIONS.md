# Multiplayer - open questions

What is not decided yet. **For the owner** (O): product choices, the program
lays out the options and asks (`/multiplayer decide`). **For the program**
(R): it researches and decides in the design with its reasons, and the owner
may overrule. A question answered leaves this file: the owner's answer goes
into `INTENT.md` Decisions, the program's into the design of its layer
(`engine/docs/multiplayer.md` or `isometrica/docs/multiplayer.md`).

_blocks M1-M5_ marks what M0 must settle.

## For the owner

### O2 (what is left) - An offline city into the shared world?

Decided: multiplayer first, an offline single city kept as it is (INTENT.md,
Decisions). Left: can a city played offline - and the cities players have
saved today - be brought into a shared world later (at a free place, as the
player's), or do offline and online cities stay apart for good?

### O3 - How many cities may a profile own? _blocks M1-M5_

city-sim's own doc says one player, one city (`city-sim/docs/multiplayer.md`).
Is that a city-sim rule over a world that allows any number, or the world's
rule?

### O9 - A player's things outside their own borders _blocks M1-M5_

Decided: a player builds and terraforms outside their city as in single
player, and cannot affect anything inside another city's borders (INTENT.md,
Decisions, O4). Left: what a player built outside their own borders - a road
out to a quarry, a house standing apart - may others pull it down, as it is
inside nobody's borders? And when a city's borders grow over such things of
another player's, or up to them: whose are they then? Options: protected
wherever they stand (ownership by the thing, borders only for the land);
protected only inside borders, as the decision reads; protected for a while,
then anyone's (city-sim's doc has roads cut off "for a few game days").

### O5 - A lost private link

Until a login is linked, losing the link loses the profile. Is that fine for
now, with the game prompting the player to keep the link? One link on two
devices is one profile - meant to be shared only on purpose.

### O6 - Where the shared world is deployed _blocks M1-M5_

The code side is decided: the engine is transport-agnostic and the host is
an adapter (INTENT.md, Decisions). What is left is where it runs: today
city-sim's Worker, importing city-sim's `Game`. Worlds are pluggable per game
(O1, decided), so whatever serves them serves several world instances, some
shared by games. Options: a world service of its own (its own deployment and
address) every game connects to; inside each game's deployment, as now; one
per world.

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
`shared/` libraries (`replica`, `shares`, `interest`, `schedule`). Settle:
which of it moves into the engine, which into `shared/`, what stays
isometrica's; the contract a transport fulfils (messages and bytes in and
out, connect, close, errors, back-pressure) and a host (in the page, a
worker, remote); which transports ship with the engine as web standards
(in-memory for tests, `postMessage`, a WebSocket client) and which are
always adapters outside it (Cloudflare, a Node server, a tunnel); where the
server's identity of a connection comes from (R5). The engine's own design
already points this way (`engine/docs/world.md`, Threads: "the same
protocol - `postMessage` to a worker, or the network to a server"; Saving,
sending, deciding). The engine's facts to fit: AMD sources built by r.js,
no tests of its own, no import of `shared/` yet.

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

### R7 - The first host adapter at scale

Whatever O6 picks, behind the engine's host contract (R0). For Durable
Objects, today's: WebSocket hibernation, alarms to wake a share, what a
player playing costs a month, limits per address and per profile - and what
another host (a Node server, a tunnel) would need of the same contract.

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
in it (one game's catalogue or several), its rules; who creates one and
hands it over (the game, its deployment); how a game names the world it
joins; how an offline world on a worker is one more instance (O2).

### R10 - Borders the server can check _blocks M1-M5_

A player cannot affect anything inside another city's borders (O4,
decided), but a border exists only on screen: city-sim's client works out a
city's area to draw it (`city-sim/src/client/cityarea.js`, from the core's
`CityRoads.AREA`); the core keeps none ("there are no borders",
`core/city.js:298`; old saves' bought land, `data.area`, dropped at
`:1450`). Settle: the border as the world's own state, kept by region and
checked by the server; how it grows and what happens where two meet; what
"affect" covers - build, clear, demolish, terraform, a fire spreading, a
blast's reach, a bulldozer crew crossing, a road joined to it; and which of
it is the engine's hook, isometrica's rule, or a game's (O9).
