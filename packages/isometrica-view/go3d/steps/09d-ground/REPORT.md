# 09d - the ground smooth, its transitions, snow, ice, the light

Status: FIXED after the first review (FAIL, `REVIEW.md`), for the second.
The fixes are not committed. Read "After the review" at the end first:
it replaces parts of what is above.

## Design (written before the code)

What 2D did, read from `origin/main` (`client/lighting.js`,
`engine/render/shaders.js` litFS, `client/terrain.js`,
`components/terraingridrenderer.js`, `shared/gen/terrain.js`):

- Light: a pixel is `albedo * clamp(ambient + max(0, n.sun) * sunLight)`,
  worked out on the painted (sRGB) colours. With day and night off (the
  default) the hour is 10: ambient (0.36, 0.39, 0.46), sun 0.75 x
  (1, 0.97, 0.9) from (-0.67, 0.73 up, -0.11). Flat ground in the sun is
  its own colour x 0.92; in shadow x 0.36-0.46, blue. No tone mapping, no
  haze. Further north the sun is lower and the sky overcast.
- Ground: a tile is its zone's tileset (`Climate.groundAt`), the higher
  one in `PRECEDENCE` spilling raggedly over its neighbour's edge; water
  shallow or deep by depth, ice where the zone freezes; a shore tile is
  water to 0.3 of a step, wet sand to 0.42, sand to 0.74.
- Snow: laid by the lit pass on whatever looks up, by `Climate.snowAt`
  and a patch noise fixed to the ground; packed and grey on roads, with
  drifts from the snow beside them.
- Clouds: two layers of noise fixed to the ground, drifting with
  `Wind` x 2.5 px/s, changing shape slowly; under one the sun is 0.3 of
  itself, undirected, and nothing casts a shadow.
- Grid: a 2 px line of black at 0.14 on every tile edge, always on.

The 3D design:

1. **Geometry** (`shared/mesh` `ground({smooth: true})`). A tile's top
   vertices are shared with the tiles round a grid point that stand at the
   same height there; the normal is the mean of those tiles' triangles at
   that corner. Tiles at another height (a cliff, a terrace cut for a
   building) are not in the mean, so breaks stay sharp; walls keep flat
   normals. A chunk is meshed with a tile's margin, so both sides of a
   chunk edge work a shared corner's normal out from the same four tiles:
   equal without reading the neighbour's mesh. A ground change marks the
   chunks of the eight tiles round it stale (it was four): at most three
   more chunks, only at a chunk corner.
2. **What the ground is, per fragment.** No colour per tile in the
   mesh. One 1024 x 1024 two-byte texture, wrapped round the world
   (tile x & 1023, y & 1023), holds each tile's kind of land, kind of
   water, whether a road lies on it, and its snow; a chunk writes its 50
   x 50 tiles when meshed (rows uploaded, not the whole). The ground's
   shader looks the kind up for the four tiles round a fragment and mixes
   them along a line bent by noise fixed to the world - a ragged edge as
   2D's spill, sharp close, a plain blend far away. Sand, wet sand by
   height over the sea; frost in the cold. Snow by the climate's number
   (a vertex's, smooth) through 2D's patch rule. A wood's floor is a
   vertex's number too, not a tile's square.
3. **Grid** in the same shader from the tile coordinate: 2 px wide by
   screen derivatives, 0.14 always (2D's), stronger while a tool is up,
   fading out as a tile gets under ~6 px so it never moires. Not lit.
4. **Water** one flat surface as before, its shader reading the water
   kind from the same texture: shallow, deep, ice, mixed the same way.
5. **Light** (`view3d/sky.js`): 2D's `sun(hour, north)` and weather
   ported as numbers; three's lights set so that flat ground in the sun
   and anything in shadow come out exactly 2D's values after the sRGB
   output (three lights in linear, 2D in sRGB: the two end points are
   matched, between them it differs a little). An ambient light replaces
   the hemisphere light.
6. **Cloud shadows** in every lit material's shader (one patch, with the
   fog): 2D's two layers and thresholds on a noise that wraps every 4096
   tiles, drifting with `Wind`; the view redraws while they move, a pixel
   at a time as 2D did.
7. **Snow on roads and roofs** in the buildings' material by the same
   texture's snow: white on what looks up, packed grey on a road with
   drifts at the sides next to open ground.

Changed from the design while building: a kind's edge is not a bent
straight line between tiles but the kind with most of the bilinear weight
of the four tiles round (`groundMix`) - corners come out round, a lone
tile a blob; the line is antialiased, about a pixel at any zoom. The
grid's line is 0.05 of a tile but one to two pixels, fading out between
22 and 7 px a tile. Rock on steep ground is 2D's `steepRock` (rise over
five tiles, ROCK_AT 2.2, dithered), sandstone in desert and savannah,
walls too - step 09's "every tile three steps tall is rock" made grey
fields of the desert's hills.

## Items

1. Smooth ground, crisp grid - done. `smooth.png`, `grid-near.png`,
   `grid-far.png`. Walls and height breaks stay creases (mesh tests).
2. Transitions - done: shore (sand, wet sand by height; deep water's
   edge), snow line (patches), sand-savannah-grass, ice-water, rock.
   `shore.png`, `snowline.png`, `sand.png`, `sand-rock.png`, `ice.png`.
3. Ice where the zone freezes, snow by `Climate.snowAt` through 2D's
   patch rule - done. `ice.png`, `snowline.png`.
4. Light - done for the day at ten (2D's default) and the north's lower,
   overcast sun; `light.png`. No night (was not asked).
5. Cloud shadows in the shader by the weather's cover and the wind -
   done; `clouds.png` (the weather's own cover, 0.13, seed 9).
6. Roads packed grey with banks, roofs white - done in the shader;
   `roads-snow.png` is seed 14's town with the snow forced x12 (no
   generated town stands in deep snow; at its own snow it has patches).
7. The wood's dark squares and the snow zone's edge - gone with 2 (the
   floor a vertex's number, noise-edged; snow per vertex).

## Numbers (seed 9, software GL: counts, not times)

- A chunk's ground mesh: 10,604 vertices and 313,963 bytes before
  (min 299,700, max 327,996 over 16 chunks; it held the wood's floor
  quads too), 2,401 vertices and 78,069 bytes after on unbroken ground
  (rough chunks seen: 2,530-3,081 vertices, 104-553 of them walls). Plus
  one 1024 x 1024 RGBA texture, 4 MB, for the whole view.
- Meshing a chunk in the page: 4.25 ms before, 4.51 ms after (measured
  before the steep-rock rule went in; not measured again).
- `shared/mesh` bench, a 48 x 48 chunk: faceted 0.404 ms mean, smooth
  0.467 ms mean.
- Draw calls and triangles: play3d's bounds unchanged and met.

## Checks added

- `shared/mesh/mesh.test.js` (7, smooth): shared vertices, same shape as
  faceted, a crease's mean normal, a step stays a crease, two stretches
  agree on normals and colours along their edge whatever lies two tiles
  away.
- `isometrica/src/view3d/sky.test.js` (6): 2D's sun at ten, the lights
  land on 2D's lit and shadow values, the north, cover, drift, still.
- `city-sim/tools/play3d.mjs` `ground()` in the running game: the real
  meshes' normals equal at 876 vertex pairs where 13 chunks meet on the
  highest ground near the start (worst difference 0); a chunk under 4,000
  vertices and 130 KB; in a frame drawn straight down over open flat
  grass at 60 and 24 px a tile - the pixel on a tile's edge 0.78-0.94 of
  the tiles' middles (measured 0.84 and 0.89), three tiles side by side
  within 5% (measured equal), and the grass 2D's lit colour (53, 102, 34)
  within 8-10 a channel (measured (49, 101, 29): a little darker and
  less blue than 2D's - the mottling and what else I did not find).

## Goldens

`go3d/goldens/play3d-ground.png` rewritten (88% of pixels differed: the
light, the ground). The clouds are held still for it (`sky.still`). No
`test:3d` golden changed.

## Run

All by me, after the last change to code, all passed: `npm run lint`,
`format:check`, `npm test` (shared 213, engine 36, isometrica 103),
`bench`, `build`, `build:lab`, `test:3d`, `test:contract`, `test:core`,
`test:cities`, `test:traffic`, `test:shares`, and `test:play3d -- --prod`
(seeds 9, 1, 14; 481 s; the golden 0.000% off). Lint and format:check
were run again after the docs changed.

## Looked at (seed 9 unless said)

Town, shore, snow line, deep snow, ice, ice's edge, desert, savannah,
desert shore, cliff: each at 85, 32, 50 (straight down), 24 (tilt 30,
the lowest) and 9 px a tile. Seeds 1 and 14: town, shore, snow line,
cliff at 32, 24 (tilt 30) and straight down. I saw no seam at a chunk's
edge in any of them.

## Not done, not verified, weak

- 2D on `origin/main` was not run beside it: its numbers and rules were
  read from its source and ported; the likeness was judged against those,
  not against its picture.
- Desert, savannah and ice are far from every start: the same places
  were looked at whatever the seed (one look each).
- Where two kinds meet corner to corner (a checker of four tiles) the
  mix is soft over part of a tile: a blurred spot, seen on ice floes.
- Steep slopes show small dark triangles: walls where neighbouring
  tiles' corners differ (the terrain's own steps), unlit by the sun.
  They were there before; smooth ground makes them stand out.
- Rock on a steep tile reads the ground three tiles away, a ground edit
  re-meshes only the chunks of the eight tiles round it: rock may lag
  until its chunk is meshed again.
- Between full sun and shadow the shading differs a little from 2D's
  (lit in linear light, the two ends matched).
- Snow on roads was seen only with the snow forced (item 6).
- Not built: waves on the shore, snow falling, the blizzard, night.
- The grid on deep snow is faint (0.14 of white).
- Frame times: none measured here (software GL).

## After the review

The four findings of `REVIEW.md`, in its order. 2D was not run again by
me: the reference was the reviewer's own 2D captures (`review-2d-*.png`
and the rest of that run's pictures), taken from `origin/main` the same
day.

### 1. Water to land - fixed

The waterline is drawn by the shaders now, not cut by the water's mesh.
Each tile's grid point height goes into the map (its b); both shaders
work out the same height over the water between the four points round a
fragment, eased from point to point (`shoreHigh`), ragged by 2D's noise.
Under the line the ground draws the water itself (level, the water's
colour); over it the water's mesh is not drawn (alpha to coverage). So:

- a pool at one low grid point is round in a round ring of sand
  (`fix-shore-pits-s14.png`, the reviewer's view at 41388,16708: its two
  points, corner to corner, are one inlet now);
- coasts bend round the grid points - no straight runs with corners
  (`fix-coast-s14.png`, `fix-shore-s9.png`, `fix-shore-low-s9.png`);
- the last of the shallows is lighter (2D's (120,176,196) at 0.3, to 0.16
  of a step deep), wet sand and sand above it by 2D's heights;
- a channel a tile wide stays water, also corner to corner
  (`fix-creek-s9.png`). A first try (a B-spline of the heights) dried
  such channels into puddles; that is why it is eased bilinear with a
  term for diagonal pairs.

### 2. The surface - fixed with 2D's own painting

`shared/gen/terrain.js` `swatch(id, size, variant)` (new) paints a
tileset as 2D's `paintBase` did - its albedo and decorations - from
straight above and unlit. `ground.js` `skins()` paints 11 kinds x 4
variants at 48 texels a tile (2D's tile is 45 across) into one array
texture with mipmaps: grass, savannah, dunes, snow, earth, shallow and
deep water, ice from their tilesets; beach sand from the dunes' and rock
and sandstone from two rock tilesets, each brought to 2D's colour for it
(the rocks at 0.4 of their contrast - at full they read as cobbles).
The shader takes a kind's colour from its skin; a tile takes one of the
four variants by its place (they join at the edges, 2D's PIN).
`fix-grass-near-s9.png`, `fix-desert-s9.png`, `fix-ice-s9.png`,
`fix-snow-s9.png`.

- Open grass at 85 px a tile, straight down, 300 x 200 px, trees hidden:
  std 14.0 / 13.7 / 8.6 a channel (was 1.9 / 3.7 / 1.2; the reviewer's
  2D crop 20-33). The skin's own spread is 17 / 15 / 10 unlit - it is
  2D's painting at 2D's density; what is left of the gap I put down to
  2D's crop holding more than bare grass, not measured.
- Far away: mipmaps (the kind's mean colour), level of detail worked out
  by hand between the two screen axes; no moire seen at 21.5, 9 and 4.6
  px a tile, tilt 30 and 45 (`fix-far-s9.png`).
- Cost: 0.41 MB of texture (0.55 with mipmaps); painting it 0.33 s once
  at start (node, all 44 layers); the map texture unchanged in size (its
  b byte was spare). Per fragment: one texture read on open ground, up
  to four where kinds meet, plus four map reads within four steps of the
  sea's level. Software GL, the start view at 1000 x 625, a frame: the
  ground 118 ms before the review's fixes, 205 ms after (the whole frame
  278 -> 373 ms). `test:contract` takes 74 s where it took 33 s. No
  hardware GPU here: its cost is not measured.
- Not done: the water's ripples do not move (2D's three frames), no
  blades standing up - it is a flat texture.

### 3. Dark colours - fixed, differently from what was asked

Asked: the exact sRGB transfer both ways. Done (`sky.js` `linear()`:
three's own conversion; every `pow(v, 2.2)` in `view3d` gone - ground,
sky, trees, roads, models, cars). But that alone does not give 2D's
shadow: 2D multiplied the painted (sRGB) colour by its light, and
lighting in linear light cannot do that for every colour - with exact
conversions grass in shadow still came out (.., 38, ..) against 43. So
`sky.js` `lit` now lights as 2D did: the lights carry 2D's multipliers
unchanged, are summed on a white surface, and the fragment's colour is
`decode(encode(albedo) * sum)` with three's own transfer functions. Every
lit material (ground, water, buildings and roads, trees, cars).

- Measured in the running game (`play3d`, rendered pixels, a production
  build): flat grass in the sun (53.3, 100.7, 35.2), 2D (53, 102, 34);
  by the sky alone - what a shadow gets - (21.1, 42.6, 17.0), 2D
  (21, 43, 17). Before: (49, 101, 29) and the reviewer's (13, 38, 8).
- `sky.test.js` no longer shares the code's power: it checks `linear()`
  against the IEC curve written out, and that it is not a power of 2.2.
  The shadow colour is checked in rendered pixels by `play3d` (the sun
  switched off for a frame: a real tree's shadow was not sampled by the
  test).
- The blue of lit grass (29 against 34) was the same fault: fixed by it.

### 4. The grid - fixed

Fades between 8 and 4 px a tile (was 22 and 7); the game opens at 21.5.
At the start view it is whole, the far half too (`fix-start-s9.png`). At
the furthest zoom (4.6 px a tile) it is mostly faded.

### Checks, after the last change to code, all by me, all passed

`lint`, `format:check`, `npm test` (213 + 36 + 104), `test:3d` (no golden
changed), `test:contract`, `bench` (the mesher: faceted 0.409 ms, smooth
0.467 ms, as before), `build`, `build:lab`, `test:core`, `test:cities`,
`test:traffic`, `test:shares`, `test:play3d -- --prod` (seeds 9, 1, 14; 604 s; the golden 0.000% off).
Golden rewritten again: `go3d/goldens/play3d-ground.png`.

`play3d`'s ground checks now average over pixels (the surface is not one
colour any more): a tile's middle is a box of 0.6 of a tile, the grid's
line a two-tile run along the edge; measured 0.86 (60 px) and 0.90
(24 px) of the middles. New: grass in shadow.

### Still weak, not verified

- 2D not run by me this round (above).
- A real GPU's frame cost of the new shader; `test:contract`'s time.
- Where the ground stands over the water's level but under the drawn
  line, the water is painted on the slope (lit level): seen from very
  low it could show as water climbing a bank. Not seen in my views.
- The pool at a single low point is still there, round (2D had water in
  such tiles too); whether the owner wants pools there at all is not a
  drawing question.
- `swatch()` has no unit test (isometrica's `npm test` runs `src/view*`
  only); it is exercised by every frame drawn.
- Snow lying on grass is the snow skin where it lies, patch-edged as
  before; snow crust on roofs and roads is still a flat colour.
- Rock by slope may lag after a ground edit (as before); roads under
  real deep snow not seen (as before).
