# 01 - The engine's packages as plain ES modules, and `npm run perf:check`: adopt

engine, events, namespace and reactive-property are ES modules imported from
source; r.js, almond, `build.js`, `dist/` and the `pre*` engine builds are
gone. Every module body is unchanged but for the AMD wrapper and indent.
`npm run perf:check` runs every check in one table. The engine imports in
Node 24 with no `window`.

| scene                | config | axis      | before    | after     | Δ       |
| -------------------- | ------ | --------- | --------- | --------- | ------- |
| city-sim `dist` JS   | build  | C bytes   | 1 766 410 | 1 749 161 | −17 249 |
| city-sim `dist` JS   | build  | C gzip -9 | 580 859   | 578 253   | −2 606  |
| food-rider `dist` JS | build  | C bytes   | 1 562 437 | 1 544 830 | −17 607 |
| food-rider `dist` JS | build  | C gzip -9 | 521 572   | 514 752   | −6 820  |

- V: **world:compare not run** - Playwright is not installed here (neither
  locally nor globally), so no fingerprint, baseline or after, could be
  taken; perf:check reports the step SKIPPED with that reason. Instead:
  test:traffic and test:cities output diffed before/after (timings aside):
  identical; `Object.keys(Isometrica.Engine)` the same 16 keys in the same
  order (old sources run through a tiny AMD loader vs `import('engine')`);
  city-sim (build and dev) and food-rider (build) opened in a browser: world
  drawn, game running, `requestAnimFrame` set, no console errors. The real V
  wants `npm run perf:check` on a machine with Playwright; its merge-base
  worktree path was exercised here up to the served build (fingerprint
  stubbed).
- Drawbacks met: Node's own `events` takes the bare name, so the engine
  imports `../events/main.js` by path (consumers still import `"events"`;
  step 02's benches need an alias, as `citytest.mjs` has, if they import
  isometrica). `namespace()` hangs `Isometrica` on `globalThis` (= `window`
  in a browser). The rAF shim goes on at the first `new Game()`.
  `Sprite.prototype.sourceImage` is `null` where there is no `Image`. The
  lint config lost its AMD block.
- Notes: stale line refs in `perf/knowledge` (out of scope):
  `viewport.js:381` is now 380, `events/events.js:73-93` now 71-91; docs'
  `world.js:381` updated to 379. `package-lock.json` already had
  uncommitted changes before this step; committed as `npm install` left it.
  `engine/perf/steps/02-bench/` was untracked and not this step's - not
  committed.
