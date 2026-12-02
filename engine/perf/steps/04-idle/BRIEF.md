# 04 - Do nothing when nothing changes: animation, wakeups, idle frames

Priority: P1 - do nothing when nothing changes (T1, T2) | Backlog: B8, B2, B1

## Goal

Today the engine's loop wakes on every display refresh (60-144/s) to draw
at most `game.fps` (30), and draws every capped frame whether or not
anything changed (`engine/engine/game.js`, `tick`). On the G run
(`engine/perf/runs/2026-12-01-desktop-118bkp9`) a still scene costs the
browser 0.23 CPU s/s, 60 rAF/s and 30 frames/s. Make the engine wake only
when a frame is due and draw only when something changed, with an explicit,
friendly way for things that change on their own to say so - and measure
how much of that isometrica's real scenes can use.

## Scope

- Engine (`engine/engine/`): `game.js`, `time.js`, `world.js` (it already
  has `invalidate` and a stale list), `components/animatedspriterenderer.js`,
  the camera/viewport where a camera move or resize must count as a change,
  `flags.js` (the new flags), `counters.js` (new counts).
- Bench (`engine/perf/bench/`): the fake clock gains `setTimeout` /
  `clearTimeout` so wakeups stay exact; the scenes and runner run every
  scene in each config; `baseline.json` updated only for new counters - the
  base config's existing counts and hashes stay equal.
- isometrica (`isometrica/src/client/`): everything that changes the picture
  on its own asks for frames through the new API - find them all (the sea,
  weather and clouds, smoke, blinkers and lamps, traffic, the time of day /
  light, the turn, the camera's own easing, anything animating in `glview`
  or `lighting` by the clock). Read `isometrica/.claude/skills/rendering/`
  first. Their look must not change.
- city-sim / food-rider: only if they drive the loop (city-sim's `pace.js`
  sets `fps`); they keep working.
- Docs: `engine/CLAUDE.md`, isometrica's rendering skill where it describes
  the frame rate, root `CLAUDE.md` only if commands change.
- Not: the renderer's GL work, glview's passes, culling.

## Constraints

- The skill's `CONSTRAINTS.md` and §6 hold. The API games use stays
  friendly: objects and methods (e.g. `game.requestFrame()`, or a component
  or ticker declaring it animates and at what rate) - your design, written
  down in `engine/CLAUDE.md`. Consider a rate per request (the sea or the
  clouds may need far fewer than 30 frames/s - the loop draws at the highest
  rate asked for), and say why you chose what you chose.
- Three flags, each its own lever, default off until the gate: `animFrames`
  (B8: an animated sprite sets its sprite and invalidates only when its
  frame changes; it keeps today's visible pace exactly - one frame per
  `1000 / 30` ms of time by default - so its picture is unchanged; whether
  to honour its ignored `speed` is not this step's), `wakeDue` (B2: a timer
  to the next due frame, then one rAF; dt from the rAF timestamp, never
  assumed), `idleSkip` (B1: no tick-and-render when nothing changed since
  the last drawn frame; still wake for due timers, input, and frames asked
  for). Lever order B8 → B2 → B1; B1 needs B8.
- What counts as a change for `idleSkip`: the world invalidated (any
  transform or sprite change - `world.invalidate`), a game object added or
  removed, the camera moved / zoomed / turned, the viewport resized, a
  frame asked for. Tickers: a ticker that changes nothing must not keep the
  world awake; one that changes something invalidates through what it
  changes. Think through what else - text, opacity, layers - and list it.
- Differential test (the agentic lens): an always-draw config hashing every
  frame beside the idle one - every frame `idleSkip` skips must hash the
  same as the last drawn frame in always-draw. Put it in `npm run perf` so
  CI-like runs keep it.
- **Measure isometrica's real need** (a C count, valid with headless
  Chromium/SwiftShader): in a served city-sim build with a generated city
  (`isometrica/tools/world/`, Playwright is installed globally), camera
  still, 10 s: frames asked for per second, by source. Same at night, in
  rain, zoomed out. That decides how much P1 gains in the game and which
  sources to rate-limit next.
- Pause on a hidden page still works; `game.uncapped` still means "draw
  every refresh" (a debug panel's).
- Long output through `tail -n 40`; big files in ranges; open the code
  before relying on any ref here or in `knowledge/`.

## Look-ahead

- Expected (C, bench): still-10k frames/s 30 → 0 and wakeups/s 60 → 0 after
  settling with all three flags; movers/anim wakeups/s 60 (120 at 120 Hz)
  → 30; anim-10k-1k invalidations 1 000 a frame → 1 000 per frame change
  only. G (next owner run): still CPU s/s 0.23 → ~0.
- Enables: rate-limiting expensive passes (the lit pass when light is
  unchanged, B10); locks in the request-a-frame API every renderer honours.
- Kill criterion: if isometrica's real scenes ask for 30 frames/s from
  sources that can't be rate-limited, `idleSkip` gains only in menus and
  pauses - keep it (cheap) but report it plainly.

## Acceptance

- C: as above, from `npm run perf` with each flag alone and all three on,
  interleaved in one process; the base config's counts and hashes equal the
  baseline.
- V: the differential test passes; `npm run perf:check` clean including the
  world compare (world fingerprint IDENTICAL with the flags as the games will
  run them).
- U: A/B in one process only (measuring.md); report it, don't gate on it.
- G question to queue: still and moving CPU s/s and frames/s with the flags
  on, in the owner's next run (`perf:gpu` must run the configs - make it so
  if it does not yet).

## Commands

- `npm run perf` (with `--flags=`), `npm run perf:check`, the world tools.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table
(scene × config: wakeups/s, frames/s, invalidations, hashes equal), plus
the isometrica need per source in a few lines. Shell heredoc if the Write
tool refuses. Commit on `engine-perf` as
`git commit -m "<subject>" -m "<body ≤5 lines>"`; don't push.
