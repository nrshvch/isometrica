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

## Next step

First run (`/engine-perf`): read `knowledge/` (seeded 2026-12-01, below), fill
the gaps in it, build the cost model (SKILL §7), write BACKLOG.md and the three
priorities, then brief step 01 - the apparatus: the ESM conversion (decided),
the counting context, the bench scenes, `npm run perf`, `perf:check`, the GPU
script.

## GPU questions queued

None.

## Run log

- 2026-12-01 - setup: the skill, this state, seed knowledge (the book, web
  research, audits of the engine and of isometrica's GPU path at `e47e0d1`).
  No engine changes.
