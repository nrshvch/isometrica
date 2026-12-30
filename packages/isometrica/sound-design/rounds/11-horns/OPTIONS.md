# Round 11 - the cars' own horns

Asked: "a car can do a beep-beep or horn randomly, or maybe when sitting
in a jam it can do a longer beeeeep" - and the beeping out of the town's
hum (done: `shared/gen/skyline` has no horns now).
Research: knowledge/vehicles.md (horns: HELLA datasheets, Wikipedia,
UMD's signal-analysis appendix).

Each kind its horn: a light car a pair of trumpets a minor third apart
(405/500 Hz, HELLA TE20), a van one disc horn (420 Hz, HELLA Compact), a
bus a low pair (300/360), a lorry air horns, a chord (196/247/294). Each
pressed four ways: a tap, beep-beep, leaning on it in a jam (1.6-2.4 s),
tap-tap-and-lean. In the game: a car stood in a jam a few seconds leans
on it or taps then leans; now and then one taps or beep-beeps going by;
heard from where it is, as far off as the camera, and faded out zooming
out as the engines are (so from the sky the town is its hum only - say if
the horns should carry further).

| option | direction             | replicates                                                       | listen for                                                                                                                                          |
| ------ | --------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | the hum's horn        | `shared/gen/skyline`'s horn, as it was in the hum                | clicks at the note through the trumpet's resonance, bending up into tune: clean, a little buzzy, every kind alike                                   |
| B      | the horn as a machine | how an electric horn works: a diaphragm opening its own contacts | the diaphragm slamming its stop - rougher, with more body under it; a disc horn's bright ring; air horns rising into a chord as the pressure builds |

File: `<option>-horns` (mp3 sent; wav in `out/`) - car tap, car
beep-beep, van beep-beep, bus tap, bus beep-beep, lorry tap, lorry leaning,
a car leaning in a jam, a car tap-tap-leaning, a van leaning; zoomed all
the way in, then all again at the usual zoom (d 0.5: -15 dB and duller).

Measured (dry, % low/mid/high, crest), levelled per kind while it sounds:

| option | car     | van     | bus      | lorry    |
| ------ | ------- | ------- | -------- | -------- |
| A      | 4/58/38 | 4/50/46 | 5/59/36  | 10/71/20 |
| B      | 23/67/9 | 8/53/39 | 31/59/10 | 9/71/20  |

Out of style: A's car and van horns have 38-46% above 2.5 kHz (house: under
30% for what goes on; a horn is short and meant to cut through - as the
old ones in `sounds.js`). B's car and bus are under it.

Verdict: A (V12) - finished: `shared/gen/horns.js`, in the game.
