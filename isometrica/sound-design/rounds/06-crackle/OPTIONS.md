# Round 06 - the crackle alone

Asked (V4): "the crackle is good in every sample"; any noise under it is
heard as wind (A), a general noise (B), and round 04's C "very good if not
that bassy puffs". "We could leave just the crackle, without this noise
pattern added, and it should be enough, unless you have other ideas."

The crackle is round 02 A's in every option (its fitted numbers): broadband
clicks in runs, clustered, most small and a few big, a sizzle of tiny ones
under them, coupled to the flames' flutter (now silent, but still moving
the crackle). No flame bed, no hiss.

| option | direction            | listen for                                                                                                     |
| ------ | -------------------- | -------------------------------------------------------------------------------------------------------------- |
| A      | the crackle alone    | the owner's proposal: crackles, runs, the sizzle - nothing else                                                |
| B      | light puffs          | round 04's C with its puffs taken out of the bass (300-1500 Hz) and quieter: a breath, not a thump             |
| C      | the crackle, flaring | the idea: no sound added - the crackle itself busier, then calmer, over some seconds, as logs catch and settle |

| option | rms   | peak | crest | low/mid/high | width | seam |
| ------ | ----- | ---- | ----- | ------------ | ----- | ---- |
| A      | -25.6 | -0.9 | 17.1  | 1/27/72      | 0.25  | 0.13 |
| B      | -21.6 | -0.9 | 10.8  | 7/41/53      | 0.26  | 0.19 |
| C      | -23.2 | -0.9 | 13.0  | 1/27/72      | 0.28  | 0.05 |

Out of style: 72% of A's and C's energy is above 2.5 kHz (the house keeps
continuous sounds under ~30%): it is all crackle - sparse clicks, not a
hiss - the crackle the owner has heard and liked in every round since 02.
The renders are peak-matched, so A, with the most room between its clicks,
is the quietest on the whole (-25.6 dB).

In the game: its level set by its peaks (crest 13-17), not through
`dsp.level`, which rounds the biggest cracks off above 0.7 (the auditions
do: as in round 04). How busy it is - C's flaring - can follow the fire
itself (how many windows burn) rather than chance.
Verdict: V6 (LEDGER.md) - A picked, finished as `src/shared/gen/fire.js`; B a hammer on metal behind a wall.
