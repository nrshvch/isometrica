# Round 02 - a fire burning

Asked (V1): narrow it to the burning itself - "something like any rpg or
any other game would have having a torch burning sound, or fireplace" -
real, not toony; falls and collapses later. Dry and close here: the space
is round 03's, live.
Research: knowledge/fire.md - Farnell's Practical 11 patches (read), a real
fire measured (McDermott & Simoncelli's example), their texture statistics,
the physics of crackle, combustion noise and puffing.

What was wrong with round 01, measured against a real fire: its bed was
plain noise (no peaks: kurtosis 3 where a real fire's crackle bands reach
8-19) swelling slowly (heard as wind - a real fire hardly moves slower than
4 Hz); its crackles rang at a pitch (heard as toy knocks - a real crackle
is a click in every band at once). Likeness 7 dB; Farnell's own fire 3.

Likeness (`tools/texture.mjs`): how close a sound's statistics are to the
real fire's, the ones McDermott & Simoncelli showed the ear goes by - dB,
more is closer. Their syntheses that listeners took for real: 20.7;
spectrum-only noise: 5.4. Nothing of the recording is in these sounds:
only its statistics (`reference.json`, numbers measured once).

| option | direction                        | replicates                                                                                      | listen for                                                                                |
| ------ | -------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A      | a fireplace, physically informed | Farnell's three parts remade from the physics (combustion noise, puffing, steam bursts), fitted | the flames' low flutter, crackle in runs and clusters, a sizzle under it                  |
| B      | a fireplace, as statistics       | McDermott & Simoncelli's texture synthesis (their statistics; a Gaussian copula draws them)     | the closest to the real fire by measure: its crackle, its flicker, how they move together |
| C      | a torch                          | B's statistics made a smaller flame's (Cetegen & Ahmed's puffing; combustion noise)             | more flame than wood: a higher, faster flutter, few cracks                                |

| option | rms   | peak | crest | low/mid/high | width | seam | likeness | spectrum/sparsity/correlation/modulation |
| ------ | ----- | ---- | ----- | ------------ | ----- | ---- | -------- | ---------------------------------------- |
| A      | -19.4 | -0.9 | 8.4   | 70/24/5      | 0.58  | 1.26 | 13.0     | 20/9/11/12                               |
| B      | -19.1 | -0.9 | 8.1   | 72/25/3      | 0.50  | 0.60 | 18.6     | 33/11/14/16                              |
| C      | -19.2 | -0.9 | 8.2   | 56/42/2      | 0.51  | 2.97 | 10.6     | 12/9/10/11                               |

A is just under the bar this program set (15): its numbers were fitted
(1100 tries, three searches) and it stops at 13-14 - the physical model
misses something the statistics hold. It is here because it is the one
that can be steered as it plays (a bigger fire, a hotter one, more wood
to crack) - which a building on fire will want. B is the closest to the
real fire. C is a torch, so not like the fireplace on purpose; nothing to
measure it against. C's seam (2.97) is the measure catching a quiet spot:
the samples run on across the join.

Each is 24 s, seamless; the game would play it with round 01's scatterer
(no loop heard) and the fire's size and heat driving it (to come).

Cost to make (once, in a worker): A about 0.1 s a second of sound; B and C
about 10 s for their 24 s (FFTs at 2^20). Small enough at the game's start
for one fire sound; to be weighed when finishing.

Out of style: none - loudness at the house level, little above 2.5 kHz.
Verdict: V2 (LEDGER.md) - A picked for its crackle, its flames down; B, C heard as water.
