# Measuring the engine

The detail behind SKILL.md §5. Most of it is the book's measurement
apparatus (`nrshvch/3d-with-canvas2d`, §2, §8, `bench/run.js`,
`bench/server.js`), carried over to a WebGL2 sprite engine. Digest:
`packages/engine/perf/knowledge/book.md`.

## The axes

| axis | where           | what it may claim                                                                                                                                                                               | never                        |
| ---- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| C    | Node, CI, here  | exact counts per frame / per still second: draw calls, program/texture/buffer switches, bytes uploaded, instances, pixels shaded per pass, objects visited, ticks, frames, wakeups, allocations | a time                       |
| U    | Node, here      | the engine's own JS against an inert counting context; min of ≥8 runs; A/B only (this machine is not the owner's)                                                                               | anything with a real GL call |
| G    | owner's machine | sustained frame time, GPU ms, main-thread busy, process CPU s/s, idle cost, power                                                                                                               | a number from SwiftShader    |
| V    | here            | frame hashes and diffs of the bench scenes; isometrica's `world:fingerprint` / `compare` for the games                                                                                          | -                            |

- A row names: axis, scene id, config (flags), run id (G) or commit (C/U).
- Unmeasured is said: _unmeasured_, _inferred_, _extrapolated_,
  _field-reported_.
- C predicts G: write what the counts say a change saves before the G run, and
  compare. A prediction that misses by far is a finding in itself.
- Pictures for the owner's look (a pixel change, V by eye): both sides of a
  pair at the same game time, weather and state, or the light differs and
  the comparison says nothing (step 05's first set didn't).

## Machines

- Sessions may run on the owner's own machine (Windows 11, Node 26 on
  2026-12-01), not only in a container: it has a real GPU, but G still comes
  only from `npm run perf:gpu`, run by the owner.
- V's world fingerprint (`packages/isometrica/tools/world/`) needs Playwright and its
  Chromium, global by design (`page.mjs`: `npm i -g playwright`, `npx
playwright install chromium`). Missing, it is installed - asking the owner
  first (CONSTRAINTS.md) - never skipped.

## Traps (the book's, with its numbers)

- **A CPU timer around draw calls lies.** Calls record; the GPU works later.
  On Chromium one strategy timed 9.0 ms and cost 129.2 ms ("records 5× faster,
  runs 1.9× slower", §2); a timer-ranked sweep picked a setting that drew the
  frame 3.2× slower (§5.7). `hidden = sustained − record`; `hidden ≈ 0` is a
  red flag, not a result.
- **The vsync floor.** Overload the frame until one rAF callback takes
  ≥50 ms, calibrating on the measured interval, not on a CPU estimate (a CPU
  raster overstates a GPU's cost 10-100×). Rows under ~20 ms per callback are
  flagged `VSYNC-FLOORED`: upper bounds, not costs.
- **Deep pipelining.** Chromium's rAF intervals run like `17 150 17 17 284`:
  never the median interval; total wall time ÷ (frames × repeats).
- **Warm-up.** Discard the first frames (Firefox's transient: 13-25).
- **One instance.** A browser that opens the page twice halves every number:
  a lease with a heartbeat (the book's `/lease`, `/beat`, `/release`, 20 s).
- **Orphans and hidden windows.** Kill orphan browsers before a run; a hidden
  or covered window gets no rAF - a watchdog fails the run instead of waiting.
- **Software GPUs rank backwards.** SwiftShader put pattern sprites 3-5×
  ahead; a real GPU put them 5.9× behind. Never a G number from one.
  Nor frame counts in the game: SwiftShader draws ~2 frames/s, so every
  source looks saturated - `world:frames --gpu` (headless on the real GPU,
  counts only; step 06).
- **U across processes** varied 1.5-1.85× on the owner's Windows machine
  with identical code (2026-12-02): `npm run perf`'s U diff against the
  baseline is a hint, never a claim. A U claim is an A/B of flags
  interleaved in one process.
- **Noise.** Chromium's spread is ±2-10 ms on the book's scenes: no ranking
  inside ~10%. Interleave A/B (ABAB...) so drift lands on both.
- **Disturbed runs** (the owner used the machine, a window lost focus) are
  kept as `*-disturbed.json` and never used.
- **The harness itself**: syntax-check a page against its globals, open it
  once by hand before a timed run, watch for typed arrays aliasing each other.

## The floor

Before optimising a term, work out the least the frame could do for it
(book §8.7): only changed things uploaded, only visible things visited, each
screen pixel shaded once per pass, no frame while still. Compare against the
floor, not against zero; near it, move on.

## A real GPU in each browser

- **Chrome / Edge**: headed (headless falls back to SwiftShader unless forced),
  temp `--user-data-dir`, `--no-first-run`, `--ignore-gpu-blocklist`,
  `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`,
  `--disable-backgrounding-occluded-windows`, on Windows
  `--disable-features=CalculateNativeWinOcclusion` (a covered window gets no
  frames), `--window-size`, `--app=<url>`. Check `WEBGL_debug_renderer_info`'s
  unmasked renderer is not SwiftShader / llvmpipe before timing.
  `--use-angle=metal|d3d11|vulkan` only if the default backend is wrong.
  `--disable-gpu-vsync` / `--disable-frame-rate-limit` are unreliable in recent
  Chrome _(field-reported)_ - overload vsync instead.
- **Firefox**: a temp profile with a `user.js`, `-no-remote -new-instance
-wait-for-browser` (its launcher process otherwise exits at once); WebGL is on the GPU unless
  blocklisted - check the renderer string; `webgl.force-enabled` only if it
  is _(inferred)_.
- **Safari** (macOS): `open -a Safari <url>`, close only that tab with
  `osascript` afterwards (the book's `run.js`); a background tab gets no rAF.
- Playwright's WebKit is not Safari; Playwright's Firefox is patched - the
  script launches the installed browsers.

## GPU time

- `EXT_disjoint_timer_query_webgl2`: Chrome desktop yes; Firefox no (bug
  1328882); Safari no _(inferred)_. Results arrive frames later; check
  `GPU_DISJOINT_EXT` and drop disturbed ones. the engine's renderer already
  uses it through `GPUTimer` (`engine/engine/gl/timer.js`;
  `render/deferred.js` `gpuPhase`).
- WebGPU `timestamp-query`: quantised to 100 µs in Chrome unless the
  developer-features flag is on.
- Where there is no timer, G is sustained frame time and process CPU only.

## Battery proxies

- OS CPU time of each browser process per second, split by type (Chrome's
  `--type=gpu-process` / `renderer` on the command line): `ps` on macOS and
  Linux, `Get-Process` / CIM on Windows.
- Frames drawn and wakeups per second while nothing changes (C counts them;
  G confirms them on a real display).
- Power where the OS gives it without a prompt: macOS
  `sudo -n powermetrics --samplers tasks,gpu_power` (skipped if `sudo -n`
  fails); Linux RAPL `/sys/class/powercap/intel-rapl:0/energy_uj` if readable
  (machine-wide).
- Context recorded every run: battery or mains (`pmset -g batt`,
  `/sys/class/power_supply`, `Win32_Battery`), thermal state
  (`pmset -g therm`); a run on battery is marked, not refused.

## The GPU script

`npm run perf:gpu` - one command, no arguments, the same on macOS, Windows
and Linux.

1. `npm ci` if `node_modules` is missing; build what the bench pages need.
2. Start the bench server: serves the pages, takes `POST /result?tag=`, holds
   the lease. It also prints a LAN URL for a phone.
3. Find the installed browsers (per-OS default paths, env overrides as in the
   book's `run.js`: `CHROME_EXE`, `EDGE_EXE`, `FIREFOX_EXE`).
4. For each browser: kill orphans, launch headed with a temp profile, wait
   for the lease, run every scene × size × zoom × flag config (configs
   interleaved), collect, close only what it opened. One retry on failure,
   then the failure is recorded - never estimated.
5. Sample process CPU (and power) through each scene; record the machine
   (`env.json`: OS, CPU, GPU and renderer strings, browser versions, refresh
   rate, dpr, power source, thermal state).
6. Write `packages/engine/perf/runs/<YYYY-MM-DD>-<machine>/`: `env.json`, one
   `<browser>.json` per browser (raw), `REPORT.md` (below).
7. `git add` that folder only, commit (`perf: GPU run on <machine>`), push to
   the current branch; `--no-push` stops after the commit. One line printed at
   the end: where the report is and whether it was pushed.

### REPORT.md

1. **Short version** - the answers to the questions queued in STATE.md, each
   with its numbers.
2. **Machine** - from `env.json`.
3. **Runs** - each browser: command, start/end, outcome, disturbed or not.
4. **Sanity** - renderer not software, no error fields, warm-up dropped,
   floored rows listed, Chromium spread within ~10%.
5. **Tables** - per scene: config × size × zoom → sustained ms, GPU ms,
   main-thread ms, process CPU s/s, frames/s and wakeups/s when still.
6. **Against the last run on this machine** - same scenes, same configs.
7. **Caveats.**

Generated from the JSON by the script; numbers are copied, never typed.

### As built (steps 03-04, `packages/engine/perf/gpu/`)

- The page builds the bench's scenes with the engine and `glsink` on a real
  context (vite-bundled into the temp dir) and drives the frames itself - the
  engine's tick, its clock moved 1/60 s a frame - N a rAF callback, N doubled
  from 1 until 4 callbacks average ≥50 ms (cap 1024; under 20 ms
  `VSYNC-FLOORED`); warm-up dropped; 3 rounds of ~2 s, configs ABAB (base,
  and animFrames+wakeDue+idleSkip: `IDLE_FLAGS` in `run.mjs`; the zoom
  (≠ 1) and pages scenes also screenPixels, ± octaveFrames: PLAN.zoomed;
  the pinch sweep screenPixels without and with pinchZoom, ± octaveFrames:
  PLAN.pinch; the dpr scenes screenPixels + pinchZoom, ± octaveFrames:
  PLAN.device);
  sustained = the rounds' median of wall ÷ frames; main ms =
  the callbacks' JS; then a window of its own with `glsink`'s timer queries
  (clears, sprite passes, lit pass). `HIDDEN≈0` marks sustained within 5% of
  main: the frame is the JS's, and the GPU's cost is only in the queries.
- Then the engine's own loop (30 fps cap, real rAF and timers) for 20 s
  each on still-10k and movers-10k-1k, base and with `IDLE_FLAGS`: rAF,
  timers and frames a second counted in the page, the browser's process tree
  (found by its temp profile's path) sampled for CPU at both ends, by kind
  (browser, gpu, renderer, other). Power is not sampled yet.
- Renderer string checked by the page and the server; one lease a browser;
  the server's watchdog fails a page quiet for 20 s; a launch that fails is
  a failed attempt. Dev: `--quick` (2 scenes, short phases, temp dir, never
  committed), `--browsers=`, `--scenes=`, `--out=`, `--browser-arg=`
  (`--use-angle=swiftshader --enable-unsafe-swiftshader` proves the renderer
  check), `--phone` (waits for a phone at the LAN URL).
- A newly queued GPU question gets its answer in `report.mjs` (ANSWERS);
  `node packages/engine/perf/gpu/report.mjs <run dir>` rewrites a report.
