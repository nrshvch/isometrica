# Terrain program - state

Read first by `/terrain` (`.claude/skills/terrain/SKILL.md`). Under 60
lines: history goes to the run log, one line a run.

## Decisions (the owner's, 2026-12-14, the brief)

- A world like the real one, still in tiles: continents, archipelagos,
  plains, hills, mountains; the poles' ice later. Not noise-tweaking:
  research, measure, look, review, the owner approves (visually too).
- Height model: slopes stretch to 2 steps a tile, then break into a cliff
  (a wall); flexible underneath, constrained by rules (no well deeper
  than ~3). Locomotion-like single-tile raising allowed within the rules.
- Saves and the hand-made starting cities may break; nothing else may.
- A general solution, not a game's: generic `shared/` libraries,
  isometrica the first application. Mountains as massifs (Himalayas,
  Alps) with snowy peaks.
- Heights unlocked: the generator makes any land, cliffs happen where it
  demands; the work is making them look right - 2-step stretched slopes,
  transitional slopes beside a cliff, textured faces (the only art).
- Concepts, not concept art: each design is told through concept sheets
  (maps, sections, tile mock-ups, a paragraph), the agents' stand-in for
  a designer's concept art; the concept is then implemented.
- A game-designer reviewer playtests every option and design before the
  owner sees it (`terrain-reviewer`).
- 2026-12-14 - 3D ground parked: rendering, not design; weighed against
  the sprites whenever they get costly. Each tile owns its four corners.
  No height cap: tried and seen. Land like the real world (~30%, a few
  continents, much water), the world still good to scroll across.
- 2026-12-14 - From a seed, Earth-like; land anywhere (the rings only
  set biomes); one transitional tile beside a cliff; vehicles only on
  0-1 step slopes (2 steps is a cliff to them).
- 2026-12-14 - Scale a parameter (metres a tile, a step); city-sim's:
  ~10 m a tile, ~2 m a step (CONCEPT Scale; `tools/scale.mjs`).
- A program in this repo (skill + `isometrica/terrain/`), demos on lab
  pages; lean on tokens without losing quality: agents only where a fresh
  context pays (research, review).

## Next step

Round 04 (gentle, V5), in rounds/03-massifs/ (a.mjs on 02-cliffs/world.mjs

- massif.mjs). Done: trough walls only under a mountain; riverbeds; five
  continents (cratons placed, `apart`), mesas only in dry country, snow by
  climate (iso --snow 150), no needles/pits (shape.mjs clampNeedles), sea
  cliffs that wander and stop, hills and mountains eased to the shore (no
  seawall), coves and headlands (coastWarp). Reviewer (Fable) 3.5/3.5/4.5/
  3.5 before the last four. Left: islands and archipelagos (landmasses 71,
  top 5 98%), combed flanks and 1-step ribs on rock slopes, one plateau
  blob per continent, 34 belts, land 25% of the disc; then the gate.

## Research hosts (cloud sessions)

Blocked hosts: ask the owner with update_environment (a button to approve).
The round 01-02 list was allowed 2026-12-14; then the owner opened the
environment to every host.

## Run log

- 2026-12-14 - setup: skill, reviewer and researcher agents, CONCEPT.md,
  `tools/measure.mjs`; round 00 baseline (`knowledge/current.md`).
- 2026-12-14 - round 01 verdict: mediocre - cliffs missing, continents
  weird and scattered; accept only great; the reviewer stricter.
- 2026-12-14 - round 02 (checkpoint): shape.mjs, walls in iso, plate
  clusters, landforms, real.mjs; reviewer: not ready (2/3).
- 2026-12-14 - round 01: research (3 notes), options A/B/C, the reviewer's
  playtest, B fixed, C dropped; `tools/iso.mjs` concept sheets.
- 2026-12-14 - round 03: scale, 3-step slopes (V4), massif.mjs and
  gullies.mjs; 3 iterations, reviewer 3.5; shown: rugged vs gentle.
