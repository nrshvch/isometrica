# 03 - `npm run perf:gpu`: adopt

`engine/perf/gpu/` and `perf:gpu`: the bench's scenes through `glsink` on real WebGL2, vsync overloaded, opt-in timer queries in `glsink` (Node's counts and hashes unchanged), a still phase with process CPU by kind, `env.json`, a generated REPORT.md, commit and push. Proven in dev runs to the temp dir; the owner's run gives the G baseline.

| browser | renderer | scenes run | outcome | min |
| --- | --- | --- | --- | --- |
| edge 158 | ANGLE Iris Xe, D3D11 | 2 (`--quick`) | ok | 0.35 |
| edge 158 | ANGLE Iris Xe, D3D11 | all 10 (`--quick --scenes=`) | ok | 0.76 |
| edge, `--use-angle=swiftshader` | SwiftShader | 0 | failed ×2, "software renderer" | 0.24 |
| firefox 161 | "Intel(R) HD Graphics, or similar" | 2 (`--quick`) | ok, no timer query | 0.32 |
| chrome | - | 0 | absent; Playwright's Chromium won't start | 0.02 |

- Drawbacks met: Chrome isn't installed, so the `chrome` path (Edge's code with another exe) is unproven. The owner should install it, or accept Edge and Firefox. The permission classifier refused a full-length run, so the ten scenes were proven with `--quick`, and the owner's run is the first full one. Power isn't sampled. Windows thermal needs admin and is recorded as unavailable. The macOS, Linux and Safari paths are written but untested.
- Surprises: when overloaded on Iris Xe, every 10k scene is limited by the main thread (sustained within 5% of the JS ms, flagged `HIDDEN≈0`), so the GPU's cost there shows only in the timer queries. Only the zoomed-out scenes are GPU-bound. Chromium ignores `--start-minimized`, so I proved the lease and watchdog in Node instead (a second page gets 409; a quiet page fails at 20 s). A failed launch used to abort the run; it's now a failed attempt.
- Knowledge that no longer holds: SKILL §12 said "gpu/ built by a later iteration", now fixed. `measuring.md` gains the occlusion flags, Firefox's `-wait-for-browser` and an "As built" section. Both CLAUDE.md files list `perf:gpu`.
- GPU questions: none new. `report.mjs` answers both queued ones: the baseline per scene, and sprite-pass GPU ms against counted overdraw, as a share of the frame.
- Next: the owner runs `npm run perf:gpu` for the G baseline, then P1.
