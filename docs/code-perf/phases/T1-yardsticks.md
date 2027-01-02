# T1 - the yardsticks

**Why first of all.** Bytes a frame is what the first session ordered its
work by, and it does not see what the freezes are made of: time on the
page's thread, a chunk's arrival, the start, typed arrays made and held,
the worker (REVIEW.md, 4). Every phase of B measures before and after by
what this phase makes.

**What there is.** The reviewer's scripts, as written, in
`tools/code-perf/review/` (their outputs of 2027-01-02 in `out/`):
`trace.mjs` + `analyse.mjs` (the game driven in real time, a Chrome trace
with V8's profiler: a thread's tasks by length, what the long ones are made
of, the wait for the GPU process taken out), `load.mjs` (the start),
`heap.mjs`, `heap2.mjs` (what is held: objects, typed arrays by who),
`reach.mjs` (A1), `smi.mjs`, `smi2.mjs`, `touched-copy.mjs` (REVIEW.md, 2).

**To do.**

1. `trace.mjs` + `analyse.mjs` made `npm run test:frames3d`
   (`apps/city-sim/tools/frames3d.mjs`), beside `alloc3d`: per phase, at
   `--slow=4` by default, the script's ms a frame (median, p95, worst), the
   tasks over 16 and over 50 ms, old collections and their longest, and the
   long tasks' time by function. `--prod` (the review measured the dev
   server: React's share is inflated). `--json`.
2. `alloc3d` to count typed arrays' bytes made a frame (the sampling
   profiler does not: `ArrayBuffer`s are outside the heap) and the MB held;
   its phases 200 frames or more - `turn` gave 57-74 KB run to run at 32,
   over its budget twice in three.
3. The worker: its ms a chunk, its tasks, in the same report.
4. The start: the longest task and the time to the first frame
   (`load.mjs`).
5. A budget of each in the tool, `--check`, a job in `checks.yml`.
6. The same numbers once on the real GPU (`/gpu-test`): software GL's wait
   is taken out here, its effect on the GL calls is not known.

**Done when.** `LEDGER.md` has a row of these for the tree as it stands, and
CI holds them.
