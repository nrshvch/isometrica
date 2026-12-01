# Engine performance program - state

Read first by `/engine-perf` (`.claude/skills/engine-perf/SKILL.md`). Under
60 lines: history goes to the run log, one line a run.

## Decisions (the owner's)

- 2026-11-30 - Steps run as subagents of the orchestrating session, handing
  off through `steps/NN-slug/BRIEF.md` and `REPORT.md`.
- 2026-11-30 - The GPU script commits its run folder and pushes it to the
  current branch itself (`--no-push` to skip).
- 2026-11-30 - The engine may take over a generic WebGL2 core (today
  isometrica's `client/glview.js`), isometrica's lighting plugging in as
  passes.
- 2026-11-30 - Zoom ≥1 stays pixel-exact. Zoomed out, the picture may differ
  in pixels as long as it looks as good.
- 2026-11-30 - r.js goes: the engine's packages become plain ES modules.

## Baseline and targets

None yet - the apparatus step measures the baseline, then targets per scene
are set here.

## In flight

None.

## Parallel work

- `claude/lucid-noether-3mfucw-2` (the world branch, unmerged): builds
  `shared/draw` culling, `shared/spatial`, `shared/schedule` tiers, traffic
  and smoke as records, the simulation on a worker - see
  `knowledge/audit-isometrica.md`, end. P3's spatial cull (B4) and tick
  rates (B6) integrate those libraries once merged, never a second version.
  Its `glview.js` changes overlap P2: rebase P2's steps on it.

## Next step

Step 02 - `steps/02-bench/BRIEF.md` (written, not run): the counting
context, the bench backend, the scenes, `npm run perf`, the baseline. Then
03: the GPU script. Open from 01: `world:compare` once Playwright is on a
machine (`npm run perf:check` then runs it).

## GPU questions queued

None.

## Run log

- 2026-12-01 - setup: the skill, this state, seed knowledge (the book, web
  research, audits of the engine and of isometrica's GPU path at `e47e0d1`).
  No engine changes.
- 2026-12-01 - first run: cost model, BACKLOG (B1-B10), P1 idle / P2 pixels ∝
  screen / P3 objects ∝ change; step 01 adopted (R1); the skill got a program
  branch, claims, `status.mjs`, `CONSTRAINTS.md`; world branch noted.
