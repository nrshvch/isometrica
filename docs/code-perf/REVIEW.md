# The review: the first session's conclusions checked

2027-01-02, by an agent that wrote none of the program, asked to find what
was wrong, unproven, out of order or missing. Measured at `b2391be`, seed
9, Chromium headless with software GL, the dev server (React's share is
inflated), four cores. Its scripts and their outputs:
`tools/code-perf/review/` (`out/`). What it changed in the program is in
`STATE.md`'s log.

## 1. What the long frames are made of

The game driven in real time, a camera's step a frame, a Chrome trace with
V8's profiler in it (`trace.mjs`, `analyse.mjs`). A frame's task here is
130-210 ms, 98% of it `Commit` - the page waiting for the GPU process,
software GL's own - taken out of every task below: script, collections and
the GL calls are left.

| scene                    | script ms a frame | tasks over 16 / 50 ms | worst | collections young+old, longest | the worker busy, its worst task |
| ------------------------ | ----------------: | --------------------: | ----: | ------------------------------ | ------------------------------- |
| rest, 120 frames         |               3.1 |                 1 / 0 |  19.5 | 7+1, 16.6 ms                   | 0%                              |
| turn, 90                 |               3.1 |                 0 / 0 |     9 | 8+1, 4.3 ms                    | 1%                              |
| pan near, 120            |               7.4 |                 4 / 0 |    31 | 25+6, 6.3 ms                   | 31%, 142 ms                     |
| zoom, 120                |               7.8 |                10 / 0 |    34 | 44+6, 5.2 ms                   | 24%, 194 ms                     |
| pan far, 100             |              10.6 |                 6 / 0 |    30 | 21+4, 9.1 ms                   | 46%, 203 ms                     |
| pan near, 4 times slower |              29.6 |               69 / 14 |   135 | 4+6, 19.1 ms                   | (not slowed)                    |
| pan far, 4 times slower  |              47.8 |              105 / 14 |   268 | 5+2, 21.3 ms                   |                                 |

Every frame is drawn in every scene, rest too: the cars and the day's
light move each frame.

Of the time in tasks over 16 ms, four times slower:

|                                                                            | pan near | pan far |
| -------------------------------------------------------------------------- | -------: | ------: |
| three.js's script                                                          |      39% |     36% |
| of it bounding volumes (`geometryOf` -> `computeBoundingSphere` and `Box`) |      27% |     20% |
| GL calls (`bufferData`, `texSubImage2D`)                                   |      13% |     13% |
| `view3d`'s own (`lot`, `celled`, `touched`, `apply`)                       |      14% |     11% |
| a stand-in's heights on the page (`stand` -> `roughOf` -> terragen)        |       1% |     14% |
| collections                                                                |       6% |      2% |
| the traffic                                                                |       4% |      2% |

- **Bounding volumes are the largest one thing**:
  `packages/engine/three/chunkbatch.js:47-48`, three's generic passes over
  every vertex of every chunk of ground and trees at every level, on the
  page's thread.
- **The worst frames** are a plant's model first built on the page (31 ms;
  135 at four times slower) and stand-ins with trees (268).
- **Old collections come of typed arrays made and dropped**, not of bytes a
  frame: at rest none in 19.5 s; with a 1 MB `Float32Array` made and
  dropped a frame, two (7.8 and 5.2 ms) in 20 s. While streaming, one every
  2-6 s, each freeing 1-4 MB of 20. (That the streamed ones have this cause
  is consistent with it, not proven.) `test:alloc3d`'s profiler does not
  count an `ArrayBuffer`'s bytes at all.
- **The start** (`load.mjs`): `makeEarth()` one task of 3.85 s on the page's
  thread (`session.js:443` -> `land/index.js:23`) and again on the worker
  (3.9 s); then 0.97 s (`attach`: the ground's skins 335 ms, the cars'
  textures) and 0.82 s (the first frame: `Buildings.build` -> `lookModels`
  -> `convert` 470 ms). About 15 s of a frozen page at four times slower:
  the longest freeze measured.
- **The worker**: panned far 46% busy, 104 tasks over 50 ms; 44% of its
  time `shared/detmath` (`exp` 24%), 29% terragen, collections 1.5%; panned
  near collections 4% and `shared/mesh`'s `room` 6%.
- **Held** (`heap.mjs`, `heap2.mjs`): 18 MB of heap but 46,689 objects
  (1.4 MB); 144 MB of typed arrays in 2,596 buffers - 35 MB geometry three
  keeps after upload, 26.5 the chunks kept, 12.6 the shadow's fields, 25
  terragen's world (again on the worker), 12.4 the writers' room.
- Software GL inflates the GL calls by an unknown factor and every script
  time somewhat; a shader compiled is probably longer on a real GPU. The
  GPU's own time: not tested.

## 2. A tile's number

Bytes a turn of a loop in Chromium, warmed, by the tile's row (`smi.mjs`,
`smi2.mjs`):

| what is done with `(y << 16) ^ x`                  | y < 16384 | 16384-32767 | 32768 on |
| -------------------------------------------------- | --------: | ----------: | -------: |
| handed to a function not put inline, or given back |         0 |          12 |       12 |
| `Set.has(t)`                                       |         0 |          12 |       12 |
| `Map.get(t)`, `Map.has(t)`                         |         0 |           0 |        0 |
| `obj[t]` on an `Object.create(null)`               |         0 |          12 |       36 |
| kept in a field that only ever held numbers        |         0 |           0 |        0 |
| kept in a field that also holds `null`             |         0 |          12 |       12 |
| `y * 65536 + x` (unsigned) asked of a Map          |         0 |          12 |       12 |
| x and y handed over, the number made inside        |         0 |           0 |        0 |

Node: nothing anywhere but the string past row 32767.

`touched` in the game's page (`touched-copy.mjs`; seed 9's camera is at row
30116): 24.5 bytes and 173 ns a tile as written; 0.3 and 34 at row 1000; a
copy asking Maps 12.3 and 76; a copy with no look in its loop 12.4 and 58 -
half is `terrain.anyBare`'s loop over a plain object, the other half a box
a tile for `byTile[idx]` and `Set.has`. Alone, with Maps for both: 0 bytes,
28 ns a tile.

## 3. The audit's findings

|       | claim                        | verdict                                                                                                              |
| ----- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1     | results are fresh arrays     | the count right (607); as the cause of what is left now, refuted: it is boxing, only `tileCorners` 30 KB is a result |
| 2     | functions made where used    | the count right (2,965); the cost not tested                                                                         |
| 3     | a thrashing cache            | not tested (fixed before); `oldtown.js`'s `KEEP = 4` still there, not looked at                                      |
| 4     | the world's data is objects  | true; its cost unproven - 0.1-0.5 ms a frame at a town, 1.4 MB                                                       |
| 5     | scratch made a call          | on the worker, yes (`room` 6%); elsewhere unproven                                                                   |
| 6     | work done again              | true and small as listed; missed: the world made twice, bounds by three passes, `touched` over empty stores          |
| 7     | fractions boxed across calls | confirmed (`noise2D` 55 KB of its own panned far)                                                                    |
| 8     | fields set late              | still so in 12 classes, 54 fields (`shapes.mjs`)                                                                     |
| 9, 10 | the tile's number            | refuted in part: above                                                                                               |
| 11    | one stream of chance         | true; not a matter of speed                                                                                          |
| 12    | nothing held the line        | true, and still so: below                                                                                            |

## 4. The numbers

`test:alloc3d` run again on the same code: rest 45-49 KB (the ledger 51-57),
new ground within 2%, **turn 57-74 KB from one command on one tree** - over
its budget twice in three: a phase of 32 frames is too short to hold. Old
collections of 10-14 ms come once or twice a phase whether it allocates 48
KB a frame or 611.

Bytes a frame finds hot code that got worse. It does not order work: it
sees no typed array, no time, no worker, no arrival, no start, nothing
held. Beside it: the script's ms a frame on the page's thread at four times
slower and its tasks over 16 and 50 ms; old collections and their longest;
typed arrays' bytes made a frame and MB held; the worker's ms a chunk; the
longest task of the start; frame times on the real GPU.

## 5. The standard, and what holds it

Functions of the repository run once a frame or more, by V8's coverage
(`reach.mjs`):

| scene    | run a frame | marked `@hot` | run 20 times a frame, marked | calls that land in marked ones |
| -------- | ----------: | ------------: | ---------------------------: | -----------------------------: |
| rest     |         283 |      79 (28%) |                    37 of 115 |                            12% |
| pan near |         497 |     136 (27%) |                    76 of 227 |                            31% |
| zoom     |         504 |     135 (27%) |                    86 of 267 |                            45% |

`packages/shared` has one or none of its 37-79 marked (`squeeze` 1,773
calls a frame), `world-sync` none of 12-15; `Buildings.get`, with
`arguments.length` in it, runs 1,265 times a frame unmarked.

A mark asked of the writer holds nothing a later session forgets to mark,
and the rule follows no call into another file: of 17 ways to go wrong in a
probe (`holes.js.txt`) it caught 4. What would hold: marks asked for by
coverage in CI (445 to add, 304 findings); every function checked in the
directories hot by what they are (about 1,200 findings; the whole
repository would be 11,410, `shared/gen` 4,395 of them - not worth it);
rules for fields set late, `arguments`, a Set or plain object by a tile,
`>>> 0` on a tile, a waiver over a loop; budgets on section 4's list.

Of the rules: 1, 3, 4, 5, 8, 9, 10, 12 sound; 6 wrong of a Map; 7's `>>> 0`
a trap; 2 without a cap holds 12 MB for good; 11 and scratch shared by a
module carry the risk of a wrong result (`terrain.js`'s `point` and
`cornersOut`). And the three kinds are drawn by how often code runs, where
a freeze is one call that took long, of any kind.

Where typed arrays by hand pay: the stores by tile; a chunk's buffers
pooled; the processor's copies of uploaded geometry let go. Not yet:
buildings, sites, works, responders in columns. Not: `shared/gen`'s boxes
(move their run instead). Never: React.

## 6. Not done by the review

The real GPU; a production build; Safari and Firefox (section 2 is V8's,
and an iPhone is not V8); the worker's heap; the tree before the program
(every "was"); a city's tick; a drag's cost; the server; `test:same3d`,
`play3d`, `pan3d`; whether bounds worked out on the worker are three's to
the bit; proof that the streamed old collections are the buffers'.
