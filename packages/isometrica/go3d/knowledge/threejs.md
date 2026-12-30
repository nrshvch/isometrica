<!-- as-of: 8e99ebd (+ step 02b, uncommitted) | covers: shared/mesh, engine/three, isometrica/lab/3d/city.js, detail.js, standin.js, isometrica/tools/go3d/measure.mjs -->

# three.js for the city: what batches, the layout to build to

Measured in step 02 (`node packages/isometrica/tools/go3d/measure.mjs`) on three
0.187.0 in the container's Chromium on SwiftShader: counts and bytes are
real, frame times are not (software GPU). The owner's GPU numbers come from
the lab page's readout (below).

## Which way round (step 10e)

The world's axes are left-handed (2D's: +y anticlockwise of +x from
above) and three's are right-handed. The world is written (x, h * STEP,
y) everywhere and hangs under one mirror at the scene's root:
`packages/engine/three/left.js` (`Left`, `MIRROR`, `Stage({left})`'s `world`,
`Orbit({left})`), `packages/isometrica/src/view3d/space.js` for the world's units.
three turns the winding and the normals itself for a negative
determinant (meshes, instanced meshes, the shadow pass). Add nothing of
the world to `stage.scene`; a shader reading `modelMatrix` uses
`ORIGIN_GLSL` / `FLIP_GLSL`; the eye, a ray or a frustum from the camera
goes through `mirror` / `MIRROR`.

## What batches and what does not

- **One draw call per Mesh or InstancedMesh, per pass.** A shadow-casting
  mesh costs a second call in the shadow pass. Ground only receives, so it
  costs one; buildings and cars cost two.
- **Merged per chunk** (`ChunkBatch` + `shared/mesh` boxes): one call per
  chunk, however many buildings are in it. Calls follow the number of
  chunks, not of buildings. Each chunk is culled by its bounding sphere,
  for free.
- **One InstancedMesh for everything**: one call per pass for the whole
  city. But it is culled as one sphere, so all of it is drawn in every pass
  wherever the camera looks: looking at a corner of the 16x city it drew
  523k triangles, against 230k merged. An InstancedMesh with
  `frustumCulled` on recomputes its bounding sphere over every instance
  after a change (0.6 ms at 15,904 boxes).
- **InstancedMesh per chunk** ("chunked"): the same calls as merged and no
  gain on the GPU. Its only gain is a cheap edit, which merged gets anyway
  from `setBox` in place.
- **Cars**: one `InstancePool`, culling off. Matrices are written straight
  into `instanceMatrix.array`, with no Matrix4 or Object3D per car. Only
  the range in use is uploaded (`addUpdateRange`). Writing 8,000 matrices
  fits in the 1.2 ms update, which is mostly traffic.js's own step (~1 ms
  for 500 cars).
- **`BatchedMesh`** (step 02b): one call a pass with `WEBGL_multi_draw`,
  but three culls every instance in JS each pass (a JS object an
  instance): 1.3 ms at 31k windows and trees, 5 ms at 123k, 21-25 ms at
  493k, twice a frame with shadows; it uploads its indirect texture every
  frame (0.1-1.9 MB) and its whole matrix texture after any `setMatrixAt`
  (1.9-30 MB) unless update ranges are added by hand. In the container's
  SwiftShader a frame with instances to draw stalled for over 5 minutes, so
  it has no drawn counts here. Not for repeated parts.
- Not tried: impostors, merging the ground into fewer, bigger chunks than
  the buildings use, ground levels of detail.

## Renderer settings chosen

- `WebGLRenderer({antialias: true, powerPreference: "high-performance"})`,
  sRGB output, pixel ratio = `devicePixelRatio` (a cap is P9's question).
- `MeshLambertMaterial({vertexColors: true})`, one material for ground,
  buildings and cars. Colours are Uint8 RGB vertex attributes, normalized.
  Instances take `instanceColor`, multiplied by the unit box's white.
- One `DirectionalLight` with a 2048² PCF shadow map, fitted each camera
  move to a square of 0.75× the orbit distance round the point looked at
  (`place()` in `apps/lab/3d/city.js`). Shadows cover what is near, not the whole
  city. Plus one `HemisphereLight`.
- Meshes that never move have `matrixAutoUpdate = false`: their matrix is
  set once.

## The layout to build to (P2 ground, P4 buildings)

- **Chunks of 48×48 tiles**, ground and buildings on the same grid. A
  building belongs to the chunk of its corner tile. At 24 tiles a whole
  16x Peepsopolis took 939 calls; at 48 it took 304, and 42 looking at a
  corner. Peepsopolis at 1x took 25 calls at 48 and 69 at 24.
- **Buildings merged per chunk, 20 vertices a box at a fixed stride**, so a
  building is a vertex range of its chunk. A change rewrites that range in
  place (`setBox`, then `ChunkBatch.touch`): 540 bytes up, under 0.1 ms of
  JS. Removing a building is a zero box. Merging the whole chunk again
  costs 0.1 ms of JS and 58-66 KB uploaded. Do that when a chunk's slots
  run out (add slack per chunk), not on every edit. Real models in P4 have
  a vertex count per model, not per box: keep a slot table per chunk
  (first vertex, count) and re-merge when a model outgrows its slot.
- **Moving things** (cars, later people and animals) as one `InstancePool`
  per kind of shape, culling off, poses from typed arrays every frame.
- **Ground**: `shared/mesh` `ground()`. Each tile owns its four corners
  (the terrain program's model). The top is a quad when planar, else two
  flat facets. A wall goes up where a neighbour's corners differ, built by
  the higher tile and read across chunk edges from the grid. With the
  current terrain the ground of a 24² chunk takes 0.1 ms to mesh, and a
  whole Peepsopolis 2.4 ms. The ground casts no shadow-map shadow: the
  relief's shadow is worked out from the heights (step 10c, below).
- **Bytes**: 2.3 MB of buffers for a merged Peepsopolis (1.8 MB
  instanced); 37 MB at 16x. Most of it is ground (6 vertices on non-planar
  tiles, 27 bytes a vertex). Indexed tops would cut it if it matters.

## Levels of detail (step 02b, budgets)

Measured with stand-ins of detail (`src/view3d/standin.js` since step 06, then `apps/lab/3d/standin.js`; not art) and 4,920
trees a Peepsopolis, `node tools/go3d/measure.mjs --detail`; the table in
`steps/02b-detail/REPORT.md`. Counts include the shadow pass.

- **Levels, triangles a building** (least / mean / most over a Peepsopolis):
  0 full - body, pitched or flat roof (parapet), framed windows a storey and
  side (30 triangles each), door, chimney or roof unit: 290 / 830 / 1,970
  (capped at 2,000 by thinning the windows); 1 body in storey bands
  (windows as a darker band) and roof: 26 / 40 / 106 (5% of 0); 2 a box:
  10; 3 a chunk's buildings as one box a 4x4-tile cell, trees one cone a
  cell. Trees: 17, 5, 3 triangles at 0, 1, 2.
- **By chunk, not by building** (`engine-three` `ChunkLod`): one Mesh a
  chunk, its geometry swapped for the level of its distance - the camera's
  eye to the chunk's box, which is the zoom: at the target it is the orbit
  distance - with 10% hysteresis; levels built when first wanted, kept to a
  byte budget (least recently shown dropped), `maxBuilds` an update.
  Level 3 casts no shadow (`shadowLevels: 3`).
- **Switching distances** from the error each level makes on screen:
  `d_k = e_k * H / (2 tan(fov/2) * px)`, e = 0.04, 0.19, 1 world units (a
  tile is 1), H the canvas's CSS height, px the pixels of error allowed
  (2). At H 1080, fov 40: 30, 141, 742. So L0 is drawn only under a camera
  zoomed to a few blocks (orbit distance under ~40), the whole 1x city
  (distance ~170) is L1-L2, the whole 16x (~690) L2-L3. px 1 doubles them:
  the whole 1x city at L1, 2.9x the box city's triangles.
- **Repeated parts**: at level 0, windows and trees are an InstancedMesh a
  chunk (windows cast no shadow), chimneys merged (one a building: +2 calls
  a chunk for 10 triangles each is not worth it); at levels 1-3 all merged.
  Against all merged, near: triangles halved (windows out of the shadow
  pass), bytes /6, an edit 7x cheaper, +7 calls for 4 chunks at level 0.
- **Budgets, chunks of 48, H 1080, px 2**: a few blocks near <= 1M
  triangles and 40 calls (measured 740-970k, 27-32); the whole 1x city <=
  2x the box city (96k, 27 calls); whole 4x 350k, 90 calls; whole 16x <=
  1.3M, 300 calls (1.17M, 287). Chunks of 24 cut the near view's triangles
  30% but take 3.6x the calls zoomed out (1,023 at 16x): keep 48; if near
  triangles bind on a GPU, split only level-0 chunks in four (P4).
- **Bytes**: 18 a vertex (Int8 normals, `shared/mesh` writer) against 27.
  A 48-tile chunk at level 0: 11.6 MB all merged, 1.1 MB with parts
  instanced (+64 B a window); level 1 ~0.6 MB, level 2 ~0.2 MB. Held: 6 MB
  (1x) to 55 MB (16x near); everything at level 0 is 44 MB at 1x and 701 MB
  at 16x (29.6M triangles) - levels are not optional.
- **An edit** (a building a storey taller) rebuilds its chunk's shown level
  and drops the rest: level 0 all merged 26 ms JS, 11.6 MB up; parts
  instanced 3.5-4 ms, 1.1 MB; level 2 under 1 ms, 0.2 MB. A slot table
  (above) would make body edits in place; builds on a worker in P4.
- **Phone tier** (not measured): px 4 (half the distances), `shadowLevels`
  2, a 1024 shadow map, `maxBuilds` 1, a 64 MB budget, chunks at level 0
  capped by triangles; P9 measures it.

## The ground and the light (step 09d)

- The mesh: `shared/mesh` `ground({smooth: true})` - a vertex a grid point
  and height, its normal the mean of the tiles' round it (each tile's
  share from its own corners, so a chunk needs only the ring of tiles it
  already reads and two chunks agree along their edge without either
  re-meshing for the other); a step in height stays a crease with a wall.
  2,401 vertices and 78 KB a chunk of unbroken ground (10,600 and 314 KB
  faceted).
- What a tile is - land kind, road, water kind, snow, and its grid
  point's height over the sea - is four bytes in one 1024 x 1024 texture
  wrapped round the world (`ground.js` `tileOf`, rows uploaded as chunks
  mesh). The fragment shader reads the four tiles round it and gives the
  colour to the kind with most of the bilinear weight (`groundMix`), the
  place bent by noise fixed to the world: no square steps, corners round.
  The wood's floor and snow by vertex, rock on the steepest (2D's
  steepRock).
- The surface is 2D's own painting: `shared/gen/terrain` `swatch()`
  paints a tileset from straight above, unlit, 48 texels a tile (2D's
  density), four variants a kind that join at their edges; all of them
  layers of one array texture with mipmaps (`skins()`, 0.4 MB, about
  0.3 s to paint at start). Nearest close up, the mean colour far away.
- The waterline is drawn, not cut: the water's flat mesh covers every tile
  with a corner at the sea's level, and both shaders work out the same
  height over the water from the map's heights eased between grid points
  (`shoreHigh`: level at each point, so a pool at one low point is round;
  a channel corner to corner stays water), ragged by noise. Under it the
  ground draws the water itself, level; over it the water's alpha is 0
  (alpha to coverage: a soft edge with nothing blended). Sand and wet
  sand by that height, the shallows lighter by the depth.
- The grid is drawn last in that shader from the tile's own coordinates
  (`GRID_OVER`), over the lit colour and under the fog: a line one to two
  pixels wide that fades out between 8 and 4 pixels a tile (the game
  opens at 21.5). Never from the lighting.
- The light (`sky.js` `lit`): 2D lit a painted colour by multiplying it
  as painted - `albedo * (ambient + sun * n.l)` on sRGB values. Lighting
  in linear light cannot give that for every colour (dark greens in
  shadow came out near black), so the lights carry 2D's multipliers as
  they are, are summed on a white surface, and the colour takes the sum
  the way 2D's did, through three's own sRGB transfer both ways. Colours
  go in by three's conversion (`linear()`), never a power of 2.2. The
  clouds are 2D's two layers of noise drifting by the wind, a shade
  mixed into the direct light in each lit material, no pass of their
  own; `sky.still` holds them for a test's picture.
- The relief's shadow (step 10c; skill `rendering`, weather.md): not the
  shadow map (its box cannot hold a mountain 100 tiles off, and a ground
  chunk in it is a draw call more a chunk a frame) but a field of the
  shadow's height from the heights (`shared/sunshade`, one pass), worked
  out on the world's worker into a 1024² RGBA8 texture a texel a tile
  (4 MB; two of them, the shaders going from one to the next by
  the clock). No draw call, no triangle, no mesh made again; a frame
  costs four texel fetches a fragment (eight while it goes between two
  fields), filtered in the shader so a cliff's top is left out, and
  nine more on fragments beside a cliff past the shadow map's box (a
  march towards the light over the tiles' tops). A cliff's own shadow
  near by is a depth map of the ground's own (`castmap.js`; its lookup is its own, the sun's map is three's): ground chunks with
  walls drawn from the sun by their faces turned from it, a pass before
  the frame (a draw call and the chunk's triangles more each - at a big
  cliff 4-6 calls and 20-30 thousand triangles near, 14 and 66 thousand
  at the furthest zoom, a fifth more; none away from cliffs), read with
  the sampler's own comparison (`sampler2DShadow`, two look-ups a
  fragment of ground, one of anything else). `renderer.info` is reset by
  `Stage.render`, not by three, so its counts are the frame's with its
  passes. A field: 16-40 ms of the worker's
  time, a 4 MB upload on the page; one a game tick while the day runs,
  one when the view has moved 32 tiles, the hour is set or ground came.
- Snow on what is built (`ground.js` `snowed`): by the same map, white on
  what looks up, a road packed grey with banks from the open ground.

## What three.js made hard, or would

- `renderer.info` resets every render (`autoReset`). Tests read it right
  after the frame they mean.
- Bounding spheres: an InstancedMesh's covers all its instances. A merged
  chunk's is computed on `set` and again by `touch(..., grown)`.
- Each `DirectionalLight` shadow is its own pass over all its casters. A
  second light with shadows doubles the shadow calls: night lamps (P7)
  cannot cast shadows the same way.
- The page's own timer is coarsened to 0.1 ms here, so edit costs under
  that read as 0.
- One material on a Mesh, an InstancedMesh and a BatchedMesh switches
  programs between them (three keys instancing and batching into the
  program): give each kind its own material.

## The owner's check

`apps/lab/3d.html?scene=city&x=1` (then `x=4`, `x=16`; `&chunk=48`,
`&layout=instanced` to compare). With detail: `?scene=detail&x=1|4|16`
(keys 0-3 force a level, `a` back to by distance; `&px=1` stricter;
`&parts=merged|instanced|batched`); the readout shows chunks at each level. The readout at the top left shows the
frame time averaged over 2 s, the draw calls and the triangles, on
requestAnimationFrame, not capped by the engine's 30 fps. Drag to turn,
shift-drag or right-drag to pan, wheel to zoom; the tilt runs from
30° (the horizon hidden) to 90° (straight down).
