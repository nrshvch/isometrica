# Weather and wind

## Weather (`src/view/weather.js`)

- Worked out from the game's clock alone: spells of SPELL (eight) hours -
  clear, overcast, fog, rain, storm - picked by a hash of when it is (KINDS,
  ODDS; clear two times in three), each going over into the next over BLEND
  (an hour and a half), following the clock between ticks. Rain comes in
  showers; some mornings of a clear or overcast spell a fog from before dawn
  till mid-morning; the ground stays wet for DRY (three) hours after.
  `Weather.at`: cloud cover, fog, rain, storminess, wetness, and the wind's
  share - on 2D handed to its lit pass as numbers; nothing draws it on 3D
  yet.
- Shown after the time in the top bar. `?weather=clear|cloudy|fog|rain|storm`
  holds one kind; W goes round them and back to the clock's.
- For now there is only a clear sky with a few clouds (WEATHER): no
  overcast, fog, rain or storms, nor `?weather=` or W, nothing in the top
  bar. Lightning is off (LIGHTNING), and the thunder with it.

## The north

On 2D the light went by how far north the screen was (`core/climate`
northAt, coldAt, snowAt, blizzardAt - kept): shorter days and a polar night,
the sky overcast, snow lying and falling, the blizzard. That was the 2D
lighting's (deleted, go3d step 08); the 3D view reads the same numbers
(`view3d/sky.js`: the sun lower and the sky overcast by northAt;
`view3d/ground.js`: snow by snowAt). Snow falling and the blizzard are
still to come.

## The hours (3D, go3d step 10b)

`view3d/sky.js` `daylight(h, north)`: 2D's `sun()` by day; by night (the
sun MOON_BY under the horizon) a moon's light in its place - dim, blue,
from MOON_DIR (the opening view's side, -x -y, as 2D's noon sun: the
walls seen are the lit ones; 2D itself had no sky's light by night to
take a side from, only lamps), the sky's own light no less than NIGHT_AMBIENT (a wood far
out reads, not one black) - and `dark`, how far the sky and the fog are
the night's (`skyTint`). `Sky#set(north, now, hour)`: hour null is 2D's still light
(`sun(STILL)`, ten in the morning, the sky as ever). The view:
`View3D#setHours(cycle, hour)` - cycle follows the world's clock
(`core.time.now`), going on between its ticks by the page's clock as 2D's
did (`dayClock`): the hour is continuous, and the light, the shadow map,
the clouds' slant and the relief's shadow move every drawn frame (10b's
steps are gone; deep in the night, the moon standing still, `Sky#set`
says nothing changed and nothing is drawn). Else the hour held, or null;
`hours()` says the hour shown and whether it is night. No lamps, windows
or headlights yet.

The sun's shadow map (trees, buildings, cars): a box round the point
looked at as wide as the fog's start at every zoom (a texel about a
pixel), fading out towards its edge (`skyFade` in every lit material) -
no line where it ends. Its middle stands a whole number of texels, across
and up the light's view, from a fixed point (`shine`): the texels stay
on the ground as the view moves. The hour held, that point is the world's
corner (no edge is ever sampled afresh by panning); the day running, the
nearest of the world's every 64 tiles (SHADOW_ANCHOR), so as the sun
turns the texels turn about a point near by (crossing to the next, once
in 64 tiles of panning, shifts them under a texel). Once the sun is weak
(`Sky#casts`, 0..1: none under 2D's `lum(sun) < 0.1`, whole from 0.14 -
the minutes round sunrise and sunset, the far north's noon) nothing is
cast: no shadow map's shadow, no relief's. The moon's light casts.

## Light under a cloud, and what is cast (3D, go3d step 10c)

One model, for every caster (the owner, review round 4: realistic, not
2D's rule - 2D hid what was cast under a cloud because it could do no
more):

    light = the sky's (ambient) + the sun's direct x n.l
            x (1 - shadow) x (1 - CLOUD_TAKES x the cloud's thickness)

- The sky's light comes from all round and nothing here takes it: not a
  cloud, not a shadow. Under the thickest cloud a thing is lit by it
  nearly alone - flat and cooler (2D's ambient is blue-grey, its sun
  warm), not black.
- A shadow takes direct light only, and all shadows are one: a tree's, a
  building's, a car's (the sun's shadow map), a cliff's (the ground's
  map), a mountain's (the field). `shadow` is their product.
- A cloud takes direct light only, by its thickness (`skyUnder`, 0..1:
  0 outside, soft over its edge, 1 in its middle): `CLOUD_TAKES` 0.8 of
  it under the thickest.
- So nothing is ever brighter under a cloud than out of it, anywhere;
  what is cast fades with the cloud - whole outside, faint at its edge,
  a fifth under its middle - whoever cast it; and a cloud's own shadow
  is as dark on the ground at a low sun as its share of the little
  direct light there, no rule needed.
- A line lying on the ground (a city's border, `marks.js`) takes `lit`
  as the ground does: white times that light, its share of the ground's
  the same in sun and shade. Tool marks and words are not lit.
- With no cloud the picture is what it was: 2D's numbers by the hour
  (ambient 0.36 0.39 0.46 all day, the sun 0.75 0.73 0.68 from nine to
  half past six, warmer and weaker towards the ends).
- Not done: a shadow's edge softer under thin cloud (the map is one
  hard-edged depth; a wider filter by the cloud would be a second
  lookup pattern on every fragment), and more of the sky's light under
  a cloud (it would light a shadow under a cloud above the same shadow
  in the clear).

`sky.js`: `clouded(direct, dim)` is the sum's last factor, the shader's
own line in `lit`; `lights()` the two lights. 2D's (`engine/render/shaders.js litFS`, deleted in step 08; `git show
8032b30^:engine/engine/render/shaders.js`) was `if (under < 1) sun *= 1 -
shadowed; sun = mix(sun, CLOUD_LIGHT * (0.75 + 0.25 * up), under)`: under
a cloud no shadow and 0.3 of the sun all round, which lit a wood at a
low sun brighter under a cloud than out of one. Where the clouds are is
2D's still (`client/lighting.js weatherSky`): two layers 450 and 520
pixels up, each shadow as far from under its cloud, towards the sun, as
its height times `CLOUD_SLANT * tanh(along / up / CLOUD_SLANT)` (2.2
heights at the most) on its screen.
`slant(dir)` - 2D's slant to the tile, its screen's easing worked back
onto the ground of the unturned view (1.6 to 3.1 heights at the most by
where the light stands); `CLOUD_HIGH` 14 and 16.25 tiles (2D's pixels,
32 a tile); the shader takes a cloud's shadow at a place from the cloud
`slant * (CLOUD_HIGH - the place's own height)` towards the light
(`skySlant`, `skyUnder`), the moon's by night. The wind drifts them as before.

## The relief's shadow (3D, go3d step 10c)

A mountain shades what is behind it - ground, water, trees, buildings,
roads, cars - to the fog at every zoom, from the heights, not from a
shadow map:

- `shared/sunshade` `sweep`: over a grid of heights and a light, how high
  the shadow stands over every point, in one pass; `thrown`, the same
  before the point's own height counts; `step`, neighbours further apart
  than that a cliff between them, not a slope.
- `view3d/shadefield.js`: a field of it over a rectangle of tiles (the
  view's reach and LONG 128 tiles more towards the light), into the
  bytes of a 1024 x 1024 texture that comes round with the world (a
  tile a texel, its middle the texel's, no origin): how high the shadow
  thrown at the tile by the ground towards the light stands (`thrown`:
  under the tile's top where it is lit), and the tile's top. Tiles, not
  corners: a tile has one top, a corner on a cliff two (a tile too steep
  is shaped, its corners its own - `world.worker.js topsOf`). The shadow
  is a sheet through the air, the same to a cliff's top, wall and foot;
  it breaks at a cliff (just under the top over the plateau, low in the
  air before it), so the reader (`fieldOver`, the shader's sum) leaves
  out of the four tiles round a place those whose top is a cliff over it
  (higher than ground can rise that far: SLOPE, ROOM). A wall is carved
  into its tile (`packages/ground/src/carve.js`), to its middle and past it, where all
  four tops may be a cliff over the place: it is read further on along its
  own light then (AWAY, OUT) - the plateau's sheet there drew dark specks
  in a sunlit cliff's hollows. What went wrong
  before, each seen in the game: one height a corner - lit lines down
  shaded cliffs (round 1); foot and top a corner, read straight across -
  dark wedges on sunlit walls and teeth on the water (round 2).
  Beside a cliff a tile's one ray is too coarse (a fold of the cliff
  shades the wall beside it to a part of a tile), and a march over the
  tiles' tops drew that shadow in steps (round 3). So a cliff's own
  shadow near by is a shadow map's - a map of the ground's own
  (`castmap.js`), not the sun's (round 3 cast the ground into the sun's map; the
  lookup below, which keeps a lit line out of the folds' corners, is
  this map's own). A ground
  chunk with walls is drawn into it (`ground.js apply`: the map's layer),
  tops and walls without the skirt, by the faces turned from the sun -
  what is lit is not in the map, so no acne - a pass before each frame
  (`Stage.passes`), in the sun's map's box. `sky.js skyGrounded` reads it
  in every lit material as the relief's shadow: once
  where the fragment is, and the ground once more stood off 1.5 texels
  along its normal across the light, the darker of the two (stood off
  alone a wall beside a fold let a low sun in; not stood off, a wall in
  a fold's corner was a lit line a pixel wide). Its places are taken
  from the light's target (a float holds them far out) and at a
  fragment's covered part (`centroid`: a corner's edge pixel is not read
  past the corner); what is read stands a quarter texel before its
  depth, 0.02 tile at most. On the ground's tops and on things each
  lookup is five taps on a disc a texel wide turned by the pixel, as
  three's own shadows (one tap drew the shadow's edge in saw teeth); on
  the ground's walls one tap (the disc reaches past a fold's corner).
  A chunk with walls only near it, in the next one, is drawn as rock too
  and is not in the map (`meshOf`'s `walled`).
  With no walled chunk among the ground's (no cliff near) the map is
  neither drawn nor read (`skyGround` x 0). Chunks with no wall cast nothing: open
  ground is the field's alone. Past the map's box (`skyMapped` 0, its
  fading edge) the field's march stands in (`fieldNear`: STEPS of STRIDE over
  the tiles' tops; once a wall is crossed, a top JUMP over the one
  before, whatever stands over the light's ray is in its way).
  `fieldLight` is the field's two together, what the tests ask.
- `world.worker.js` works a field out from the heights as made (the
  blocks it has; past them the Earth's rough height every 8 tiles - no
  block is worked out for a shadow); `remote.js` `shade`.
- `view3d/shade.js` keeps two fields in two textures and asks for the
  next: the running day's a tick on (KEY), the shaders going from one to
  the other by the clock, so the shadow moves every frame and no field is
  seen coming; a field for a view moved on, an hour set or ground come
  takes over in FADE ms.
- `sky.js skyRelieved` in every lit material: whatever the point is of
  (ground, water, a wall, a tree), by how far it stands under the
  shadow's top there - four texels fetched, a cliff's tops left out
  (`fieldOver`'s sum), and where one of the four tops stands CLIFF over
  the point, past the shadow map's box, nine more towards the light
  (`fieldNear`'s march). Lit ground stands over the sheet by what the light
  falls in a tile (LOW at the least), more than the edge (ON_GROUND)
  starts at: no acne. It takes the
  sun's light as nothing in the way would (`open`): a cloud does not
  hide it. A tree's shadow-map shadow inside it is on ground with no
  sun: unseen.
- Not in it: ground the player shaped (the worker's world is as made),
  trees and buildings (theirs is the shadow map), the lab's small worlds
  (no worker: no relief's shadow).

## Wind (`src/view/wind.js`)

One wind for the whole city - on 2D every puff of smoke went with it, and
the clouds. Which way it
comes from wanders over a few minutes, how hard rises and falls over a
minute or so, gusts every few seconds - each a few slow waves added
together, so it changes smoothly. A function of the world's clock
(`time.now`, a date: the same wind for everyone at the same moment; holds
while paused).
The weather sets how hard (`Wind.factor`): hardly a breath in fog, a little
when clear, a gale in a storm (on 2D also harder over high ground and in
the north, by the lighting's own numbers).
