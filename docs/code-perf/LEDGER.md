# The ledger: what was measured, and what each change did to it

`npm run test:alloc3d -- --brief`, seed 9, Chromium (software GL), bytes a
frame on the page's thread, the phase's mean; c = young collections in the
phase. A row a change that moved a number. The raw outputs are not kept:
run it again at the commit.

| at            | what                                                                                        |        rest |   pan slow |     pan near |      turn |         zoom |      pan far |
| ------------- | ------------------------------------------------------------------------------------------- | ----------: | ---------: | -----------: | --------: | -----------: | -----------: |
| `1c7bdae`     | before (not warmed)                                                                         | 345,952 c40 |    486,737 |      686,188 |   551,557 |    1,921,155 |    1,100,915 |
| `a2b4b9f`     | a farm's pens kept (not warmed)                                                             |     112,502 |            |              |           |              |              |
| `692faf5`     | the tool warms a phase up: the numbers from here on                                         |   80,790 c0 | 102,540 c1 | 250,620 c134 | 88,701 c1 | 605,457 c362 | 637,768 c210 |
| `6a8362d`     | pools' depth programs put, one upload range, the frame's closure                            |   65,762 c1 |            |              |           |              |              |
| phase 03      | `seenAt` by a typed scratch, the camera's timer re-armed, buildings' and felling's closures |             |  93,722 c0 |              |           |              |              |
| phases 01, 02 | the traffic's and the ground's first pass, all together                                     |   51,348 c1 |  63,255 c2 |  203,651 c57 | 48,395 c0 | 469,657 c285 | 617,453 c129 |

The same as shares of where it started, warmed (`692faf5`): rest 64%, pan
slow 62%, pan near 81%, turn 55%, zoom 78%, pan far 97%. Over new ground a
phase's bytes go with the worker's pace - how many chunks came in its
frames - so a function's own row is to be trusted before the phase's sum.

**The collections above are not the page's alone.** Till `e9dcd52` the tool
counted every thread's, the worker's among them: the c of the table is the
page and its worker together, and most of it over new ground was the
worker's. The page's thread alone, both trees by the one tool (2027-01-02;
bytes a frame, young + old collections, the longest pause):

| at        |               rest |           pan slow |           pan near |               turn |               zoom |            pan far |
| --------- | -----------------: | -----------------: | -----------------: | -----------------: | -----------------: | -----------------: |
| `1c7bdae` | 305,241 0+3 15.6ms | 436,691 1+1 12.7ms | 437,017 0+2 20.5ms | 500,292 1+1 13.7ms | 923,763 2+1 21.4ms | 673,355 0+2 27.1ms |
| `e9dcd52` |   56,996 0+1 7.3ms |  66,418 2+1 11.1ms | 194,775 2+2 15.5ms |  59,753 1+1 11.9ms | 467,826 5+1 16.3ms | 622,713 2+2 14.4ms |

So the bytes are down to 19%, 15%, 45%, 12%, 51% and 92% of what they were,
and the page's thread collects a handful of times a phase either way: a
pause there is 7-27 ms, once or twice in 32-60 frames. What a freeze is made
of beyond that - the worker's collections, a chunk's upload, a program
compiled - this tool does not tell; the review did (REVIEW.md), and phase T1 makes it a tool.

Headless, by the agents' own harnesses (node, not kept in the repository):
the traffic and the tick for 106 cars 189,305 -> 22,696 bytes a frame, 1.70 ->
0.49 ms; a chunk looked over (`touched`) 52,116 -> 1,971 bytes; a chunk's
trees 4.0 -> 2.4 MB of heap and 13.1 -> 4.7 MB of buffers at level 0; a
height of the Earth 33 -> 16 KB.

**Time, not bytes** (the review's, 2027-01-02, `b2391be`; REVIEW.md, 1):
the script's ms a frame on the page's thread, the tasks over 16 / 50 ms, the
worst - rest 3.1, 1/0, 19.5; pan near 7.4, 4/0, 31; pan far 10.6, 6/0, 30;
four times slower pan near 29.6, 69/14, 135; pan far 47.8, 105/14, 268. The
start: one task of 3.85 s. Held: 144 MB of typed arrays. These are what the
phases of B are measured by from here on (phase T1 makes the tool).

What else was learnt:

- Of a frame at rest, about 19 KB is three.js's own and about 4.5 KB the
  held clock's (`addTimer`, `_callFirstTimer`: Playwright's, not the game's).
- 600 frames of warm-up give the same profile as 6000 (80.8 against 82.8 KB).
- `test:same3d` gives the same bytes on one tree run after run, cold or
  warm, once the page's clock stands still while it loads and three.js's
  ids have a stream of chance of their own; before either, it did not.
- `a2b4b9f`, `6a8362d` and phase 03's commit each draw the same bytes as
  `1c7bdae` at all eight stops.
