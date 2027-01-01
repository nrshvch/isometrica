# server - the world's server

A city's world kept and moved on by a server, a Durable Object a share of it,
for the pages that play in it (`?server=on`). On Cloudflare Workers, run
locally only: **never deployed** - no workflow, no address; keep it so.

- `src/index.js` - the Worker: `/api/worlds/*` here, all else handed to the
  game's Worker. `src/shares.js` - `WorldShare`, a share's Durable Object.
- `wrangler.jsonc` - its bindings: what it needs of the game (the saved city,
  the page) is bound to the game's Worker, never imported.
- `tools/graphtest.mjs` - its modules, held to what a server may have;
  `tools/servertest.mjs` - two pages and a node client against it.

Its `src` imports `city-sim-rules` (the world's options and how it is made), `isometrica`,
`world-sync`, `shared` and `cloudflare:workers` alone: no view, no three,
nothing of an app or of node (`npm run lint` fails otherwise). How a share of a world works is isometrica's (skill `buildings`,
shares.md); what the server is to become is the multiplayer program's (root
skill `multiplayer`).

## Must hold

- The names it keeps things under (`<city>:<share>`, `<city>:home`, `header`,
  `region:<key>`, `first`) and its messages: a page and a stored share know
  them.

## Commands (the same at the root)

- `npm run dev:shares` - the game built and both Workers run together,
  http://localhost:8787, `/?server=on`.
- `npm test` - what the server is made of, all the way down: no view, no three,
  not the ground's mesher (`tools/graphtest.mjs`; a second, in the root's
  `npm test`).
- `npm run test:server` - the same built and served by itself on a free port,
  its storage thrown away after, and tried with three pages and a client from
  node (`-- http://localhost:8787` against `dev:shares`). In CI. What it
  prints as `known wrong` is so today: skill `server`, Known wrong.
- `npx wrangler deploy --dry-run` here - its bundle, its size.

## Skills (`.claude/skills/`)

- `server` - a share's life, its messages, the bindings, trying it.
