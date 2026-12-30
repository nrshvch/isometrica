# 10 - The whole renderer the engine's; isometrica hands in what to draw

Priority: P3 - the engine draws with WebGL: a standard deferred core |
Backlog: B20

## Goal

The owner (STATE Decisions, 2026-12-08), after 09: "why isometrica still
holds anything rendering related? isometrica is jsut about the tiles,
sprites and the isometric world, not the buffers - its the part of engine."
Move everything that is rendering out of isometrica into the engine: the
G-buffer and its layout, every shader (sprite, xray, stamp, lamps, the lit
pass with its sun, shadow march, fog, clouds, rain, dither and thirds,
`OVERLAY_LIT`), the targets, the pass tables and their uniforms, the
`Config.gl` plug-in's GL side (collect, flush, light, present), and the
smooth turn's GL (`turner.js`). Isometrica keeps the world and hands the
engine data: the pictures and their pages, what each sprite is (its rect,
height, flags), the camera as numbers, the light sources and their values
(the sun by the hour, lamps, windows, beacons, headlights - where and how
bright), the weather's state, and the tuning numbers it wants (fog, cloud
size, dither strength...) as parameters with the engine's defaults. The
picture, the counts and the world identical.

## Scope

- Files: `engine/engine/gl/` and a new engine renderer beside it (your
  layout: e.g. `engine/engine/render/` - deferred.js, shaders, lighting
  model, turn); `engine/engine/main.js`; isometrica `client/glview.js`
  (gone, or a thin adapter of data if a seam needs one), `lighting.js`
  (world logic only: hours, day/night, which lights, beacons' phases; its
  `Config.gl` methods delegate to the engine's renderer), `turner.js` (the
  turn's timing and which sides stay; the mesh, its context and its draws
  the engine's), and every isometrica or lab file that imports what moved
  (`buildingview`, `carman`, `demolition`, `fires`, `weather`, `smoke`, the
  lab's lighting bench...). Bench: `engine/perf/bench/glsink.js` and
  `gpu/page.js` - drawing through the engine's renderer now where they can,
  their hashes still equal. Docs, in the same commits: `engine/CLAUDE.md`
  (WebGL section; the renderer now the engine's), a new engine skill
  `engine/.claude/skills/rendering/` for how the renderer works (the model
  is `isometrica/.claude/skills/citygen`), isometrica's `rendering` skill
  cut to what the world hands in and when (light, weather, smoke, camera,
  chunks - the world's side), `isometrica/CLAUDE.md`, the root `CLAUDE.md`
  package lines (isometrica "lighting" → the world's lights; the renderer
  under engine), `knowledge/depth-and-gl-core.md` §5 and `cost-model.md`.
- Not: any change to what is drawn or in what order; no state cache, no
  reordered call (each is its own measured step - SKILL §9.3); the frame
  flags; the zoom/resolution mechanism beyond moving it; the games' code
  beyond following a moved import; `Config.gl`'s methods the world calls
  (`elevation`, `calm`, ...) keep their names and meaning.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`,
  `CONSTRAINTS.md`; STATE.md Decisions). The engine never imports
  isometrica; nothing touches `window`/`document` on import; `npm run lint`
  checks the boundaries. The API a game sees stays objects and setters
  (CONSTRAINTS) - typed arrays inside.
- The line, to settle each case: GL, GLSL, buffers, targets, passes and
  shading maths are the engine's; when, where and how much (an hour, a lamp's
  place, a cloud's drift, a picture's pixels) are isometrica's. A world
  number used inside a shader becomes a uniform or a parameter isometrica
  hands in, with today's value - not shader text in isometrica. If the
  isometric projection (`PROJECTIONS`, `DEPTH_OF`) can't be data (a matrix
  or coefficients) without changing pixels, the engine owns it as one of its
  cameras and isometrica picks it - write down which.
- At the end, isometrica has no `getContext("webgl2")`, no `gl.` call and no
  GLSL: `grep -rnE "#version 300 es|getContext\(.webgl|\bgl\.[a-z]+\(" 
  isometrica/src` prints nothing (say what is left and why if not).
- Old code deleted, not kept beside the new; no flag (a pure move).
- Commit after each part that passes `npm run perf:check`, so a cut-off run
  resumes from the tree - e.g. (1) the deferred renderer and its shaders,
  glview gone; (2) lighting's plug-in side; (3) the turn; (4) docs and
  skills. If a part can't land identical, ship the parts before it and say
  what stood in the way.
- Two unmerged branches change shader looks in `glview.js`/`lighting.js`
  (`claude/pensive-hawking-7qjowo`, `claude/trusting-sagan-yuxhnh`): don't
  merge them; they will be redone on the engine's files.
- Every file:line in `knowledge/` is from its as-of commit: open the code
  before acting on a ref; move the as-of of every note you rewrite.
- Never run `npm run perf:gpu` without `--quick --no-push` and output to the
  OS temp dir (it commits and pushes otherwise).

## Look-ahead

- Expected gain (counts model): none - every count equal.
- Enables: B5 (the stream and the sprite records the engine's), B11 (the
  pass depth states), B15 (a proxy or mesh pass and a shadow map) - all in
  engine files, measured on engine benches. Forecloses: nothing; locks in
  what isometrica hands in - keep it data (records, numbers), never
  callbacks into the hot loop.
- Kill criterion: hashes or fingerprint differ and can't be made equal.

## Acceptance

- C: every count of every scene and config equal to `baseline.json`
  (`npm run perf` - "counts and hashes equal" for all); allocations not up.
- U: within noise (±10%).
- V: frame hashes unchanged; `world:compare` IDENTICAL with flags off and
  with the defaults.
- Checks: `npm run perf:check` clean.
- The grep above empty in `isometrica/src`.
- G questions to queue: any GL call whose cost a real GPU should confirm.

## Commands

- `npm run perf 2>&1 | grep -v "equal\|: ok -" | tail -n 40` - only what
  differs.
- `npm run perf:check 2>&1 | tail -n 40`.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table, no
pasted logs (if the Write tool refuses the file, write it with a shell
heredoc). Add: what isometrica hands in now, in five lines; where the line
fell on each hard case (projection, the turn, weather numbers). Commit on
the program branch as `git commit -m "<one-line subject>" -m "<body, at most
five lines>"` - the subject alone on its line; don't push.
