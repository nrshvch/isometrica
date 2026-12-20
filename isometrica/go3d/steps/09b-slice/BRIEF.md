# 09b-slice - what step 09 left

Read first: `.claude/skills/go3d/SKILL.md` (§2 rules), `CONSTRAINTS.md`,
`isometrica/go3d/steps/09-slice/REPORT.md`, `isometrica/go3d/VERIFY.md`.
Work on branch `claude/beautiful-pasteur-4f8cho`, in this working tree.
Do not commit; the orchestrator verifies and commits.

## To do, in this order (stop cleanly where time runs out)

1. Fog on high ground: `test:play3d`'s fog check fails on start seeds 1
   and 14. The rule (owner): the tilt cap is fixed, fog always covers the
   horizon whatever the mountains do. Fix the view, not the check.
2. "A car drives the new road" fails on seeds 5, 6, 14. Find why (the
   test's site choice or the traffic) and fix the cause.
3. `test:play3d` runs on three start seeds (keep one golden); CI's run
   stays under ~6 minutes - trim the per-seed part if needed.
4. Near and far count bounds (draw calls, triangles) as checks in
   `test:play3d` or `test:3d`, from measured numbers with headroom.
5. The croft's levels to budget: simplified near 40 triangles (now
   368-379), full nearer 830 (now 1316-1341) - detail moved into the
   painted texture where it is cut from geometry (owner: textures and
   bump are wanted where they save geometry).
6. Rubble as a model of the converted building's own boxes fallen, not
   the old heap; a site's stage following the core's construction
   progress; a cleared lot drawn as earth.
7. A look at the ground's climate colours and the cliffs' walls against
   the 2D palette in `shared/gen/terrain.js`; fix what reads wrong.

## Rules

- Data-oriented, instanced, batched, levels by `ChunkLod`: no per-object
  meshes. Generic parts go to `shared/` with tests and a bench.
- No URL switches. The demo is city-sim at its plain address.
- Don't spend time on look fine-tuning; the owner does that later.
- A changed fact in a CLAUDE.md or skill is fixed in the same change.

## Done means

`npm run lint`, `format:check`, `npm test`, `build`, `build:lab`,
`test:3d`, `test:contract`, `test:play3d -- --prod`, `test:core`,
`test:cities`, `test:traffic`, `test:shares` all pass, run by you.

## Report

Keep `isometrica/go3d/steps/09b-slice/REPORT.md` current as you go (you
may be cut off): per item done / not done / why, numbers measured, what
you did not check, and screenshots `close.png`, `near.png`, `far.png`
beside it. Hand back under 30 lines.
