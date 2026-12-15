# Terrain - the concept

Where the terrain program is going and why. The owner's words are the
source; what is _proposed_ waits for a verdict, what is _decided_ has one
(LEDGER). Prune as decisions land; the history is in LEDGER.

## Intent

A world as varied as the real one, still in tiles: continents and seas,
archipelagos and lone islands, plains, rolling country, hills and
mountain ranges; cliffs where the land breaks; the poles' ice. Any part
of the world should look different from another, as on Earth.

## A general solution (_decided_, 2026-12-14)

Not tied to a game, and as little as it can be to isometrica: the
generator (macro map, relief, detail, the height model and its rules) is
built as generic libraries in `shared/` - a seed and parameters in,
heights and cliffs out - and isometrica is its first application (its
climate, tiles, sprites, roads are the integration). It could serve
another project. The program's way of working (research, options,
measure, review, the owner picks) is just as portable.

## The world is a disc, not a sphere (_decided_, the climate)

The climate rings the world (`core/climate`): hot in the middle (Earth's
equator becomes a point), the north at the rim (Earth's poles become a
ring). So "latitude" is the distance from the middle, and everything on
Earth that goes by latitude goes by it here: deserts near the middle,
temperate land, the arctic, the ice at the rim. Earth's analogies have to
be read through that: the rim is long (it is most of the world's area -
55% of today's land is in the north), the middle is small. Land lies
anywhere, as on Earth (_decided_): the rings set the biomes on it, not
where it is.

## Where it stands (round 00, `knowledge/current.md`)

One noise sum everywhere: 39% land in ~13,000 islands, the largest under
1% of the land; every region alike (land share sd 0.003 over 8x8
regions); heights -12..11 steps, neighbours never more than 1 apart, 80%
"rolling" ground, no flat plains, no mountains. Pictures:
`rounds/00-baseline/`.

## Track A - the world's shape (_proposed_)

Two stages, so heights stay on demand:

1. **Macro map**, made once from the seed: a coarse grid (e.g. 512² or
   1024², 64-128 tiles a cell, 0.5-4 MB) holding land/sea, base height,
   and a relief class (plain, hills, mountains, plateau, ice sheet) per
   cell. Made by something that knows geology - plates and their
   boundaries (ranges where they meet, island arcs, rifts), maybe a coarse
   erosion pass for valleys and drainage. Or designed by hand as a layout.
2. **Detail**, per grid point on demand: the macro map interpolated, plus
   noise whose kind and strength follows the relief class (ridged noise in
   mountains, low and smooth in plains, domain-warped coasts).

**Massifs** (the owner: "like the Himalayas or the Alps"): mountains
come as great ranges - broad belts of many peaks, ridges and deep valleys
between, foothills round them - not lone cones. Their peaks are snowy:
snow by altitude as well as by the climate (a snow line that falls
toward the rim), so the highest ranges are white even in the green ring.
A world has at least one Himalaya-sized belt (thousands of tiles long)
and a few Alps-sized ones.

Candidate approaches for round 01's options (research first): plate
tectonics; domain-warped noise with a continent mask and ridged
mountains (the cheap upgrade of today's); erosion-shaped (stream power);
a hand-laid macro map with procedural detail.

Targets (_decided_ 2026-12-14: like the real world - a few continents,
a lot of water - yet a world still good to scroll across: no ocean so
wide it is dull to cross; Earth's in brackets, _inferred_ until round 01's
research):

| Measure (`terrain:measure`)                      | Today                   | Target                                                               |
| ------------------------------------------------ | ----------------------- | -------------------------------------------------------------------- |
| land share                                       | 39%                     | ~30% [29%]                                                           |
| largest landmass, share of land                  | <1%                     | 40-60% [~57%]                                                        |
| top 5 landmasses, share of land                  | 1%                      | 80-90% [~90%]                                                        |
| regions' land share sd                           | 0.003                   | > 0.2                                                                |
| landmasses >= 1,000 cells (64² t.)               | 0                       | 5-8, as continents                                                   |
| mountain belts > 1,000 tiles long                | 0                       | 3-6                                                                  |
| relief: flat / rolling / hilly / mountain (land) | 14/20/27/39% (round 08) | ~35/30/20/15%; plains (f+r) 55-70% a continent (knowledge/plains.md) |
| highest point, steps                             | 11                      | no cap: tried and seen                                               |
| widest open ocean, tiles                         | -                       | round 01 to propose                                                  |

Heights have no cap by design (the real world has extremes). How high
looks right is found by trying: the reviewer sees tall land at the
game's zoom and turns (track B's visibility), and the owner decides.

## Track B - the height model (_proposed_)

Round 03 (LEDGER V4): slopes stretch to **3 steps** a tile before they
break - 3 a steep rock or scree slope, not drivable (vehicles 0-1);
walls only past 3. Under 2 a steady 3-4 slope drew as a checkerboard of
1-step walls; with 3 the real Alps read like a relief model. 231 shapes
(painted). The text below was written for 2 and stands otherwise.

Today (TTD-like): heights at grid points, shared by the four tiles round
each; neighbouring points differ by at most 1 step; 19 tile shapes;
levelling drags the land along (`planLevel`). The generator does not
enforce the 1 step: its noise is only tuned small enough not to break it
(none in ~1 M points measured, but nothing forbids it) - the limit lives
in the tiles, and it is what keeps the land low and rolling.

The owner's direction (_decided_): **unlock the heights; make the cliffs
look right.** The generator is free to make any land - a massif, a
sheer coast - and cliffs happen wherever the land demands them. The
work is in how they look: **stretch, then break.**

- A grid point may be up to **2 steps** from its neighbour: the tile
  stretches (twice as steep). Over two tiles the land can rise 4, not 2.
- Past 2 the ground **breaks: a cliff**, a vertical wall along the tile
  edge (RollerCoaster Tycoon's, Locomotion's), its face textured (rock by
  the climate and the height: the program's one piece of art).
- **Transitional slopes** soften a cliff: the tiles next to it take up
  to 2 steps each toward it, top and foot, so a cliff rises out of a
  slope and lands on one, and only what is left is wall. A shaping pass
  between the generator and the tiles does it: raw heights in, tile
  shapes and walls out, the same for generated land and for land the
  player shaped.
- The model is flexible (a tile can be raised alone, as in Locomotion);
  **rules** constrain it: e.g. no pit or well deeper than 3, no needle
  higher than 3 over all its neighbours, cliffs only so high, roads only
  on 0-1 step slopes. The numbers are the owner's.

What it means (_inferred_, to check in round B1):

- Shapes: with 2 steps an edge, 85 tile shapes against 19 today (3 steps: 231) - times every ground, its spills and shores. Painting them all as
  sprites grows the atlas ~4.5x; drawing the ground's shape in the
  renderer (track C) or composing a tile from its corners would not.
- Data (_decided_): **each tile owns its four corners** (RCT's way);
  neighbours may disagree, and a wall stands where they do. Today's
  corners are shared grid points (`gridPoints`), so this is a change to
  `core/terrain`. Simpler and more flexible; generated on demand, only
  the tiles a player shaped are stored.
- Visibility (_to try_): tall land in the orthographic view hides what is
  behind it - a range with the camera's back to it, a tile at a cliff's
  foot. Locomotion lived with it by turning the camera. Round B tries it
  at the game's zoom and turns; a perspective camera is a later option,
  orthographic the default.
- Everything that reads heights changes: `core/terrain` (slopes,
  planLevel), `surface.js`, roads and `roadrules`, foundations, buildings'
  placement, citygen, traffic's slope speeds, the client's ground and
  picking (a tall cliff hides tiles behind it), shores, the tilesets.
  Saves break (accepted); the hand-made starting cities go (generated
  towns replace them, accepted).

## Track C - 3D ground (_parked_, 2026-12-14)

Not design: a way to draw the same ground - a height-field mesh per chunk
in the engine's deferred renderer, looking exactly like the sprites. Its
only reason would be cost: cheaper to draw than painting and holding a
tile picture for every shape. Parked; one standing rule: **whenever the
sprite ground gets costly** (more shapes, a bigger atlas, a slower
chunk), weigh 3D against it - would it be cheaper, would it fix the
case - and research it once the sprites reach a dead end. Validated
strictly against the sprite ground if ever built.

## Track D - the poles (_later_)

The rim as the real polar lands: a high ice sheet (thick, flat-topped,
steep margins - cliffs at its edge into the sea), icebergs and pack ice
on the water, grey rock under snow, not white everywhere. After A and B.
(Snow by altitude belongs to track A's massifs.)

## Answered 2026-12-14

- Layout: from a seed, Earth-like - no hand-drawn map, no copy of Earth.
- Land anywhere, as on Earth: the continents are not placed by the
  climate's rings; the rings only decide the biomes on them.
- Transitional slopes: one tile each side of a cliff.
- Vehicles drive only on 0-1 step slopes: a 2-step slope is already a
  kind of cliff to them, and no one drives over a cliff.

## Open questions for the owner

(none now - round 01 will bring its own)

## Scale (decided 2026-12-14)

A generator takes the scale as a parameter - metres a tile, metres a step
(`tools/scale.mjs`) - and builds landforms in metres, so the same library
serves another game at another scale. Isometrica's is city-sim's: a tile
~10 m, a step ~2 m, from its buildings. Open: real mountains at this scale
are ~2,000 steps high and a third wall (knowledge/real.md); how much relief
is compressed above the towns (a step worth more metres high up, the
valleys true to the buildings) is found by trying, and shown to the owner.
