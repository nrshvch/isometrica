# 06 - isometrica's sources ask only the frames their change needs; P1's flags on

Priority: P1 - Do nothing when nothing changes | Backlog: B13

## Goal

With step 04's flags (animFrames, wakeDue, idleSkip) a still bench scene
draws nothing, but a still town in the game is drawn 30/s: traffic, clouds,
smoke, blinkers and lightbars ask every frame (`world:frames`, step 04
REPORT). Make each of isometrica's sources ask the frames its visible change
needs, and no more - the rule: a source that moves things asks at the rate
that moves them about one screen pixel a frame (their speed in screen pixels
a second, so zoom counts), capped at the game's 30; nothing seen moving,
nothing asked. Then turn P1's three flags on by default (engine
`Flags.define(..., true)`, as P2's were - `engine/engine/flags.js`
`defaults`), so the game gains it.

## Scope

- Files: `isometrica/src/client/` sources that ask (`grep -n "Frames.ask"`:
  carman, lighting - clouds, daylight, fog, rain, blinkers, lightbars -
  smoke, generator/spritecache painting, animatedsprite sea, vkaria
  coreclock, fires, roadworks, clearworks), `client/frames.js`, the engine's
  `game.js` only if the asking API needs it, `engine/engine/game.js` and
  `components/animatedspriterenderer.js` flag defaults,
  `isometrica/tools/world/frames.mjs`, the skills and CLAUDE.md lines that
  describe frames (isometrica `rendering` camera.md, Frames; engine
  CLAUDE.md, Frames).
- Not: city-sim's `client/pace.js` (the game's own rate caps; it keeps
  working on top), the core's clock and rules, anything P3's.

## Constraints

- The skill's §1 and §6 hold (`.claude/skills/engine-perf/SKILL.md`);
  CONSTRAINTS.md - the games keep working, the picture is the owner's.
- A source asked too seldom looks steppy: never below what moves things a
  pixel a frame while they're on screen; blinkers and lightbars keep their
  on/off times exactly (ask at the switch, `ask(source, ms)`), not a rate.
- Traffic: ask only while a car is on screen and moving (carman's views
  know which are seen); a car off screen moves on its records with no frame.
  Clouds and daylight at a rate by their speed (`weatherSky` caps dt at
  0.1 s - frames further apart than that must still move them right).
- `?engine=` now names exactly the flags on (`isometrica/src/client/
  engineflags.js`); `frames.mjs`'s default `--flags` should be the engine's
  defaults (all six) so it measures the game as it runs.
- Every file:line here and in `knowledge/` is from its as-of commit: open
  the code before acting on a ref; list the ones that moved in the report.

## Look-ahead

- Expected gain (counts model): frames/s in a still town by day 30 → the
  cars' need (zoomed in, few on screen) and ~0 on a carless street; zoomed
  out at 0.5 cars move half the pixels - ~half the frames. Process CPU s/s
  follows frames (G, step 04: 0.25 drawn 30/s → 0.006 still).
- Enables: the lit pass at a lower rate (B10, P3); P3 inherits a loop that
  draws only on change.
- Cheapest spike: traffic and clouds alone by `world:frames` (they dominate
  by day); kill criterion: a source that can't drop below 30/s without a
  steppy look the owner rejects stays at 30 - reported, not forced.

## Acceptance

- C: `world:frames` per source and frames/s, town and city, day, night,
  rain, out: before (all six flags, sources as now) vs after. A still town
  by day under 30 frames/s; a carless view near 0.
- V: `npm run perf` hashes equal the baseline (the bench starts all off);
  `world:compare` - the game's picture at one game time unchanged (frames
  fewer, not different).
- Checks: `npm run perf:check` clean (its world:compare already differs from
  the merge-base by P2's default-on - compare with `--compare=HEAD~N..HEAD`
  from this step's first commit).
- G questions to queue: process CPU s/s of the game, still town by day and
  night, before and after, Chrome, Edge, Firefox (Firefox's timers wake
  more - step 04).

## Commands

- `npm run build:city-sim`, then `npm run world:frames -- <served url>`
  (`isometrica/tools/world/frames.mjs`; `--city=town|city`, `--only=`).
- `npm run perf`, `npm run perf:check`.

## Report

`REPORT.md` beside this brief, in the template's shape
(`.claude/skills/engine-perf/brief.md`): at most 400 words and one table, no
pasted logs (if the Write tool refuses the file, write it with a shell
heredoc). Commit on the program branch as
`git commit -m "<one-line subject>" -m "<body, at most five lines>"` - the
subject alone on its line; don't push.
