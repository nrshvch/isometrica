# Round 09 - the farms' animals calling

Asked: "Is it possible to add some living creatures to isometrica world?
Some blocky cow minecrafts style, a sheep too maybe? ... it could also be an
agent, wandering, spawning the sound."
Research: knowledge/animals.md (Moore et al. 2017's MiRo voice, read;
Farnell's Practical 29 patch, read; cattle and sheep calls from abstracts
and search summaries). No recording to measure against: the hosts with
recordings were out of the session's reach.

Already in the game: the cows and sheep walk their farms' pens
(client/herds), silent. The pick is made in `shared/gen` and called by the
animals in sight, through the distance model.

Each option is a scene: a field near silent (16 dB under), and the calls
scattered over it - eight of each made, a quarter of them low (mouth
closed: to one close by), never one of the last three again, a semitone
either way, panned. A moo every 5-15 s, a bleat every 3-9 s - busier than
the game will be, to hear enough of them. `-parts` has three of each alone.

| option | direction                 | replicates                                                                          | listen for                                                                                          |
| ------ | ------------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| A      | Farnell's creature        | Farnell, _Designing Sound_ P29: a cosine pulse, 8 band-passes x1.414, one arc       | one smooth arc up and down - pitch, brightness and size together: the most like a synth             |
| B      | a voice by body size      | Moore et al. 2017 (MiRo): sawtooth, 3 formants from the tract's length (600/70 kg)  | the moo's "mm" opening to "oo" and closing; the bleat's "b", its pitch quavering; clean, smooth     |
| C      | that voice rough, as real | B, with jitter, shimmer, a subharmonic at the moo's height, 5-6 formants to 3.2 kHz | a grain in the moo where it is loudest; the bleat's quaver throbbing, breathier ends: least a synth |

The calls' numbers, sourced: a moo's F0 from ~81 Hz (mouth closed) to
~153 Hz (open), ~1.2 s, its formants from ~230 Hz (cattle studies); a ewe's
tract 24 cm, a cow's 35 cm (MiRo's formula). Guessed: the shape of the
contours, the bleat's F0 (215-290 Hz), its quaver (8-11 Hz, 3-6 %).

The audition (60 s near; rms and peak dBFS; low/mid/high %: under 250 Hz,
between, over 2.5 kHz):

| option | rms   | peak | crest | low/mid/high | width | seam | repeat | laid          |
| ------ | ----- | ---- | ----- | ------------ | ----- | ---- | ------ | ------------- |
| A      | -24.6 | -0.9 | 15.3  | 53/45/2      | 0.44  | 1.40 | 0.00   | moo 7, baa 10 |
| B      | -23.5 | -1.1 | 13.1  | 59/39/2      | 0.39  | 1.17 | 0.00   | moo 7, baa 9  |
| C      | -26.7 | -2.8 | 15.6  | 65/33/2      | 0.39  | 1.17 | 0.00   | moo 5, baa 10 |

Out of style: none - the seam is the field's (a near silence under the
calls), the calls are one-shots. Not heard by the agent: a synthesized voice
can tip into the toony (STYLE.md); if all three do, the next round is
recordings' statistics (a real moo measured) or a physical model.
Verdict: V10 - C, for now (LEDGER.md).
