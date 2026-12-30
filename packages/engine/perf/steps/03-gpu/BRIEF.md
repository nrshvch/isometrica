# 03 - `npm run perf:gpu`: the bench scenes in real browsers on a real GPU

Priority: apparatus (before P1-P3) | Backlog: -

## Goal

The G axis (SKILL §5, `measuring.md`, "The GPU script" and "A real GPU in
each browser"): one command, no arguments, that the owner runs. It serves
the same bench scenes and the same bench backend (`engine/perf/bench/`,
`scenes.js`, `glsink.js`) in a page, launches every installed browser headed
on the real GPU, measures, and writes `engine/perf/runs/<date>-<machine>/`
(`env.json`, `<browser>.json`, `REPORT.md`), then commits and pushes that
folder (STATE.md, Decisions: to the current branch; `--no-push` skips it).
This step builds and proves the script; the owner's run gives the G baseline.

## Scope

- New: `engine/perf/gpu/` - the page, the server, the runner, the report
  writer; root `package.json` `perf:gpu`.
- `engine/perf/bench/`: only what the page needs to share with Node (e.g. a
  browser entry, a real-WebGL2 path through `glsink`, timer queries in the
  sink around its sprite passes and its lit pass). Node behaviour and the
  C baseline unchanged: `npm run perf` counts and hashes stay equal.
- Docs: root `CLAUDE.md` Commands, `engine/CLAUDE.md`, the skill's §5/§12 and
  `measuring.md` where they describe the script - fix what becomes wrong.
- Not: the engine (`engine/engine/`), isometrica, the games.

## Constraints

- The skill's §1 (`CONSTRAINTS.md`), §5 and §6 hold; `measuring.md` is the
  spec - its traps are requirements: never a CPU timer around GL calls;
  overload vsync (N renders per rAF callback, doubled until one callback
  spans ≥50 ms, calibrated on the measured interval; rows under ~20 ms a
  callback flagged `VSYNC-FLOORED`); sustained = wall ÷ (frames × N), never
  the median interval; warm-up dropped; one-instance lease with a heartbeat;
  a watchdog fails a hidden/stalled page instead of waiting; orphans killed;
  renderer string checked - SwiftShader / llvmpipe / "Basic Render" fails the
  browser's run; one retry, then the failure is recorded, never estimated.
- Per scene, per browser: sustained ms a frame; GPU ms by
  `EXT_disjoint_timer_query_webgl2` where present (sprite passes and lit
  pass apart; disjoint results dropped); main-thread busy ms. Then an idle
  phase on `still-10k` with the engine's own loop running as a game would
  (its 30 fps cap, real rAF): frames drawn/s and rAF callbacks/s counted in
  the page, and OS CPU seconds per second of the browser's processes split
  by type (GPU process, renderer) over ≥15 s - on Windows by process tree
  and command line (PowerShell/CIM), `ps` on macOS/Linux.
- Browsers: installed Chrome, Edge, Firefox (+ Safari on macOS) found by
  per-OS paths and `CHROME_EXE` / `EDGE_EXE` / `FIREFOX_EXE`; temp profiles;
  the flags in `measuring.md`; each closed by the script (only what it
  opened). A browser not installed is listed as absent, not an error.
- `env.json`: OS, CPU, GPU adapter(s) and driver, each browser's version and
  unmasked renderer, display refresh rate (measured), dpr, power source
  (Windows `Win32_Battery`, macOS `pmset`), thermal state where the OS gives
  it.
- `REPORT.md` generated from the JSON, never typed: the sections of
  `measuring.md` ("REPORT.md"), starting with the answers to STATE.md's
  queued GPU questions - the G baseline per scene, and whether the counted
  overdraw (C: cover 2.87, 65% z-rejectable; big-100k 9.7, 90%) shows as
  sprite-pass GPU ms (state the share of the frame it is).
- Plain Node and the repo's own tools (vite is hoisted; gl-matrix is
  CommonJS, so the page likely needs bundling) - no new dependencies unless
  unavoidable (say why). Windows, macOS and Linux paths written; this
  machine is Windows.
- **Testing it here opens browser windows on the owner's desktop.** Develop
  with a `--quick` mode (two scenes, short phases, one browser via
  `--browsers=`), output to the OS temp dir, never into `engine/perf/runs/`,
  never committed: a run during development is disturbed by definition.
  Prove one full `--quick` pass per installed browser and one Chrome pass of
  every scene with `--no-push` into the temp dir; keep the windows few.
- Long output through `tail -n 40`; big files read in ranges.

## Look-ahead

- Expected gain: none; the ruler on the real GPU. Enables every G gate
  (P1's idle CPU s/s, P2's G-buffer ms, P3's zoomed-out ms).
- Later: flags interleaved (ABAB) per scene once a flag exists - build the
  config loop now with the one `base` config.

## Acceptance

- `npm run perf:gpu -- --quick --no-push` works on this machine for every
  installed browser; the full scene list works in Chrome.
- The renderer check catches a software GPU (test by forcing it once, e.g.
  Chrome `--disable-gpu`, and show the run fails).
- `npm run perf` counts and hashes equal the baseline; `npm run perf:check`
  clean.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`), at most 400 words and one table
(per browser of the dev runs: renderer, scenes run, outcome, minutes - not
their timings, which are disturbed). Write it by shell heredoc if the Write
tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
