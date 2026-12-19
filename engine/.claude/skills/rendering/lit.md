# The G-buffer and the lit pass

## Targets and passes (`render/deferred.js`)

- `first`: colour, normal, height, and what is drawn over the city on its
  own - OVER, the overlay's and puffs' colour premultiplied, and COVER, how
  much of the pixel they cover (red; green: the haze by height's level) - five outputs where the GPU has them
  (`outs`, else three and nothing laid back over the snow), the
  depth-stencil the targets share. A picture drawn after an overlay clears
  both under it by the plain alpha blend (its own OVER, COVER are 0); `second`: what shines at night, the same depth; the
  lamps' light (`lightTex`, mipmapped every frame it changes, for its blur);
  the map of the ground (`groundTex`, the frame and `margin` round it).
- A layer is one batch of squares in the engine's sorted order. Lit:
  `litPasses` - into `first` (ALWAYS, depth written), at night into
  `second`, by day off flat ground the stamp (MAX into the ground's map);
  the layer's particles `litParticles` after it (LEQUAL, `billboard`: as
  near as a puff's middle). Unlit: `plainPasses` onto the screen as
  painted (not while `bare`). Xray: what is kept in sight drawn again where
  something nearer hides it (GREATER), every other pixel, in its tint,
  glowing. Then the overlay (`GLCanvas`) into `first` by `OVERLAY_LIT`, or
  onto the screen.
- Normals are x, y, z in red, green, blue, black for straight up; heights
  a pixel a unit in red (green and blue: what stands clear of the ground and
  its foot); blue at full the glow (`GLOW`: as bright as its colours at any
  hour). Normals and heights are never blended: taken whole where a pixel
  is mostly there (WHOLE).
- Depth: `depthOf(y, z) = 0.5 - (w.x·y + w.y·z) / 65536` (the camera's
  `depthWeights`; over 65536, ground ~1000 steps high still short of the
  clamp) - pictures still drawn in order, but what is drawn over them is
  hidden behind what stands nearer.
- A pixel of the frame each: lit, shadowed, clouded, fogged and dithered on
  its own by where in the world it shows (`gl_FragCoord * unit`); zoomed
  out by octaves its colour the mean of the texels (MEAN), the rest the
  texel under its middle.

## The lit pass (`litFS`)

- Sun: `ambient + max(0, n·dir) · sun`; what glows as its own colours.
- Shadows (by day, `sky.step` not null): every pixel marches towards the
  sun `shadowSteps` steps of `step` along the ground on the screen and as
  much higher, starting `shadowOut` out from its own side, and is shaded
  wherever the ground's map stands higher (or something clear of the
  ground stands at that height); dithered start, so long ends fray.
- Lamps: each a square over the pixels it can reach (LAMP_VS by `reach`,
  `rise`), lighting by distance in the world and how squarely it faces
  (wrap), a cone ahead or down, a spill below; stored at half. In the lit
  pass in steps of a third (at most `mostSteps`), dithered by the world's
  origin (Bayer 4×4), less of it by day (`dayDim`); what shines added at
  night.
- Weather (the world's numbers, `sky.weather`): two layers of cloud
  shadows (noise through time, `cloudChange`, `cloudEdge`, `cloudSize`; edges
  dithered over `cloudSoft`),
  by the ground unturned (`unturn`) - under one no sun and no cast shadow,
  a share of the sun's light all round instead (`cloudLight`, more on what
  looks up than on walls), lighter than any other shadow; grey; fog in banks over the ground,
  thinner round the middle (`fog*`), lamps glowing in it from the light's
  mips; wet - darker, puddles on flat grey ground, lamps drawn out up a wet
  road; snow lying and falling (below); rain streaks slanting (`slant`) and splashes; the city's glow in
  the sky at night (`glowSky`); lightning's flash and bolt.
- Haze by height (`begin`'s `level`: how high the ground the camera stands
  on is, a pixel a unit, as elev; none, none of it): with no perspective
  the valley below a cliff top looks as near as the cliff. A picture writes
  how high the ground it stands on (elev, not its own heights: a tower is
  hazed as its foot) is from the level into the green of COVER, in steps of
  LEVEL_STEP (8) round 128, 1..255 (`levelCode`; 0, cleared, the lines and
  words, nothing). The lit pass, after the fog, mixes the air in by it:
  clear within LOOK heightClear (32), up to heightBelow (0.6) of it
  heightDeep (560) below, heightAbove (0.3) heightHigh (360) above, by
  smoothstep, in 24ths dithered. The air: the sky's light, bluish (the
  fog's colour in a fog), grey on a grey day, dark at night, what shines
  showing through. A wall of a cliff is its top tile's picture, so hazed
  as its top. Only with five outputs (`outs`): none on a GPU with fewer.
- Snow (`snow`: how much at the middle of the frame, 0..1, and how much
  more a pixel across and down - the world's, by where it is cold): laid on
  the colour before it is lit, so it is lit, shadowed and clouded as
  anything is. A pixel takes it where it looks up (`n.z` from LOOK snowUp,
  all of it from snowFlat) and the ground under it is in a patch of it
  (noise by `ground`, so it stays put as the camera scrolls and turns),
  dithered at the edge; nothing on walls, nor where nothing is drawn,
  nor on what was lit as it was painted (its normal LIT_UP, (128, 128,
  255): up, but not a picture's black - the sides of isometrica's isobox
  `lit` finishes, round tanks' walls). What is drawn over the city (OVER,
  COVER) - the grid, selections, smoke - is laid back over the snow. Leaves (green, clear of the ground) take it in small
  clumps (noise by the ground and the pixel's height, so a crown is not
  striped) and no more than snowLeaves of what there is, the green showing
  between; a trunk looks sideways (isometrica's trees keep the bark's own
  way, generators ground.md), so it stays bare. Flat ground that is neither green nor white - a road, a
  path, a yard - is trodden: packed snow (snowPacked) mixed over it, the
  ground showing through, so roads still read; the rest is snowColor. A
  road's sides drift over (`banked`): it looks out along the ground's four
  ways up to snowBank pixels for ground that holds snow (flat, green or
  white - two looks running, so a painted line does not count), whiter the
  nearer, ragged by noise. Snow is not flat: its normal is tilted by the
  slope of small noise by the ground, two layers turned against each
  other so no grid shows (snowBump), the sun's change on it one faint step
  (a 24th) each way at most - a fine texture, not blotches. No picture is painted again for it.
- Snow falling (`falling`: how hard, of as much as lies at the pixel;
  `blizzard`, 0..1; `fallAt`: how far the wind has drifted the flakes over
  the ground as it is unturned, as the clouds' `cloudAt`; `fallWind`: how
  fast it goes on the screen, the city's pixels a second), drawn after the
  fog and the rain (`flakes`): flakes in the air, not on the screen -
  fallLayers sheets of them, each at its own height from the ground up to
  fallTop, coming down at its own speed (about fallSpeed, half again either
  way) and drifting at its own pace, so the layers cross; round to the top
  at the ground, other flakes each time round. A pixel looks at each sheet
  over the ground under it at the sheet's height (`from - rise * z`, then
  unturned: the flakes stay where they are as the camera turns): a flake
  there, in a cell of the ground fallCell of the city's pixels across, a
  pixel of the city or now and then two - as big as the city at any zoom,
  zoomed out a share of a frame's pixel - tumbling (fallSway), drawn along
  its going as a streak for fallExposure (a blizzard's long enough to
  show), seen only standing higher than what the pixel shows (`h`): behind
  a tower, gone into a roof. The higher, the nearer the eye: fainter near
  the ground, brighter high up, in thirds, dithered. From above (`rise` 0)
  the sheets lie one on another and only drift. Lit by the sky and the
  sun, by a lamp at night (`near`). How many cells of a layer have one:
  fallDense × (falling × lying + 2.5 × blizzard). In a blizzard, too, the
  snow blown along the ground: streaks of noise going with the wind, on
  what stands under driftHigh, dithered. The whiteout is the fog's (the
  world's colour for it).
- Out: `min(c, 1)` onto the screen; `present` enlarges it onto the canvas
  (`GLFrame`).
