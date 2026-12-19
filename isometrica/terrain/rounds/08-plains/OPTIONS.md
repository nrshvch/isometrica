# Round 08 - plains: mountains in a few ranges, the rest open country

Track: A (world shape), with round 07's water folded in. The owner
(2026-12-15): the continents are "full of mountains, as if the whole world
is the Himalayas"; wanted: mountains in a few areas of a continent (e.g.
along its border), mostly plains in the middle; plains not tied to the
world's middle. Research: knowledge/plains.md (even Asia, the least flat
continent, is ~59% flat; high rugged mountain ~10% of land; young belts on
margins), knowledge/earth.md (Meybeck's classes).

## The problem, measured

`tools/relief.mjs` (new): each 512-tile cell of land classed by the height
range of a 32-tile square at its middle (flat <= 1 step, rolling <= 3,
hilly <= 7, mountain more), per landmass; `contact.png` bottom row maps it.
The game: **14/20/27/39%** flat/rolling/hilly/mountain - mountain-class
ground over every continent, plains only at the coasts. Two causes, about
equal: belts and hill country everywhere inside a continent (convergent
edges between its own plates; hills from a 7,000-tile fbm over half the
land), and the low country's own detail (downs 20, knobs 5 - alone 15%
mountain).

| Option | Replicates                            | flat/roll/hilly/mtn | plains per landmass 1/2/3 | high >= 100 | water <= 150 tiles (median) |
| ------ | ------------------------------------- | ------------------- | ------------------------- | ----------- | --------------------------- |
| game   | -                                     | 14/20/27/39         | 33/35/46%                 | 4%          | 57% (100)                   |
| A      | the Andes, the Rockies                | 27/33/26/14         | 62/61/68%                 | 4%          | 73% (80)                    |
| B      | Eurasia: one belt, the Urals, uplands | 33/33/21/13         | 65/63/79%                 | 3%          | 68% (88)                    |
| C      | Africa, Australia, the Deccan         | 33/34/23/11         | 65/73/82%                 | 2%          | 65% (88)                    |

Target (CONCEPT): ~35/30/20/15; plains 55-70% a continent. Water: share of
temperate land with a river, lake or the sea within 150 tiles
(`startwater.mjs --land 1`; round 07's target 90%). Land, continents and
coasts as the game's (the same macro map, reshaped: `lib.mjs` reshape).

Common to all: the low country's detail a third (downs 6, knobs 2); every
belt not kept worn to low old ridges (kept at 0.32: 27-67 steps along the
belt, the Urals - at 0.15 it became a flat plain); rivers reach 12 (the
game's 40): more rivers, still narrow (3-5 drew 20-tile slabs over 5-7% of
the land). Cost: the same macro map, a few ms more to build; `height` as
cheap as today's.

## A - mountain rims

Each continent gets one young cordillera along one side of its coast,
300-2,000 tiles inland, each continent a different side; all other belts
worn; hill country only near coasts; the interiors plains. Look at: the
world map's white rims on four coasts, and `contact.png` "a coastal
cordillera rising from the plains" - the mountain front with lakes at its
foot. Rebuilt after gate 2: before, it kept the game's own belts and read
as B. Not reviewed since.

## B - one range and uplands

Each continent keeps its one greatest belt whole, wherever it runs (by a
coast or across the middle), its others worn to old ridges; hill country
in coherent upland regions of a few thousand tiles (a quarter of the
land), plains between. Look at: the world map (the game's main ranges
kept, the rest gone) and "an upland region between plains".

## C - tablelands

Only the world's two greatest belts kept (its snowy tops); plateaus behind
escarpments much commoner, their edge warped at 1,500/500 tiles; low hills.
Look at: the world map's grey-brown tablelands - the one option with a new
silhouette - and "a plateau edge": up close it is still a straight
29-step wall a river slips through. A scarp that bends at tile scale, with
spurs, outliers and a gorge (and a railway's way up) where each river
crosses, needs `src/` work (the macro map's 128-tile cells cannot bend it).

## Review

Gate 1 (Fable): not ready - A 3/3-4, B 3/2-3, C 2-3/3-4: A and B one world;
plains bare lawns; worn belts featureless; rivers slabs; C's scarp a ruler.
Fixed: worn belts as old ridges, B's uplands, C's warp, riverFlow 12.
Gate 2 (Fable at its usage limit; the reviewer on the session's model):
not ready - A 3/3, B 3/3, C 3/3-4. All three close to the targets and far
less mountainous; still: A and B one world (A since rebuilt), plains are
contour-striped lawns with speckle in the relief map rather than coherent
sheets, C's scarp straight up close and without gorges, and the kept range
(also the game's) a smooth snow dome - 126-214 steps with no wall, ridge
or col. Water missed by all (65-73% against 90%): the reviewer's and our
view is that it comes from thin streams (round 07's open work), not wider
rivers. Its pick to show first: C (the only new silhouette), B beside it.

## Asked of the owner

Which shape for the continents: A (ranges along one coast each, plains
inland), B (one great range each, uplands between plains) or C
(tablelands - plateaus and escarpments, two snowy ranges in the world)?
Or a mix, e.g. A's rims with C's plateaus inland. On the pick: the
plains get landforms of their own (incised valleys, low cuestas, coherent
sheets), the kept ranges a crest with walls and cols, then the streams
for findable water. Round 07's continents question (5 as today, or D's 7) stays open: say if you want it decided with this.
