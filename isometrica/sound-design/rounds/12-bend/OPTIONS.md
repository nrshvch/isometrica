# Round 12 - the bend, coming and going

Asked: "does the sound bend as the car drives past? is it felt when the car
comes toward or goes away?" - it hardly was (the engine's firing alone,
about 2% either way over 4 s; the horns not at all) - and then: "I would
expect the resulting sound to be bent all together, like a general
mechanism, a postprocess maybe, rather than baked in generating".
Research: knowledge/spatial.md (the bend: Doppler by a variable delay;
Wwise and FMOD's doppler factor).

Built, whichever option: the distance model bends what moves
(`src/client/audio/distance.js` BEND, `Voice#away`) - its sound through a
delay as long as the sound takes to come, so coming all of it is higher,
going lower: the engine, its exhaust's resonances, the diesel's clicks,
the horn, together. Only the car's own going bends it, never the camera's.
The engines' own pitch nudge is gone; the horns bend and pan along with
their car. The options are where the ear is and how much more than real.
The game played B until the verdict: C.

| option | direction             | replicates                                              | listen for                                                                                          |
| ------ | --------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A      | real, from the sky    | the physics, the ear at the camera (30 m up, zoomed in) | a slow sag as a car crosses the screen, over 4 s - there, but hardly a "going by"                   |
| B      | real, from the street | the physics, the ear 8 m over the street at the middle  | the kerb's own "neeow": the drop as a car passes the middle, most of it in 1.6 s                    |
| C      | twice real            | games' doppler factor (Wwise, FMOD) on B                | the same drop twice as deep - unmistakable, a little cartoon; the horn's chord sliding down plainly |

File: `<option>-bend` (mp3 sent; wav in `out/`) - zoomed all the way in:
a petrol car going by through the middle left to right (from 0.5 s), a
lorry 18 m off the middle right to left (from 7 s), a van leaning on its
horn as it passes the middle (from 15 s, the horn at 18.6 s).

Measured (a 1 kHz tone going by at 14 m/s, 3 m off the middle, through the
very Voice the game uses):

| option | Hz coming .. going | semitones | the drop (80% of it) |
| ------ | ------------------ | --------- | -------------------- |
| A      | 1036 .. 964        | 1.25      | 4.3 s                |
| B      | 1040 .. 960        | 1.40      | 1.6 s                |
| C      | 1081 .. 919        | 2.81      | 1.6 s                |

(Physics: (343 + 14) / (343 - 14) is 1.41 semitones.) In the game, B:
engines going by bent up to ±3%; a camera dragged 89 m in half a second
bent none of them.

Out of style: none.

Verdict: C (V13) - `BEND.more` 2 in `distance.js`, in the game.
