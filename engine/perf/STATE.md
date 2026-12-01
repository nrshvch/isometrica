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
- 2026-12-01 - No run until `claude/lucid-noether-3mfucw-2` is merged into
  main: merging the program's changes and that branch's together would be a
  nightmare. Only the knowledge and the skill go to main before it.
  (Met: merged 2026-12-02, with step 01.)
- 2026-12-02 - Direction, the owner's words: "we should leverage webgl and
  i'm not really sure if we need depth sorting anymore - maybe i'm wrong."
  The order of work is the program's call. Tested, not assumed (B11).

## Baseline and targets

None yet - the apparatus step measures the baseline, then targets per scene
are set here.

## In flight

- 02-bench - `engine-perf` - 2026-12-02 (with the catch-up before it).

## Parallel work

- None unmerged. The world branch is on main: re-ranked around its
  `shared/` libraries in this run. The multiplayer program (root skill
  `multiplayer`) plans an engine core (its M1); no code yet - check
  `npm run multiplayer:status` before a step touches `engine/engine/`.

## Next step

This run: catch up (audits, cost model, re-rank with the owner's direction),
then step 02 (`steps/02-bench/BRIEF.md`).

## GPU questions queued

None.

## Run log

- 2026-12-01 - setup: the skill, this state, seed knowledge (book, web,
  audits at `e47e0d1`).
- 2026-12-01 - first run: cost model, BACKLOG, P1-P3; step 01 on
  `engine-perf`; the skill got the program branch, claims, `status.mjs`,
  `CONSTRAINTS.md`, knowledge as a prior. Paused for the world branch.
