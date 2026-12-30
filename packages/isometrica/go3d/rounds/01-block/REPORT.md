# Round 01 - the block - report

Result: done - four directions on one fixed block, both times, both levels;
sheets made and looked at; all checks pass. Nothing committed.

What each is (details and costs in OPTIONS.md):

- A texel - plain geometry, 16x16 pixel cells painted by code
  (`shared/texel`, new, with tests and a bench) into one 128x128 atlas;
  32 texels a tile (16 with `&texels=16`), nearest filtering, 42 colours;
  lit windows are glowing texels (the atlas's alpha).
- B faceted - flat vertex colour, more shape: overhanging roof slabs,
  trims, framed windows, ground in shaded triangles, a jagged cliff.
- C soft toy - pastel colour that shades smoothly (contact darkening),
  chamfered bodies, rounded roofs, round smooth crowns, VSM soft shadows.
- D ink (own) - the 2D game's drawn look: toon light in three steps and an
  ink line on every crease (`shared/mesh` `edges`, new), muted colours.

| option | calls L0/L1                   | block tris L0/L1 | a building L0/L1 | texture |
| ------ | ----------------------------- | ---------------- | ---------------- | ------- |
| A      | 7/7                           | 2,264/918        | 202-386/40-74    | 85 KB   |
| B      | 7/7                           | 4,318/1,930      | 326-748/40-74    | 0       |
| C      | 10/10                         | 3,826/1,118      | 322-540/40-84    | 0       |
| D      | 8/8 (+2,497/759 ink segments) | 2,272/918        | 202-386/40-74    | 0       |

Pick: A, with B's roof overhang and jagged cliff - the owner's own words
("pixelated look, in voxels like"), the fewest triangles (windows are
texels), far levels free from mipmaps, night from the same atlas.

Surprised me: D's ink costs more than the block it outlines (6 triangles a
segment); texel seams came from sampling at a cell's edge and its mipmaps
(fixed: kept half a texel inside); 16 texels a tile makes a brick an eighth
of a storey, so 32 is the default; B and C read alike until C got round roofs.

Look at first: `contact.png`, then `closeup.png` rows 1 vs 2 (the level
switch); live: `lab/3d.html?scene=round1&cam=close`, keys a-d, n, 0/1.

Checks: lint, format:check, `npm test` (181 + 44), bench (planarUV 60k
vertices 0.74 ms; edges of 40 houses 11 ms), test:3d 4/4 (goldens as they
were), build:lab - all pass; no console errors in the 16 stills or keys.

Not done / caveats:

- Stills are software GL (SwiftShader); frame times not measured.
- Trees over budget: C 50-194 triangles a tree at L0 (budget 17); A, B, D
  30-34. A finished style cuts crowns.
- Lamp light is a ground disc only; web research brief (unverified lines
  marked in artref.md).
- D's edges take 11 ms a chunk (JS sorts): a worker's job, not a frame's.
