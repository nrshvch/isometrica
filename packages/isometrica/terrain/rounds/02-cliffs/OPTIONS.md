# Round 02 - cliffs, grouped continents (a checkpoint, not ready)

Track: A and B. After the owner's verdict on round 01 ("mediocre": no
cliffs, weird continents, not grouped; the bar is great).

## Built

- The height model's shaping pass (`tools/shape.mjs`): a tile's own
  corners, stretched to 2 steps, then a wall; the transitional tile at the
  foot. `tools/iso.mjs` draws the walls.
- Continents from plates grown into clusters near the middle, unequal,
  an ocean between, the map's edge always sea; land 29% of the disc.
- Landforms: sea cliffs on stretches of coast with coves, escarpments set
  back from the coast, mesa fields, massifs from distinct peaks.
- Ground truth: `tools/real.mjs` - the real Alps, Dover, Monument Valley,
  the Drakensberg in our tiles, measured (knowledge/real.md).

## The reviewer (strict, first pass): not ready - believable 2, varied 3

A five-blob template (fixed since: plate clusters, differs by seed); most
land a high table (fixed: lowlands); massifs a fine staircase; cliffs by
noise thresholds, sea cliffs blocking harbours (reworked); walls drawn
as a palisade. Second pass not run: the massifs regressed (parallel fins)
and the approach changed (below).

## Next (round 03)

Build to the real places' numbers; and as an option, mountains from real
elevation patches chosen by the macro map (exemplar synthesis, Zhou et
al. 2007) against noise-built ones. Walls drawn as rock (one face, strata,
the brow). The reviewer on Fable at the gate.
