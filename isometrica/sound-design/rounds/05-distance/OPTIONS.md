# Round 05 - distance by volume and filters

Asked (V3): every space of round 03 sounded like a cave or a hall - "i
wouldnt add some reverb-like effect, cave effects, or echo, its all wrong
since our city is not enclosed in space. I would rather play with volume
and filter, e.g. on a distance some frequencies silence faster then others
and distance lovers the volume of a sound."
Research: knowledge/spatial.md (ISO 9613-1, Kolarik et al., Unreal's
attenuation). The owner has it right: a sound falls 6 dB each time the
distance doubles, and the air takes the highs far faster than the lows -
at 20 C, 105 dB a km at 8 kHz, 4.7 at 1 kHz, 0.4 at 125 Hz.

Nothing is added here: no reverb, no echo, no shared bus - a few nodes a
voice. Each plays round 04's A through the game's zooms (from the sky, each
step held 5 s, all the way in, back to the sky), rendered by the very Web
Audio code in a browser (`tools/live.mjs`).

| option | direction           | replicates                                                     | listen for                                                                                        |
| ------ | ------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A      | the air, as physics | ISO 9613-1, two filters fitted to it at each distance; Zahorik | the highs going first and fastest, only in the top zooms; the most fall in level; a point far off |
| B      | the air, as games   | Unreal's low-pass by distance and its "natural sound" curve    | duller from the first step out, down to 1.2 kHz; the least fall in level; the stereo kept         |
| C      | smaller and fainter | Unreal's high-pass "to make it feel smaller at a distance"     | thinner as well as duller: the body (lows) goes too, and it closes to one point                   |

Level and highs (>2.5 kHz) at each zoom, dB against all the way in; width:

| option | 0.5 (sky)          | 0.667              | 1                  | 1.5              | 2 (in)     |
| ------ | ------------------ | ------------------ | ------------------ | ---------------- | ---------- |
| A      | -21.0, -35.9, 0.06 | -17.2, -22.1, 0.06 | -10.4, -16.0, 0.13 | -4.6, -5.2, 0.45 | 0, 0, 0.56 |
| B      | -13.1, -33.6, 0.58 | -11.6, -22.3, 0.59 | -7.4, -16.1, 0.63  | -3.9, -4.3, 0.58 | 0, 0, 0.55 |
| C      | -23.4, -25.2, 0.00 | -16.8, -17.3, 0.12 | -9.7, -15.0, 0.31  | -4.7, -4.8, 0.46 | 0, 0, 0.55 |

A's distances: all the way in 4 m, the sky 400 m (the air takes 4 dB at
2 kHz and 12 at 4 kHz there); its level falls 3 dB a doubling, half of
physics, as distance is heard compressed. C falls most in level because a
fire's energy is mostly low and C takes the lows away.

Cost a sound playing: A two filters, a gain, a width (five gains), a
panner; B a filter, a gain, a panner; C two filters, a gain, a width, a
panner. Nothing shared. Mixes are easy: B's low-pass with A's level, etc.

Round 03's filters had Web Audio's Q taken as a plain number (it is dB):
slightly resonant. Fixed here.
Verdict: V5 (LEDGER.md) - all good; the curve to finish is the owner's to choose.
