---
name: server
description: The world's server (apps/server, Cloudflare, never deployed) - a share of a city's world a Durable Object, its directory, its messages, what it is handed of the game by bindings (the saved city, the game's page), wrangler dev of the two Workers together, test:server, and how the game reaches it (?server=on). Load before changing apps/server, or how a page plays on a server.
---

# The world on the server: a Durable Object a share

The server's side of isometrica's world in shares (isometrica's skill
`buildings`, shares.md): what keeps and moves on a share of a city's world,
how a page reaches it, and how to try it. A Worker of its own, never
deployed; the game plays as before without `?server=on`.

## Where

- `src/shares.js` - `WorldShare`, a Durable Object a share of a city:
  named `<city id>:<share>`, and `<city id>:home` the city's directory
  (`first`: the save every share of the city is cut from, the first given;
  `home`: the share the city is in). `handleShares` routes
  `/api/worlds/<city id>/shares/<share | home>` (a WebSocket) to it.
- `src/index.js` - the Worker: `/api/worlds/*` to `handleShares`, anything
  else to the game's own Worker (`GAME`).
- `packages/city-sim-rules` - the world's options (`worldOptions`) and how
  it is made (`/world` newWorld), the same the page starts its own with.
- The game's `apps/city-sim/src/ui/session.js` - `?server=on`: isometrica-view's `view/host` OnServer,
  handed `Game.api + "/worlds"`; the city the page would have opened
  (`CityPersistence#pick`) is sent as the first save, and the page's world
  is opened as the server has it.
- `tools/servertest.mjs` - two pages and a node client against it.

## A share's server

- Opened on the first message or call: its rows from its storage
  (`header`, `region:<key>` = `<version>:<base64 frame>`, isometrica's
  rows), or, the first time, cut from the city's first save - the game's
  saves server's (`CITY_SAVES`), or the page's - kept by the directory so that
  every share is cut from the same one.
- Moved on by real time while anyone is connected or its bulldozers are
  out (`setInterval`, `STEP`); saved and let go of when neither (opened
  again from its storage, caught up by the time away). Rows written as the
  world saves them, only those changed.
- Frames kept since its base: 4 MB (`MOST`, an hour or so); past that it
  is opened again, and a page on it reloads (isometrica's shares.md).
- Messages in (JSON): `hello {seed}`, `command {n, text}`, `resync`. Out:
  `hello {who}`, `base {share, base, frames: n}` then the n frames since
  (binary), then every frame (binary).
- A command over its edge: the other shares' parts by a call to theirs
  (`part`), then its own, answered in its frame. A bulldozer at its edge:
  `adopt` called on the next share, put back here to be handed over again
  if that fails.

## What it is handed of the game

Nothing of the game is imported (`npm run lint` fails otherwise): it is bound
(`wrangler.jsonc`), both to the game's Worker "dev", whose code and settings
know nothing of it.

- `CITY_SAVES` - the game's Durable Objects of saves, by `script_name`: only
  `load()` is called, `{type, data}` or null.
- `GAME` - the game's Worker, a service: the page, its files and
  `/api/cities`, so that one address has all of it, with that Worker's own
  answers and limits.
- `WORLD_SHARES` - its own, `WorldShare`, migration `v1`.

The Worker is "shares", at no address (`workers_dev` off, no routes, no
previews), and no workflow deploys it. Deploying it would be `wrangler deploy`
here: it would read dev's saves; production's needs `script_name` and
`service` "prod" in an `env` of its own.

## Trying it

- `npm run dev:shares` (root, or here) - the game built, then both Workers run
  locally as one (`wrangler dev -c wrangler.jsonc -c
../city-sim/wrangler.jsonc --local`, http://localhost:8787, this one at the
  address; their storage in `apps/server/.wrangler`); open `/?server=on`, and
  the same city's address with `?server=on` in another profile.
- `npm run test:server` (`tools/servertest.mjs`) - builds the game and runs
  both Workers itself, `--local`, on a free port, with a storage of its own
  thrown away after; or, given an address, tries the server there. Two fresh
  pages on one city each build a road and see the other's; a third, after both
  left, finds both; from node, ground cleared over a share's edge, the
  bulldozers handed from one Durable Object to the next. Every wait has an end:
  it fails, it does not hang. About 100 s; seed 9's town, so that the pages have
  the same first town (Known wrong). A road is ordered where the page's
  ground and the server's both take one.

## Known wrong

Held by `test:server` as `known(...)`: green while it is so; put right, it
goes red, and the check is made one like the others.

- The server's world stands on the core's noise, the page's on Terragen's Earth
  (nothing here calls `useTerragen`): a road where the noise has water is
  refused by the share and stands on every page.
- An order for a tile that is none (-1) throws in the share's `command`, and
  whoever sent it is never answered.
- A new player at a city's address is not shown it: the game gives them a first
  town under that id (city-sim `src/ui/session.js` `nothingToComeBackTo`), and
  the page asks for the share _that_ town is in, not for `home`.
- A client of two shares never hears the answers of the one it joined first:
  each share counts who is connected by itself (`who`), and
  `core/shareclient.js` keeps the last it was told.
- A page's world moves itself on, a tick a second, till its base has come
  (`view/host.js` OnServer): its clock is a second or so ahead of the server's
  from then on, and every digest off by that alone. Printed, not held: it goes
  by how fast the machine is.

## Not yet

- Saves: the page's copy saves nothing and the saves server is not told -
  the share keeps the city. A city played on the server and then without
  the flag opens what the page had.
- Who may connect, rate limits on the sockets, a share asleep that wakes
  for an alarm, a page connecting again when its socket goes: none yet.
