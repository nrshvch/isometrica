# 01-apparatus - three.js in the repo, a lab page, and the tests that watch it

Phase: P0 Model: mid - well-specified harness work Branch:
claude/beautiful-pasteur-4f8cho

## Question

Can a three.js page be built, served, drawn in the container's Chromium
(software GL) and compared to a golden picture by one command? Everything
later hangs its tests on this.

## Read first

- Root `CLAUDE.md`; `.claude/skills/go3d/SKILL.md` §2, §7;
  `isometrica/go3d/VERIFY.md` (L1, L2, L5).
- `isometrica/.claude/skills/lab/SKILL.md` - how lab pages are added, built.
- `isometrica/tools/world/page.mjs` - the existing Playwright helper; reuse
  it or its way of serving and launching.
- `engine/engine/game.js`, `time.js` - the loop the page should run on.
- `.github/workflows/checks.yml`, `eslint.config.mjs` (the import rules).

## Do

1. Add `three` (latest stable, exact version) as a dependency of the
   package that will hold the generic layer. Create that layer minimal at
   `engine/three/` (SKILL §7): a `Stage` that makes a WebGLRenderer on a
   canvas, a scene and a perspective camera, renders on demand, and exposes
   `renderer.info` counts (draw calls, triangles) for tests. Make the import
   rules allow it (lint stays clean, no rule switched off).
2. A lab page `isometrica/lab/3d/` showing a lit box on a ground plane,
   driven by the engine's loop if `game.js` can be used without its 2D
   renderer; if it cannot, say exactly why in the report and use a plain
   rAF loop behind the same small interface. URL params `?still=1&t=<sec>`
   freeze it at a deterministic frame and set `window.__ready = true`.
3. `isometrica/tools/go3d/` - the harness: serve the lab, open a page at
   640×400 dpr 1, wait for `__ready`, screenshot, compare to
   `isometrica/go3d/goldens/<name>.png` with a small tolerance (pixelmatch
   or an own few-line comparer over PNG; prefer an existing dev dependency),
   write a diff image to a git-ignored folder on failure, `--update` to
   write goldens. Also assert `renderer.info` counts and no console errors.
   Scenes are a list in one file so later steps add a line each.
4. Root script `npm run test:3d`. Run it three times: the picture must be
   byte-stable or within tolerance run to run; report which.
5. L1: Vitest unit tests for the kept engine parts that have none -
   `engine/events`, `engine/namespace`, `engine/reactive-property`, and
   `engine/engine/time.js`, `coroutine.js` where they run in Node. Wire them
   into `npm test` (or a sibling script that CI runs).
6. CI: add `test:core`, `test:cities`, `test:traffic`, `test:shares` and
   `test:3d` to `checks.yml`, each only if it runs here in under ~5 minutes;
   report the time of each and leave out, with the reason, any that does
   not fit.
7. Update the root `CLAUDE.md` Commands and the lab skill for what you
   added. Prettier, lint.

## Done means

- `npm run test:3d` passes against a committed golden, and fails when the
  box's colour is changed (try it, then revert).
- `npm run lint`, `npm run format:check`, `npm test`, `npm run build:lab`
  pass. `npm run perf` hashes unchanged.

## Don't

- Change anything the 2D view draws, or any file under `engine/engine/render`
  or `gl`. Don't start the spike (terrain, cities) - that is step 02.
- Don't commit or push; the orchestrator checks and commits.

## Report

`isometrica/go3d/steps/01-apparatus/REPORT.md`, under 60 lines, in the form
of `.claude/skills/go3d/brief.md`: result, files, evidence (last lines of
each command, timings, bundle size of the lab page with three), surprises,
follow-ups.
