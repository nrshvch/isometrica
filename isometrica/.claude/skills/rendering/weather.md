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
from MOON_DIR, the sky's own light no less than NIGHT_AMBIENT (a wood far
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
and up the light's view, from a point of the world's every 64 tiles
(`shine`, SHADOW_ANCHOR): the texels stay on the ground as the view
moves, and as the sun turns they turn about a point near by.

## Clouds and what is cast (3D, go3d step 10c: 2D's, migrated)

2D's lit pass (`engine/render/shaders.js litFS`, deleted in step 08; read
it with `git show 8032b30^:engine/engine/render/shaders.js`):
`if (under < 1) sun *= 1 - shadowed; sun = mix(sun, CLOUD_LIGHT * (0.75 +
0.25 * up), under)` - under a cloud nothing casts a shadow and no face is
lit more for facing the sun; the cloud's share comes down all round. And
`client/lighting.js weatherSky`: two layers 450 and 520 pixels up, each
shadow as far from under its cloud, towards the sun, as its height times
`CLOUD_SLANT * tanh(along / up / CLOUD_SLANT)` (2.2 heights at the most).

Here (`sky.js`): `clouded(open, direct, shade, up, dim)` - the same, but
the share under a cloud never more than `open`, what the face gets from
the sun with nothing in its way (10b: at a low sun the share lit flat
ground up). So under a full cloud a tree's, a building's or a mountain's
shadow is the ground round it; at a cloud's edge it fades with the cloud.
`slant(dir)` - 2D's slant; `CLOUD_HIGH` 14 and 16.25 tiles (2D's pixels,
32 a tile); the shader takes a cloud's shadow at a place from the cloud
`slant * (CLOUD_HIGH - the place's own height)` towards the light
(`skySlant`, `skyUnder`), the moon's by night. The wind drifts them as before.

## The relief's shadow (3D, go3d step 10c)

A mountain shades what is behind it - ground, water, trees, buildings,
roads, cars - to the fog at every zoom, from the heights, not from a
shadow map:

- `shared/sunshade` `sweep`: over a grid of heights and a light, how high
  the shadow stands over every point, in one pass.
- `view3d/shadefield.js`: a field of it over a rectangle of tile corners
  (the view's reach and LONG 128 tiles more towards the light), into the
  bytes of a 1024 x 1024 texture that comes round with the world (a
  corner a texel, no origin): how deep the ground lies in the shadow, and
  how high the shadow stands.
- `world.worker.js` works a field out from the heights as made (the
  blocks it has; past them the Earth's rough height every 8 tiles - no
  block is worked out for a shadow); `remote.js` `shade`.
- `view3d/shade.js` keeps two fields in two textures and asks for the
  next: the running day's a tick on (KEY), the shaders going from one to
  the other by the clock, so the shadow moves every frame and no field is
  seen coming; a field for a view moved on, an hour set or ground come
  takes over in FADE ms.
- `sky.js skyRelieved` in every lit material: the ground and the water by
  how deep they lie in it (lit ground is 0 deep to the bit: no acne),
  what stands on them by its own height against the shadow's. It
  multiplies the sun's light as a cast shadow does, so a cloud hides it
  too. A tree's shadow-map shadow inside it is on ground with no sun: unseen.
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
