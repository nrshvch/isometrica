# Sound in the game

The game sounded this way on 2D (`src/audio/soundman.js`; not yet wired
to the 3D view since go3d step 08, which deleted 2D: P8 moves it onto
`getCamera`). Every sound is
made in two workers (`audio.worker.js`, `maker.js`) the first time it is
wanted, and kept; what is asked for first is made first, a worker one at a
time (so a piece of music does not keep a horn waiting long). Only once the
pictures on screen are all painted (`Soundman#painted`: the generator painted
some and waits on none) - before that the workers are not even started; one
already being made goes on. A loop made a while after it was wanted fades in
over two seconds.

## What plays

- Music (`audio/music.js`): `city` when the screen is a good part town,
  `town` when there is a little, else `outside`; `day` or `night` by the
  hour, and night by day where it is dark - the north's polar night
  (`Soundman#daylight`, `Lighting#dark`); all three weathers playing together, turned up and down by the
  weather (`client/weather`): a storm the storm, rain or a grey sky the lazy
  one. A new place or time must hold six seconds before its piece fades in
  over the old.
- The place: the screen looked over twice a second, a grid of points sorted
  into sea, shore, town, and the land out of town by its zone of the
  climate (core/climate; GROUND): the green's woods and fields, the cold's
  (arctic, north), the dry's (savannah, desert); the sea frozen over is the
  cold's land, not the sea. The green's woods and
  fields (a little less) `woods` - birds by day, crickets and the owl at
  night; never over snow or sand. The sea `offshore`, a breeze or a gale by
  the weather. The cold `wind/0`, the north's wind blowing all the while,
  the dry `wind/1`, hardly a breath; over each its gusts (`gust/0-7`,
  `gust/8-15`) scattered live as sound-design round 08 played them (V9;
  soundman wilds, shared/gen/wind WIND): the next after 5-11 s in the
  north, 9-22 s in the desert - silence between - not one of the last
  three, louder or softer, a semitone either way, a little to one side,
  made ready once the place is first on screen. Zones and cold go by the
  climate's height too (generators skill ground.md Climate): a snowy
  mountain top is the cold's land, a frozen one the far north's, and the
  weather's wind is harder up there (rendering skill weather.md, Wind). The
  far north (core/climate coldAt, from -27 °C, full at -45) has its storm whistling over the cold's
  wind instead, more of it the further north (`whistle/0-1`, its squalls
  `squall/0-15`, shared/gen/whistle POLAR; round 14, V15): its two kinds
  taken in turns (Soundman#turns), one held 1-2.5 minutes, then the beds
  handed over in 15 s and its squalls from then on, unpitched. The shore
  nothing of its own. Each as loud as there is of it, one into the next by power, so
  panning out of town the hum gives way to the country, the sea or the
  wind, never to silence. The town on screen hushes the woods; rain drowns
  the birds a little.
- The church (`bells`): the old town's blocks on screen looked for one by one
  (the grid would miss a small one) - by day, while one with a church is on
  screen (a church, a square before one, an old town centre, by its look;
  and the town's own church, `shared/gen/civic`), its bell now and then: a
  few seconds after a church is first seen, then every minute or so, its time
  going on off screen too (one due meanwhile rings as soon as a church is on
  screen again) - mostly rung for a service, now and then tolled, from where
  the church is across the screen. The old town's lanes have no cars: not
  the busy middle of a town for the hum.
- The hum of the town (`skyline`): full over the busy middle - shops,
  offices, works on screen, and the cars about it; faint, dull and far off
  over the outskirts and quiet streets of houses, or with the town just off
  screen (looked for two and a half screens round); hushed in the woods.
  It is the city from the sky: all of it there, quieter zooming in (HUM_IN,
  -9 dB all the way in), where the streets are to be heard instead. The
  day's, the rush hour's and the night's by the hour the city is drawn at
  (`Lighting#shownHour`), one into the next; with the day and night not going
  by, ten in the morning's all the while, as are the places'.
- The farms' animals (`client/herds`, soundman animals): the cows and sheep
  on screen (Herds#inView) call now and then - a moo or a bleat
  (`shared/gen/calls`), one not among the last three, a semitone either
  way, louder or softer, from one of them (one looking up out of the grass,
  if any is), panned to where it is, quieter off the middle, and faded
  out zooming out (ANIMALS_GONE: barely at 3x, none from 2x out). The next
  after 15-40 s with one cow on screen, 10-25 s with one sheep, as much
  sooner as the root of how many there are (up to 16); two calls at least
  1.2 s apart; made ready once they are first seen, the first a few
  seconds on.
- Thunder: each flash to come is known ahead (`Weather.flashesAhead`, the
  same sums as `Weather.flash`), so its thunder starts a moment before.
- The cars' engines (soundman motors): the eight nearest the middle of the
  screen, whatever kind, each its own live voice - an AudioWorkletNode
  (`audio/motor.worklet.js`, `motor` from `shared/gen/motors`; bundled by
  Vite, `?worker&url`), loaded once the screen is painted: sedans,
  hatchbacks, taxis and police cars the petrol, pickups and vans the small
  diesel, trucks, lorries and buses the big one (MOTOR_OF). Every 250 ms the
  eight are picked again; one coming in fades in over 0.3 s, one going out
  fades and is stopped. Each frame its Gearbox is stepped by the car's speed
  over its own cruising one (`speedOf`), rpm and load set on the node;
  panned where it is, quieter off the middle and gone past the screen's
  edge, bent as it comes and goes (Distance); heard a zoom step further off
  than the rest (distance.js `further`: at 5x as the horns at 4x, all but
  gone at 3x, where the town's hum is heard). Without AudioWorklet, none.
- Horns: a car stood in a jam three and a half seconds may honk (and again
  after nine): leaning on it, or tap-tap-and-lean; two cars going by each
  other now and then toot, a tap or beep-beep. Each kind its own (HORN_OF:
  `carhorn` car, van, bus, lorry); each car a little higher or lower,
  panned to where its car is as it drives, bent with it, quieter further
  off.
- A building blown up (`client/explosion`): its blast (`shared/gen/blast`),
  TNT or demolition charges, started `at` seconds early so it comes as the
  pieces fly however fast the game goes (soundman blasts), panned, quieter
  further off the screen.
- Buildings on fire (`client/fires`): the fire by how big it is, for the
  loudest four within two half-screens of the middle (soundman fires,
  burn): how many windows' worth of it is ablaze (Blaze#burns times its
  windows - each window flaring up and dying down; once down, what is left
  burning on, fainter; nothing smouldering) picks its loops and how loud
  each plays (`fireBlend`: `fire/0` the crackle of a window or two, `fire/1`
  a room, `fire/2` a house, `fire/3` a church at its height, 24 windows or
  more, the two nearest faded at equal power, followed in 0.6 s). So the
  sound grows as the fire catches and falls back as it burns out, at the
  fire's own pace, the last crackle going out with the embers. Each loop
  from somewhere into it, started when wanted and made (the next one up
  made ready), let go after 4 s silent; panned, quieter off the screen; a
  fire dropping out of the four fades out in a second, one coming in fades
  in.
- Sirens (`client/responders`, traffic cars.md): the world's police car
  or fire engine called out to a fire or a blast has its siren going while
  it drives there (CarAgent#siren), off as it pulls in - but a police car
  standing across the road keeps it going while it stands. A fire engine
  has the police car's, by the owner's choice. The loudest three within three
  half-screens of the middle (soundman sirens, SIREN_OFF - a siren
  carries), each the two-tone horns (`police/0`, V14) from somewhere into
  the loop, each car's 3% higher or lower; as loud near as a church ablaze;
  in in 0.15 s, out in 0.5. Each car's voice bends as it comes and goes,
  as the engines' and horns' do (Distance, below: `BEND`, soundman `bend`).

## Distance

Everything at a place in the city - fires, blasts, bells, the cars' engines
and horns, police sirens, the animals - and the beds - the places, the wind's gusts, the
town's hum - are heard as far off as the camera is,
all the while they play (`audio/distance.js`,
sound-design round 05's B, V7): `d` from the zoom, 0 all the way in (2)
.. 1 from the sky (0.5), each zoom step about as far again; the gain down
to -12 dB (d^0.8), a low-pass from 16 kHz down to 1.2 kHz on a log scale,
nothing else - no reverb (the city is open). A `Voice` (low-pass, gain,
panner) a sound, set each frame, only what has moved, followed in 0.08 s.
The crackle is mostly highs, so it loses more than its gain: about -11 dB
at the game's usual zoom, -28 from the sky. The cars - engines and horns -
fade out besides (`close(d)`: gone by d 0.85, -15 dB in all at d 0.5), so
from the sky the town is its hum. What moves - the cars' engines and
horns, police sirens - bends, coming and going (Doppler, `BEND`, `Voice#away`;
sound-design round 12's C, V13): its voice through a delay as long as its
sound takes to come to an ear 8 m over the street at the screen's middle,
twice as much as real (BEND.more), all of it bent together - a car going
by at 50 km/h drops 2.8 semitones, most of it in 1.6 s. How fast it comes
or goes is held steady (`Voice#going`): at most 20 m/s however fast the game
runs (BEND.fastest), followed over 0.35 s so a responder kept up with its
record in spurts does not warble with its speed, and a jump of 15 m in a
frame put there at once. Only the car's own
going counts (soundman `bend`: its distance now and where it was, both
from the ear now), never the camera's; the delay drifts back to the
distance a few cents at most. The beds go through one voice (Soundman
`beds`, into the places' bus; the town's hum through its own `dull` first -
how far off the town is across the map - then that): as made all the way
in, -7 dB and 4.4 kHz at the usual zoom, -12 dB and 1.2 kHz from the sky -
but the hum, the sky's, is as dull and not quieter: its gain made up for,
and -9 dB all the way in (HUM_IN). The beds were made as heard from above
(birds 35-220 m off), so even all the way in they are not close. Thunder
is the sky's; the music none.

## For now

The hum of the town, the places, the bells, the cars' engines and horns,
blasts, fires, animals and police sirens are heard (QUIET, a Soundman's
`quiet`: a bench keeps more quiet): the music and the thunder are kept
quiet - the music with no button or key to turn it on.

## Waking, switching, quiet

- Nothing plays until the page is touched, clicked or typed at: `wake.js`
  makes the one AudioContext (the game's and the lab's) and wakes it in that
  tap, as iPhones and iPads want (a context made or resumed outside a tap
  stays suspended), and plays through the silent switch - the page says it
  plays media (`navigator.audioSession`, Safari 16.4 on), or before that has
  an `<audio>` element looping silence.
- On and off with S or the ♫ in the top bar (`Soundman#toggle`), kept in the
  browser; `?sounds=off` (or `?sound=off`). Quiet while the page is out of
  sight.
- Next to the ♫ in the top bar, ☾ (or N) has the day and night go by (the
  rendering skill), and next to that the zoom step, 1x (0.5) to 5x (2), kept
  while the world turns.
