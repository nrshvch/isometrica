# The book: what transfers

<!-- as-of: 2026-11-30 | external -->

`nrshvch/3d-with-canvas2d` - "Guide for fastest Canvas 2D rendering" (README,
v1.61, September 2026), a measured document: every number has a fixture and a
registry entry (§10.5). Most of it is triangles in canvas2d; what transfers to
a WebGL2 sprite engine is its measurement discipline, its CPU rules, and what
it found about images and the browsers. Read 2026-11-30; § refs are to its
README. Clone it read-only (`git clone --depth 1
https://github.com/nrshvch/3d-with-canvas2d`) to read a section.

## Measuring (§2, §8, §10.4; its CLAUDE.md §3)

- Axes: A1 record (CPU timer around calls), **A2 sustained** (rAF, N draws per
  callback, wall ÷ frames×N - the honest end-to-end), A3 raster (forced CPU
  backend), **A4 counts** (no canvas), A5 fidelity (RMSE, max Δ, histogram
  against a 3-4× supersampled reference), A6-A7 Firefox demotion/acceleration,
  **A8 upstream** (own JS against an inert context, min of 8 - the only
  legitimate CPU timer), A9 tessellation counts, A10 first use (median of 7).
  `hidden = sustained − record` is "the most informative column".
- A CPU timer around draw calls lies (§2): 9.0 ms timed, 129.2 ms real; a
  timer-ranked sweep chose a setting 3.2× slower (§5.7).
- Vsync pinning: double N until a callback spans ≥50 ms; flag
  `VSYNC-FLOORED` under ~20 ms (`bench/imagepage.html:365-401`). Never the
  median rAF interval (`17 150 17 17 284`).
- Min for deterministic CPU work, sustained wall time for frames; no Chromium
  ranking inside ~10%; report axis and engine with every number; mark
  _unmeasured / inferred / extrapolated / field-reported_.
- Invariants (§8.3), restated when inputs change (a check that fires every
  frame teaches nothing). Harness checks (§8.6): `hidden ≈ 0` is a red flag;
  watchdog hidden windows; single-instance lease; kill orphans; discard
  warm-up; syntax-check pages; open once by hand.
- When to stop (§8.7): compute the floor (the batch lower bound; the
  painter's reference for culling); compare against it, not zero.
- Exactness is verified, not argued: diff against the reference, report the
  sample count.
- Record negative results (T55: the keeper finding nothing).

## The harness (§8.8; `bench/run.js`, `bench/server.js`)

- `server.js` (port 8123): `POST /result?tag=` → `bench/out/<tag>.json`;
  `/lease`, `/beat` (20 s), `/release`; serves `../src` so pages import the
  shipped modules; `cache-control: no-store`.
- `run.js`: real **headed** browsers, no Playwright. Chromium flags
  `--user-data-dir=<tmp> --no-first-run --disable-background-timer-throttling
  --disable-renderer-backgrounding --window-size=1500,950 --app=URL?tag=`.
  Firefox targets write a throwaway `user.js` with one pref each. Safari by
  `open -a Safari`, its tab closed by `osascript`. Env: `PAGE`, `TAGSUFFIX`,
  `EXTRA`, `QUICK`, `EDGE_EXE`, `FIREFOX_EXE`, `EDGE_ARGS`, `XVFB`,
  `FF_PREFS_FILE`. Loop: kill orphans → spawn detached → poll for the JSON
  (30 min) → kill its own process group.
- GPU runs on the owner's Mac: a brief (`bench/TASK-gpu-images.md`) handed to
  a local agent ("measure only", "copy numbers from the JSON, never estimate",
  "one rerun, then record the failure"), run under `caffeinate -d -i`, window
  in front, `pmset -g therm` checked; it writes `bench/out/GPU-REPORT-*.md`
  (Machine, Runs, Sanity, Tables, Answers, Caveats) and commits only the JSON
  and the report. Disturbed runs kept as `*-disturbed.json`.

## CPU rules that transfer

- Three cost centres (§1.1): record (calls, state changes), raster (vertices,
  area), composite (canvas size, alpha). Overdraw costs submitted items, not
  only pixels (§1.9).
- Frame skeleton (§1.3): a 16-bit counting sort on quantised depth - 65k
  items well under 1 ms, zero allocation; never `Array.prototype.sort` with a
  comparator; cull before batching; one full clear; no readback; zero
  allocation per frame.
- State (§1.5): changing to a different `fillStyle` ~60% of a fill;
  reassigning the same value free; `save`/`restore` as much as a fill;
  `setTransform` once per frame; `shadowBlur` 6.9× (Chromium) to 28× (Firefox).
- The canvas (§1.6): `alpha:false`; avoid `desynchronized` (3.7× worse on
  Firefox); never `willReadFrequently` on a displayed canvas; size the backing
  store once in device pixels.
- "Fewer canvas calls is not the objective function" (§6.12): 38× fewer fills
  ran slower on Firefox; the engines' quirks are cliffs, not gradients.
- Code (its CLAUDE.md §6, `src/occluder.js`): zero allocation per frame,
  typed arrays from the constructor, epoch-tagged scratch (`occluder.js:108`;
  forgetting one in the reset was the `batchOf`/`stamp` bug), guards that
  measure their own rate (`autoFallback`, `autoSkip`) on the metric that
  actually moves, defaults that cite the measurement that chose them,
  per-browser choices by timing at startup, never by user agent.

## Images and sprites (§1.12, §4.13, §6.18, §6.19; GPU-REPORT-images)

- Load with `await createImageBitmap(blob)`: a raw `<img>` costs 16.6-137 ms
  in the first frame that draws it, and `img.decode()` does not fix it on
  Chromium. On the GPU a 2048² `<img>` is still slow on its second draw
  (25 ms vs 1.9 ms for an `ImageBitmap`).
- `drawImage` with a source rect beats pattern sprites: 5.9-6.9× on Chrome
  (53-73× rotated), 108-169× on Safari; on a real GPU the gap widens (5.9-7.2×,
  ≥15.9× rotated).
- Atlases need a ≥1 px extruded gutter; scaled or rotated sprites bleed on
  most samplers even with a source rect.
- A pattern from an `<img>` or bitmap runs at CPU cost on Chrome's GPU canvas;
  from a canvas, it doesn't.

## Browser facts

See `browsers.md`.
