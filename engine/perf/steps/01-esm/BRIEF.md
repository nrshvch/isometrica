# 01 - The engine's packages as plain ES modules, and `npm run perf:check`

Priority: apparatus (before P1-P3) | Backlog: -

## Goal

The first half of the apparatus. (a) Convert the engine's packages - `engine/engine`,
`engine/events`, `engine/namespace`, `engine/reactive-property` - from AMD
built by r.js + almond into plain ES modules consumed from source, as the
owner decided (STATE.md, Decisions: "r.js goes"). The engine must be
importable in Node with no `window` at import time, so step 02's benches can
drive it against a counting WebGL2 context. (b) Write `npm run perf:check`,
the one script that says the repo still works after an engine change.

## Scope

- Files: everything under `engine/` except `engine/perf/` (except this step's
  REPORT.md); the `prebuild`/`pre*` scripts and engine aliases in
  `isometrica/`, `city-sim/`, `food-rider/` (`package.json`, vite configs,
  `isometrica/tools/citytest.mjs`, `traffictest.mjs`, tools that alias the
  dists); `eslint.config.mjs`; root `package.json` (add `perf:check`);
  `package-lock.json` only as `npm install` rewrites it; the `CLAUDE.md` files
  and READMEs that describe the r.js build (root, `engine/`, isometrica's if
  it says so).
- New: `engine/perf/check.mjs` (the `perf:check` script).
- Not: engine behaviour. No optimisation in this step - every line of logic
  stays as it is, only the module form changes. Not the games' own code
  beyond import lines if any must change.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`).
- Behaviour identical: same exports, same `Isometrica.Engine` namespace object
  as the default export of `engine` (consumers do `import engine from "engine"`
  - keep that working unchanged), same global side effects but deferred: the
  rAF shim in `engine/engine/main.js` and anything else touching `window` /
  `document` at module top level must move to first use, so `import "engine"`
  works in Node 24. Check with `node -e "import('engine')"` from a workspace
  that depends on it.
- Each package's `package.json` `main` (and `exports` if you add it) points at
  its source entry; `dist/` and `build.js`, `requirejs`, `almond` go; the
  `pre*` scripts that ran `npm run build --prefix ../engine` go or change.
- `gl-matrix` stays at 2.2.0 (an npm CommonJS/UMD module): import it the way
  vite and Node both accept; verify both.
- Lint must stay clean without switching rules off: the engine block in
  `eslint.config.mjs` becomes an ESM one; the package-boundary rule keeps
  working.
- Windows machine (Git Bash and PowerShell available), Node 24. Long output
  through `tail -n 40`. Big files read in ranges.
- Before you change anything, take the world fingerprint at the current
  commit (`npm run world:fingerprint -w isometrica`, see
  `isometrica/tools/world/`; read its usage at the top of the file) and keep
  it out of git (scratch or a git-ignored path) - it is the baseline for the
  compare.

## Look-ahead

- Expected gain: none on the frame. Bytes shipped by the engine (almond and
  the AMD wrappers gone, tree-shaking possible) - report the built bundle
  sizes of city-sim and food-rider before → after as a C count.
- Enables: step 02 (counting context and bench scenes import the engine in
  Node), every later step's A/B flags.
- Cheapest spike: convert `events` (smallest with dependants) first and build
  one game; kill criterion: none - the decision is taken.

## Acceptance

- C: city-sim and food-rider `dist` JS bytes before → after (gzip too).
- V: `world:compare` against the pre-change fingerprint: identical.
- Checks: `npm run perf:check` clean.
- `node -e "import('engine').then(m => console.log(Object.keys(m.default)))"`
  prints the namespace's keys in Node (run where `engine` resolves).

## `npm run perf:check`

`engine/perf/check.mjs`, run as `npm run perf:check` from the root. Runs, in
order, each with its own exit code captured (it doesn't stop at the first
failure): `lint`, `format:check`, `test`, `build` (both games), `build:lab`,
`test:traffic`, `test:cities`, and the world fingerprint compare against a
baseline (argument `--baseline=<path>`; without it, it takes the fingerprint
of `git merge-base HEAD main` itself in a temporary worktree - make that
work, it is what later steps rely on). Each step's output goes to a log file
under the OS temp dir; the script prints only one summary table (step, ok or
FAIL, seconds, log path) and the last 20 lines of each failed step. Exit code
non-zero on any failure. Plain Node, no new dependencies.

## Commands

- `npm install` after removing requirejs/almond.
- `npm run perf:check` - the one check.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table, no
pasted logs. Commit on the current branch (`claude/engine-perf-01`) with a
one-line subject in the repo's plain style and a body of at most five lines;
don't push.
