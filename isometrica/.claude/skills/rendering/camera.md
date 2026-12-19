# Camera, overlays, ground, frames

## Which side (`client/view.js`)

The camera turns round the city a quarter turn at a time (0 to 3,
`Vkaria#turnView`): a finger dragged in from the left or right edge, or Q
and E. Nothing in the world moves - the engine's camera turns about the up
axis and draws things in the order it sees them (`CameraComponent#depthAxes`).
What changes is which picture each thing shows: `view.js` says how the world
looks from the camera's side, in the camera's own terms (the way the world
would have to go unturned to look the same) - a tile's slope by its corners
as seen, a building turned as many more times as the camera, drawn from its
tile nearest the camera's corner. It turns at any time, mid-placing or
shaping too: what is being placed is drawn again from the new side.

## The smooth turn (`client/turner.js`)

- Shown as one smooth turn about the ground under the middle of the screen,
  however high it stands, so it keeps its place. The camera itself turns
  about the sea's level under the middle and is moved for that each side.
- For the while a picture is laid over the game (under the buttons and the
  top bar), the game going on unseen: the side the camera is on and the
  sides it turns to, each drawn zoomed out to take in half as much again
  (OVER) and bare - no cars, no rain, no lightning, no grid, names or signs -
  with the picture of how high each pixel stands (the renderer's
  `readHeights`). Each is laid over a mesh lifted that high (the land over
  the sea, as `Carman.groundHeight`), turned about the up axis through the
  spot, in a WebGL canvas of its own (the engine's `TurnView`, its skill
  `rendering`): what stands up stays upright and swings round,
  further the taller. Each side into a target of its own, the two mixed, one
  over into the other halfway: what stands up outweighs the ground, the
  ground outweighs a picture's drawn-out edge, all blurred, so where one has
  nothing the other shows. Each side taken once, again if some of it was
  still to be painted.
- Chunks are held while it turns (`Tilesman#hold`), caught up the frame
  after (chunks.md). Done,
  the camera is on the new side, the spot where it was on screen, and the
  picture fades into the game. Q and E turn quickly then ease out, and add
  up. Only hooks into the game: told when a frame is drawn, the city drawn
  bare for a frame, heights handed over (`Lighting#onFrame`, `calm`,
  the renderer's `bare`), driven by `cameracontrol.js`.

## Fingers (`client/cameracontrol.js`)

- Pinch: zooms by steps while the fingers move, scaled on the page the rest
  of the way about the spot between them - zoom only, no turning. Pulled onto
  0.5, 1 or 2 (every pixel sharp) within 7% (snapZoom); let go, it settles on
  the nearest of ZOOMS 0.5, 0.667, 1, 1.5, 2 (1x to 5x in the top bar). The
  engine finds fingers where the canvas stands meanwhile
  (`Viewport#restRect`).
- With any zoom (engine flags `pinchZoom` with `screenPixels`,
  `Viewport#anyZoom`, on by default since P2 closed): nothing is scaled on the page - the
  camera takes the fingers' zoom itself every move, about the spot between
  them, still pulled onto 0.5, 1, 2 within SNAP; let go, it eases out to the
  nearest of ZOOMS in SETTLE_MS, a real zoom each frame (cameracontrol
  ease). The canvas stays the device's size and every target the most a
  frame takes (the device's, by octaves up to 2× the page's at dpr 1),
  made only on a resize (Zoomed out, below): no GPU target is made again
  in a pinch. By octaves (`octaveFrames`) zoomed out a pinch moves only
  the resample of a fixed frame: no shimmer.
- Edge drag (onDragStart): a drag starting within 32 page pixels of the left
  or right edge turns the world - the ground nearest the eye goes with the
  finger, a quarter turn for half the screen's width, back again as it goes
  back - so a turn begun by mistake is undone. Let go: the next side if 30°
  or more round, else back (`turner.js` COMMIT); a second finger does
  nothing. Safari outside a home-screen app may take a very-edge swipe as
  back or forward.

## Zoomed out (engine flag `screenPixels`, on by default)

- Without the flag the frame is the camera's own pixels
  (`Viewport#setSize`), stretched or shrunk and smoothed by the browser.
- With `screenPixels` (the default since 2026-12-08; the owner's rule, step 05f)
  the canvas is the device's pixels (`devicePixelRatio`), made on a resize
  only, every target too (the renderer's make, as the engine's `GLFrame#fit` says;
  `madeW`; by octaves the viewport's `roomWidth`, `roomHeight`, the canvas'
  then `canvasW`); the frame is drawn in their corner (`GLFrame#sized`,
  `backW`), cleared within a scissor, and enlarged onto the canvas by
  `GLFrame#present` at the frame's end (Lighting end; `Viewport#enlarge`): from the top left, NEAREST by a whole number, else
  sharp bilinear (SHARP_FS) - never the browser's smoothing.
- Zoom 1 and in: a texel a pixel. The frame is the camera's pixels and is
  enlarged by zoom × ratio; light, shadows, clouds, lamps, fog and the
  dither go by the sprites' own pixels. At dpr 1 and a whole zoom, the
  frame is the one without the flag to the pixel.
- By octaves (engine flag `octaveFrames`, with `screenPixels`; steps 07,
  08, the owner's 2026-12-08, the default): zoomed out the frame is drawn
  bigger and squashed - as zoomed in it is drawn smaller and stretched. Its
  `unit` u is 1, every texel of every sprite a pixel (the frame the
  page ÷ zoom at dpr 1, the camera's own pixels), down to
  zoom 0.5, the game's resting lowest (the owner's: under it is an edge
  case) - isometrica's resolution policy, handed to the engine as
  `Config.resolution = Resolution.texelDensity(0.5)` (client/vkaria; the
  engine's `resolution.js`); the targets are
  made for that once on a resize (`room`, at most 8192 a side). Only where
  the room can't take it - under 0.5 (a pinch to 0.4, the turn's 1/3
  at dpr 1; a phone at dpr 3 still u 1 at 1/3), a huge screen - u doubles (2, 4...;
  the policy's `unit`), `scale` 1 / u, `snap` u. The frame
  (`frameWidth` = the device's ÷ k) is resampled onto the canvas from its
  top left by k = zoom × u × ratio (`enlarge`): over 1 enlarged as zoomed
  in (a phone at 0.5: 1.5), under 1 shrunk by an area filter (the
  engine's SHRINK_FS, `gl/shaders.js`: each device pixel the mean of the texels its footprint covers,
  by how much, ⌈1/k⌉ + 1 a side, 9 at most; a fixed function of the frame
  and k). No halving the owner didn't ask for: on a phone every zoom the
  game has shows every texel the screen can. The frame's content never
  moves with the zoom, so a pinch moves only the resample - antialiased,
  no shimmer. Costs: at 0.5 the frame is 4× the page's pixels at dpr 1, and
  the targets are that big at every zoom (the light map's clear and mips
  cover all of it - not yet scissored). From u 2 (the fallback) every
  sprite is drawn from its own full-size slot, supersampled in the sprite
  pass (MEAN, the engine's `gl/shaders.js`; the renderer's `means`, set
  in its begin): a pixel's
  colour the mean of the opaque texels of its u by u block, within the
  sprite's own rect; whether it is there, which way it looks, how high it
  stands and what shines at night the texel under its middle, picked. The
  cache keeps one full slot a sprite at every zoom. `pixelSize` stays the
  zoom for the pointer; `Frames.moves` reads it as the screen's pixels.
  Without the flag, the crisp path below.
- Zoomed out (flag off): crisp at the page's CSS pixels (`Viewport#frameWidth`; the
  device's where it has fewer), enlarged by the ratio. The zoom goes into
  the projection as a fraction p / q (0.667 as 2/3, 0.333 as 1/3, the
  turn's 0.5 / 1.5), `unit` = q / p of the city's pixels across one of the
  frame's. What the engine sees and hands out (`viewport.width`, sprites'
  places, the pointer) stays in the city's pixels; the frame's (the renderer's `frame`,
  the engine's `GLFrame`) `width`, `height`, `margin` are the city's taken
  in, `backW`, `backH` its own (`GLFrame#fit`, `unitOf`, `crisp`).
- Pictures are squashed NEAREST from the full-size sprites: a pixel is the
  one texel under its middle - colour, whether it is there, which way it
  looks, how high it stands - no means, no mips (UNIT, `gl/shaders.js`; by octaves
  from u 2 the colour a mean, above). Lines a
  pixel wide stay a frame's pixel (gl.LINES); words are smoothed (LINEAR
  min filter).
- The camera moves q of the city's pixels at a time, a whole number of the
  frame's (`CameraComponent#getWorldToScreen`, `Viewport#snap`): every
  picture keeps where it falls among the frame's pixels as the city
  scrolls, so what is picked out of it does not shimmer.
- What goes by the pixel: positions, shadows, lamps, clouds, fog and depth
  go by the city's pixels (`gl_FragCoord * unit`); the dither, the rain, the
  see-through pattern and the bolt's width by the frame's, laid from the
  world's origin on the frame (`origin / unit`, whole by the snap) - a 4×4
  pattern of the city's pixels picked every unit would take a few of its
  steps only. The lamps' blur reads mips `log2(unit)` finer (lodShift). The
  map of the ground for shadows is of the frame's pixels too.
- The smooth turn reads the heights back at the frame's pixels and spreads
  them over the city's (the renderer's readHeights, upscale), its picture of the colours as the
  frame is.
- Any zoom (`pinchZoom`, step 05c): zoomed out, the path above at any
  zoom, not only a fraction p / q: by octaves the frame's unit u at any
  zoom, nothing but k moving; without them the camera moves 1 / zoom of
  the city's pixels (whole frame pixels; uneven pixels and a slight
  shimmer mid-pinch); zoomed in, the camera's pixels at any zoom, enlarged by a
  fraction. The lamps' light is read through `fit` (the frame's share of
  the map); zoomed in its widest blur levels are of a map bigger than the
  frame, so the glow by the top and right edges may differ a little from a
  frame-sized map's.

## Over the city

- The engine's `GLCanvas` (`engine/engine/gl/glcanvas.js`; the renderer's
  `OVERLAY_LIT` its tail into the lit city): the part of a canvas 2D
  context the drawers use, drawn in WebGL into the layer (the renderer's flush),
  in order, over the layer's
  pictures: shapes filled as a canvas fills them (winding counted in the
  stencil; a convex one straight away), lines as strips along each edge,
  dashed as a canvas dashes, every pixel once, never broken on a slope;
  words written on a canvas once, drawn from there while they read the same.
- The grid (`components/terraingridrenderer.js`): lines along every tile edge
  over the ground's pictures, not painted in, so showing or hiding it
  (`terrain.js` showGrid) paints nothing. Through the tiles' corners at their
  heights (water flat at its surface), worked out for the tiles on screen
  and a MARGIN, redrawn only when the camera moves past that, turns, zooms,
  or a tile changes.
- `tileoutline.js`: the outline of a set of tiles - shared edges cancel, the
  rest walked into rings (a ring per piece and per hole; a corner-only touch
  read as two shapes touching), riding the terrain's points, drawn a little
  inside its own area so two areas sharing a border show two lines. A water
  tower's reach, the city's border.
- Words over the world (`serviceman.js`): a tap on nothing (bare ground, a
  tree, the sea) while nothing is looked at puts away the words ("no jobs",
  how far along, the city's name) and the grid - the town on its own, for a
  picture; they stay away while dragging, zooming or turning, and come back
  with the next tap on nothing or anything else (a building tapped, placing,
  shaping, any button).

## Riding the ground (`components/camerascript.js`)

- The camera stands as high as the ground round it (`groundLift`: nine
  points LIFT_SPAN, 16 tiles, apart, averaged; 0 on the sea), so the land
  under the middle of the screen is drawn there whatever its height
  (Terragen's mountains). From one tile to the next that average changes
  by a share of any cliff its points cross: 10-15 px up the screen a tile
  on a hillside, a ninth of a cliff when a row of points goes over its edge
  - once a jump of the whole picture.
- So a pan, a glide (`rise`) ease to it: the camera's y goes most of the way
  (1 - 1/e) to the new lift in LIFT_EASE (140 ms), a step a frame on its own
  rAF loop (`ease`) till within SETTLED; the picture slides up or down, never
  jumps. `moveTo`, `lookAt` put it right there (`settle`), as the first
  frame of a city must be (`world:fingerprint`).
- `level`: how high the ground under the camera is, steps (the tile under
  it and eight round it, LEVEL_SPAN 2 apart), easing to its new height in
  LEVEL_EASE (400 ms), asking frames (`Frames.ask("level")`) as it goes;
  null off Terragen's ground. `Lighting` hands it to the engine as `begin`'s
  level (a pixel a unit, `upOf`) for the haze by height: what stands well
  below or above it fades into the air (engine skill `rendering`, lit.md,
  Haze by height) - fading in and out, not snapping, as the camera goes
  over a cliff's edge. Not from above, not plain, nor with the debug panel's
  "Haze by height" off (`passes.haze`).

## Ground and frames

- `groundchunk.js`: a stretch of ground drawn at once (a chunk as it comes
  into view, chunks.md) is one gameObject with its tiles in typed arrays, like a
  tilemap: off screen one test, on screen each tile culled and drawn as a
  sprite would be, in the same order (the ground is not depth-sorted; what
  is drawn over what on a hillside goes by that order). What a tile shows is
  `terrain.js` shapeTile's to say.
- Its tiles are a `shared/draw` draw list (where, to the float as a
  Float32Array kept it; the tile's index as the tag) and a table of pictures
  of its own, one a slot (a slot may show its own `Meanwhile`); the cull is
  `Visible`'s, the engine's to the pixel, and what is on screen is handed
  to the engine's `picture` the last first. A change to it is checked with
  `world:fingerprint`/`world:compare` (IDENTICAL) and `world:chunks`.
- Frame rate: at most 30 a second (`engine/engine/game.js`); the clock and
  the drawing hold still while the page is out of sight (`vkaria.js`). A game
  may draw fewer (city-sim's pace).
- Frames asked for (the engine's `idleSkip`, on by default with
  `animFrames`, `wakeDue`; engine `CLAUDE.md`, Frames; perf steps 04, 06): a
  frame is drawn only when the world changed or something asked. A change
  to the engine's world (a move, a sprite set, added, removed, the camera)
  asks by itself; what changes the picture by the clock asks through
  `client/frames.js` (`Frames.ask`, `askAt`, `every`, `moves`), again each
  frame it is drawn or ticked.
- The rule: what moves asks at the rate that moves it about a pixel of the
  screen a frame (`Frames.moves`: the city's pixels a second × the zoom
  zoomed out - the viewport's `pixelSize` while its `scale` is under 1 -
  or steps a second whatever the zoom),
  `fps / k` up to the cap; nothing seen moving, nothing asked; what blinks
  asks at its switch. By rate: daylight while the day goes by (a long
  shadow's end, the light's colour levels, once a second at least), clouds
  (as far as their shadows went since the last frame, wind and sun, + 1
  px/s changing shape; `weatherSky` drifts them 2 s a frame at most), fog
  (0.3 of the clouds' drift, a look every 2 s), smoke (the fastest kind of
  puff seen: rise and wind), traffic (below). Every frame: rain, lightning,
  lightbars (a sweeping beam), bulldozers, roadworks, fires, collapses,
  blasts, felling, demolition, floating words, the smooth turn. At their
  switch: beacons, blinkers, the sea's next wave, pictures painted
  (`generator.js`, `spritecache.js`, pages behind), the core's clock at its
  next tick or building due (`vkaria.js` CoreClock).
- Traffic (`carman.js` ask) paces itself (`Frames.pace`, engine
  `Game#pace`): its moves on the views ask nothing; it asks at the rate the
  fastest car on the screen goes a pixel a frame (at 1.4 tiles/s ~70 px/s:
  the cap down to zoom ~0.4); with none moving, a look in 250 ms while a car
  stands on the screen, else when the nearest awake could have driven onto
  it (1 s at most). Its clock goes by `time.gone` (1 s at most), so a car
  out of sight moves on by its records with no frame of its own.
  Not asking: plain field writes (a text, opacity, layer, enabled), which
  need input or an ask. A "look every N ms" accumulator adds `time.gone`
  (all the time since its last tick), not `dt`. `?engine=a,b` turns
  exactly those engine flags on (`?engine=` none); `npm run world:frames`
  counts what each source asks.
