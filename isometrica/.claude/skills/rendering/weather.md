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
(`core.time.now`), going on between its ticks as 2D's did (`clockHour`),
in steps of about a pixel of a low sun's shadow (`sunSteps`: a couple of
frames a second drawn for it far out, up to 30 at the nearest zoom, one a
tick deep in the night), else the hour held, or null; `hours()` says the
hour shown and whether it is night. No lamps, windows or headlights yet.

The sun's shadow: a box round the point looked at as wide as the fog's
start at every zoom (a texel about a pixel), fading out towards its edge
(`skyFade` in every lit material) - no line where it ends. The ground does
not cast it (measured in `go3d/steps/10b-tools/REPORT.md`): a slope is
darker by its normal alone, and a tree by the slope it stands on
(`trees.js hillShaded`, the slope in each vertex's detail). Under a cloud
no more than CLOUD_LIGHT of the sun comes down, and never more than with
no cloud (`clouded`: 2D's share lit the ground up at a low sun).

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
