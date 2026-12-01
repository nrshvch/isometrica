# Multiplayer - open questions

What is not decided yet. **For the owner** (O): product choices, the program
lays out the options and asks (`/multiplayer decide`). **For the program**
(R): it researches and decides in the design with its reasons, and the owner
may overrule. A question answered leaves this file: the owner's answer goes
into `INTENT.md` Decisions, the program's into the design of its layer
(`engine/docs/multiplayer.md` or `isometrica/docs/multiplayer.md`).

_blocks M1-M5_ marks what M0 must settle.

## For the owner

### O1 - One world for every game, or a world per game? _blocks M1-M5_

"The idea of isometrica world is shared across them": one world that
city-sim's mayors and food-rider's couriers both play in, or each game its own
world(s) on the same machinery? Evidence: the clock is the game's today - a
tick is 5 game minutes in city-sim, 1 in food-rider (`Game.tick`) - and one
world needs one clock. Options: one world for all; a world per game, sharing
code; per game now, kept open for one later.

### O2 - What becomes of single player? _blocks M1-M5_

The game is offline-first (localStorage, the Service Worker, saves merged when
they clash); a shared world has the server as the authority. Options: single
player stays beside the shared world; everyone moves to the shared world;
single player only offline. And the cities players have now: brought into the
shared world at a free place, left private, or the player's choice.

### O3 - How many cities may a profile own? _blocks M1-M5_

city-sim's own doc says one player, one city (`city-sim/docs/multiplayer.md`).
Is that a city-sim rule over a world that allows any number, or the world's
rule?

### O4 - What may a player touch outside their own city? _blocks M1-M5_

Today the ground is nobody's ("there are no borders", `core/city.js:298`).
Options: wild land anywhere; only within some distance of their city (a
claim); nothing but their own city's things. And what is nobody's - trees,
roads left behind - may anyone clear it?

### O5 - A lost private link

Until a login is linked, losing the link loses the profile. Is that fine for
now, with the game prompting the player to keep the link? One link on two
devices is one profile - meant to be shared only on purpose.

### O6 - Where the shared world is deployed _blocks M1-M5_

The code side is decided: the engine is transport-agnostic and the host is
an adapter (INTENT.md, Decisions). What is left is where it runs: today
city-sim's Worker, importing city-sim's `Game`. Options: a world service of
its own (its own deployment and address) every game connects to; inside each
game's deployment, as now. Ties to O1.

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
