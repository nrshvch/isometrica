# Where the code performance program stands

The program: `.claude/skills/code-perf/SKILL.md` (`/code-perf`). The
standard: `.claude/skills/code-perf/standard.md`. What was found:
`AUDIT.md`. What was measured: `LEDGER.md`.

**The program's branch:** `claude/busy-turing-j9id3j`, cut from
`claude/ground-3d` at `1c7bdae`. A phase is worked on a branch of its own cut
from it and comes back into it; when the owner merges the program's branch
elsewhere, this line is changed.

## The phases

In the order they are to be taken: what was measured to cost most first,
then what is not measured yet by how many players it reaches. A brief each
in `phases/`.

|     | phase                                                   | costs (measured)                                  | state                                                                    | branch        |
| --- | ------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ | ------------- |
| 00  | the tools and the standard                              | -                                                 | **done**                                                                 | the program's |
| 01  | the ground read and meshed on the page's thread         | 195-620 KB a frame over new ground (was 440-920)  | **a first pass in; open** - its brief says what is left, `touched` first |               |
| 02  | the traffic and the roads' rules                        | 8 KB a frame at rest (was 25)                     | **a first pass in; open** - its brief says what is left                  |               |
| 03  | the view's frame                                        | 7-20 KB a frame of its own, 9 KB of three's       | **mostly done**; its brief says what is left                             | the program's |
| 04  | the worker's thread                                     | not measured: the tool first                      | open                                                                     |               |
| 05  | what the world does by the clock (tick, economy, saves) | 2 KB a frame at a town; a city not measured       | open                                                                     |               |
| 06  | a model's first build, a chunk of buildings             | one freeze found and fixed; the rest not measured | open                                                                     |               |
| 07  | the player's tools and the overlays                     | not measured                                      | open                                                                     |               |
| 08  | a world on many machines (world-sync, shares, server)   | not measured                                      | open                                                                     |               |
| 09  | what runs once (a city generated, loading)              | not measured                                      | open                                                                     |               |
| 10  | holding the line (the budget in CI, the marks' reach)   | -                                                 | open; beside the others                                                  |               |

04-09 do not touch each other's files and can be taken by sessions side by
side. 01 and 04 share files (the ground's code runs on both threads): 04
after 01.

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
