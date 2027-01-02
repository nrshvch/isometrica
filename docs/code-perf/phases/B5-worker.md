# B5 - the worker's pace

**The first brief's premise was wrong.** The worker's cost is arithmetic,
not garbage (REVIEW.md, 1): panned far it is 46% busy, 104 tasks over
50 ms, the worst 203 ms; 44% of its time `shared/detmath` (`exp` alone
24%), 29% terragen (`fbm`, drainage), collections 1.5-4%, the mesh writer
grown (`shared/mesh` `room`) 6% panned near.

**To do.** Heights asked twice found first (`chunkOf`, `treesOf`,
`heightsOf` each ask `height`); then `detmath`'s `exp` where its result is
used (a table, or fewer calls - the world's heights are pinned by hash, so
to the bit); then more than one worker. Its heap and what it allocates by
function are not measured yet.

**Done when.** Ground comes sooner under a moving camera (`test:pan3d`'s
stand-ins and holes), the worker's ms a chunk in the ledger and down.

## The brief as first written (2027-01-01)

**Why.** Untouched ground and its trees are meshed on a worker, Terragen's
blocks and the relief's shadow worked out there. Its garbage stops no frame,
but its pace is how soon ground comes under a moving camera, and its
processor is the battery's.

**Whose.** `packages/isometrica-view/src/view3d/{world.worker,remote}.js`
and what the worker runs of phase B1's files, `packages/terragen/src`,
`packages/ground/src/mesh.js`, `packages/shared/sunshade`; what is handed
between the threads (copied or transferred).

**First: measure.** `test:alloc3d` sees the page's thread alone. Give it the
worker: the same sampling profiler on the worker's target (CDP
`Target.setAutoAttach`, or Playwright's `page.workers()` and a session a
worker), bytes and ms a chunk made, by who allocated. Then the audit's
table for the worker, into `AUDIT.md`.

**What to look for.** Problem 1 and 5 a tile and a chunk; whether a chunk's
arrays cross as transferables or are copied (`postMessage` with a transfer
list); whether a message is one object of typed arrays or many small ones.

**Held by.** As phase B1, and `test:pan3d -- --brief` (what goes by the
worker's pace is told there alone).

**Done when.** The worker's bytes and ms a chunk are in the ledger before
and after, and a chunk's working room is made once a worker.
