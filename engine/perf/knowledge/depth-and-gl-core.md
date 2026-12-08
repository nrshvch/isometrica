# Depth instead of sorting, and the engine's WebGL2 core

<!-- as-of: 9b87a55 | covers: engine/engine/canvas2drenderer.js isometrica/src/client/glview.js isometrica/src/client/lighting.js isometrica/src/client/glcanvas.js -->

For the owner's "not really sure if we need depth sorting anymore". `glview`,
`cachedsprite`... are `isometrica/src/client/`; `c2d` the engine's renderer.

## 1. What depends on draw order

Today: layers bottom-up (`c2d:608-647`); in a layer back to front by `x-y+z`
(`cameracomponent.js:98`), stable on ties (`c2d:358-421`); layers 0-1 unsorted
(`vkaria.js:100`). Per pass - order-dependent? / same under a z-buffer?
(_inferred_ unless marked):

- G-buffer, lit layers 0-4 (`glview:1590`, `:1724-1761`): alpha blend on 3
  targets (`:1409-1415`), `ALWAYS` + `gl_FragDepth` (`:1754-1756`). Opaque
  dithered pixels: only at ties - same. Partly transparent pixels: yes - no.
- Night shine (`glview:1592-1599`): alpha blend, no depth test (`:1745-1757`):
  a nearer sprite paints black over a farther one's glow - same if run
  `LEQUAL`, no write, on the depth it shares (`:1495-1503`).
- Order-free: stamp (`:1661-1693`, `MAX`), particles (`:1696-1720`, already
  `LEQUAL` at a flat billboard depth, dithered), xray (`:1625-1658`,
  `GREATER`), lamps (`:1795-1806`, additive, no depth).
- Unlit layers 5-10 (`PLAIN_FS`, `:930-952`, `:1601`): alpha blend into the
  page's framebuffer, which has no depth (`:963-965`); faint previews
  (`buildman.js:2077`), tags, words - order needed; keep the (small) sort.
- Overlay (`GLCanvas` after each layer, `glview:1612-1616`,
  `glcanvas:894-1010`): alpha, stencil, `LEQUAL` no write (`:957-962`) - writes
  no depth, so same.

Translucent, not dithered (`c.a * vAlpha`, `glview:287-300`): fades
(`buildman.js:396`, `:453`; `clearworks.js:507`; `buildingview.js:260`;
`demolition.js:1017`, `:1206`, `:1286`; `roadview.js:446`, `:692`) and shadow
pixels baked in trees (0.12, `shared/gen/trees.js:68`) and stones (0.3,
`stones.js:27`). They need what is behind drawn first, and write full depth
(`glview:300-315`): a 20 % building hides overlays, xray, smoke behind it.

Ties: flat layers 0-2 have no per-pixel height (`cachedsprite:513`): ground,
decals, road parts on a tile tie; `roadview.js:448-450` nudges a part back "so
it is drawn first"; ground goes in insertion order (`groundchunk.js:369-389`).
Decals with no heights - a police car's lamp (`carman.js:1851-1866`) - get the
car's ground depth and `LEQUAL` hides them behind the car (`glview:280-283`;
non-deferred pictures likewise, `cachedsprite:518-527`).

## 2. Is the written depth a true visibility depth?

- `depthOf(y, z) = 0.5 - (2y + 3z)/16384` (`glview:101-105`). At one pixel `y`
  is fixed, so nearest-wins = highest-world-point-wins: exact visibility when
  `z` is the surface's true height (the eye ray rises toward the camera) -
  _inferred_. `2y` sets range only.
- Exact for deferred pictures on non-flat lit layers (`cachedsprite:503-514`;
  height = elevation + red ×255, `glview:280-283`) - and there _more_ right
  than the sprite sort, which fails for big overlapping sprites (dodged by
  per-tile building pieces, `buildingview.js:150-166`, and cars moved into the
  buildings layer, `carman.js:1876-1880`) - _inferred_.
- Wrong or tied: flat layers (slopes, skirts: one height per tile); decals and
  non-deferred pictures; heights rounded to a pixel; faded sprites writing
  depth; unlit layers (none) - _inferred_.
- Clamps to 0 when `2y + 3z > 8192`: over ~3700 camera px tall (page px /
  zoom, `viewport.js:380-381`) the bottom loses order. `glcanvas:78-80`
  hard-codes weights 2, 3, `PROJECTIONS.top` is 0, 3 (`glview:128`) - check.
- Z-buffered isometric pixel art fixes what sorting cannot; semi-transparent
  pixels writing depth is the pitfall - _field-reported_
  (https://github.com/ShinodaNaoki/isometricPixelarts,
  https://www.allegro.cc/forums/thread/618021).

## 3. Cost: early-Z with per-pixel depth

Writing `gl_FragDepth` stops the early depth test; `discard` stops it or defers
the depth write on many GPUs - _sourced_
(https://www.khronos.org/opengl/wiki/Early_Fragment_Test,
https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html).
The G-buffer pass has both, so overdraw is paid in full: 3-4 `texelFetch` and 3
blended RGBA8 writes per covered fragment - _inferred_.

- **Z-buffer only** (`LEQUAL`, write, order kept): same cost; more correct.
- **Opaque front-to-back, translucent after**: ~35 % fewer fragment threads,
  flat depth per sprite - _sourced_ (Arm,
  https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/mali-performance-7-accelerating-2d-rendering-using-opengl-es).
  Needs early-Z (one of the next two), and front-to-back is the sort
  reversed: order buys early-Z, it does not go away - _inferred_.
- **Conservative depth**: `EXT_conservative_depth`, WebGL 2, community
  approved - _sourced_
  (https://registry.khronos.org/webgl/extensions/EXT_conservative_depth/).
  Vertex depth at the nearest bound (`depthOf(y, elev + tallest)`) and
  `depth_greater`: rejects only what is wholly behind; `discard` still hurts
  on tilers; coverage per browser unknown - _inferred_.
- **Depth pre-pass** (alpha + height fetch), then G-buffer `EQUAL`, no write,
  no `gl_FragDepth`: saves G-buffer work on hidden pixels, costs all instances
  twice; one Adreno got slower - _field-reported_ (`browsers.md`).
- **Flat depth in the vertex shader** where per-pixel depth changes nothing
  (flat layers, decals with a bias, particles): no `gl_FragDepth`; early test
  on desktop with `depthMask(false)` - _inferred_. Not for buildings or cars.
- **Tilers**: hidden-surface removal is order-independent for opaque, defeated
  by discard/depth feedback; draw opaque, alpha-tested, translucent, never
  interleaved - _sourced_
  (https://developer.apple.com/videos/play/wwdc2020/10632/). Pixel art is all
  alpha-tested, so the G-buffer pass is in the middle bucket regardless.
- **Translucent** (few): sorted, after opaque, test, no write. Weighted
  blended OIT (_sourced_, https://jcgt.org/published/0002/02/09/) is not needed
  and its approximate colours break light in thirds. Dithering the fades
  (`demolition.js:1046` does) makes them opaque - the owner's call.

## 4. What the sort costs

- Counting sort by layer, then per sorted layer quantise and two 256-bucket
  passes (`c2d:336-421`); typed arrays grown only (`c2d:140-167`):
  allocation-free - _inferred_ (`audit-engine.md`).
- A copy, 11 layers, 2-10 sorted, Node 24, this PC: 2k 0.017 ms, 5k 0.043,
  20k 0.16, 65k 0.57 ms a frame (~8.5 ns an entry) - _measured_ (scratch
  script). Under 1 % of a 30 fps frame at 20k; each sprite's render, `collect`
  and `glQuad` and the upload per layer (`glview:1587`) cost more - _inferred_.
- Batching does not need it: one texture array for all pages
  (`glview:1272-1349`), one program and draw per layer per target
  (`:1587-1601`) - _inferred_.

## 5. The engine's WebGL2 core

Generic: context (`glview:959-975`); timer queries (`:1009-1055`); program,
uniform, attribute, texture, attach, `drawBuffers` helpers (`:142-156`,
`:1980-2070`); texture-array pages with the Adreno copy workaround
(`:1272-1349`); the instance stream and VAOs (`:1528-1556`, `:1063-1140`);
targets with a shared depth-stencil (`:1446-1505`); `PLAIN_FS`; the calls the
engine already makes (`c2d:594-647`); `GLCanvas` but its lit fragment
(`glcanvas:57-100`). Isometrica's: G-buffer layout and `SPRITE_FS`,
`depthOf`/`PROJECTIONS`, stamp, xray, shine, particles, lamps, `LIT_FS` and
weather (`:548-928`, `:1874-1916`), `lighting.js`.

Shape: `GLCore(canvas)` owns context, pages, the instance stream (layout
declared by the plug-in) and cached state. A pass is `{target, program, blend,
depth: {func, write}, outputs, uniforms}`; per layer kind the plug-in lists its
passes; `light()` hooks full-screen and lamp passes; unlit layers get the
core's plain pass. `Config.gl` stays the seam; `GLCanvas` takes its fragment
output from the plug-in. Risks: no `document` on import; a pass table adding
state calls per batch; the turner's second context (`turner.js:373`)
duplicating pages; step 02's counting context must speak the core; the
multiplayer program plans engine core work too (`STATE.md`).

## Verdict

**Partly.** The per-pixel depth already written is a truer visibility test
than the sort for opaque pictures with heights, and the sort is cheap (<1 %).
Depth can decide the lit layers once decals get heights or a bias, flat-layer
ties keep a stable order or a bias, and translucent pixels go after opaque,
sorted, without depth writes (or are dithered). Unlit layers keep order.
Dropping the sort saves under 1 ms of CPU; the prize is GPU overdraw, which
needs early-Z: front-to-back order plus a pre-pass or conservative depth. So
order stays, reversed for opaque.

## What to measure

- Node (step 02's counting context): coverage per pixel per pass (mean, max,
  share >1); pixels a z-buffer rejects back-to-front vs front-to-back (rect
  coverage, an upper bound); sort vs collect ms, upload bytes. From the
  pictures: share of pixels with 0 < alpha < 255; undithered `opacity < 1`.
- Real GPU (step 03): G-buffer ms by timer query - today, `LEQUAL`, pre-pass
  `EQUAL`, front-to-back; `EXT_conservative_depth` per browser; a diff render
  (painter's vs z-buffer, ids per pixel) counting pixels that change and where.

## The owner's direction (2026-12-07): a standard deferred core

Discussed with the owner; STATE Decisions. What differs from a regular
deferred 3D renderer today, and its standard replacement:

- G-buffer: colour, normal in iso/screen space, height over the ground →
  albedo, world normal, depth. A sprite is a depth impostor (its quad's depth
  + the texel's offset from today's height map, via `gl_FragDepth`); a mesh
  writes the same targets, and lighting can't tell them apart.
- Position: screen + height (iso only) → depth + the inverse view-projection
  matrix (any camera).
- Sun shadows: heights stamped on a screen map and marched 32 steps → a
  shadow map from the sun drawn from proxy boxes (sprites are painted for the
  camera only), one map for an orthographic camera, plus short contact
  shadows in the depth buffer. Lookups snapped to texel centres.
- Lamps (light volumes), thirds and dither (a style pass) - already standard.
- Shading per texel at every zoom: zoomed in the frame is drawn at texel size
  and stretched (today); zoomed out a pixel is shaded once with its texels'
  averaged inputs and shows the dither's average. The iso parts left: the
  camera, the four painted views, snapping the camera to whole texels.
- Costs (_inferred_): world normal and position ~0; impostor depth = today
  (`gl_FragDepth` already turns off early-Z); the shadow map ~0.2-0.5 ms at
  10k boxes on Iris Xe, replacing the stamp and march.
- Zoomed out (B14): mip levels with coverage in alpha, blended in today's
  sorted G-buffer pass; depth a pick, never averaged. MSAA only with B11's
  front-to-back opaque pass (owner, 2026-12-07).
