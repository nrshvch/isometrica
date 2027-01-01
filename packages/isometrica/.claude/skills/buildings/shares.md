# The world in shares, on servers

Step 9 of `docs/world.md`: a city's world cut into shares, each kept and
moved on by a server of its own - commands in, frames out, as the local
server (server.md) - its regions saved a record a region (saves.md);
clients subscribed to the shares their rings take in, each a copy playing
a share's frames a little behind; a bulldozer that comes to a share's edge
handed to the next. Nothing here knows where it runs: in one thread
(`core/sharehub.js`, `npm run test:shares`) or a server a share
(`apps/server`'s Durable Object, its skill `server`). Behind a flag: the game runs in
the page as before unless city-sim is asked `?server=on`.

## Where

- `world-sync/shares` - `Shares` (a share is a quadtree node `up` levels over
  the regions), `Cover` (an observer's shares, from world-sync/interest's
  levels), `Feed` (a share's last base and the frames since), `Follower`
  (frames played `delay` ms after they came), `Owners` (who owns an agent
  as it is handed over). Its skill `world-sync`.
- `core/share.js` - `Share(key, options, make, now)`: a share's world (a `Logic`
  of its own, made as the game makes its: core.md) under a `core/server`, opened from its header and its rows
  (`open`), moved on (`run` - and the bulldozers to hand over), commands
  (`command`), frames (`flush`, kept in `feed`), opened again when they
  come to too much (`rebase`); `keep(batch)` hears its rows as they are
  saved. And `shareOfTile`, `worldOptions` (what a share's world and every
  copy of it are made with), `byShare` (a whole save by share), `plan` (a
  command by the shares it touches), `wholeSave` (any save of a city as the
  shares are cut from), `recordsOf` (a world's region records, to compare),
  `copyOf` (a copy opened from a base).
- `core/sharehub.js` - `ShareHub`: the shares of a world in one thread,
  stepped by the same real time, commands planned, bulldozers handed over
  (`Owners`), clients subscribed (hello, base, frame); `audit` (every
  bulldozer against its owner).
- `core/shareclient.js` - `ShareClient(options, make, send, delay)`: a copy a
  share subscribed to, from its base and the frames since, then its frames
  through a `Follower` (`DELAY`, 100 ms); a version missed asks for the
  base again (`resync`); commands to the share of their first tile.
- `view/host.js` `OnServer` - the page's world the copy of the share its
  city is in, over a WebSocket (`connect(opened)`: what
  `CityPersistence#pick` would have opened is the share's first save if it
  has none; a page with nothing of the city asks for `home`).
- `core/logic.js` (`owns`, name spaces), `core/works.js` (`held`,
  `release`, `adopt`; `clear` with `beyond` and `crew`), `core/commands.js`
  (`release`, `adopt`).

## A share

A node of the regions' quadtree four levels above them (`UP`): 16 by 16
regions, 384 tiles across - the size `docs/world.md` picked. Bigger than
the towns the game makes, so a city's buildings are nearly always in one
share (a city near an edge is the exception: Not yet); small enough that a
client's coarse ring (three to four regions out) takes in one to four of
them; 256 region records at most to a server's storage. Its key is the
quadtree's (level 8 of the regions' tree).

Its world is a `Logic` like any other, made by `make` with `worldOptions`:

- `owns(tile)` - its own tiles: a bulldozer does not drive on to another
  share's (`Works` holds it at the edge), and a site sweeps only its own.
- names counted apart: every 4^8th from the share's index (`Logic#name`),
  so no two shares give the same name.
- opened from the header and its own regions' records, put together
  (`assemble`): every share has the city (its header: money, research, who
  is coming), the buildings and ground of its own regions only.

A copy is opened from the share's base - what the share's world was opened
from, at the same real time - and plays every frame since (core/mirror):
the same world, as on a worker (server.md). A new base (`rebase`, when the
frames since come to 1 MB) is the share's world saved and opened again,
and every copy with it.

## Commands

`plan(c)`: in the share of its tile; a `clear` or `terraform` over a
share's edge in each share its tiles are in, the share of the first tile
last - the others' `clear` with `crew: false`, the last with `beyond` the
tiles they cleared, so that it crews the whole stretch (`Works#clear`:
those tiles wait there only while the crews are made). The answer is the
last part's, in that share's frame, under the client's id (who × 2^20 +
its count). `release` and `adopt` come from no client.

## Handing over

A bulldozer is its share's while its next tile is: one whose next tile is
another share's stands at the edge (`Works#held`) and is let go of there
(`release`, a command in that share's frame, so every copy lets it go too),
then taken on by the share of that tile (`adopt`, a command in its frame),
stepped from that share's clock. The hub moves it in the same step; between
two servers it is a call from one to the other (and back to where it was,
to be handed over again, if that fails). `Owners` says who owns each at
every moment - one share, or the one it is on its way to; `test:shares`
checks every frame that none is in two shares, none in a share not its
owner, none lost.

Where it is does not decide: a bulldozer coming out of its dust a tile
across the edge, or shoving there, is still the share's whose tile it is
working; it is saved in that share's record of the region it is over (a
share may keep a record of a neighbour's region for it).

## Must hold

- A share's world changes only by its server, as server.md's.
- What a share keeps is its records: `recordsOf` its world, region by
  region, is what every copy of it comes to, to the byte
  (`npm run test:shares`).
- A client is subscribed to a share while any region of it is in its
  coarse ring (`Cover`, world-sync/interest COARSE).

## Measuring

`npm run test:shares` (city-sim-rules' `tools/sharetest.mjs`): a generated town cut into
shares in one thread, two clients looking at different parts (one over
the share's edge), commands from both, a frame lost and a share opened
again on the way, wooded ground cleared over an edge - twice, the same.
`-- --earth`: on Terragen's Earth, the shares and the copies alike.
The Durable Object in the browser: `npm run test:server`
(`apps/server`, its skill `server`).

## Not yet

- A city in more than one share: every share's world has the city, but its
  money, research and people are each share's own - what is done in
  another share is paid for there, and the game shows the city's share's.
  Summing a city's totals up the tree is still to come.
- The page draws one share's world (its city's); the ground of a share
  next to it is the noise's, not what was done to it there, and the
  corners of tiles on a share's edge (grid points) are each share's own.
- A building whose footprint is over a share's edge is put up in the share
  of its tile, its ground swept only there.
- Copies play every step, as on a worker; frames of state by region are
  still to come. A copy's page cannot open a share again in the same world:
  a new base for it reloads the page.
- Cars are the client's still (agents.md); nothing of them goes over.
