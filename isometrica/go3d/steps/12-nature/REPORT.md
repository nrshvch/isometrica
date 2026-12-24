# 12-nature - report

Status: built, committed on `build12`; round 1 of the verifier's review
answered (last section). How it works is written once, in the
skills: `generators` models.md (Nature; Animals), `buildings` going-up.md
(Clearing ground), roads-vehicles-smoke.md (Smoke). `2D.md` was checked
against the code as it was used; nothing in it was found wrong.

## Against the brief

1. **Every kind its own model** (`view3d/plantmodels.js`), from the
   generator's own plan of it (`shared/gen/trees` `model`: the limbs and
   the crown's lumps, 2D's sizes and colours): oak, beech, ash, alder and
   birch a skin round their own lumps (`shared/skin`, new); the pine a bare
   red trunk, branches on 2D's spiral, a tuft each; the spruce three
   three-sided pyramids over a trunk, one turn (the owner's words); snag, stump, log,
   crossed logs, dead tree, dry stump, log and logs; the saguaro's two
   forms, the prickly pear's two. Both seeds of each.
   Four levels to the fog, a mesh a chunk and level (every kind in one
   draw), not a pool a kind: 34 kinds and forms by four levels would be up
   to 136 draws, the chunks are what it was before.
2. **Stones**: the four pictures and their mirrors, stone for stone where
   the picture has them, on the slope, where `getRock` says.
3. **Snow** by 2D's share in the shader: at most 0.7 of the leaves, from the
   top of each tier, tuft and crown down, none on trunks; stones and dead
   wood from their tops.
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
6. **Planted trees** drawn where they were planted, their ghost too. The
   catalogue lists no trees, as 2D's did not (an earlier claim here of their
   picture in it was wrong).
7. **Light, shadows, picking**: `lit`, the hill's shade, cast and taken
   shadows as trees had; a tap on a crown picks the ground behind it.

## Levels

They end at 26, 36 and 88 tiles from the eye (as many pixels on every
canvas); the last is for a tree ten pixels tall or less. A chunk's nearest
geometry is cut in 3 by 3 cells, each at the first or the second level by its
own distance; further out a chunk changes whole. From the second on a plant
casts as fewer faces than are seen. Triangles, the four levels:

| kind                   | near    | second | third  | far    |
| ---------------------- | ------- | ------ | ------ | ------ |
| oak, beech             | 64      | 26     | 18     | 13     |
| ash                    | 74, 82  | 26     | 18     | 13     |
| alder, birch           | 68      | 26     | 18     | 13     |
| pine                   | 94      | 42     | 15     | 9      |
| spruce                 | 12      | 12     | 12     | 3      |
| snag, dead tree        | 31-73   | 13-34  | 7-19   | 7-19   |
| stump, log, logs       | 28-50   | 12-24  | 4-8    | 2-4    |
| saguaro, prickly pear  | 158, 84 | 51, 60 | 39, 40 | 12, 40 |
| a heap of 5 or 6, of 3 | 130, 90 | 35, 21 | 11, 12 | 7, 6   |

What play3d holds at each switch is in the last section.

## Counts

As first built (now: the last section). 640 by 400, four yaws over the same places, before (cd344a5) and after.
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
- Bytes: a chunk's plants are in two-byte positions now (20 bytes a vertex
  for 26). At pan3d's window over seed 9, at the furthest zoom, 89.4 MB are
  held (82.4 before; its bound is 96); at 45 px a tile 78.2 (31.7). As first
  built; now in the last section.
  pan3d itself was not run (told not to).

## Pictures

Each row a model: 2D's generator's two sides, then 3D near from three
sides, the second, third and far levels, then under snow near and at the
third. 3D's are the lab's models page's.

- `broadleaf-1.jpg` (oak, beech, ash), `broadleaf-2.jpg` (alder, birch),
  `conifers.jpg` (pine, spruce, snag), `deadwood.jpg` (stump, log, logs),
  `dry-1.jpg`, `dry-2.jpg` (the savannah's), `stones.jpg`, `bears.jpg`.
- `fix1-*.jpg`: the review's places before and after (last section).
- `game.jpg` (from before the review): seed 9 - a wood being cleared (earth only where a bulldozer
  has got to), the grass coming back over it, the wood at a low sun, the savannah, the north under snow, trees a blast
  knocked down.

## Differences from 2D, for the owner

- A spruce is three three-sided pyramids over a trunk that shows (your
  words), where 2D's was a shaggy cone to the ground of five tiers.
- Crowns are one faceted lump each of one kind's green, toned by face, where
  2D painted patches of three greens; a birch's is less bright than 2D's.
- Far trees are simpler shapes; 2D drew every tree whole at every zoom.
- Snow lies from the top of each tier and crown down to a ragged edge; 2D
  had as much of it, in clumps all over.
- Stones follow the slope and are drawn out by it on the steepest; 2D's lay
  flat.
- A plant stands in the middle of its tile; 2D stood trees on the corner
  nearest the camera, so that the sprite covered the tile.
- A tree goes over smoothly; 2D had three pictures of it (30, 60, 90
  degrees). Turned round or seen from above it still falls; 2D's was gone.
- The dust is soft puffs that blend and are lit, each drawn 2.3 times 2D's
  width, thin to its rim; 2D's were pictures, dithered.
- Trees further than 90 tiles from the point looked at do not fall, they are
  gone (2D: those out of the picture).
- The six snowed-over tree kinds and the snowed-over stones are the lab's
  only, as in 2D.

Not this step's, and still missing beside it: the bulldozers themselves and
the dust they drive up (trees go over with nothing seen pushing them), the
blast's fireball and dust (a house is rubble about a second before the trees
round it move), a road or a building left standing till the bulldozer is
there, a burning or blasted yard's own trees.

As 2D, unless you say otherwise: two kinds of wild animal; bears walk with
no heed of roads or houses, and are silent; they are a quarter of a tile
long, a few pixels at the game's own zoom; no stump is left after felling;
no tree moves in the wind; a tree stands in one of four turns; the catalogue
lists no tree.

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

## Checks of the first build (the tree merged with the go3d branch at 7217c97)

- `lint`, `format:check`: clean. `npm test`: shared 281, engine 51,
  isometrica 387, no timeout. `bench`: 27 files. `build`, `build:lab`.
- `test:3d`: all scenes ok, no golden moved. `test:contract`: all passed.
- `test:play3d -- --prod --jobs=2 --update`: all passed but 10d's check
  named above, cured since; then plain: all parts passed. The golden
  was looked at: only the plants differ.
- Not run: `test:pan3d` (told not to), `test:play3d -- --slow`.

## Verifier round 1 fixes

Each at the review's own places: `fix1-snow.jpg` (over: before; 34783,13726
at 90 px a tile, 39783,13326 at 45 and 90; 2D's is in `review1-snow.jpg`),
`fix1-dust.jpg` (the blast and a clearing at 0.05, 0.3, 0.8 and 2.3 s after
the first tree lands, before over after, then the blast at a low sun),
`fix1-switch.jpg` (each row a switch, the camera held: the old first and
second, then the new three), `fix1-wood.jpg` (the opening view, 45 and 90 px a
tile). The models' sheets are made anew.

1. **Snow** lies on the top of each tier, tuft, crown, log and stone, its
   ragged lower edge coming down as the share rises, in the shade under the
   tier above. Each model says how high each corner is on what the snow lies
   on; a crown's heights are set by how much of it is higher (`evened`), so
   that the white is 2D's share. Computed over the faces, by kind and level:
   0.67-0.73 at the full 0.7 (0.74-0.79 on far broadleaves), 0.35-0.45 at
   0.35; at 0.1 a far broadleaf has 0.23-0.30, the others 0.10-0.18.
2. **Dust** is soft from its first frame: a puff turned to the eye, thickest
   in its middle and nothing at its rim, torn by a noise that opens as it
   ages, lit and shaded as the ground under it. 2D's life, rise, amount,
   sizes and colours are as they were.
3. **The far switch.** A fourth level. The third keeps a spruce whole and the
   crowns round and upright; the far one is an upright crown as big as the
   near one looks. A crown or a stone of fewer faces is widened till it is as
   big from round it. play3d now counts each kind's own pixels, it alone
   drawn, across every switch: as many within 10%, mean colour within 8 of
   255, the crowns' sunlit pixels within 25%. Own pixels changed, seed 9:

   | kind   | old: first, second | now: first, second, third |
   | ------ | ------------------ | ------------------------- |
   | spruce | 0, +6.5%           | 0, 0, -2.6%               |
   | crowns | +2.5%, **-21.3%**  | -2.1%, -2.1%, +1.9%       |
   | pine   | -1.9%, -5.6%       | -6.0%, +3.6%, -3.8%       |
   | stones | -8.6%, **-49.0%**  | +5.5%, -7.1%, -2.2%       |

   The old models fail it (crowns and stones at the second switch; the
   crowns' sunlit pixels -28%, now -12, 0 and -22%). A whole wood's mean
   colour moves 0.5, 0.3 and 1.4 of 255 (was 1.7 and 2.7). Every level check
   now waits till every chunk and cell shown is at the level asked for, and
   fails if one is not.

4. **Counts**, 640 by 400, 13 h, over the town's middle, eight ways round:

   | view (tilt, px a tile) | triangles       | the most         | calls  |
   | ---------------------- | --------------- | ---------------- | ------ |
   | near (45, 20)          | 417,000-614,000 | seed 1, yaw 0    | to 50  |
   | between (45, 13)       | 358,000-658,000 | seed 1, yaw 45   | to 63  |
   | furthest (30, 4.6)     | 513,000-648,000 | seed 14, yaw 270 | to 113 |

   (657,795 at the review's view then; 661,000 at seed 1's yaw 0 with the new
   models before the last cuts.) Both raised bounds are lowered to what the
   worst way round needs: near 640,000 to 620,000, zoomed out 740,000 to
   650,000. What was cut: the far level's shapes, and there only trees cast,
   the second level ending at 36 tiles where it ended at 62, no undersides on
   what stands. The rest of the worst near view, 355,000, is the town itself:
   its buildings, ground and cars. A stone heap is 21 to 35 at the second
   level and 6 to 7 far, a far log 2 and stump 4, the second pine 42.

5. **The first switch**: a spruce is one tree on both sides of it and casts
   tier on tier on both, so its dark lines stay; a stone keeps a flat top and
   sloping sides.
6. **The spruce**: three tiers, each drawn down over the one under it, one
   turn, on a three-sided trunk seen below them; 2D's height and width.
7. The catalogue's claim is taken back above, the missing differences added.

Bytes at pan3d's window over seed 9, furthest zoom: 38.4 MB drawn and 51.8
kept, 90.2 together of its bound's 96 (90.9 with the models of the review,
measured the same way). To hold it a far spruce casts by the corners it is seen
by (`addAgain`, `shared/mesh`), and levels not shown go sooner (36 MB, was 64;
the worker's are kept beside). pan3d itself was not run.

Tests put back: a spruce's tiers nest and narrow upwards over its trunk;
winding after a plant is turned, put on its tile and on three slopes (400
tiles, every level); the climate's snow reaches the leaves.

Checks, all passed: `lint`, `format:check`, `npm test` (282, 51, 393),
`bench`, `build`, `build:lab`, `test:3d` (no golden moved), `test:contract`,
`test:play3d -- --prod --jobs=2` with `--update` and then plain (the golden
looked at), and `play3d --prod --seeds=9 --nature --slow=4`. Not run:
`test:pan3d`.

Close to their bounds: the stones' mean colour at the last switch (7.8 of 8),
the triangles furthest out (648,000 of 650,000 at a view play3d does not
take; 622,000 at the most of those it does), pan3d's bytes (90 of 96 MB).
Still to be seen at the second switch: the darkest slits between a heap's
stones close a little, a pixel or two at 23 px a tile.
