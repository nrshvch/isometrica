# House style

What the game sounds like, so every new sound fits. Words first, numbers
after. A pick that moves the style updates this; `_heard_` marks what the
owner's verdicts taught.

## In words

- Made from numbers, never recorded; the same name, the same sound.
- The world's sounds are real (skyline, woods, offshore, bells, blasts, the
  cars' engines and horns); the cartoon set in `sounds.js` (horns, sirens,
  thunder) is older and kept quiet.
- Heard from the camera: the city from above is a hum, distant and wide;
  what is close is dry and detailed (the distance model, SKILL §5). The
  hum is the sky's - quieter zoomed in, no horns in it; close up, each car
  its own engine and horn, gone zooming out (the owner, 2026-12-02).
- Nothing harsh at the top: the real sounds keep under ~30% of their energy
  above 2.5 kHz - continuous ones; a sparse crackle is most of it up there
  (fire/0: 71%) and was heard as right (V4, V6).
- Nothing comes round (_heard_: "stay away from a looped, repetitive
  feel", round 01): what stands out is a one-shot, scattered live; a loop
  holds an even texture, its slow swells put on live (knowledge/variation.md);
  a scene's `repeat` stays under 0.1.
- Real before anything (_heard_, V1: round 01 "vague, toony, unrealistic,
  cheaply made"): a sound must be taken for the real thing on its own. No
  filtered-noise bed with slow swells (heard as wind); no crackle or knock
  ringing at a pitch (heard as toys). Measured against a recording of the
  real thing where one can be had (likeness 15 dB or more).
- The space is live, not made into the sounds (V1): the generators make
  them dry; the game puts them at a distance - by volume and filters only:
  no reverb, no echoes, no wash (_heard_, V3: any of them is a cave or a
  hall; the city is open).
- A fire is its crackle: discrete broadband clicks, clustered (_heard_,
  V2). A continuous noise bed under it reads as wind or as running water
  (V2), however well matched to a real one.
- Wind is plain (_heard_, V9): of Farnell's whistling wind, the game's
  woosh with a hiss of snow or sand, and a wind fitted to a recorded one,
  the plainest - the fitted one - for the north and the desert both. The
  closest to the real thing by the measure was the one picked.
- The far north whistles (_heard_, V15): aeolian tones gliding with the
  wind over the plain wind - a few near, or a dozen all round - both good;
  taut lines holding a pitch and stepping between modes were bad. A tone
  that holds a note is heard as made.
- A voice made from numbers is heard as electric (_heard_, V10): Farnell's
  creature, MiRo's clean voice and that voice rough all "sound too
  electric, like a synth"; the rough one (jitter, shimmer, subharmonics,
  breath) the closest. Clean, steady pitch and formants read as a synth.
- An engine is its firings: a grain of gas each, rough, no oscillator
  (_heard_, V11) - as the fire is its crackle. A horn may be bright: short,
  and meant to cut through (_heard_, V12: 38-46% highs).
- What moves bends going by, after it is made, and more than real
  (_heard_, V13: twice, as games do - the drop unmistakable).
- A siren is the two-tone horns (_heard_, V14): of the electronic wail
  and yelp, the horns and the motor siren, the plainest and least shrill.
  A held tone: crest 1.5, mono; panned and bent live, as the cars.
- (_heard_ on taste otherwise: nothing yet - BACKLOG S3.)

## In numbers

`npm run sound:measure -w isometrica-view` (2026-12-01, dry, as made). rms and
peak in dBFS; low/mid/high: % of the energy below 250 Hz, between, above
2.5 kHz; width: side over mid (0 mono, 1 as wide as noise gets); seam: the
loop's join over a typical step (under 3 is clean).

| kind           | sounds               | rms          | crest | low/mid/high                | width     |
| -------------- | -------------------- | ------------ | ----- | --------------------------- | --------- |
| beds, the town | skyline/0-2          | -18.4        | 5-6   | 67/29/2                     | 0.7-0.8   |
| beds, country  | woods/0-1            | -27.5..-25   | 8-9   | day 32/40/28, night 4/33/62 | 0.5-0.8   |
| beds, sea      | offshore/0-1         | -28..-23     | 5     | 92/8/0                      | 1.0       |
| events         | blast/0-1            | -18..-16.5   | 6-8   | 75/21/4                     | 0.35      |
| events         | bells/0-1            | -28.6..-24.4 | 12-19 | 10/77/13                    | 0.2       |
| loops, fire    | fire/0-3             | -23.9..-19   | 9-16  | 1/28/71 .. 58/19/23         | 0.27-0.42 |
| beds, wind     | wind/0-1             | -28, -46.4   | 5-6   | 40/58/2                     | 1.0       |
| events, gusts  | gust/0-15            | -32.9..-26   | 6-8   | 37/60/3                     | 1.0       |
| beds, polar    | whistle/0-1          | -28          | 5-6   | 30/63/7                     | 0.87-0.9  |
| events, squall | squall/0-15          | -28.5..-26.5 | 6-7   | 25-33/61-64/6-12            | 0.8-0.92  |
| events, calls  | moo/0-7, baa/0-7     | -17.5..-15   | 2-5   | moo 60/38/2, baa 41/55/4    | 0 (mono)  |
| live, engines  | motor/0-2 (drives)   | -22.2..-20.2 | 9-12  | 52-57/37-39/6-9             | mono      |
| events, horns  | carhorn/0-15         | -19.5..-15.4 | 2-5   | car 4/58/38, lorry 10/72/18 | mono      |
| loops, siren   | police/0             | -18.4        | 1.5   | 9/74/17                     | mono      |
| cartoon        | horn, siren, thunder | -12..-7      | 2-4   | -                           | 0.1-0.2   |

A new loop is levelled to rms 0.12 (-18.4 dBFS, the town's hum) before the
game's gains; a new event to its kind's row. An engine cruising is as loud
as the hum (`MOTORS` loud); the lab's drives are scaled to a 0.9 peak
(pulling hard is 6 dB over cruising).
