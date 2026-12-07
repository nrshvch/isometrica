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
  with the picture of how high each pixel stands (`GLView#readHeights`). Each
  is laid over a mesh lifted that high (the land over the sea, as
  `Carman.groundHeight`), turned about the up axis through the spot, in a
  WebGL canvas of its own: what stands up stays upright and swings round,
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
  `GLView#bare`), driven by `cameracontrol.js`.

## Fingers (`client/cameracontrol.js`)

- Pinch: zooms by steps while the fingers move, scaled on the page the rest
  of the way about the spot between them - zoom only, no turning. Pulled onto
  0.5, 1 or 2 (every pixel sharp) within 7% (snapZoom); let go, it settles on
  the nearest of ZOOMS 0.5, 0.667, 1, 1.5, 2 (1x to 5x in the top bar). The
  engine finds fingers where the canvas stands meanwhile
  (`Viewport#restRect`).
- With any zoom (engine flags `pinchZoom` with `screenPixels`,
  `Viewport#anyZoom`, off by default): nothing is scaled on the page - the
  camera takes the fingers' zoom itself every move, about the spot between
  them, still pulled onto 0.5, 1, 2 within SNAP; let go, it eases out to the
  nearest of ZOOMS in SETTLE_MS, a real zoom each frame (cameracontrol
  ease). The canvas and every target stay the page's size, made only on a
  resize (Zoomed out, below): no GPU target is made again in a pinch.
- Edge drag (onDragStart): a drag starting within 32 page pixels of the left
  or right edge turns the world - the ground nearest the eye goes with the
  finger, a quarter turn for half the screen's width, back again as it goes
  back - so a turn begun by mistake is undone. Let go: the next side if 30°
  or more round, else back (`turner.js` COMMIT); a second finger does
  nothing. Safari outside a home-screen app may take a very-edge swipe as
  back or forward.

## Zoomed out (engine flag `screenPixels`, off by default)

- The frame is the camera's own pixels (`Viewport#setSize`): zoomed out
  to 0.5 it is four times the page's, shrunk and smoothed by the browser.
  With `screenPixels` (`?engine=screenPixels`), below 1 the backing store is
  the page's own pixels and the zoom goes into the projection: the zoom as
  a fraction p / q (0.667 as 2/3, 0.333 as 1/3, the turn's 0.5 / 1.5),
  `unit` = q / p of the city's pixels across one of the frame's. What the
  engine sees and hands out (`viewport.width`, sprites' places, the pointer)
  stays in the city's pixels; GLView's `width`, `height`, `margin` are the
  city's taken in, `backW`, `backH` its own (glview begin, resize).
- The camera moves q of the city's pixels at a time, a whole number of the
  frame's (`CameraComponent#getWorldToScreen`, `Viewport#snap`): every
  picture keeps where it falls among the frame's pixels as the city
  scrolls, so what is picked out of it does not shimmer.
- Pictures shrunk (glview COVERED): a pixel's colour is the mean of the
  texels of its picture under it that are there; whether it is there, which
  way it looks and how high it stands are the one texel under its middle -
  a pick, never a mean (light.md). Lines a pixel wide stay a frame's pixel
  (gl.LINES); words are smoothed (LINEAR min filter).
- Per texel at every zoom (the owner's rule; engine flags `mipSprites`,
  `texelLight`, off by default, with `screenPixels`): a pixel shows the
  average of the texels it covers, as the browser's shrinking did, at the
  frame's cost. No MSAA.
  - `mipSprites`: the pages have two mip levels (glview LEVELS), made of a
    slot's own pixels as it is uploaded (glview uploadLevels, shared/pixels
    halve): colours and what shines by their mean, premultiplied - alpha
    how much is there; ways a pixel looks as directions, averaged and made
    a direction again; its depth (the heights picture, the sprite's per-texel depth to come) the nearest of the four to the
    eye (red + 2/3 a row down), never a mean. Pictures in a slot and slots
    start a whole texel of the last level apart, with 4 texels of gap
    between (canvascache `levels`, `pitch`; cachedsprite Layers `kinds`).
  - Drawn (glview MIPS, minified): one trilinear sample at log2(unit) - a
    1-texel fence at 0.5 a half-strength line; the way a pixel looks at
    log2(unit) but never under the first level made (meanWay): the
    picture's own black is up, a level's up is a direction, and mixed the
    two tilt every flat pixel (0.667 lit roads oddly and cut the lamps'
    pools, step 05d); quads half a frame's pixel
    bigger all round (`pad`). Colour and way blend by coverage into the
    frame's pictures, over nothing at first, so they hold premultiplied
    values the light divides back (`unmixed`); the depth's texel is the
    level's under the pixel's middle, there or not by coverage over a half;
    the depth buffer is written by any covered pixel (an edge pixel's test
    for what is drawn later is off by at most that pixel). A see-through
    fade blends at its alpha, its dither's mean.
  - `texelLight` (the lit pass): the dither at its expected value over the
    pixel's texels - the thirds of the lamps' light, puddles, cloud edges
    and the fog's twelfths as their means (LIT_FS dstep, spread) - and
    shadows from four taps across the pixel, each dithered as its own
    texel, marched together: a fetch of the ground's map a step, a second
    only where taps part across its texels (texelled).
  - Picking is untouched: a click asks the CPU's masks of the first level
    (canvascache alphaAt).
- What goes by the pixel: positions, shadows, lamps, clouds, fog and depth
  go by the city's pixels (`gl_FragCoord * unit`); the dither, the rain, the
  see-through pattern and the bolt's width by the frame's, laid from the
  world's origin on the frame (`origin / unit`, whole by the snap) - a 4×4
  pattern of the city's pixels picked every unit would take a few of its
  steps only. The lamps' blur reads mips `log2(unit)` finer (lodShift). The
  map of the ground for shadows is of the frame's pixels too.
- The smooth turn reads the heights back at the frame's pixels and spreads
  them over the city's (glview upscale), its picture of the colours as the
  frame is.
- At zoom 1 and in, nothing of it: the same frame to the pixel.
- Any zoom (`pinchZoom`, step 05c): the canvas, the G-buffer, the lamps'
  light, the ground's map (its whole margin) and the stencil are made the
  page's size once (glview make; `madeW`), the frame drawn in their corner
  (glview frame, `backW`) and cleared within a scissor. Zoomed out, the
  path above at any zoom - not a fraction p / q, the camera moves 1 / zoom
  of the city's pixels (whole frame pixels; uneven pixels and a slight
  shimmer mid-pinch); zoomed in, the frame is the camera's pixels and the
  lit pass and what is drawn over it go into `screen`, enlarged NEAREST
  onto the canvas at the frame's end (glview present, Lighting end) - what
  the page's stretching did. The lamps' light is read through `fit` (the
  frame's share of the map); at 1.5 and 2 its widest blur levels are of a
  map bigger than the frame, so the glow by the top and right edges may
  differ a little from a frame-sized map's. At the steps, else, the frame
  is today's.
- The device's pixels (`devicePixels`, step 05d, with `screenPixels`): the
  canvas and every target the device's pixels (`devicePixelRatio`; the
  canvas' CSS size as it was), made on a resize or a change of the ratio
  only; the frame never finer than a texel. Zoom × ratio under 1: the
  zoomed-out path above on the device's pixels (`unit` = 1 / (zoom ×
  ratio), the mips and texelLight by it). At 1 or over: the frame is the
  camera's pixels in the targets' corner, lit per texel, and `present`
  enlarges it by zoom × ratio exactly from the canvas' top left - a NEAREST
  blit by a whole number that covers the canvas, else sharp bilinear
  (SHARP_FS: flat inside a texel, blended into the next over less than a
  device pixel). Nothing is left to the browser's smoothing. At ratio 1 the
  frame is the one without the flag at every zoom; 1.5 is enlarged sharp
  bilinear, not NEAREST. The lines over the city stay a frame's pixel: a
  device pixel when zoomed out.

## Over the city

- `glcanvas.js`: the part of a canvas 2D context the drawers use, drawn in
  WebGL into the layer (`glview` flush), in order, over the layer's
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
- Frames asked for (the engine's `idleSkip`, off by default; engine
  `CLAUDE.md`, Frames): with it on, a frame is drawn only when the world
  changed or something asked. A change to the engine's world (a move, a
  sprite set, added, removed, the camera) asks by itself; what changes the
  picture by the clock asks through `client/frames.js` (`Frames.ask`,
  `askAt`, `every`), again each frame it is drawn or ticked: lighting
  (daylight while the day goes by, clouds, fog, rain, lightning, beacons and
  blinkers at their next turn, lightbars), smoke, the sea (its next wave),
  traffic while cars are awake, bulldozers, roadworks, fires, collapses,
  blasts, felling, demolition, floating words, the smooth turn, pictures
  painted (`generator.js`, `spritecache.js`, pages behind), and the
  core's clock at its next tick or building due (`vkaria.js` CoreClock).
  Not asking: plain field writes (a text, opacity, layer, enabled), which
  need input or an ask. A "look every N ms" accumulator adds `time.gone`
  (all the time since its last tick), not `dt`. `?engine=a,b` turns
  engine flags on; `npm run world:frames` counts what each source asks.
