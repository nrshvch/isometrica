# Round 07 - water a player can find

Track: A (world shape) + round 05's water. The owner, after the preview
(2026-12-15): scrolling far from the city, no sea, no lake, no river;
streams wanted that run down the creases to rivers, lakes and the sea;
perhaps a game's world with continents further apart. Research:
knowledge/erosion.md (flow routing, filling vs breaching), findings
(round 05: the streams climbed).

## The problem, measured (`tools/startwater.mjs`, 30 start spots)

A 1080p screen at the farthest zoom (0.5) shows ~45 tiles round its
middle (tile 64x32 px), ~22 at zoom 1. The game draws only the sea
(Terragen's rivers are not in the game yet), and startSpot asks for land
all round at 120 tiles - it starts cities away from water on purpose.

| Starts (30) | sea median / p90 | river median / p90 | water on the first screen |
| game today (sea only) | 449 / 1660 | (not drawn) | 10% |
| game, if rivers were drawn | 449 / 1660 | 160 / 399 | 13% |
| A start by the water | 188 / 1139 | 28 / 767 | 100% (all within 32) |
| B wetter country | 449 / 1907 | 60 / 96 | 40% (all within 116) |
| C seas between | 28 / 36 | 559 / - | 100% (all within 40) |

Any temperate land (40 random tiles), distance to the sea: game 570
median / 2234 p90; C 124 / 617.

**Target (proposed, for the reviewer):** water on the first screen
(within 45 tiles) at every start; a river, lake or the sea within ~150
tiles of 90% of temperate land; from anywhere, a stream within ~60 tiles
whose course leads down to one of them.

## Streams in the creases (all options; `streams.png`)

Round 05's streams were routed over ground filled where it held a pit -
and the ground is full of them (the erosion filter's creases close at
their ends): on the massif sheet 62% of the stream links ran through
filled basins, 29% rose on the drawn ground, 31% lay in a crease. That is
what the owner saw climbing. Now (CARVE=1, iso --carve 1): every basin a
stream runs into that is 1.5+ steps deep is a pond or a lake, full to its
lip (water never crosses a dry basin); a shallower sill is cut through
(the stream's tiles lowered so none is higher than the tile upstream -
breaching, the alternative to filling); no sliding or drawn meander, a
little roughness only on flats. Same sheet: 2% of links rise (after the
shaping pass), 93% lie in their crease; starts' sheets 0-1 rising, 72-100%.
Cost in a game: a priority flood over a block it already has (cheap); the
catchment needs a margin - the open question for the game's design.

| Option | Replicates | land | largest | top5 | region sd | relief f/r/h/m | max |
| game | - | 29% disc | 60% | 94% | 0.298 | 14/20/27/39 | 218 |
| A | game's world | same | same | same | same | same | same |
| B | game's world, riverFlow 3 | same | same | same | same | same | same |
| C | plates, 12 clusters | 29% disc | 34% | 96% | 0.277 | ~14/21/28/37 | 213 |

## A - start by the water

The world as it is; a city starts within 30 tiles of a river or the sea
(most real towns did), the 120-tile land rule eased to 60. The game must
draw round 05's rivers and lakes and these streams. Look at: `starts.png`
second sheet - a river mouth and a bay on the first screen.
Cost: none in the generator; startSpot ~4,000 tries.

## B - wetter country

Rivers reach thirteen times further up the drainage (riverFlow 3 cells,
the game's 40): the land threaded with rivers ~120 tiles apart, every
start has one within ~100 tiles, streams lead to it. Starts anywhere, as
today. Look at: `starts.png` third - the river along the valley; its
small rivers still drawn straight between drainage cells in places.
Cost: none extra (the same drainage).

## C - seas between

A game's world: 12 continents of more even size (largest 34% of land, the
game's 60%), set further apart, the same land share - every coast nearer,
seas between; a city starts as a harbour town within 40 tiles of the sea.
Look at: `worlds.png` (left game, right C) and `starts.png` fourth.
Cost: the same macro map.

## D - the mix (the reviewer's, after gate 1)

C's seas with a milder split (7 continents at the game's grow: largest
45% of land, top 5 94%), B's rivers at a middle reach (riverFlow 5), A's
start (within 30 tiles of a river or the sea). Starts (30): water within
32 tiles at all, sea within 400 at 80%; temperate land (40): any water
within 150 tiles at 85%, p90 224. Look at: `worlds-d.png` (left game,
right D), `starts-d.png`. Not reviewed yet (built from the verdict).

## Review - gate 1 (terrain-reviewer, Fable): not ready

| Measured (reviewer's runs) | A | B | C |
| starts: any water median / max | 20/32 | 52/116 | 28/40 |
| starts with water on the 1st screen | 100% | 45% | 100% |
| starts: sea within 400 | 70% | 45% | 100% |
| temperate land: water within 150 | 57% | 90% | 70% |

- A: believable 4 (world) / 3 at the start (a smooth river band over
  terraced ground, vector-smooth lake shores), varied 4. Fixes the start,
  not the country: scroll away and it is as dry as today.
- B: believable 3 (small rivers ruler-straight, right-angle bends between
  drainage cells), varied 4. Best country; the first screen missed.
- C: believable 3 (one landmass cracked by channel seas; a range ringing
  a coast), varied 4. Harbour at every start, dry inland; continents'
  targets missed (largest 34%, 12 of them).
- Streams: climbing fixed (1 rising link in ~1,160 over nine windows);
  still 20-37 deg off the fall line on hills, straight runs of 25-40
  tiles on grid axes, a comb of hairlines (34560,24320), courses that
  start and stop in open ground, lakes and stubs cut at the window's
  edge. The one fix: route streams and lakes on a world-anchored
  catchment, never the view window, every course ending in water; then
  bend the straight runs.
- Target, the reviewer's: water within ~22 tiles (zoom 1) of every start,
  not under the town; sea or a navigable river within ~400 tiles of 90%
  of starts; water within 150 tiles of 90% of temperate land; streams by
  a follow-the-water test (from a start, the drawn water leads downstream
  to a river, lake or the sea without a gap, 90% of starts); per window
  0 rising, 0 dead ends, no straight run over ~10 tiles.

## Asked of the owner

Which way to findable water: start by it (A), more rivers everywhere (B),
a world of seas between (C), or the mix (D: 7 continents, riverFlow 5,
starts by water) - the reviewer's pick to show. The streams no longer
climb but are not ready (dead ends, straight runs): finished on the
direction picked, before any of it reaches the game.
