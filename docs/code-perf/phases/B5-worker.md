# 04 - the worker's thread

**Why.** Untouched ground and its trees are meshed on a worker, Terragen's
blocks and the relief's shadow worked out there. Its garbage stops no frame,
but its pace is how soon ground comes under a moving camera, and its
processor is the battery's.

**Whose.** `packages/isometrica-view/src/view3d/{world.worker,remote}.js`
and what the worker runs of phase 01's files, `packages/terragen/src`,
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

**Held by.** As phase 01, and `test:pan3d -- --brief` (what goes by the
worker's pace is told there alone).

**Done when.** The worker's bytes and ms a chunk are in the ledger before
and after, and a chunk's working room is made once a worker.
