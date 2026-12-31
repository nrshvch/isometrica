# world-sync - a world kept the same on many machines

Four libraries, imported as `world-sync/<lib>`, laid out as shared's are
(`packages/shared/CLAUDE.md`, A library): `index.js`, its unit tests, its
benchmark. Imports `shared` alone (`npm run lint` fails otherwise).

- `replica` - a copy kept equal from another thread or a server: Writer and
  Reader (frames of records, numbers and bytes, in one ArrayBuffer),
  Replica (versions: a frame on top of the one a copy has, or a snapshot),
  Table (rows whose changes go into frames), Published (the last whole copy,
  through a SharedArrayBuffer and Atomics).
- `shares` - a world cut into shares for servers: Shares (a quadtree node
  over the regions), Cover (an observer's shares from its rings), Feed (a
  base and the frames since), Follower (frames played a little behind),
  Owners (an agent handed over, owned by exactly one).
- `interest` - observers and their rings: a level a region (view, near,
  coarse, keep, unloaded), up at once, down after a while, what changed.
- `schedule` - Clock (fixed steps, alpha between) and Scheduler (systems
  over regions by tier: full every step, coarse nearest first within a
  budget, counted by system and tier).

How each works, and the rules they keep: skill `world-sync`
(`.claude/skills/world-sync/`).

## What it promises

- The same records are the same bytes, whatever was written before; a copy
  takes a frame only on top of the version it has, or a snapshot.
- An agent handed from share to share has one owner, never two, never none.
- It knows no world: regions are numbers, records are numbers and bytes.
- It knows no transport: frames are bytes, and whoever has them sends them - a
  worker, a socket.

What uses it: isometrica's `core/{server,mirror,share,sharehub,shareclient}.js`
and `core/persistence/regions.js`, and its traffic (`view/traffic/`), by region
and tier.

What is to come - a transport's interface, the authority, entities - is the
multiplayer program's (root skill `multiplayer`), not begun.

## Commands (here, or `-w world-sync`)

- `npm test`, `npm run bench`.
