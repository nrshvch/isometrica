# Terrain program - state

Read first by `/terrain` (`.claude/skills/terrain/SKILL.md`). Under 60
lines: history goes to the run log, one line a run; a round's long
account to its folder (round 04's: rounds/03-massifs/ACCOUNT.md).

## Decisions (the owner's)

- A world like the real one, still in tiles: continents, archipelagos,
  plains, hills, mountains; the poles' ice later. Research, measure, look,
  review; the owner approves (visually too). A general solution: generic
  libraries, isometrica the first application.
- Height model: slopes stretch to 3 steps a tile (V4), then break into a
  wall - on the voxel ground (2026-12-26, isometrica-view's `docs/view.md`) to 4, a step a
  quarter of a cube tile, the map unsmoothed and no transitional tile yet;
  flexible underneath, rules on top. Heights unlocked, no cap. Each
  tile owns its four corners; one transitional tile beside a cliff;
  vehicles on 0-1 step slopes. 3D ground parked.
- Land ~30% of the disc, a few continents, much water; land anywhere (the
  rings only set biomes). Scale: ~10 m a tile, ~2 m a step.
- Saves and the hand-made cities may break; nothing else may.
- Concepts (sheets from data) before code; a game-designer reviewer
  playtests every option first. The game's ground lighting is the game's.
- 2026-12-15: rounds 01-06 picked and in the game as Terragen
  (`packages/terragen`): continents apart, massifs, mesas, fjords, escarpments,
  sea cliffs, drainage-routed valleys and rivers, dithered steps (C, 12
  tiles), rock and snow by climate. Streams left out (they climbed).
- 2026-12-15 (round 08 brief): too mountainy - mountains in a few areas
  of a continent (e.g. along its border), mostly plains in the middle;
  plains not tied to the world's middle. Cities may start anywhere
  (plains, slopes, tops; citygen adapts), so the world is not shaped
  round start spots. Keep a few high snowy ranges (climate by height).

## Next step

Round 08 (rounds/08-plains/OPTIONS.md, contact.png) waits on the
owner: plains-dominated continents - A mountain rims (one cordillera a
continent), B one range and uplands, C tablelands; all riverFlow 12,
worn belts as old ridges (gate 2: 3/3, 3/3, 3/3-4). On the pick: into
`packages/terragen` (world.js's belts and hills; heightOf's downs and knobs),
perf (earth.height ~99% of a block's cost: keep it cheap, detmath);
plains' own landforms (coherent sheets, incised valleys); the kept
ranges' crests (walls, cols: today a smooth dome, the game's too); then the streams on a world-anchored catchment (round 07's open work:
every course ending in water, no straight runs) and lakes on the plains.
Round 07's choice (D: 7 continents, riverFlow 5, starts by water) is
folded into round 08: the continents' count stays open (asked again).
Also open: rivers and lakes drawn in the game (flowing look), trees off
steep ground.

## Run log

- 2026-12-14: setup (skill, agents, CONCEPT, measure); rounds 00-03:
  baseline, world shape (V1: accept only great), cliffs, massifs (V4: 3-
  step slopes).
- 2026-12-15: round 04 gates 1-13 (up to 4/4/4.5/4): world shape,
  coasts, rivers, hill country, dither; the owner: the look OK, the world
  very nice. Round 05: water design 4/4/4/4; streams out (owner).
- 2026-12-15: round 06 - Terragen in city-sim. Round 07 - findable water: sea median 449 tiles from a
  start, 10% see water on the first screen; options A-D, streams carved
  into creases (2% rising, 93% in a crease); sent to the owner.
- 2026-12-15: round 08 - plains. The game measured 14/20/27/39% flat/
  rolling/hilly/mountain (Earth ~60% flat); tools/relief.mjs (class map,
  per landmass); research knowledge/plains.md; options A-C at 29-39%
  flat, 11-14% mountain; gates 1-2 (Fable hit its limit at gate 2); A
  rebuilt as true rims; sent to the owner.
