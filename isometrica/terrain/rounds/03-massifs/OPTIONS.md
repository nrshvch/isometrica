# Round 03 - massifs and cliffs at city-sim's scale

Status: three iterations done; the reviewer (Fable) still says not ready
(believable 3.5, varied 3.5, playable 4.5, the owner's taste 3.5). Shown
as it stands (skill §2), with the one question it puts.

## What the round settled

- Scale: a tile ~10 m, a step ~2 m (city-sim's buildings); landforms ~6x
  smaller than the Earth's, relief compressed above the towns
  (`tools/scale.mjs`, `scale.png`). Peaks ~200-260 steps.
- Height model: slopes stretch to **3** steps a tile (rock, scree; not
  drivable), walls past that (`max2-max3.png`, LEDGER V4).
- No contour bands round peaks (V3). Walls by landform: a trough's side
  (ramp, wall, bench), coasts, escarpments.
- Mountains: `massif.mjs` - ridges and spurs, U troughs, gullies after the
  erosion filter (`gullies.mjs`), guided by the smooth mountain (no
  needles, no pits: 0 in 90,000 tiles).

## The question (`rugged-gentle.png`, 900 tiles each)

- Left, iteration 2: rugged, rock bands under the snow - reads like the
  liked fjord and Alps; up close it broke the rules (needles, pillars).
- Right, iteration 3: clean, rules kept - but gentle: hill country, the
  trough's wall a thin ribbon in meadow.
- The owner picked **gentle** (LEDGER V5): it suits a tiled world. The
  rugged plan below is set aside; round 04 keeps iteration 3's ground.
- (Proposed, not taken: rugged, kept clean - height back (~260) with
  gentler faces (ridge exponent 1.6 -> 1.2), walls only under a mountain
  (40+ steps above them), 2-3 bands on tall sides, headwalls where spur
  valleys end; floors with a river channel and lakes. `close-k2.png` is
  the best close view so far.)

## Held for round 04

The world under the massifs (round 02's): land 18% against ~30%, one
continent 78% of the land, 18 belts against 3-6, the lozenge mesa island,
level-topped sea cliffs.
