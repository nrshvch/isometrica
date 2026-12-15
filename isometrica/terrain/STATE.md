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

Round 07 (rounds/07-water-near/OPTIONS.md) waits on the owner: findable
water - A start by it, B wetter country (riverFlow 3), C seas between (12
continents), D the reviewer's mix (7 continents, riverFlow 5, starts by
water). Streams carved into their creases (CARVE=1, iso --carve 1; basins
1.5+ steps as ponds/lakes) - no longer climb, not ready: on the pick,
route them on a world-anchored catchment, every course ending in water,
no straight runs; the reviewer's targets in OPTIONS.md; then gate 2. Also
open from round 06: rivers and lakes in the game (flowing look), trees
off steep ground. Done since: snow and cold by altitude (core/climate),
haze by height, ground blocks ahead of the camera on two workers, a block
2-4x cheaper to the bit (`terrain:blocks` pins it; isometrica skill
`rendering`, chunks.md). What follows is round 04's account.

Round 04 (gentle, V5), in rounds/03-massifs/ (a.mjs on 02-cliffs/world.mjs
and massif.mjs; variant.mjs a bench, its options from env). Done: trough
walls only under a mountain; riverbeds; five continents kept apart (gap 14,
grow 0.2 apart from land 0.24: 30% of the disc, largest 60%); sides bent at
2,500 tiles (bigWarp); mesas only in warm dry country; snow by climate,
lying by shade and hollows (iso); no needles/pits; sea cliffs that wander;
the shore eased, coves; archipelagos; escarpments rarer and uneven;
meandering gullies and walls; iso at MAX 3 with walls under 4 relaxed;
massifs no steeper than 2 a tile from the sea (shoreSlope). Gates 1-2 of
round 04: 3/3.5/4.5/3, 3.5/3.5/4.5/3.5. Since gate 2: river valleys in
the low country (o.valleys, two networks), coves at 45 tiles, beaches
that vary (shoreVary), sea cliffs more often (cliffFrom 0.12); iso relax
0.8/24 iterations (1-2 walls 582 -> 209 on the arctic coast), snow and
rock eased in at their edges. Since gate 3: rivers drawn as water on the main
valleys (riverAt, iso's water), the low country rising from its valleys
to divides (up to o.downs 20 on rolling downs; the isotropic swell only in
hill country), sea cliffs 8+ steps or none (cliffMin). Since gate 4: hill country from
the erosion filter over a smooth swell (o.hills in a.mjs), the shore's
step eased (smoothShore), iso relaxes walls under 5. Since gate 5: drainage routed on a 64-tile grid
(drainage.mjs, o.drain): valleys and rivers from the distance to routed
channels, rivers wider with flow. Since gate 6: rivers as trees (no X, wandering
flats, curves, mouths at the coast), foothills without walls (wallFrom
90), hill gullies that wander, bluffs varied and eased, sand only on
shores, mesas only in the warm middle (mesaWithin 6000). Since gate 7: rills
cut as V's down the smallest routed channels (o.rills 3.5), spurs and
hollows at 50 tiles between them (o.knobs 5), rivers into the foothills
(belt 0.3) and down the troughs' floors, bluffs varied at 45 tiles and
dropping to a beach at river mouths, no trough wall or deep gully on a
foothill (wallFrom 130, gullyFrom 140). Since gate 8: mountain
gullies half as deep (8 steps: no toothed blocks on steep flanks), gentle
slopes gathered into 3-step drops with flats between (o.benches), water
routed over the coast heightOf has (rivers into the drowned gullies'
inlets, no canals across headlands; o.mouth 0.85), valleys ranked by
reach where two meet (no seam where the nearest river changes). Since gate 9:
benches only in patches of hill country (~400 tiles, drops of 2-5 steps,
none on downs, cut by the rills); an escarpment's plateau lifts all its
land, so a gully dipping under the sea there is a valley, not a drowned
inlet with a 13-step bluff round it (the water routed the same); sea
bluffs vary more at 45 tiles; gentle-cliffs back at 33920,28096. Since gate 10: sea
cliffs Dover or none (cliffMin 12, cliffLow 12, cliffFrom 0.02 - more
cliffed coast, all of it tall), mountain gullies 7 (no 6+ walls on the
massif), the spurs and the valleys' rise without fine octaves. Since gate 11:
sea cliffs one long face, the land behind easing down inland (cliffTilt
150, the cliff's switches eased); a renderer option for the owner, one-
or three-corner tiles lit at half (lighting-corner.png: today | half) -
the game's ground lighting, not changed without the owner. Since gate 12:
hill country's knobs follow the drainage (spurs between the rills,
hollows along them - no domes); the escarpment's edge bent at 2200 tiles,
not 700 (fronts, not lobes); a sea cliff's minimum height and its 45-tile
variation at the shore only, its tilt after them - no ring or knolls
behind it. Owner, 2026-12-15: the look OK, the world map very nice; wants
detail - plains with a bit of noise as in the game now, mountain slopes
less clean; then: the grain's pattern showed, and rather than bumps, noise
on the steps' edges. Since: the steps' edges dithered (o.dither in
heightOf's quant: contours ragged, no lumps), rock texture on the massifs
only. The owner asked to see mesas and fjords: mesas widened (mesaFrom,
mesaInland - before, the only mesa country lay under a massif), fjords
added (a.mjs fjord: a massif's troughs drowned up to ~1,500 tiles in);
gentle-mesas, gentle-fjord, gentle-fjord-arctic. Then: fjords walled -
rock 18-30 steps straight from the water, the mountain above; the dither's
scale: the owner picked C, 12 tiles (dither-scales.png). Open next: inland
water - lakes, mountain rivers, waterfalls (round 05, proposed). Lighting: the owner keeps the game's (2026-12-15) - the game lights the ground well; sheets drawn without --corner, and the terrain program doesn't touch lighting. Open: belts 30 (22 averaged; target
3-6), lowland contour rings (see findings), a light comb on long flanks.
Sheets: world-r04-islands, gentle-range, gentle-coast, gentle-lowland,
gentle-cliffs, gentle-hills, gentle-downs, gentle-mouth,
gentle-foothills, gentle-massif, gentle-river.

The round 01-02 list was allowed 2026-12-14; then the owner opened the
environment to every host.

## Run log

- 2026-12-15: round 07 (owner: no water found near the city; streams
  down the creases; continents apart). Measured: the game draws only the
  sea, starts inland on purpose - sea median 449 tiles, water on the first
  screen at 10% of starts. Options A-C, streams carved (2% rising, 93% in
  a crease, from 29%/31%); gate 1 not ready (A 4/3/4, B 3/4, C 3/4);
  D built from its mix. Sent to the owner.

- 2026-12-15: rivers measured: no neighbouring river tiles 2+ steps apart (hills 399 tiles: 464 level / 238 one step; desert 944: 1558 / 149) - they fall smoothly, no waterfalls (those were the streams'). Lake beds set under the level: no hatch at the shores.

- 2026-12-15: the owner left the streams out (they read as climbing, across the slope); kept wide rivers, lakes, mountain lakes. Sheets re-rendered without streams; the reviewer now measures anything drawn along the ground (findings). Next: lake polish (flat floors, no hatch), then the game's rivers and lakes design.

- 2026-12-15: gate 18 4/4.5/4.5/4 (streams in the creases) - presented; a meander where no crease steers. Open polish: lake floors flattened (hatch at shores), the stream at the back mesa's foot. Next, its own design gate: the game's water (stream strips like roads, falls, lakes) in src/shared/gen/terrain.js.

- 2026-12-15: gate 17 3.5/4.5/4.5/3.5 (D8 diagonals, too many streams, blocky lakes). Courses traced whole, smoothed and slid into the crease; streams from 600 tiles; lake shores on the unrounded ground. Gate 18 sent.

- 2026-12-15: the owner: mountain streams looked like polylines over the mountain, not in its creases. Water now routed over the ground itself (fixed blocks, unrounded ground with its gullies, roughened flats), curves through tile middles; windows still agree. Gate 17 sent.

- 2026-12-15: gate 16 4/4.5/4.5/4 - presented to the owner (water-massif, water-fjord, water-mesas; gentle-fjord-arctic held). Polish open: fjord's 1-2 step ledges and one fin, wall height varied at ~200 tiles; lake shores on a smoothed ground; a check that no course climbs.

- 2026-12-15: gate 15 3.5/4.5/4/3.5. Fixes: water one system (streams on drainage channels, lakes on fixed blocks, breached unless deep and on a course; windows agree), mesas lobed and notched, no spires, none over rivers; fjord sides under 60 steps eased to slopes, the fjord sheet moved to 30780,18290 (both shores high). Gate 16 sent.

- 2026-12-15: gate 14 fixes - fjord walls cut into the ground (1-2 walls 256->25, arctic 196->10), mesas as caprock noise with talus (no discs, no lens mounds); round 05 first concept: tools/water.mjs (lakes, tarns, streams, rivers, falls off walls), sheets in rounds/05-water. Gate 15 sent.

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
- 2026-12-15 - round 04: islands, escarpments, meander, MAX 3 + minwall
  4 as iso's defaults, shoreSlope; to the gate.
- 2026-12-15 - round 04 gate 1: 3/3.5/4.5/3; fixed world shape (land
  30% of the disc, largest 60%), snow, mesas; knolls tried and dropped.
- 2026-12-15 - round 04 gate 2: 3.5/3.5/4.5/3.5; valleys, coasts, relax,
  soft snow and rock edges; to gate 3.
- 2026-12-15 - round 04 gate 3: 3.5/3.5/4.5/3.5; rivers as water,
  drainage-shaped low country, cliffMin; to gate 4.
- 2026-12-15 - round 04 gate 4: 3.5/3.5/4.5/3.5; eroded hill country,
  smooth shores, bluffs 8+; to gate 5.
- 2026-12-15 - round 04 gate 5: 3.5 (nearly 4)/3.5/4.5/3.5; routed
  drainage; to gate 6.
- 2026-12-15 - round 04 gate 6: 3.5/3.5/4.5/3.5; rivers as trees, wall
  rows, comb, sand; to gate 7.
- 2026-12-15 - round 04 gates 7-13: up to 4/4/4.5/4 with the corner
  lighting; shown to the owner: the look OK, the world very nice, more
  grain wanted on plains and slopes - added.
- 2026-12-15 - round 05: streams out (owner); rivers and lakes kept. Design
  "In the game" (05-water/DESIGN.md) through 3 reviewer passes to 4/4/4/4:
  one water API, levels from the banks, fords and a plain bridge with
  rivers, rare upland falls. Waiting on the owner.
- 2026-12-15 - round 06: Terragen in city-sim (owner: integrate, rivers
  later with a flowing look). The generator is now `src/terragen/` (the
  rounds' files re-export it), the same numbers in every engine
  (shared/detmath, V8's sort emulated); core terrain on its ground, own
  tile corners; steep slopes and rock walls painted (shared/gen/slopes);
  generated towns at startSpot; Peepsville/Peepstown removed; preview.
- 2026-12-15 - "no slopes in the game": the game draws Terragen's slopes
  and walls as the sheets do; towns started on the flattest land for 900
  tiles round (h 2..30, citygen's spread), none 2+ steps in sight. Now
  startSpot wants 8+ steep stretches within 48 tiles, the town within 40;
  steep ground over ~2.2 a tile bare rock. Trees still on the steep.
