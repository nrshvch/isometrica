# Weather, wind, the sea

## Weather (`client/weather.js`)

- Worked out from the game's clock alone: spells of SPELL (eight) hours -
  clear, overcast, fog, rain, storm - picked by a hash of when it is (KINDS,
  ODDS; clear two times in three), each going over into the next over BLEND
  (an hour and a half), following the clock between ticks. Rain comes in
  showers; some mornings of a clear or overcast spell a fog from before dawn
  till mid-morning; the ground stays wet for DRY (three) hours after.
  `Weather.at`: cloud cover, fog, rain, storminess, wetness, and the wind's
  share - for `lighting.js` (weatherSky), which hands the engine's lit pass
  its numbers.
- Shown after the time in the top bar. `?weather=clear|cloudy|fog|rain|storm`
  holds one kind; W goes round them and back to the clock's.
- For now there is only a clear sky with a few clouds (WEATHER): no
  overcast, fog, rain or storms, nor `?weather=` or W, nothing in the top
  bar. Lightning is off (LIGHTNING), and the thunder with it.

## The north

One measure of how far north the city on the screen is, `core/climate`
northAt (0 where the green gives way to the arctic, -13 °C, 1 at
NORTH_HARDEST, -45 °C, and out to the rim), taken under the middle of the
screen each frame (`lighting.js` begin, `northNow`; the lab's
`Lighting.north`) - the day and the overcast by it, at the sea. The rest
goes by the cold where the camera looks, its height counted (the climate
colder higher up, generators skill ground.md Climate): the snow lying, the
snow falling, the blizzard and the north's wind (`chillNow`, chillAt) - a
cold mountain has the north's weather. `under` finds the ground under a
point of the screen at the climate's height there (two goes), not at the
sea. What gets worse going north goes by it, each over its
own stretch (`Climate.coldAt` for one in °C):

- The day (`sun`): the sun lower at noon by POLAR_NOON's share of the way
  north, as much lower all day, so it comes up later and goes down
  sooner - a day of about nine and a half hours where the north starts
  (-29 °C), under the sky's edge all day from four fifths of the way
  (-38.6 °C): a polar night, round noon a twilight (TWILIGHT). With the day
  and night not going by, the still hour moves towards noon the further
  north.
- The sky (`overcast`): clouding over from the arctic's edge, all of it by
  OVERCAST_BY (about -26 °C), the sun kept off (OVERCAST_SUN) - no shadows -
  its light spread over the sky. The music takes it for a grey sky.
- The dark (`darkNow`): how dark the sky's own light is, by day too, puts
  the night's look and the windows on, lamps with it (light.md, Night);
  the sounds' day goes by it as well (sound skill, `Soundman#daylight`).
- The snow lying (`snowAt`, its own stretch from about -11 °C; engine
  lit.md, Snow) and the far north's storm whistling (-27 to -45 °C, sound
  skill).
- Snow falling wherever it lies (engine lit.md, Snow falling: flakes in the
  air, at their heights, behind what is taller, drifting with the wind),
  as hard as the clock has it (`snowfall`: spells of a few hours, 0.3 to
  1. - and only where some lies on the screen, for no frames to be asked
       for it in the warm (`Frames.every("snow")`, a frame every frame while it
       snows, as the rain).
- The blizzard (`blizzardAt`, over the whistling's stretch, -27 to -45 °C,
  shared/gen/whistle POLAR): the wind up (NORTH_WIND, from where the snow
  starts, `chillNow`; the smoke and clouds go with it), the snow drifting SNOW_DRIFT
  times its going, thicker in a gust, the flakes streaks, snow blown along
  the ground; a whiteout (WHITEOUT: fog pale by day, all but black at
  night), the lamps glowing in it.
- The lab's snow bench sets any of it by hand (`Lighting.north`,
  `Lighting.blizzard`, `Lighting.falling`).

Nothing of it changes in the green: the picture there is as it was.

## Handed to the lit pass

`weatherSky` (`lighting.js`) turns the weather into the numbers the engine's
lit pass draws by (`sky.weather`; how they are drawn: the engine's skill
`rendering`, lit.md), and `LOOK` its look:

- Clouds: how much of the sky (cover), two layers not far apart (CLOUDS),
  the higher a little slower, drifting with the wind over a while
  (CLOUD_STEADY), each shadow as far from under its cloud, towards the sun,
  as heights make it - at most a little over twice its height as the sun
  gets low (CLOUD_SLANT) - by the world, not the screen (`unturned`); how
  big and how fast they change shape (LOOK cloudSize, cloudChange); how
  wide their edges are dithered over (LOOK cloudSoft); how
  light their shade, no sun through it (LOOK cloudLight). As the
  sky clouds over: the sky's light grey, the sun dimmer, colours duller
  (grey).
- Fog: how thick, its colour (pale by day, all but black at night), drifting
  with the clouds' drift; its layer and where it clears round the eye (LOOK
  fog*). Rain far off is fog too; haze - how much lamps glow in the air.
- Snow on what is built (`snowSky`): `core/climate` snowAt under the
  middle of the screen and its change across and down (from the tiles
  halfway to the edges), as [at the middle, across, down]; `Lighting.snow(k)`
  holds k instead, for the lab (the snow bench), null the climate's again.
- Wet, rain (slanting by the wind on the screen), the city's glow in the
  sky at night (glowSky, more under cloud or fog), lightning (flash, bolt:
  off). `calm` (a picture for the turn): no rain, no lightning.
- Gloomy enough, street lights and car lamps go on by day (gloom, light.md).

## Wind (`client/wind.js`)

One wind for the whole city, every puff of smoke going with it at once
(integrated over a puff's life: smoke.md) and the clouds. Which way it
comes from wanders over a few minutes, how hard rises and falls over a
minute or so, gusts every few seconds - each a few slow waves added
together, so it changes smoothly. A function of the world's clock
(`time.now`, a date: the same wind for everyone at the same moment; holds
while paused).
The weather sets how hard (`Wind.factor`): hardly a breath in fog, a little
when clear, a gale in a storm; harder the higher the ground under the middle
of the screen (`highNow`, lighting HIGH_WIND: twice as hard from 5 km of the
climate's metres up, ~170 steps), and the north's floor in the cold (The
north).

## The sea

Every water tile and the water up every shore is painted in three frames
(`shared/gen/terrain.js` ripples), shown in turn for 440 ms each
(`client/animatedsprite.js`) - Transport Tycoon's water, pixel for pixel.
