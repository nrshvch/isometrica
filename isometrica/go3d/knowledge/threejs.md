<!-- as-of: 89f2dc7 (+ step 02, uncommitted) | covers: shared/mesh, engine/three, isometrica/lab/3d/city.js, isometrica/tools/go3d/measure.mjs -->

# three.js for the city: what batches, the layout to build to

Measured in step 02 (`node isometrica/tools/go3d/measure.mjs`) on three
0.187.0 in the container's Chromium on SwiftShader: counts and bytes are
real, frame times are not (software GPU). The owner's GPU numbers come from
the lab page's readout (below).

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
- Not tried: `BatchedMesh` (multi-draw), LOD and impostors, merging the
  ground into fewer, bigger chunks than the buildings use.

## Renderer settings chosen

- `WebGLRenderer({antialias: true, powerPreference: "high-performance"})`,
  sRGB output, pixel ratio = `devicePixelRatio` (a cap is P9's question).
- `MeshLambertMaterial({vertexColors: true})`, one material for ground,
  buildings and cars. Colours are Uint8 RGB vertex attributes, normalized.
  Instances take `instanceColor`, multiplied by the unit box's white.
- One `DirectionalLight` with a 2048² PCF shadow map, fitted each camera
  move to a square of 0.75× the orbit distance round the point looked at
  (`place()` in `lab/3d/city.js`). Shadows cover what is near, not the whole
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
  whole Peepsopolis 2.4 ms. Ground should cast shadows too once cliffs and
  mountains exist: that adds one shadow call per ground chunk.
- **Bytes**: 2.3 MB of buffers for a merged Peepsopolis (1.8 MB
  instanced); 37 MB at 16x. Most of it is ground (6 vertices on non-planar
  tiles, 27 bytes a vertex). Indexed tops would cut it if it matters.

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

## The owner's check

`lab/3d.html?scene=city&x=1` (then `x=4`, `x=16`; `&chunk=48`,
`&layout=instanced` to compare). The readout at the top left shows the
frame time averaged over 2 s, the draw calls and the triangles, on
requestAnimationFrame, not capped by the engine's 30 fps. Drag to turn,
shift-drag or right-drag to pan, wheel to zoom; the tilt is capped at
30-70°.
