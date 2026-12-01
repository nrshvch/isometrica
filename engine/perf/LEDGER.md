# Ledger

Every change the program adopts or rejects, with its numbers and its
drawbacks justified. Entries are `R<n>`, never renumbered; a later
measurement that corrects an entry is written into it ("Superseded: ...")
rather than in a new one. The format is `.claude/skills/engine-perf/brief.md`,
LEDGER entry.

### R1 - Engine packages as plain ES modules - adopted - 2026-12-01

- Priority / backlog: apparatus; step 01 (`95a1b7e`)
- Gain: C bytes shipped, build: city-sim JS 1 766 410 → 1 749 161 (gzip -9
  580 859 → 578 253); food-rider 1 562 437 → 1 544 830 (521 572 → 514 752).
  No frame change expected or measured (module form only).
- Drawbacks: the engine imports `events` by path (Node's own `events` takes
  the bare name); `Isometrica` hangs on `globalThis`; the rAF shim goes on at
  the first `new Game()`. V half-closed: test:traffic and test:cities output
  identical, the 16 namespace keys the same, both games run with no console
  errors. V closed 2026-12-02: `world:compare` 29e508b..95a1b7e IDENTICAL
  (every ground quad, 16 000 picks, the grid, three sides and above).
- Why justified: owner's decision; Node can now drive the engine (step 02).
- Forecloses / enables: enables Node benches and per-module flags; the world
  branch's `pretest:*` engine builds must go when it merges.
- Off switch: revert `95a1b7e`.

### R2 - The bench: counting context, scenes, `npm run perf`, baseline - adopted - 2026-12-02

- Priority / backlog: apparatus; step 02 (`9b87a55`)
- Gain: none on the frame - the ruler. Baseline C per drawn frame
  (`engine/perf/baseline.json`): still-10k wakeups 60/s, frames 30/s, cull
  10 001, collects 3 520, 330 KB up, 7.6 Mpx shaded, cover 2.87 / 65%
  z-rejectable; zoom z05 / z025 29.0 / 42.1 Mpx; big-100k cull 100 001, cover
  9.72 / 90%. Deterministic: counts and hashes equal over three runs.
- Drawbacks: the bench sink draws 6 calls, not isometrica's 8-16 (no ground
  map, stamp, shine, lamps, overlay); overdraw is rect coverage (an upper
  bound); some counters add once a call. U across processes varies 1.5-1.85×
  here: only A/B inside one run counts (measuring.md).
  V: `perf:check` with `world:compare` against main (`75b6b94`) IDENTICAL.
- Why justified: every later gain is a diff against it.
- Forecloses / enables: enables flags A/B, step 03's browser runs on the same
  scenes; adds `shared/hash`, `engine/engine/counters.js` and `flags.js`.
- Off switch: revert `9b87a55` (the counters are increments only).

### R3 - `npm run perf:gpu`: the bench on a real GPU - adopted - 2026-12-02

- Priority / backlog: apparatus; step 03 (`a501fea`)
- Gain: none on the frame - the G ruler. Proven in dev runs to the temp dir
  (disturbed, timings unused): Edge 158 (ANGLE, Iris Xe, D3D11) all ten
  scenes `--quick`; Firefox 161 two scenes (no timer query); a forced
  SwiftShader run failed as it must. Node counts and hashes unchanged.
- Drawbacks: Chrome was not installed - installed 2026-12-02 (owner's yes),
  its path then proven with `--quick` (Chrome 158, ANGLE Iris Xe D3D11); no full-length run yet (the owner's is the first); no power
  sampling; Windows thermal needs admin (recorded unavailable); macOS, Linux
  and Safari paths untested. The push went to the first remote; fixed to the
  GitHub one.
- Why justified: every G gate (P1 idle CPU, P2 G-buffer ms, P3 zoom) needs it.
- Forecloses / enables: enables G answers; opt-in timer queries in `glsink`.
- Off switch: revert `a501fea`.

