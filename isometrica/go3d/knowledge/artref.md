<!-- as-of: b6701e5 | covers: external (web, 2026-12-20), go3d round 01 -->

# How low-poly and texel games get their look (round 01's notes)

A short pass over the web for round 01 (`rounds/01-block`). Searched, not
studied: where a line says "unverified" it is from memory, not a source.

## Texel ("voxel-like") textures

- Minecraft's look rests on a 16x16 grid a block, a fixed small palette and
  short ramps (3-4 shades a material), crisp texel edges, no smoothing or
  dithering ([Minecraft wiki, Textures](https://minecraft.fandom.com/wiki/Textures);
  [a pixel-art blog on the voxel texture look](https://image-to-pixel-art.pages.dev/blog/minecraft-voxel-texture-aesthetic)).
  These are community and blog pages, not Mojang's rules.
- Lower resolution makes things read bigger; 32x packs keep the look by
  redrawing, not upscaling ([Faithful 32x](https://www.curseforge.com/minecraft/texture-packs/faithful-32x/install)).
- One texel density everywhere is what makes it read as one world (the
  same 16 a block on a door, a wall, a tree). Unverified: Minecraft keeps it
  even on entities, most mods that break it look "off".
- For us a tile is a house's width (a storey is 0.375 of it), so 16 a tile
  makes a window 3x4 texels and a brick an eighth of a storey; 32 a tile
  reads closer to Minecraft's scale per metre. Round 01 shows 32 and keeps
  16 behind `&texels=16`.

## Flat colour low-poly (no textures)

- City builders in the Islanders/Townscaper family: low poly, minimal,
  colour does the work
  ([Islanders](<https://wikipedia.com/wiki/Islanders_(game)>);
  [Kotaku on Islanders](https://kotaku.com/islanders-is-almost-the-perfect-city-building-game-1833729123);
  [Townscaper](https://en.wikipedia.org/wiki/Townscaper), "illustrative").
  How Townscaper shades or outlines is not published in what was found.
- The usual production trick: one small palette texture, faces UV'd onto
  a colour swatch, filtering off - equivalent to vertex colour, one
  material for everything
  ([a free city pack's notes](https://opengameart.org/content/polygon-world)).
  We use vertex colour (Uint8 RGB) to the same end.

## Outlines

- Outlines in 3D come three ways: a full-screen edge pass on depth and
  normals, an inverted hull (every mesh drawn twice), or lines along
  feature edges ([Red Blob, isometric outline rendering](https://www.redblobgames.com/x/1942-isometric/);
  [toon shading](https://shi-yan.github.io/webgpuunleashed/Advanced/toon_shading.html)).
  Round 01's ink option takes feature edges (`shared/mesh` edges) drawn as
  screen-wide lines: no extra pass, but 6 triangles a segment.

## Light

- Unverified: toy-like looks lean on a warm sky light, soft shadows and a
  little contact darkening where things meet the ground (ambient
  occlusion); texel looks keep shadows hard so texels stay crisp.
