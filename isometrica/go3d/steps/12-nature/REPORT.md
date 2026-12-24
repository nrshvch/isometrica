# 12-nature - report

Status: built, committed on `build12`. How it works is written once, in the
skills: `generators` models.md (Nature; Animals), `buildings` going-up.md
(Clearing ground), roads-vehicles-smoke.md (Smoke). `2D.md` was checked
against the code as it was used; nothing in it was found wrong.

## Against the brief

1. **Every kind its own model** (`view3d/plantmodels.js`), from the
   generator's own plan of it (`shared/gen/trees` `model`: the limbs and
   the crown's lumps, 2D's sizes and colours): oak, beech, ash, alder and
   birch a skin round their own lumps (`shared/skin`, new); the pine a bare
   red trunk, branches on 2D's spiral, a tuft each; the spruce five
   three-sided pyramids at one turn (the owner's rule); snag, stump, log,
   crossed logs, dead tree, dry stump, log and logs; the saguaro's two
   forms, the prickly pear's two. Both seeds of each.
   Three levels to the fog, a mesh a chunk and level (every kind in one
   draw), not a pool a kind: 34 kinds and forms by three levels would be up
   to 100 draws, the chunks are what it was before.
2. **Stones**: the four pictures and their mirrors, stone for stone where
   the picture has them, on the slope, where `getRock` says.
3. **Snow** by 2D's own sums in the shader: at most 0.7 of the leaves in
   clumps, none on what stands upright, whole tops of stones and dead wood.
4. **Two bears** in `view/herds.js` by 2D's RANGES: 0.3 and 0.1 of the
   regions, one or two, only on their zones' uncleared tiles, polar ones
   over the ice, never out of their region, the ground followed.
5. **Felling** (`view/fells.js`, `view/puffs.js`, `view3d/felling.js`): what
   a bulldozer is coming to stands till it is there; a tall tree shudders
   260 ms, goes over in 700, lies 1300, dissolves in 600, dust along it as
   it lands; stumps, logs, pears and stones go in the dust; the
   ground is grass till the bulldozer is there, bare earth after, then half
   grown (2D's own tileset), then grass, each tile by 2D's clock. Before, 3D
   drew the earth at the order and never took it away. A
   blast's trees go over as it gets to them (500 ms, 220, 144 a tile), away
   from it, and lie there, saved.
6. **Planted trees** drawn where they were planted; their ghost and their
   picture in the catalogue too.
7. **Light, shadows, picking**: `lit`, the hill's shade, cast and taken
   shadows as trees had; a tap on a crown picks the ground behind it.

## Levels

The first ends at 26 tiles from the eye, the second at 62 (as many pixels
on every canvas). A chunk's nearest geometry is cut in 3 by 3 cells, each
at the first or the second level by its own distance. The second casts with
the far level's shapes, slimmed. Triangles, the three levels:

| kind                  | near    | middle | far    |
| --------------------- | ------- | ------ | ------ |
| oak, beech            | 64      | 26     | 13     |
| ash                   | 82      | 26     | 10     |
| alder, birch          | 68      | 26     | 10     |
| pine                  | 144     | 63     | 15     |
| spruce                | 19      | 15     | 3      |
| snag, dead tree       | 31, 73  | 16, 34 | 7, 19  |
| stump, log, logs      | 43-50   | 12-24  | 8-16   |
| saguaro, prickly pear | 218, 84 | 69, 60 | 54, 32 |
| a heap of 5, of 3     | 130, 90 | 65, 39 | 15, 9  |

play3d changes the level with the camera held, on seed 9: a wood 1.8% and
0.9% of the pixels changed (first switch, second), mean colour 1.7 and 2.7
of 255; a savannah 0.4% and 0.7%, 0.1 and 0.5. Held at 4% and 9%, 4 and 6.

## Counts

640 by 400, four yaws over the same places, before (cd344a5) and after.
Counts, not timings (software GL, a shared machine).

| seed, view | calls before | after   | triangles before | after           |
| ---------- | ------------ | ------- | ---------------- | --------------- |
| 9 near     | 40-44        | 42-46   | 334,000-401,000  | 472,000-579,000 |
| 9 opening  | 31-37        | 33-39   | 293,000-356,000  | 407,000-520,000 |
| 9 far      | 94-107       | 95-107  | 402,000-559,000  | 584,000-718,000 |
| 1 near     | 42-47        | 44-49   | 455,000-552,000  | 598,000-684,000 |
| 1 opening  | 30-35        | 30-36   | 345,000-390,000  | 419,000-476,000 |
| 1 far      | 97-117       | 97-116  | 426,000-586,000  | 584,000-738,000 |
| 14 near    | 35-43        | 37-43   | 372,000-459,000  | 460,000-562,000 |
| 14 opening | 31-39        | 31-39   | 297,000-408,000  | 347,000-550,000 |
| 14 far     | 104-115      | 102-116 | 480,000-557,000  | 632,000-715,000 |

- The calls more near by (two to six) are mostly a bear's pool and its shadow.
- The triangles are the plants': 41,000-46,000 things drawn far out were
  trees of one pyramid each; now 39,000-56,000, stones and dead wood among
  them, each its own outline.
- **Two of play3d's bounds are raised** for it: near 490,000 to 640,000
  (measured to 601,632 on seed 1), zoomed out 560,000 to 740,000 (to
  709,396). The calls' bounds (46, 130) hold as they were.
- Bytes: a chunk's plants are in two-byte positions now (20 bytes a vertex
  for 26). At pan3d's window over seed 9, at the furthest zoom, 89.4 MB are
  held (82.4 before; its bound is 96); at 45 px a tile 78.2 (31.7).
  pan3d itself was not run (told not to).

## Pictures

Each row a model: 2D's generator's two sides, then 3D near from three
sides, middle, far, under snow. 3D's are the lab's models page's.

- `broadleaf-1.jpg` (oak, beech, ash), `broadleaf-2.jpg` (alder, birch),
  `conifers.jpg` (pine, spruce, snag), `deadwood.jpg` (stump, log, logs),
  `dry-1.jpg`, `dry-2.jpg` (the savannah's), `stones.jpg`, `bears.jpg`.
- `game.jpg`: seed 9 - a wood being cleared (earth only where a bulldozer
  has got to), the grass coming back over it, the wood at a low sun, the savannah, the north under snow, trees a blast
  knocked down.

## Differences from 2D, for the owner

- A spruce is flat-sided three-cornered tiers (your rule), not 2D's shaggy
  cone; crowns are one faceted lump, where 2D painted patches of three
  greens.
- A plant stands in the middle of its tile; 2D stood trees on the corner
  nearest the camera, so that the sprite covered the tile.
- A tree goes over smoothly; 2D had three pictures of it (30, 60, 90
  degrees). Turned round or seen from above it still falls; 2D's was gone.
- The dust is low-poly puffs that blend; 2D's were pictures, dithered.
- Trees further than 90 tiles from the point looked at do not fall, they are
  gone (2D: those out of the picture).
- The six snowed-over tree kinds and the snowed-over stones are the lab's
  only, as in 2D.

Not this step's, and still missing beside it: the bulldozers themselves and
the dust they drive up, the blast's fireball and dust, a road or a building
left standing till the bulldozer is there, a burning or blasted yard's own
trees.

As 2D, unless you say otherwise: two kinds of wild animal; bears walk with
no heed of roads or houses, and are silent; they are a quarter of a tile
long, a few pixels at the game's own zoom; no stump is left after felling;
no tree moves in the wind.

## Tests

- `plantmodels.test.js`: each model at each level within its triangles, as
  tall and as wide, its mean colour kept, wound as it is lit, in the
  ground, two forms two trees, a spruce's one turn. It takes the place of
  `trees.test.js`, whose shapes are gone.
- `treemesh.test.js`: a chunk's plants, planted, knocked down, left out,
  its cells and what casts. `fells.test.js`, `puffs.test.js`,
  `herds.test.js` (the bears): 2D's numbers. `shared/skin`: tests, bench.
- play3d's own part, `city-sim/tools/play3d/nature.mjs` (`-- --nature`
  alone): on every seed each chunk's plants counted against the core's; on
  the first all 34 forms and 8 stones found, a model of each kind gone to
  and seen on its tile, the switches of level, both bears, a tree planted
  and tapped, a grove cleared and a house blown up.
- One of 10d's checks changed, its bounds as they were: a line's light in a
  mountain's shadow at 20 h is compared with the trees left out. The trees
  this step adds shade that hillside already: 15 of the line's pixels were
  left to tell by, 1346 without them, in step (0.999).
- The play part takes four to five minutes more on seed 9; its waits go
  through frames without drawing them.

## Checks (the tree merged with the go3d branch at 7217c97)

- `lint`, `format:check`: clean. `npm test`: shared 281, engine 51,
  isometrica 387, no timeout. `bench`: 27 files. `build`, `build:lab`.
- `test:3d`: all scenes ok, no golden moved. `test:contract`: all passed.
- `test:play3d -- --prod --jobs=2 --update`: all passed but 10d's check
  named above, cured since; then plain: all parts passed. The golden
  was looked at: only the plants differ.
- Not run: `test:pan3d` (told not to), `test:play3d -- --slow`.
