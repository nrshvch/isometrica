# 08 - a world on many machines

**Why.** A message and a tick on the server and on each client of a shared
world. Not deployed yet (`apps/server`), so last of what runs often.

**Whose.** `packages/world-sync/**`, `packages/isometrica/src/core/{share,
sharehub,shareclient,server,serve,mirror,msgsrv}.js`, `apps/server`,
`packages/isometrica-view/src/view/{host,feed}.js`.

**First: measure.** `test:shares` and `test:server` with the sampling
profiler: bytes and ms a message and a tick at three players.

**What to look for.** `world-sync` is typed (41 typed arrays in 36 KB) but
makes 68 functions in functions: one a replica or one a message? Messages
as text (`JSON.stringify`) or as bytes.

**Held by.** `npm test -w world-sync`, `test:shares`, `test:server`,
`npm run bench`.
