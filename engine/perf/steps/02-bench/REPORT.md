# 02 - The counting context, the bench scenes, `npm run perf`, the baseline: adopt

`engine/perf/bench/`: a counting WebGL2 context (unknown calls throw), a bench
`Config.gl` in glview's shape, ten seeded scenes on a fake clock and rAF; the
engine's `counters.js` and `flags.js`; `shared/hash`. `npm run perf` takes
~12 s; two runs gave identical counts and hashes; `perf:check` gained
`perf:counts`.

| scene          | wake/s | frames/s | cull    | collects | draws | KB up | Mpx shaded | cover / z-rej | B alloc | U µs  |
| -------------- | ------ | -------- | ------- | -------- | ----- | ----- | ---------- | ------------- | ------- | ----- |
| still-10k      | 60     | 30       | 10 001  | 3 520    | 6     | 330   | 7.6        | 2.87 / 65%    | 2 945   | 611   |
| still-10k-h120 | 120    | 30       | 10 001  | 3 520    | 6     | 330   | 7.6        | 2.87 / 65%    | 965     | 632   |
| pan-10k        | 60     | 30       | 10 001  | 3 391    | 6     | 318   | 7.3        | 2.80 / 64%    | 4 708   | 666   |
| movers-10k-1k  | 60     | 30       | 10 001  | 3 517    | 6     | 330   | 7.6        | 2.87 / 65%    | 519     | 834   |
| anim-10k-1k    | 60     | 30       | 10 001  | 3 435    | 6     | 322   | 7.4        | 2.79 / 64%    | 318     | 750   |
| churn-10k-100  | 60     | 30       | 10 002  | 3 490    | 6     | 327   | 7.4        | 2.84 / 64%    | 7 506   | 818   |
| zoom-10k-z1    | 60     | 30       | 10 001  | 3 520    | 6     | 330   | 7.6        | 2.87 / 65%    | 487     | 632   |
| zoom-10k-z05   | 60     | 30       | 10 001  | 10 000   | 6     | 938   | 29.0       | 2.77 / 64%    | 455     | 2 300 |
| zoom-10k-z025  | 60     | 30       | 10 001  | 10 000   | 6     | 938   | 42.1       | 2.75 / 63%    | 349     | 2 347 |
| big-100k       | 60     | 30       | 100 001 | 14 127   | 6     | 1 324 | 29.1       | 9.72 / 90%    | 317     | 9 397 |

C and U, base config, this commit; per drawn frame. Cover: mean layers per
covered pixel; z-rej: share of sprite fragments a z-buffer would reject -
rect coverage, not alpha, so upper bounds; first frame counted.

- Cost model - confirmed: T1 (wakeups = H), T2 (30 frames/s while still), O1
  (cull visits = N; N/V 2.8 and 7.1), O2 (exactly 96 B × V re-uploaded, still
  or not), O3 (every sorted entry, every frame), O5 (100 removals: 6,340
  slots moved a frame), O7 (1k animations: 1k slot refreshes a frame), P0
  (backing 1.02 / 4.10 / 16.4 Mpx), P2 (overdraw ×2.9, ×9.7 at 100k).
  Contradicted: none. _Inferred_ from U: big-100k spends ~6 ms beyond its V -
  its cull is not "a slot read" cheap (~60 ns an object).
- Allocation: heapUsed after `gc()`, semi-space pinned at 256 MB, gc entries
  watched, least of 4 windows × 30 frames. Error: JIT adds up to ~2.5 KB
  (identical still-10k and zoom-10k-z1: 2,945 vs 487 B); pan and churn stand
  above it. Kept out of the exact diff. U: min of 16 runs × 8 frames; ±10-16%
  across processes.
- Drawbacks met: the sink draws 6 calls, not isometrica's 8-16 (no ground
  map, stamp, shine, lamps, overlay); dpr is recorded but the engine ignores
  it; invalidate, collect, update-event and setSprite count per call. No flag
  defined yet. `npm install` was needed here (flatbush, kdbush missing; lock
  unchanged).
- Surprises: pan's hashes mirror after the camera turns - the same pictures.
- Knowledge that no longer holds: audit-engine's "no benches" (fixed here);
  brief refs moved: glview `add` ~1512 → 1528, `flush` ~1547 → 1576
  (`bufferData` 1587); the cost-model terms above are now C, not _inferred_.
- GPU questions: does 64-90% z-rejectable overdraw show as G-buffer ms (step
  03, same scenes)?
- Next: step 03 in browsers; by the counts, idle skip (T1, T2), retained
  instance buffers (O2), a cull index for big-100k.
