# Round 08 - the wind of the open north and of the desert

Asked: "its weird to hear birds when looking at northern biomes with zero
trees or desert. birds/forest sounds should sound only in green lands, empty
north should have only winds, desert - some winds and silence."
Research: knowledge/wind.md (Farnell's Practical 18, read; McDermott &
Simoncelli's "Wind whistling", measured; saltation and tundra recordings).

Already in the game (not a pick: the owner's rule): the woods are the green's
alone; the north (arctic, polar) and the dry (desert, savannah) have only the
wind - for now the sea's breeze and gale (offshore), a third of it over the
dry. The pick here replaces it.

Each option is a scene, as the game would play it: a bed (the wind all the
while, its swells put on live) and gusts scattered over it (eight made, each
4-12 s, never coming round). The north blows all the while and gusts every
5-11 s; the desert is hardly a breath (the bed 18 dB under) and gusts every
9-22 s, silence between. The gusts brighten as they rise, in every option.

| option   | direction                    | replicates                                                                            | listen for                                                                                       |
| -------- | ---------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| A-north  | Farnell's wind, howling      | Farnell, _Designing Sound_ P18: band-passed noise at 800 Hz, two Q-60 howls           | whistles gliding up with each gust (1-2 kHz, 0.6-1 kHz) over a mid rush - the "wind in wires"    |
| A-desert | Farnell's wind, sand ticking | P18 without the howls; his tree leaves (noise over a falling threshold) made sand     | the rush coming and going; in the strong gusts a fine ticking of sand, a moment after the wind   |
| B-north  | the game's woosh, snow       | country.js offshore (the sea's wind now), its rumble cut as a real wind's; drift hiss | a dark soft woosh opening with each gust, and in the hard ones a hiss of snow blown (3-5 kHz)    |
| B-desert | the game's woosh, sand hiss  | the same, darker and to nothing between; saltation's hiss up high (4-7 kHz)           | near silence, a soft dark gust rising and dying, a high hiss of sand at its height               |
| C-north  | a real wind's spectrum       | octaves fitted to McDermott & Simoncelli's recorded wind (likeness 6 dB, spectrum 12) | a plain, full rush - most at 250-500 Hz, its top opening as it blows harder - nothing else in it |
| C-desert | a real wind, and silence     | the same wind, to nothing between gusts; no sand                                      | silence, then a gust of plain wind, then silence - the owner's "some winds and silence" plainest |

Each held steady against the real wind (`tools/texture.mjs`, dB, more is
closer; spectrum-only noise scored 5.4 against the fire):

| option | spectrum | sparsity | correlation | modulation | all |
| ------ | -------- | -------- | ----------- | ---------- | --- |
| A      | 2.5      | 3.0      | 1.1         | 4.8        | 2.9 |
| B      | 9.5      | -3.8     | -0.3        | 4.1        | 2.4 |
| C      | 12.2     | 0.4      | 5.3         | 6.2        | 6.0 |

The audition (60 s near; rms and peak dBFS; low/mid/high %: under 250 Hz,
between, over 2.5 kHz). The real wind measures 39/60/2:

| option   | rms   | peak | crest | low/mid/high | width | seam | repeat | laid    |
| -------- | ----- | ---- | ----- | ------------ | ----- | ---- | ------ | ------- |
| A-north  | -17.4 | -0.9 | 6.7   | 8/70/22      | 1.00  | 0.96 | 0.00   | gusts 8 |
| A-desert | -26.8 | -3.0 | 15.5  | 10/69/21     | 1.00  | 1.78 | 0.00   | gusts 4 |
| B-north  | -16.8 | -0.9 | 6.2   | 46/51/3      | 1.00  | 1.33 | 0.00   | gusts 8 |
| B-desert | -27.1 | -3.9 | 14.5  | 52/45/3      | 1.00  | 1.62 | 0.00   | gusts 4 |
| C-north  | -18.8 | -0.9 | 7.8   | 38/59/3      | 1.00  | 0.65 | 0.00   | gusts 8 |
| C-desert | -25.4 | -3.0 | 13.3  | 41/57/2      | 0.99  | 0.36 | 0.00   | gusts 4 |

A is Farnell's as he made it, and the measure says where it is off: far
brighter than a real wind (22% over 2.5 kHz against 2%), and its howls ring
at a pitch - which the owner heard as a toy in a crackle (V1). Here a pitch
is what wind in wires does; it is in to be heard, and likely the furthest
from real. B is the sound the game plays now over the sea and, for now,
the snow and sand, with its rumble cut; C is the closest to the real one.

Out of style: width 1.0 (each ear its own wind), over the beds' 0.5-0.8 - as
the sea's (offshore 1.0), a wind all round. A's highs (22%) over the 30%
limit's spirit for a continuous bed: argued above.
Verdict: V9 - C for the north and the desert (LEDGER.md).
