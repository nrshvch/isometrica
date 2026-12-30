# 09d-ground - review

Verdict: **FAIL** - the light, snow, ice, smooth shading, grid and chunk
edges are right. The shore still shows hard tile shapes the owner named,
and the ground has none of 2D's painted surface, so it reads as flat
plastic next to 2D.

How: this tree's game (Vite dev) and 2D from an `origin/main` worktree,
in headless Chromium. Seeds 9, 1, 14: start, coast, steep ground, snow
line; seed 9 also desert, savannah, ice, a Raise on a chunk edge, clouds
over 15 s. Shot at 85, 32, 24 (tilt 30), 9 px a tile and straight down.
2D's terrain on main differs: compared like for like, not tile for tile.

## Findings, most serious first

1. **Water-land is still tile squares** (brief item 2; the owner's
   "transition between water-land"). A grid point at sea level inside
   land draws a sharp square pool framed by a square sand ring
   (`review-shore-pits-s14.png`; at least 5 within 60 tiles of seed
   14's town, e.g. points 41388,16708 and 41387,16709). Coasts meet the
   water on straight lines with sharp corners and no shallow or wet
   fringe at the waterline (`review-coast-s14.png`, also desert coasts).
   2D's coast also follows the tiles, but its corners are rounded, and a
   lighter band of shallows plus a ragged wet edge sit between the sand and
   the water (`review-2d-coast.png`). In 3D the waterline is where the
   flat water plane cuts the mesh (`ground.js` LIFT = 0.3 step). No shader
   softens it.
2. **The ground has no surface - one flat colour a kind.** Open grass at 85
   px a tile: std 1.9/3.7/1.2 per channel (`review-grass-near-s9.png`) vs
   2D's 20-33 (`review-2d-grass.png`: blades, clumps, flowers); sand has no
   ripples, snow no crust, water no swell. Savannah (2D: golden grass, red
   earth, tufts) is flat tan (181,152,84) beside desert (196,165,108) and
   reads as dirty sand (`review-desert-s9.png`). Textures are allowed
   (CONSTRAINTS); not named in the brief, but the first thing the owner
   sees next to 2D - "smooth" was asked of the light, not the surface.
3. **Darks crushed: colours in by pow 2.2, out by piecewise sRGB**
   (`ground.js:144`, `sky.js:128` vs `engine/three/stage.js:51`). Grass in
   a tree's shadow is (13,38,8); 2D's `albedo * ambient` at ten gives
   (21,43,17) - blacker, bluer half gone. Lit grass (50,102,29) vs
   (53,102,34), sand, snow (208,216,232) and snow in shadow (80,92,112) vs
   (83,92,113) all match. `sky.test.js` uses the same pow 2.2 so it can't
   see it; the report's "shadow exactly 2D's" is not so below ~10%.
4. Minor: the grid fades from 22 px a tile, and the game opens at 21.5,
   so the far half of the start view loses it at tilt 45. 2D drew it
   everywhere. Lit grass is a little less blue than 2D (29 against 34).

## Checked and right

- Smooth light on slopes, walls and breaks sharp (`review-slope-low-s9.png`,
  seed 1's cliff); grid crisp, no moire; line 0.87 of a tile's middle (2D 0.86).
- Chunk edges: 49 normal pairs, worst 0, after a Raise on a chunk edge
  (`review-edit-s9.png`); no seam over snow, rock, shore, desert corners.
- Snow line in patches as 2D (`review-snowline-s9.png`, seeds 1, 14); ice
  floes and edge (`review-ice-s1.png`); far north grey-overcast as 2D's.
- Clouds drift (13% of pixels changed in 15 s), sun shadows drop under them.
- Cars, roads, trees: not broken from 09c at a glance.

## Not verified

Roads under real deep snow (no town in it); frame times; rock lag after edits.

# Second review (HEAD 49b8a20)

Verdict: **PASS** - all four findings are fixed in the running game.
Checked again on seeds 9, 1, 14, with 2D run beside it again from an
`origin/main` worktree (`review2-2d-coast.png`).

1. Waterline: fixed. The pits at 41388,16708 are now one round inlet in
   a ring of sand (`review2-shore-pits-s14.png`). Coasts bend and show a
   lighter band of shallows (`review2-coast-s14.png`, desert coast).
   - Shore at tilt 30 from four yaws on seeds 1 and 14, incl. ground
     rising 3 steps from the water: no water climbing a bank, cliffs
     clean (`review2-steepshore-low-s14.png`).
   - Shore across chunk corners and the ice edge: no seam.
   - Water at mid zoom and tilt 30: ripples, no moire
     (`review2-water-low-s14.png`).
   - Not found near any start: a channel one tile wide.
   - Minor: the line now bulges round every grid point, so it is wavier
     than 2D's coast, which runs straight along tile diagonals.
2. Painted ground: fixed. Open grass std is 13.8/13.9/8.6 at 85 px a
   tile (was 1.9/3.7/1.2; 2D's open grass 18-30, with stones in its
   crop). Savannah now reads as grass with earth, not sand
   (`review2-desert-s9.png`). Sand, ice and water are painted. No
   visible repeat, and no moire from 85 to 7 px a tile
   (`review2-zoom-snow-s9.png`). Snow is still nearly flat (2D's is
   too).
3. Light: fixed. Rendered pixels:
   - a real tree's shadow on grass: (21,42,19) on seed 9, (22,43,21) on
     seed 1; 2D (21,43,17);
   - lit grass: (53.6,101.4,35.3); 2D (53,102,34).
   - Buildings, roads, cars and trees look as before the change
     (`review2-town-before-after-s9.png`).
4. Grid: fixed. It covers the whole opening view (`review2-start-s9.png`),
   shows on snow at 85 and 32 px a tile, and is gone by 9.

- Re-run, still right: smooth slopes; chunk-edge normals after a Raise
  (49 pairs, worst 0); snow line; clouds (13% of pixels changed in 15 s);
  ice floes (`review2-ice-s9.png`).
- Cost: on a real GPU the texture reads are not where the cost is. The
  ground's fragment does 4 map reads, 1-4 skin reads where kinds meet and
  4 more near the sea. Its arithmetic is the issue: about 8 calls to
  `skyNoise` (4 integer hashes each) plus the clouds' 2 layers (~20
  hashes), so roughly 50-60 hashes a fragment over the whole screen.
  This is fine on a desktop GPU but should be measured on a phone before
  a release; a small noise texture would replace most of it. Nothing
  suggests a problem on desktop.
- Outside scope, one line: a whitish ragged smear along some road kerbs
  in seed 9's town (no snow there); it was there before 09d's fixes too.
