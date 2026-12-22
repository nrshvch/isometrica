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
