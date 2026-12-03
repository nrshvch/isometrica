# Sound in the game

Both games sound the same way (`client/audio/soundman.js`). Every sound is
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
  hour; all three weathers playing together, turned up and down by the
  weather (`client/weather`): a storm the storm, rain or a grey sky the lazy
  one. A new place or time must hold six seconds before its piece fades in
  over the old.
- The place: the screen looked over twice a second, a grid of points sorted
  into sea, shore, woods, fields and town. Woods and fields (a little less)
  `woods` - birds by day, crickets and the owl at night; the sea `offshore`,
  a breeze or a gale by the weather; the shore nothing of its own. Each as
  loud as there is of it, louder zoomed in, one into the next by power, so
  panning out of town the hum gives way to the country or the sea, never to
  silence. The town on screen hushes the woods; rain drowns the birds a
  little.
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
  edge, bent as it comes and goes (Distance). Without AudioWorklet, none.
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

## Distance

Everything at a place in the city - fires, blasts, bells, horns, engines -
is heard as far off as the camera is, all the while it plays (`audio/distance.js`,
sound-design round 05's B, V7): `d` from the zoom, 0 all the way in (2)
.. 1 from the sky (0.5), each zoom step about as far again; the gain down
to -12 dB (d^0.8), a low-pass from 16 kHz down to 1.2 kHz on a log scale,
nothing else - no reverb (the city is open). A `Voice` (low-pass, gain,
panner) a sound, set each frame, only what has moved, followed in 0.08 s.
The crackle is mostly highs, so it loses more than its gain: about -11 dB
at the game's usual zoom, -28 from the sky. The cars - engines and horns -
fade out besides (`close(d)`: gone by d 0.85, -15 dB in all at d 0.5), so
from the sky the town is its hum. What moves - the cars' engines and
horns - bends, coming and going (Doppler, `BEND`, `Voice#away`; round 10):
its voice through a delay as long as its sound takes to come to an ear 8 m
over the street at the screen's middle, all of it bent together, so a car
going by drops 1.4 semitones at 50 km/h, most of it in 1.6 s. Only the
car's own going counts (soundman `bend`: its distance now and where it was,
both from the ear now), never the camera's; the delay drifts back to the
distance a few cents at most. The beds (places, the town's hum) are
made as heard from above and keep their own `near` by zoom; thunder is the
sky's.

## For now

The hum of the town, the places, the bells, the cars' engines and horns,
blasts and fires are heard (QUIET, a Soundman's `quiet`: a bench keeps more
quiet): the music and the thunder are kept quiet - the music with no button
or key to turn it on - and police cars have no siren.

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
