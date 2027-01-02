# 00 - the tools and the standard

**Done** (`e634c19`..`6a8362d` and the commit this file came with).

What the later phases stand on:

- The standard: `.claude/skills/code-perf/standard.md`.
- `npm run test:alloc3d` - bytes a frame by who allocated, the collections.
- `npm run test:same3d` - the game's pictures of two trees held to the same
  bytes.
- `hot/no-alloc` (`tools/eslint/hot.mjs`, `npm run test:lint-rules`) - a
  function marked `@hot` allocates nothing.
- `npm run code-perf:scan` - the counts of `AUDIT.md`.
- The one freeze found by measuring, fixed: a farm's pens asked of a house
  painted anew (`a2b4b9f`).

`BUDGET` in `alloc3d.mjs` holds rest, pan slow and turn at what they
measured on 2027-01-01 and half as much again (`-- --brief --check`); it is
not in CI yet (phases T1, A1).
