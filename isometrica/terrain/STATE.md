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
- A program in this repo (skill + `isometrica/terrain/`), demos on lab
  pages; lean on tokens without losing quality: agents only where a fresh
  context pays (research, review).

## Next step

Round 01 (CONCEPT.md's open questions ride along; defaults until
answered) (track A): research
in parallel with `terrain-researcher` - plate tectonics generators;
domain-warped noise with continent masks and ridged mountains; erosion
(stream power); Earth's statistics (hypsometry, landmass and island
sizes) - then 3-4 world-shape options, measured, reviewed, presented.
Track B's round B1 (research: RCT/OpenRCT2 corners and walls, Locomotion,
OpenTTD slopes, Factorio cliffs) can run alongside.

## Research hosts (cloud sessions)

Blocked (round 01, not in the environment's allowed hosts): en.wikipedia.org,
www.wikiwand.com, www.redblobgames.com, simblob.blogspot.com,
undiscoveredworlds.blogspot.com, iquilezles.org, hal.science,
diglib.eg.org, www.cs.purdue.edu, bioone.org, escholarship.org,
www.sciencedirect.com, h-schott.github.io, fastscape.org,
ar5iv.labs.arxiv.org. The notes from round 01 lean on search snippets
and memory (marked); re-read once the owner allows these.

## Run log

- 2026-12-14 - setup: skill, reviewer and researcher agents, CONCEPT.md,
  `tools/measure.mjs`; round 00 baseline (`knowledge/current.md`).
