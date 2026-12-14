# Round 01 - the world's shape

Track: A. Research: knowledge/earth.md, worldgen.md, erosion.md (many
sources blocked: notes lean on snippets and memory, marked). Pictures:
`sheet.png` (top: whole worlds, 128 tiles a pixel - deep blue the warm
sea, pale blue sea frozen beyond the arctic ring; bottom: 160 tiles in
the game's isometric proportions, `tools/iso.mjs`).

| Option | land | largest | top 5  | region sd | relief f/r/h/m (world) | max | warm/green/cold land | build |
| ------ | ---- | ------- | ------ | --------- | ---------------------- | --- | -------------------- | ----- |
| today  | 39%  | <1%     | 1%     | 0.003     | 2/70/28/0%             | 11  | 39/40/40%            | -     |
| A      | 30%  | 33%     | 80%    | 0.23      | 78/15/5/2%             | 76  | 74/29/30%            | 0.7 s |
| B      | 32%  | 59%     | 99%    | 0.33      | 42/19/24/15%           | 98  | 0/20/36%             | 0.8 s |
| target | ~30% | 40-60%  | 80-90% | > 0.2     | ~35/30/20/15%          | ?   | (land anywhere)      |       |

## A - warped noise

Domain-warped fBm continents (Quilez), ridged belts (Musgrave). Look at:
the ribbon continents and swirls. Reviewer: believable 2, varied 3 -
"noise, not geology"; its coasts and islands are the best of the round.
Kept as the contrast; its coast layer may join B later.

## B - plates (recommended)

Tectonics-lite: 18 warped Voronoi plates, continental or oceanic, moving;
collisions raise wide belts (Himalaya), subduction coastal ranges (Andes)
and island arcs, rifts open lakes. Ground over it: flat to hilly country
by a slow field, foothills easing out of the belts, massifs with ridges
along the belt and saddles (passes). Look at: ranges where continents
meet, the island arc top right. Reviewer (before its fixes): believable
3, varied 3, show first; fixed since: relief (78% flat -> 42%), island
arcs, ridged massifs with passes, the pictures.

## C - plates and rivers (dropped)

B worn by stream power erosion: invisible at 128 tiles a cell and it
raised the passes (109 steps against B's 56). Back when rivers are a
track of their own, at the detail scale.

## Asked of the owner

1. B as the base of the world's shape?
2. How tall: the bottom row is one massif at +70 and +160 steps. In the
   game's proportions (a tile ~3.5 steps wide) 70 reads as swells; real
   mountains need ~100-200 steps of relief over ~50-100 tiles.
3. The warm middle: seed 1 puts no land there (no desert or savannah at
   all). Keep "land anywhere", or make sure every ring gets some land?
4. Allow research hosts (STATE.md's list) for the next rounds?
