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

|     | phase                                                   | costs (measured)                                                | state                                        | branch                                       |
| --- | ------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------- |
| 00  | the tools and the standard                              | -                                                               | **done**                                     | the program's                                |
| 01  | the ground read and meshed on the page's thread         | 250-640 KB a frame over new ground, 130-360 collections a phase | **in hand** (2027-01-01)                     | a worktree of the first session; see the log |
| 02  | the traffic and the roads' rules                        | 25-49 KB a frame, always                                        | **in hand** (2027-01-01)                     | a worktree of the first session; see the log |
| 03  | the view's frame                                        | 7-20 KB a frame of its own, 9 KB of three's                     | **mostly done**; its brief says what is left | the program's                                |
| 04  | the worker's thread                                     | not measured: the tool first                                    | open                                         |                                              |
| 05  | what the world does by the clock (tick, economy, saves) | 2 KB a frame at a town; a city not measured                     | open                                         |                                              |
| 06  | a model's first build, a chunk of buildings             | one freeze found and fixed; the rest not measured               | open                                         |                                              |
| 07  | the player's tools and the overlays                     | not measured                                                    | open                                         |                                              |
| 08  | a world on many machines (world-sync, shares, server)   | not measured                                                    | open                                         |                                              |
| 09  | what runs once (a city generated, loading)              | not measured                                                    | open                                         |                                              |
| 10  | holding the line (the budget in CI, the marks' reach)   | -                                                               | open; beside the others                      |                                              |

04-09 do not touch each other's files and can be taken by sessions side by
side. 01 and 04 share files (the ground's code runs on both threads): 04
after 01.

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
  Phases 01 and 02 were started by two agents on worktrees of this session:
  what they brought back is in the ledger below this line once merged.
