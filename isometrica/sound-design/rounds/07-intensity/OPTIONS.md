# Round 07 - the fire growing

Asked: "the sound is like small fireplace burning, but when you have a
church burning to the ground on the screen, it actually dont quite come
together. It would be nice to find a way to change intensity of burning as
the fire picks up. Any ideas? Learn from the sources first."
Research: knowledge/fire.md, "A fire's size" (combustion noise and heat
release, Strouhal scaling, wildfire acoustics, the burning-house recording,
Farnell's whole fire, blend containers).

The game knows how big a fire is: how many of a building's windows are
ablaze (`client/fires.js` Blaze status), its phase, its size. Each option
follows that - here a ramp: one window (fire/0 as it is) to 40 (a church)
over a minute, then held 20 s - and is made the way the game would play it
live: loops made once, layered or faded by how many windows burn. Each
starts as fire/0, and adds no bed of noise under the crackle (V2, V4).

| option | direction               | replicates                                                                           | listen for                                                                                                       |
| ------ | ----------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| A      | more places burning     | Farnell's whole fire (several fires at once); independent sources, +3 dB a doubling  | the same crackle from more and more places across the building, up to eight, then only louder - more, not bigger |
| B      | bigger wood             | a blend container (Wwise, FMOD) over the crackle grown: busier, bigger, lower cracks | the crackle itself maturing: six times busier, more big cracks reaching lower (timbers, not twigs), longer runs  |
| C      | bigger wood, and a roar | B, and combustion noise growing with the heat (wildfire: lows over highs, 1 to 65)   | B, and under it a deep rumble (under 120 Hz) rising with the crackle and surging at a big fire's pace (~0.5 Hz)  |

At 1, 5, 15 and 40 windows (rms dB, low/mid/high %, width), each levelled
so the church is at the town's hum:

| option | 1                     | 5                     | 15                    | 40                    |
| ------ | --------------------- | --------------------- | --------------------- | --------------------- |
| A      | -32.9, 1/29/70, 0.32  | -30.6, 1/30/69, 0.27  | -26.1, 1/30/69, 0.32  | -21.0, 1/29/70, 0.30  |
| B      | -36.1, 1/28/71, 0.28  | -29.5, 1/33/66, 0.36  | -23.0, 2/38/60, 0.45  | -21.0, 3/38/59, 0.53  |
| C      | -37.6, 25/23/52, 0.32 | -27.6, 32/25/43, 0.39 | -23.8, 43/23/34, 0.43 | -20.2, 69/15/16, 0.48 |

C's "1 window" already has some roar: the size goes by the windows' log,
so the second window is a fifth of the way to a church.

C is the risk: the owner has heard every noise under the crackle as wind
or noise (V2, V4). Its roar differs from those - only under 120 Hz, moving
with the crackle, absent from a small fire - and the sources all say a big
fire is mostly roar. If it is wind again, B is C without it.

In the game: A is the cheapest to make (one loop, up to eight voices of
it); B and C four loops each (24 s, about two seconds to make). Either way
a few voices for the nearest fire, the rest of the fires quieter.

Out of style: the crackle's highs (V4, V6); C at a church is 69% low - the
fire roaring, as the sources have it.
Verdict: V7 (LEDGER.md) - C picked (A good, B bad); finished as `fire.js` ways 0-3 and `fireBlend`.
