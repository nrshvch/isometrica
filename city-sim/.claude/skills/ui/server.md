# The world on the server: a Durable Object a share

city-sim's side of isometrica's world in shares (isometrica's skill
`buildings`, shares.md): the server that keeps and moves on a share of a
city's world, how a page reaches it, and how to try it. Behind a flag and
an environment of its own - nothing of it is deployed, and the game plays
as before without `?server=on`.

## Where

- `worker/shares.js` - `WorldShare`, a Durable Object a share of a city:
  named `<city id>:<share>`, and `<city id>:home` the city's directory
  (`first`: the save every share of the city is cut from, the first given;
  `home`: the share the city is in). `handleShares` routes
  `/api/worlds/<city id>/shares/<share | home>` (a WebSocket) to it.
- `worker/world.js` - the Worker of the "shares" environment: as
  `worker/index.js` (the build, `/api/cities`) and `/api/worlds/*`.
- `src/ui/session.js` - `?server=on`: isometrica's `client/host` OnServer,
  handed `Game.api + "/worlds"`; the city the page would have opened
  (`CityPersistence#pick`) is sent as the first save, and the page's world
  is opened as the server has it.
- `tools/servertest.mjs` - two pages and a node client against it.

## A share's server

- Opened on the first message or call: its rows from its storage
  (`header`, `region:<key>` = `<version>:<base64 frame>`, isometrica's
  rows), or, the first time, cut from the city's first save - the saves
  server's (`CITY_SAVES`), or the page's - kept by the directory so that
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

## wrangler.jsonc

`env.shares`: Worker "shares", `main` `worker/world.js`, no address
(`workers_dev` off, no routes, no previews), `CITY_SAVES` and
`WORLD_SHARES` bound, migrations `v1` CitySaves and `v2` WorldShare, rate
limit namespace 1003 - all its own: the workflow deploys the top level
(`--env=`) and `production`, never `shares`. The top level gained only
`alias` `events` → the engine's (isometrica's core imports the engine's
`events`, which esbuild would otherwise leave to node's); the top level's
and production's bundles and bindings are the same as before
(`wrangler deploy --dry-run`).

Deploying it would be `wrangler deploy --env shares`: a new Worker
"shares", with a CitySaves and a WorldShare namespace of its own (saves
apart from dev's and production's), reachable at no address until a route
is given.

## Trying it

- `npm run dev:shares` - built and served by the Worker run locally
  (`wrangler dev --env shares --local`, http://localhost:8787); open
  `/?server=on`, and the same city's address with `?server=on` in another
  profile.
- `npm run test:server` (with `dev:shares` running) - two fresh pages on
  one city each build a road and see the other's; a third, after both
  left, finds both; from node, ground cleared over a share's edge, the
  bulldozers handed from one Durable Object to the next.

## Not yet

- Saves: the page's copy saves nothing and the saves server is not told -
  the share keeps the city. A city played on the server and then without
  the flag opens what the page had.
- Who may connect, rate limits on the sockets, a share asleep that wakes
  for an alarm, a page connecting again when its socket goes: none yet.
