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
when clear, a gale in a storm.

## The sea

Every water tile and the water up every shore is painted in three frames
(`shared/gen/terrain.js` ripples), shown in turn for 440 ms each
(`client/animatedsprite.js`) - Transport Tycoon's water, pixel for pixel.
