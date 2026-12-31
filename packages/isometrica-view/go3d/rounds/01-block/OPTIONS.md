# Round 01 - the block: which way should the 3D world look?

Scene: one short street on a gentle slope (16 x 11 tiles, fixed data,
`lab/3d/round1/data.js`): a cliff behind, a town house 1x2 (4112), a
bungalow with garage 2x1 (4121), a corner shop 1x1 (3011), a villa with
garden 2x2 (4322), a road with a T junction, broadleaf and conifer trees,
a lamp, a parked car, grass meeting sand, a strip of water. Lab page
`lab/3d.html?scene=round1&opt=a|b|c|d&time=day|night&level=0|1`
(`&cam=wide|close`, `&texels=16`); keys a-d, n (day/night), 0 and 1 flip
it without reloading; drag to turn. Sheets: `contact.png`, `closeup.png`,
remade by `node packages/isometrica-view/go3d/rounds/01-block/sheets.mjs`.

Every option draws the same plans (`round1/draw.js`); a style says the
colours, how a box is made and how a piece is tagged. Windows and the lamp
are lit at night by a glow byte a vertex (or the atlas's alpha), no light
a lamp; the lamp's pool of light is one additive disc.

## Counts (whole block, `cam=wide`, by day; Chromium, software GL)

| option     | level | draw calls | drawn tris (with shadow pass) | block tris                 | a building (L0 / L1) | buffers | texture |
| ---------- | ----- | ---------- | ----------------------------- | -------------------------- | -------------------- | ------- | ------- |
| A texel    | 0     | 7          | 4,520                         | 2,264                      | 202-386 / 40-74      | 120 KB  | 85 KB   |
| A texel    | 1     | 7          | 1,828                         | 918                        |                      | 54 KB   | 85 KB   |
| B faceted  | 0     | 7          | 8,628                         | 4,318                      | 326-748 / 40-74      | 199 KB  | 0       |
| B faceted  | 1     | 7          | 3,852                         | 1,930                      |                      | 108 KB  | 0       |
| C soft toy | 0     | 10         | 7,654                         | 3,826                      | 322-540 / 40-84      | 122 KB  | 0       |
| C soft toy | 1     | 10         | 2,238                         | 1,118                      |                      | 42 KB   | 0       |
| D ink      | 0     | 8          | 19,518                        | 2,272 + 2,497 ink segments | 202-386 / 40-74      | 145 KB  | 0       |
| D ink      | 1     | 8          | 6,382                         | 918 + 759 segments         |                      | 56 KB   | 0       |

Night adds one call (the pool). Calls: the block merged (1 + shadow), two
tree pools (2 + shadows), water; C's soft (VSM) shadows add blur passes; D
adds the ink. Block tris include the ground (~700 at L0). All within the
budgets (`knowledge/threejs.md`: 290-1,970 a building at L0, 26-106 at
L1). Trees a tree, L0 / L1: A, B, D 30-34 / 5-10; C 50-194 / 10-36 - over
the budget's 17 / 5, and A, B and D's L0 crowns are about twice it too.

## A - texel

Flat, simple geometry; every surface a pixel texture at one density (32
texels a tile; 16 behind `&texels=16`), nearest filtered, 42 colours, 34
cells of 16x16 painted by code (`shared/texel`) into one 128x128 atlas.
Windows are 2-triangle quads with a window cell, so detail costs texels
not triangles - the cheapest option in triangles. Mipmaps average a cell
to its colour far away, so level 1 and beyond keep the look for free.

- Costs per building family: geometry as plain as D's, plus a role → cell
  table and a few cells painted (10-20 lines each). Every vertex carries
  texel UV and a cell (+9 bytes); the writer tags UVs by face (`planarUV`).
- Rules out: curves and smooth gradients (texels stretch), fine shape
  detail as the main language. Cells shimmer a little zoomed far out
  (linear mipmaps, cells kept half a texel inside - no seams seen).
- Snow: a snowy cell set, or a shader mix to white on up-facing texels.
  Night: glass texels glow (alpha), per-window on/off by the glow byte.
  Weather: fog and a wet darkening; rain streaks could be cells too.

## B - faceted

No textures; every face one flat colour of ~45, light does the rest. More
shape: roof slabs with overhang and depth, corner trims, framed windows
with bars and sills, chunky crowns, ground split into triangles of jittered
shade, the cliff broken into jagged facets.

- Costs: the most geometry work a family (every frame and trim is
  modelled); the most triangles at L0. Vertex colour only: 18 bytes a vertex.
- Rules out: pattern (brick, tiles) except as geometry.
- Snow: up-facing faces to white by normal in the shader. Night: glow byte.
  Weather: light and fog only.

## C - soft toy

Pastel vertex colour that shades smoothly - darker where things meet the
ground, lighter up the walls, the grass drifting across the block -
chamfered bodies, rounded roofs (a curve of facets), round smooth-shaded
crowns, warm sky and ambient, soft shadows (VSM).

- Costs: medium geometry (chamfers, curved roofs are generic), gradients
  automatic. Crowns must be cut to budget; soft shadows cost passes.
- Rules out: the pixel look the owner named; crisp edges.
- Snow: white on top by normal blends well with the gradients. Night: the
  warmest; glow byte. Weather: fog suits it best.

## D - ink (the program's own)

The old 2D game was drawn: outlined sprites. D carries that into 3D -
muted paper-warm colours, light in three hard steps (toon), a dark ink line
on every crease and open edge (`shared/mesh` `edges`, one draw call for
the block). Simple geometry; the line does what detail would, and it keeps
buildings apart when zoomed out.

- Costs: geometry as simple as A's, colours only; edges computed once a
  model (11 ms for a chunk's 40 houses in the bench - on a worker). The ink
  is 6 triangles a segment: more than the block itself here.
- Rules out: textures (ink and pattern together are busy), dense detail.
  Line width and aliasing differ across GPUs; far levels must drop ink.
- Snow: white fills under the same ink read very well. Night: the ink
  fades into the dark (it darkens to night-blue), lit windows carry it.

## The program's pick

A, texel - it is the owner's stated wish ("textures still can have
pixelated look, in voxels like"), the cheapest in triangles (windows and
bricks are texels), its far levels are free (mipmaps), and night comes out
of the same atlas. Take from B its shape where it is cheap: roof overhang
with depth and the jagged cliff. Density: 32 texels a tile (16 makes a
brick an eighth of a storey); the owner should compare `&texels=16`.

Verdict: (the owner's words, dated)
