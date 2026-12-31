---
name: world-sync
description: The libraries that keep a world the same on many machines - world-sync/replica (Writer, Reader, Replica, Table, Published), world-sync/shares (Shares, Cover, Feed, Follower, Owners), world-sync/interest (observers, rings, levels), world-sync/schedule (Clock, Scheduler). Load before using or changing any of them.
---

# world-sync's libraries

Each is `packages/world-sync/<lib>/index.js` with its `.test.js` and
`.bench.js`; run both after any change. They keep the rules of shared's
(skill `world` there, Rules they all keep) and stand on its `typed`. The
design is `packages/engine/docs/world.md`.

## replica

- A frame: a header (its length, how many records, the version it goes on
  top of - -1 for a snapshot - and the one it makes), then records, each
  a kind (16 bits), how many numbers (Float64, 65535 at most) and bytes,
  padded to 8 with zeros: the same records are the same bytes, whatever the
  writer held before. Little-endian through a DataView, so a frame reads the same
  anywhere it is posted or sent.
- `Writer(capacity)`: `begin(from)`, `record(kind, nums, n, bytes)`,
  `text(kind, nums, n, string)` (UTF-8, `encodeInto`), `end(to)` -> a view
  of its own buffer, good till the next `begin`; `copy()` -> an ArrayBuffer
  to transfer. Its buffer grows by doubling and is kept: numbers-only
  records make nothing.
- `Reader()`: `open(bytes)` -> to; `next()` -> kind or -1, then `nums` (its
  own Float64Array, kept), `n`, `length`, `bytes()`, `text()`.
- `Replica()`: `accept(reader)` - a snapshot always, else only a frame from
  the version it has; one missed leaves it `stale` (it wants a snapshot).
- `Table(fields, rows)`: Float64 columns; `set` marks a row changed once
  however often it is set (NaN no change from NaN); `snapshot` / `changes`
  write rows [row, fields...] as records, `apply` takes one onto a copy.
- `Published(bytes, shared)` / `Published.on(buffer)`: three copies traded
  with `Atomics.exchange` (the one between, and a bit for "published
  since"): the writer writes the copy it holds and publishes it, the reader
  takes the last one published whole; neither waits, nor sees one half
  written. Each copy keeps its length and version.
- Tested: records given back as written, the same from a copy as from the
  view, nothing made a frame once grown; a snapshot and the changes after
  it the same table, frames lost on the way and a snapshot again;
  Published read by the main thread while a worker_thread publishes
  200,000 copies. Benchmarked beside JSON and structuredClone.
- Used by isometrica's local server (its skill `buildings`, server.md): the
  frames, their versions and a Table of the digest a copy is checked by.

## shares

A world cut into shares for servers, and what goes between them and their
copies. Nothing of a world in it: regions are a Quadtree's keys, agents
numbers.

- `Shares(tree, up)`: a share is the node `up` levels over a region (the
  tree's deepest level) - `shareOf(region)` (-1 for what is no region),
  `index(share)` (its cell along its level: unique, to count names apart
  by), `regionsOf(share, out)`, `level`, `across`.
- `Cover(shares, least)`: an observer's shares, from interest's changes -
  `change(region, from, to)` counts the regions of a share at `least` or
  above; `take(added, removed)` pushes the shares come and gone since (one
  come and gone again in neither); `has`, `count`. NumMaps and a List.
- `Feed(most)`: a share's last whole copy (`rebase(base)`) and its frames
  since (`push`), for a copy coming in late or one that missed a version;
  `due` once they come to more than `most` bytes (1 MB).
- `Follower(delay)`: frames played `delay` ms after they came, in order
  (`push(item, now)`, `take(now, play)`, `clear`) - a copy a little behind.
- `Owners()`: who owns each agent as it is handed over - `place`,
  `release(agent, from, to)` (only by its owner, not on its way),
  `adopt(agent, to)` (only by the one it is on its way to), `remove`,
  `ownerOf` (the one it is on its way to, while it is), `isMoving`; `count`,
  `moving`. Never two owners, never none.
- Tested: shares as the tree's parents, every region of one in it; Cover
  against a Set of every region's share on seeded random changes; Owners
  on seeded random walks, refusing what is not its owner's. Benchmarked:
  Cover with 20 of 400 regions changed a step against a Set of every
  region's share and its difference (0.002 ms against 0.024), 50 agents
  handed over a step, a Follower's frame.
- Used by isometrica's world in shares (its skill `buildings`, shares.md).

## interest

- `Interest(partition, { rings, hold, keepAlive })`: `partition` is anything
  with `within(box, out)` and `bounds(key, out)` - a Grid as it is, a
  Quadtree with its level bound in. Observers are boxes (`observer()`,
  `look`, `forget`); `update(t)` once a frame, after they have looked, then
  `changes.key/from/to[0..count)`.
- Levels `UNLOADED < KEEP < COARSE < NEAR < VIEW`. Distance is the gap
  between a region's box and the observer's, the larger of x and z (a box
  grown by d). A ring is entered at `enter` and left only beyond `leave`.
  Up at once; down after `hold`, never below KEEP; KEEP is let go of after
  `keepAlive`. One step down an update at most.
- Cost: what is within the widest ring of an observer is looked at every
  update; what has left it is never looked at again, only timed (a heap of
  when each falls due, checked against the region's own `due` so old
  entries are skipped). Asked a hair wider than the reach, as cells are
  half-open.
- Tested against looking at every region of a bounded world every update,
  observers wandering and jumping, with three sets of times.
- Not yet: raising a region for a record whose reach takes it in (the
  design's Reach) - for when the first system has records.

## schedule

- `Clock(step, maxSteps)`: `advance(dt)` gives the fixed steps to take;
  `alpha` is how far to the next, for drawing in between. A hair of
  tolerance so sums of frames do not lose a step.
- `Scheduler({ period, budget, late, now })`: regions by key, each with a
  tier (`FULL`, `COARSE`; `DORMANT` takes it out) and a priority (smaller is
  nearer). `full(dt)` steps every full region with every system. `coarse(t)`
  runs the coarse regions due, the long overdue (`late` periods) first, then
  nearest first, until `budget` ms is spent - always at least one. A region
  coming in coarse gets its first turn spread over the period by a hash of
  its key. Runs go by handle, so a region removed mid-run is skipped.
  `stats.time` / `stats.runs` are `[system * TIERS + tier]`.
