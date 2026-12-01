# Round 01 - a building on fire

Asked: "a building burning sound - slightly cracking, with occasional stuff
dropping, like something inside the building collapsed due to fire. Stay
away from a looped, repetitive feel. And this space feeling when zoomed out
and zoomed in."
Research: knowledge/fire.md (Farnell P11, Chadwick & James, Cook's PhISEM,
stick-slip creaking), knowledge/variation.md (FMOD's scatterer, avoid
repeating last, coprime loops, grains). Most pages blocked: search summaries.

Every option is a **scene**, played the way the game would play it live
(`tools/scatter.mjs`): a bed of flames, and pools of one-shots (pops, drops)
laid in at random waits, never the last few again, a little louder or
softer, higher or lower, left or right. So nothing comes round: the
standout sounds are never in a loop. They differ in what drops and in how
the bed avoids repeating.

| option | direction                     | replicates                                                                                                               | listen for                                                                                                                                    |
| ------ | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| A      | small things falling inside   | Farnell P11's three parts (bed), Cook's PhISEM (debris), FMOD scatterer; one 24 s loop, its swells put on live           | steady close crackle; every 6-16 s a clatter of small bits inside, some with a soft thud or a bounce                                          |
| B      | the timbers going             | roar and crackle as 13 s and 17 s loops (line up after 221 s), stick-slip groans (Farnell's creaking door, JASS), PhISEM | darker roar; timbers cracking every few s; a beam groaning; every 16-36 s something heavy gives: groan, crack, a thud, the bits settling      |
| C      | no loop at all; windows going | the bed stitched live from 1.2-3 s grains of a 30 s take (Chadwick & James's texture synthesis), PhISEM glass and debris | the flames never quite the same; panes ticking as they crack, one in three bursting into tinkling shards; a heavier fall inside every 10-25 s |

Files (`out/`, mp3 copies sent): `<option>-near` a minute zoomed all the way
in (no distance); `<option>-zoom` the same minute from the sky for 15 s,
swept in over 30 s, held near 15 s (the distance model); `<option>-parts`
three of each one-shot on their own, dry - for mixing ("B's falls in C").

| option | rms   | peak | crest | low/mid/high | width | seam | repeat | laid                                  |
| ------ | ----- | ---- | ----- | ------------ | ----- | ---- | ------ | ------------------------------------- |
| A      | -18.7 | -1.6 | 7.1   | 49/42/9      | 0.60  | 0.50 | 0.00   | pops 37, debris 6                     |
| B      | -18.9 | -0.9 | 8.0   | 58/36/6      | 0.59  | 1.28 | 0.03   | pops 22, cracks 13, groans 4, falls 3 |
| C      | -19.5 | -0.9 | 8.5   | 53/40/7      | 0.60  | -    | -      | pops 38, glass 6, debris 4            |

`repeat`: of the moments that stand out (a rise over 6 dB in 10 ms above
1 kHz), how many come again a loop later. A's bed with its crackle 2.5
times louder scores 0.61 (0.92 without the one-shots over it).

Out of style: none. Loudness at the town's hum (-18.4), little above
2.5 kHz (6-9%, under 30%), narrower than the beds (0.6; the distance model
narrows further from the sky), seams clean.

Into the game, whichever is picked: how loud and busy it is follows how
much of the building is ablaze (`client/fires.js` Blaze status); the drops
could come when the fire does them (a pane as a window catches, a fall as a
floor goes) rather than at random; many fires: the nearest one or two
scattered, the rest one bed. The space needs the live distance chain
(BACKLOG S1) - today the game only turns sounds down from the sky.

Verdict:
