# A3 - the stores by tile

**Why.** What is kept by a tile's number in a plain object or a Set boxes
the number in Chrome at every look, and a string with it past row 32767
(REVIEW.md, 2): `buildings.byTile` (39 uses, 5 files), `ambient._usedTiles`
(7, 1), `terrain.bareSince` (12, 2), `clearedTiles` (13, 5). It is
`chunkmesh.touched`'s 200 KB a frame panned far - half of it
`terrain.anyBare`'s own loop over an empty store - and 173 ns a tile where
a copy asking Maps takes 28.

**To do.** Each a typed grid by chunk with a count of what is in it, so
that "anything here?" is one read (`shared/typed`, `shared/spatial`: look
before writing; `NumMap` is there and used nowhere); a Map where a grid
does not fit. The tile's number stays `(y << 16) ^ x`: an int32 is the
right key for a Map and an `Int32Array`; never `>>> 0` on it. A save's
shape changes with it: old saves are not kept (STATE.md), but the world is
still the same on every machine - `test:core`, `test:shares`, `test:server`
re-pinned once, knowingly.

**Done when.** `touched` a tenth of its time a chunk and no bytes, in the
game at the camera's row (`tools/code-perf/review/touched-copy.mjs`);
the rule of A1 (no Set, no plain object by a tile in core) on.
