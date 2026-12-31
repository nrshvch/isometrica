# Findings - what the rounds taught about making sounds

Read before a round's research: each line rests on a verdict (`V<n>` in
`packages/isometrica-view/sound-design/LEDGER.md`) or a measure. Add to it in the retro
(SKILL §9); prune what a later verdict overturns.

## Realism

- **Measure the real thing first.** Before making options, measure a
  recording of what is copied (`tools/texture.mjs`: McDermott & Simoncelli's
  statistics) and the last attempt against it, and say what is wrong. Round
  01 was made from memory and heard as "toony, cheaply made" (V1); the
  measure then showed why.
- **A noise bed under an event texture is heard as something else.** Slow
  swells of filtered noise: wind (V1). A flame rush, however low and
  quiet: wind (V2, V4 A). Textures matched to a real fire's statistics:
  running water (V2 B, C). Farnell's clipped 30 Hz putter: "a general
  noise" (V4 B). Where a sound is its events (a fire's crackle), leave no
  bed under them.
- **Nothing that rings at a pitch.** A transient through a resonant band-pass
  (Q of 10 or more) is a toy knock (V1); a real crackle is a click in every
  band at once (its bands' envelopes correlate 0.8).
- **A soft band of noise in the mids is a knock behind a wall.** Bursts of
  noise at 300-1500 Hz with a soft attack - meant as a breath of flame -
  were "a hammer on a metal sheet in a room behind a metal wall" (V6 B);
  low (120-250 Hz) they were "bassy puffs" (V4 C).
- **The simplest that is right wins.** The crackle alone was picked over
  every layer added to it: "A is best so far, since its simplest" (V6).
- **Fit a model's numbers to the real thing; do not trust the fit's score.**
  A physical model fitted to a real fire's statistics ((1+1) evolution, a
  few seeds side by side: round 02 `fit.mjs`) got its events right - the
  crackle every verdict since praised - though its likeness stopped at
  13-14 dB; the closest by likeness (18.6) was heard as a river (V2).
  Likeness finds faults; the owner picks.
- **A real fire, measured**: the crackle lives above 1.4 kHz (below it, plain
  noise), very peaky (kurtosis 8-19); each crackle a run of clicks over
  15-30 ms; a dense sizzle of tiny clicks under the bigger ones; clustered;
  coming and going with the flames; almost nothing slower than 1 Hz
  (`knowledge/fire.md`).
- **A real wind, measured** (round 08): smooth Gaussian noise, most at
  250-450 Hz, steep under 200 Hz and over ~1.5 kHz, bands barely moving
  together, swelling 2-3 dB. Its edges make it - octave levels alone cannot
  (`knowledge/wind.md`). Farnell's wind is far brighter than it (22% over
  2.5 kHz against 2%). Fitted to it, plain, it was picked over Farnell's
  whistles and over a hiss of snow or sand (V9).
- **A whistle glides; one that holds a note is made.** Aeolian tones -
  narrow bands of noise at 0.2 U / d, as loud as U^3, each hearing the wind
  late and smoothed over ~0.3 s - over the plain wind were "very good",
  near or all round; taut lines holding a mode and stepping between them
  were "bad" (V15). A pitch wobbling faster than ~0.3 s reads as a warble
  (seen in the spectrum, fixed before the owner heard it).
- **A voice from numbers is heard as a synth** (V10): source and filter
  (a pulse or a sawtooth through band-pass formants), however well its
  numbers are sourced (F0, tract length, contours), was "too electric";
  jitter, shimmer, a subharmonic and breath made it the closest. Steady,
  clean periodicity is what gives it away. Measure a real call before the
  next voice.
- **What comes round in a loop is what stands out in it.** Standout events
  are one-shots scattered live; a loop holds an even texture, its slow swells
  put on live (`tools/scatter.mjs`, the audition's `repeat`).
- **A model's pitch is its own: measure it.** A horn's diaphragm opening
  its own contacts buzzed 2.1 times its spring's frequency (round 11 B):
  find a physical model's strongest peaks before it is presented.
- **Level by what was heard.** `dsp.level` rounds peaks over 0.7 off: a
  sound with a high crest (the crackle, 15) is limited a little by it - as it
  was auditioned and picked, so the generator keeps it.

## Distance

- **No room in an open city.** A reverb, echoes off the town, a dark wash:
  every one heard as a cave or a hall, with no distance in it (V3).
- **Distance is volume and the air.** The level falls with distance and the
  highs go first and fastest (ISO 9613-1: 105 dB/km at 8 kHz, 4.7 at 1 kHz);
  three curves of that - physical, as games do it, smaller and fainter - all
  heard as good (V5).
- **Web Audio**: a low- or high-pass's Q is in dB (-3.01 Butterworth; a
  plain 0.5 is slightly resonant). The DynamicsCompressorNode always adds
  make-up gain. Two biquads (a low-pass, a high shelf at 6 kHz) follow the
  air within 2-5 dB from 4 to 400 m, fitted per distance.
- Render a live model in a real browser (`tools/live.mjs`): what is heard is
  what ships.

## Presenting

- Mp3 copies to the owner (a minute's wav is 10 MB); renders peak-matched,
  so say when one is quieter on the whole for it.
- Say plainly when an option is under the bar, and why it is there anyway.

## Size

- **A big fire is its crackle grown and a roar under it.** The crackle
  grown alone (busier, bigger, lower) was bad; more places burning, good;
  the grown crackle with a roar under it best (V8). The roar that worked is
  not a bed: under 120 Hz, as loud as the crackle is busy, surging at the
  building's puffing pace, absent from a small fire - where every flat
  noise bed before was wind (V2, V4).
- **The sound follows the state, never a clock.** A fire in the game takes
  any time: the sound is loops made once at a few sizes, faded by the
  fire's own state (windows ablaze), so it holds and moves at any pace
  (V8).
- **Level a heavy-tailed texture with care.** The crackle's sizes are
  Pareto (a few huge cracks), so its rms swings with its biggest few: say
  each way's true loudness (`LOUD`), measured from the very buffers the
  game makes.
- **Check the game's own numbers before scaling by them.** The fire's size
  was first scaled to 40 windows; the bench showed a church has 22 (a
  bungalow 23, big blocks over 120), so the church never reached its own
  sound. Measure the thing the sound follows, in the game, first.

## Live

- **A sound that follows a thing's state each frame is made live.** An
  engine's pitch and grain follow the car's speed, any time: an
  AudioWorklet a car (`motor.worklet.js`, bundled by Vite `?worker&url`),
  its model the generator's own function, so the lab's drive (in node) and
  the game's are the same sound (V11).
- **Pick the voices heard by place, not by loudness.** Eight engines
  picked loudest first were all lorries and buses; nearest the middle,
  whatever kind, they are the street as it is.
- **Bend after, never in the generator** (the owner, round 12): Doppler
  is the voice's - a delay as long as the sound takes to come - so all of
  a sound bends together, whatever made it. Count only the thing's own
  going (its distance now and where it was, from the ear now): the camera
  dragged would bend everything.
- **Headless, nothing is made until the screen is painted** - never, in a
  slow container: set `vkaria.sound.painted` and `vkaria.sound.maker.clear`
  to return true for the check, and say so.
