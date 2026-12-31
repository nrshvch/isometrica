---
name: sound
description: How isometrica's sounds and music are made from numbers (shared/gen sounds, music, dsp, skyline, country, bells, blast, fire, wind, whistle, calls, motors, horns, siren) and played in the game (audio - soundman, maker workers, music by place, time and weather, places by climate, the wind and its gusts, the far north's storm whistling, the town's hum, church bells, the cars' engines live and horns, thunder, blasts, buildings on fire, the farms' animals calling, police sirens, distance from the camera by zoom, what moves bent coming and going, waking audio on iOS). Load before changing shared/gen sound files, audio, the sounds or music lab pages, or tools/gensounds and genmusic.
---

# Sound

Sounds and music are made the way the pictures are: worked out a sample at a
time from a few plain ingredients - noise, simple waves, filters, envelopes,
a little reverb - never recorded. The same name makes the same sound every
time. Everything comes out as plain numbers, -1..1, a Float32Array per
channel, for Web Audio's `createBuffer`.

## Where

`shared/gen/` is `packages/isometrica/src/`'s, `src/audio/` this package's:

- `shared/gen/dsp.js` - the pieces: seeded chance; white, pink, brown noise;
  one- and two-pole filters (RBJ cookbook); band-limited saw and square
  (polyBLEP); soft clipping; a Schroeder reverb; `ring`, Jot's feedback
  delay network for streets and woods; laying sounds into two ears; seamless
  loops; loudness.
- `shared/gen/sounds.js` - the cartoon ones and the list
  (`generate(name, rate)`, `list()`); `skyline.js` (the city from above),
  `country.js`
  (woods, offshore), `bells.js` (the church), `blast.js` (a building blown
  up), `fire.js` (a fire, by how big), `wind.js` (the open north and the
  desert: beds and gusts), `calls.js` (the farms' cows and sheep: a moo,
  a bleat), `motors.js` (the cars' engines, and their gearbox), `horns.js`
  (the cars' horns) - the real ones, each its own models.
- `shared/gen/music.js` - the jazz (`generate("town/night/rain", rate)`,
  `list()`: eighteen pieces with tempo, bars and length).
- `src/audio/` (moved out of the 2D `client/` in go3d step 08; written
  against 2D's camera and lighting, it is not yet played on 3D - go3d P8)
  - `soundman.js` (what plays when; QUIET; Soundman#toggle,
    #painted), `distance.js` (how far off by the zoom: a Voice of gain and
    low-pass; what moves bent through a delay, BEND), `maker.js` + `audio.worker.js` (made in two workers, kept),
    `motor.worklet.js` (a car's engine, live, an AudioWorklet),
    `music.js` (the piece for the place, time and weather), `wake.js` (the one
    AudioContext, woken in a tap).
- Lab: `apps/lab/sounds.html` (`Sounds.jsx`), `apps/lab/music.html` (`Music.jsx`,
  `player.js`, `worker.js`), `apps/lab/doppler.html` (`Doppler.jsx`: a siren,
  an engine or a tone dragged round an ear, or driving by, through the
  game's bent Voice - held steady or raw); the fire bench plays the
  game's fires.
- Tools: `tools/gensounds.js`, `tools/genmusic.js` (`packages/isometrica`).

## Must hold

- Deterministic: a name always makes the same samples.
- Loops loop without a seam: what goes on all the time is made longer than
  the loop and its end faded into its start; what happens now and then is
  laid in round the loop.
- The three weathers of a piece are the same tune, tempo and length, sample
  for sample, so they can play together and be faded between mid-phrase.
- Pictures first: nothing is made - not even the workers started - while the
  pictures on screen are still being painted (`Soundman#painted`, maker
  `clear`, `pump`).
- Nothing plays before the page is touched, clicked or typed at.

## Testing

- `npm run generate:sounds -w isometrica` - `tools/gensounds.js [outDir] [rate] [name...]`
  writes `<sound>-<way>.wav` (16-bit stereo) to `assets/previews/sounds`;
  `"thunder/2"` or `"thunder"` for only those.
- `npm run generate:music -w isometrica` - `tools/genmusic.js [outDir] [rate] [name...]`
  writes `<place>-<time>-<weather>.wav` to `assets/previews/music`.
- Lab (`npm run dev -w lab`): `/sounds.html` makes and plays them;
  `/music.html` plays a piece the way a game would - its three weathers
  together, the weather buttons fading between them in time. The explosion
  bench plays the blast.
- A 30-second loop takes a second or two to make at 44.1 kHz (half at
  22.05 kHz); a piece of music three to five seconds.

## More

New sounds, and how the game should sound, are the root `sound-design`
program's (`/sound-design`; state, style and research in
`packages/isometrica-view/sound-design/`). This skill is how the code works.

- [making.md](making.md) - every sound and the music, how each is modelled.
- [in-game.md](in-game.md) - what the game plays when, and how it is woken.
