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

## Baseline and targets

None yet - the apparatus step measures the baseline, then targets per scene
are set here.

## In flight

None. Step 01 (the ES modules, LEDGER R1 there) is done on the branch
`engine-perf`, not merged: it predates the world branch.

## Parallel work

- `claude/lucid-noether-3mfucw-2` (the world branch, unmerged): builds
  `shared/draw` culling, `shared/spatial`, `shared/schedule` tiers, traffic
  and smoke as records, the simulation on a worker - see
  `knowledge/audit-isometrica.md`, end. P3's spatial cull (B4) and tick
  rates (B6) integrate those libraries once merged, never a second version.
  Its `glview.js` changes overlap P2: rebase P2's steps on it.

## Next step

**Paused** (Decisions, 2026-12-01) until the world branch is on main. Then:
catch up - re-audit both audits and the cost model from the merged code,
re-rank P3 around its `shared/` libraries; carry step 01 onto the new main
(rebase `engine-perf`, or redo the conversion: the world branch changes
`engine/namespace/main.js` and adds `pretest:*` engine builds); then step 02
(`steps/02-bench/BRIEF.md`).

## GPU questions queued

None.

## Run log

- 2026-12-01 - setup: the skill, this state, seed knowledge (book, web,
  audits at `e47e0d1`).
- 2026-12-01 - first run: cost model, BACKLOG, P1-P3; step 01 on
  `engine-perf`; the skill got the program branch, claims, `status.mjs`,
  `CONSTRAINTS.md`, knowledge as a prior. Paused for the world branch.
