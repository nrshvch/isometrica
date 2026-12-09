# 09 - The engine's WebGL2 core; isometrica's passes registered on it

Priority: P3 - the engine draws with WebGL: a standard deferred core |
Backlog: B12

## Goal

Move the generic WebGL2 machinery out of isometrica (`client/glview.js`,
`glcanvas.js`, parts of `lighting.js`) into the engine as a `GLCore`, and
rebuild isometrica's renderer on it as registered passes - the picture, the
GL command counts and the world identical. No gain by itself: it makes B5
(sprite data kept on the GPU, uploads ∝ change), B11 (the z-buffer decides
what is seen) and B15 (impostors, the sun's shadow map) engine work measured
on the engine's benches. The design is `engine/perf/knowledge/
depth-and-gl-core.md` part 5 and "The owner's direction"; BACKLOG B12.

## Scope

- Files: new `engine/engine/gl/` (the core: context and its attributes,
  timer queries, program/uniform/attribute/texture/attach/`drawBuffers`
  helpers, texture-array pages with the Adreno copy workaround, the instance
  stream with a layout the plug-in declares and its VAOs, render targets with
  one shared depth-stencil, `PLAIN_FS`, cached GL state, a pass table
  `{target, program, blend, depth: {func, write}, outputs, uniforms}`,
  `GLCanvas` with its lit fragment handed in); `engine/engine/main.js`
  exports; `canvas2drenderer.js` only where its GL calls go through the
  core. isometrica `client/glview.js`, `glcanvas.js`, `lighting.js`,
  `turner.js` (its second context: on the core, or left as is and written
  down why) - keeping only what is isometrica's: the G-buffer layout and
  `SPRITE_FS`, `depthOf`/`PROJECTIONS`, stamp, xray, shine, particles,
  lamps, `LIT_FS`, weather, the resolution policy. Bench: `engine/perf/
  bench/glsink.js` and anything the counting context needs to speak the
  core; `engine/perf/gpu/page.js` the same. Docs: `engine/CLAUDE.md` (a
  short GL section; the line "The WebGL renderer and the lighting are
  isometrica's" made true), isometrica's `rendering` skill and
  `isometrica/CLAUDE.md` where they map glview, `knowledge/
  depth-and-gl-core.md` and `cost-model.md` (see Part 0).
- Not: any change to what is drawn or in what order (no depth test change,
  no sort change, no upload change - those are B11, B5); the frame flags;
  the zoom/resolution mechanism (05-08) beyond moving it as it is; the
  games' code beyond following a moved import; `Config.gl` stays the seam
  the games and isometrica's objects call (`elevation`, `calm`, ...).

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`; STATE.md Decisions). The engine never imports
  isometrica; nothing touches `window`/`document` on import (engine
  CLAUDE.md); `npm run lint` checks the package boundaries.
- A pure move behind no flag: the gate is identity, not numbers. Old code is
  deleted, not kept beside the new (no compatibility layer - §4).
- No new state calls per batch from the pass table: the core caches state
  and skips redundant calls, so `draws`, `switch` and every GL count in the
  bench stay equal per scene and config.
- No allocation per frame added (the bench's B/frame column).
- Part 0 first: `knowledge/depth-and-gl-core.md` and `cost-model.md` are as
  of `9b87a55`, 16-19 commits behind on what they cover (steps 05-08 moved
  glview, lighting, viewport). Read `git diff 9b87a55 -- <covered paths>`,
  rewrite what changed in the notes (file:line refs, the generic/isometrica
  split, the zoomed-out frame and targets), move their as-of. If what you
  find makes B12 moot or much harder than written, stop there and report.
- Commit after each part that passes the checks, so a cut-off run resumes
  from the tree: Part 0 (notes), Part 1 (the core with helpers, context,
  timers, pages, targets, stream; glview calling it), Part 2 (the passes as
  a table; `GLCanvas` in the engine). If Part 2 can't land identical, ship
  Part 1 and say what stood in the way.
- Two unmerged branches change `glview.js`/`lighting.js` shader looks
  (`claude/pensive-hawking-7qjowo`, `claude/trusting-sagan-yuxhnh`): don't
  merge them; keep the shader sources in isometrica as whole strings so
  their diffs still apply after a rebase.
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.
- Never run `npm run perf:gpu` without `--quick --no-push` and output to the
  OS temp dir (it commits and pushes otherwise).

## Look-ahead

- Expected gain (counts model): none - every count equal.
- Enables: B5 (the instance stream the core owns, kept on the GPU), B11
  (the pass table's depth state, opaque front to back), B15 (a mesh or proxy
  pass writing the same G-buffer), B3/zoom work in engine terms.
  Forecloses: nothing; locks in the pass API - keep it small and data-shaped
  (a pass is a record, not a subclass).
- Kill criterion: hashes or fingerprint differ and can't be made equal.

## Acceptance

- C: every count of every scene and config equal to `baseline.json`
  (`npm run perf` prints "counts and hashes equal" for all); allocations
  not up.
- U: within noise (±10%) - say if the pass table costs anything.
- V: frame hashes unchanged; `world:compare` IDENTICAL with flags off and
  with the defaults (`perf:check` runs it).
- Checks: `npm run perf:check` clean (lint, format, tests, builds,
  test:traffic, test:cities, bench, fingerprint).
- G questions to queue: none needed for identity; name any GL call whose
  cost a real GPU should confirm.

## Commands

- `npm run perf 2>&1 | grep -v "equal\|: ok -" | tail -n 40` - only what
  differs.
- `npm run perf:check 2>&1 | tail -n 40`.
- `git diff 9b87a55 --stat -- <paths>` for Part 0.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table, no
pasted logs (if the Write tool refuses the file, write it with a shell
heredoc). Add: the core's public API in five lines, and what of glview stayed
isometrica's and why. Commit on the program branch as
`git commit -m "<one-line subject>" -m "<body, at most five lines>"` - the
subject alone on its line; don't push.
