# Where the code performance program stands

The program: `.claude/skills/code-perf/SKILL.md` (`/code-perf`). The
standard: `.claude/skills/code-perf/standard.md`. What was found:
`AUDIT.md`. What was measured: `LEDGER.md`.

**The program's branch:** `claude/busy-turing-j9id3j`, cut from
`claude/ground-3d` at `1c7bdae`. A phase is worked on a branch of its own cut
from it and comes back into it; when the owner merges the program's branch
elsewhere, this line is changed.

## The phases

Reordered on 2027-01-02 by an independent review (`REVIEW.md`): the first
session ordered them by bytes allocated a frame, and that is not what the
long frames are made of. Three tracks; a brief each in `phases/`.

**T - the yardsticks.** Before anything of B.

|     | phase                      | why                                                                                                        | state                                                         |
| --- | -------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 00  | the tools and the standard | the lint rule, `alloc3d`, `same3d`, the scan                                                               | **done**                                                      |
| T1  | the yardsticks             | time on the page's thread, long tasks, buffers, held memory, the worker, the start - as tools with budgets | open; the reviewer's scripts are in `tools/code-perf/review/` |

**B - the bottlenecks**, by what was measured (the processor four times
slower, as a weak device's).

|     | phase                                  | costs (measured)                                                                                               | state                                                           |
| --- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| B1  | a chunk arriving, on the page's thread | panned: 69-105 tasks over 16 ms of 100-120 frames, 14 over 50, worst 135-268 ms; bounding volumes 20-27% of it | open; a first pass at its allocation is in (was 01)             |
| B2  | a model's first build                  | the worst frames of a pan (135 ms), 470 ms of the first frame                                                  | open                                                            |
| B3  | the start                              | one task of 3.85 s on the page's thread, the world made twice; about 15 s frozen at four times slower          | open                                                            |
| B4  | buffers made, kept and held            | an old collection of 5-21 ms every 2-6 s while streaming; 144 MB of typed arrays held                          | open                                                            |
| B5  | the worker's pace                      | 46% busy panned far, tasks to 203 ms; 44% `detmath`, 29% terragen                                              | open                                                            |
| B6  | the traffic                            | 0.5 ms a frame at rest; 8 KB a frame (was 25)                                                                  | a first pass in (was 02); open                                  |
| B7  | the view's frame                       | 3.1 ms of script a frame at rest; all drawn again every frame                                                  | mostly done (was 03); what is left is the GPU's and the owner's |
| B8  | the player's tools and the overlays    | not measured                                                                                                   | open: measure first                                             |
| B9  | world-sync and the server              | not measured                                                                                                   | open: measure first                                             |

**A - the standard held**, so that a later session writes to it at once.

|     | phase                                          | what                                                                                                                             | state                        |
| --- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| A1  | the marks asked for by measurement, five rules | 27% of what a frame runs is marked; 445 marks, 304 findings; 54 fields set late                                                  | open                         |
| A2  | hot by directory                               | every function of the hot directories checked, `@cold` the exception: about 1,200 findings                                       | open; after A1's rules       |
| A3  | the stores by tile                             | typed grids by chunk for `byTile`, `_usedTiles`, `bareSince`, `clearedTiles`: `touched`'s 200 KB a frame and 173 -> 28 ns a tile | open; a save's shape changes |
| A4  | the world's things in columns                  | not shown to pay: 1.4 MB of objects, 0.1-0.5 ms a tick at a town                                                                 | open: measure a city first   |

T1 first. Then B1-B5 in order, A1 beside them (it touches the lint rule and
CI, not the game). A3 and B1 share `chunkmesh.touched` and the core's
stores: one after the other. B1 and B5 share the ground's code on both
threads: B5 after B1. B3 and B4 both move the world's fields: B3 first.

## What the owner decided

- **2027-01-02.** Two tasks, apart. One: the code to a standard close to
  low-level, memory managed by hand in typed arrays wherever it can be, held
  by mechanical checks, so that a later session writes it so at once. Two:
  the bottlenecks, by any means: a high frame rate, no freeze, a phone's
  battery spared, a weak device served - nothing drawn differently, no frame
  rate or resolution cut.
- **2027-01-02.** What a person finds easy to read is not a limit on the
  standard: the code is worked on by sessions, not read by people. The
  limits left are gain and the risk of a wrong result. (`standard.md` still says "what reads best" of cold code and
  "costs the reading" in rule 11: to be rewritten with the review's
  findings.)

- **2027-01-02.** Old saves are not to be kept: a save's shape and a
  message's may change, no migration owed. So a tile's number may be
  another (audit, 9 and 10 - no longer a question for the owner), and the
  world's stores by tile (`buildings.byTile` and `held`, `terrain.bareSince`)
  may be typed.

## The log

- **2027-01-01, the first session.** The owner's ask: the code to one
  standard that spares memory and the processor, held mechanically; the
  micro-freezes since the ground went 3D. Measured first (`test:alloc3d`
  written for it): at rest 346 KB a frame and 40 young collections in 60
  frames. Found and fixed the one freeze: a farm's pens read from a house
  painted anew, 12 MB every 700 ms (`a2b4b9f`). Wrote `hot/no-alloc`
  (`2824835`), the view's frame to the standard (`6a8362d` and after),
  `test:same3d`, the scan, this program. At rest now 66 KB a frame, one
  collection; of it 19 KB three.js's own and 25 KB the traffic's (phase 02).
  Phases 01 and 02 had a first pass each by an agent on a worktree of this
  session, merged here: at rest 51 KB a frame now, a turn 48 KB and no
  collection, new ground 200-620 KB (the ledger). The game's pictures at six
  stops are the bytes they were at `1c7bdae` after all of it. Two things
  found on the way are the next to do: a chunk's every tile asked by its
  number, which Chrome boxes (phase 01's brief; audit, 9), and the way
  points' two shapes (phase 02's).
- **2027-01-02, the same session, stopped by the owner for the day.** An
  agent that wrote none of it checked the whole change: no behaviour
  changed; three holes in `hot/no-alloc`, the tool's collections counted
  the worker's too, the scan blind from a worktree - all put right
  (`e9dcd52`), the ledger's numbers measured again on both trees by the one
  tool. `same3d` has an evening and a night now. Run on the merged tree and
  passed: lint, format, `npm test`, `test:3d`, `test:contract`,
  `test:pan3d -- --brief`, `test:traffic`, `core`, `cities`, `shares`,
  `earth`, `alone`, `deploys`, `test:same3d` against `1c7bdae`. Not run:
  `test:play3d`, the GPU runner. Nothing is in hand: any phase may be taken.
- **2027-01-02, the plan reviewed.** An agent that wrote none of it checked
  the conclusions (`REVIEW.md`): the long frames are a chunk's arrival and
  the start, not collections; bytes a frame is no yardstick to order by; the
  marks hold a quarter of what a frame runs; a tile's number need not
  change, the stores that box it must. The phases reordered and renamed
  (01 -> B1, 02 -> B6, 03 -> B7, 04 -> B5, 05 -> A4, 06 -> B2, 09 -> B3,
  10 -> A1; new T1, B4, A2, A3), the standard's rules 2, 6, 7 and 11 put
  right and a fourth line added: no call on the page's thread over a
  budget of ms.
