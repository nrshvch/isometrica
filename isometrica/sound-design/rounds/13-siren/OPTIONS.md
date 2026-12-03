# Round 13 - a police car's siren

Asked: "We should have a siren sound of a police car. it should use it when
a building blows or a fire starts. Then police should rush to incident
location park and stay there until burning finishes or some fixed time in
case of explosion. then it can dissapear simply."
Research: knowledge/siren.md (Farnell's Practical 5, read; California's
siren rules, SAE J1849's band, makers' ratings, Federal Signal's Q - the
rest of the hosts blocked: no recording to measure against).

Already in the game (not a pick): the police come - a car on its rounds
near, or one put on a road some streets off, rushes there and pulls in at
the kerb; it stands by till the fire is out (15 game hours: three minutes
in the city builder) or three game hours after a blast, then is gone
(client/police). Its siren is heard while it drives there, off as it pulls
in - for now the old cartoon wail (`siren/0`); the pick replaces it.

| option | direction                  | replicates                                                                   | listen for                                                                                             |
| ------ | -------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| A-wail | the electronic siren, wail | Farnell P5: RC-curve tone and sweep, clipped, his 1.5 kHz horn; real pitches | the American wail: a quick climb 725 → 1575 Hz, a long slide down, every 4.6 s; hard and reedy, a horn |
| A-yelp | the same siren, yelp       | the same, four turns a second (NIJ's 240 a minute)                           | the urgent warble the police use through a junction - in the game it could take over near one          |
| B      | two-tone horns, Europe     | a compressor's trumpets a fourth apart - a guess at DIN 14610 (unread)       | "nee-naw": 440 / 587 Hz, 0.65 s each, brassy, each blast catching a shade flat, a whir of air under it |
| C      | the motor siren of old     | an electromechanical siren as Federal's Q works (rotor, ports, clutch)       | a rotor winding up under the thumb and coasting down, growling low as it slows, a rush of chopped air  |

The audition (20 s near; rms and peak dBFS; low/mid/high %: under 250 Hz,
between, over 2.5 kHz; seam on the loop as made):

| option | loop   | rms   | peak  | crest | low/mid/high | width | seam |
| ------ | ------ | ----- | ----- | ----- | ------------ | ----- | ---- |
| A-wail | 9.2 s  | -18.4 | -10.3 | 2.5   | 4/71/25      | 0.00  | 0.50 |
| A-yelp | 6.0 s  | -18.4 | -10.4 | 2.5   | 4/71/25      | 0.00  | 0.53 |
| B      | 7.8 s  | -18.4 | -14.9 | 1.5   | 9/74/17      | 0.00  | 0.16 |
| C      | 14.1 s | -18.4 | -8.2  | 3.3   | 8/76/16      | 0.00  | 0.26 |

Pitch as tracked through each loop: A-wail 725 → 1575 Hz in 1.8 s, down
over 2.8; A-yelp the same in a quarter second; B 441 / 588 Hz, each blast
starting at 432 / 573; C from about 450 Hz up to 1150 and back as it is
pressed and let go (its rotor's hum at a tenth of that).

Out of style: width 0 - a siren is one place, panned live; the events are
0.2-0.35, made wide by their mix. Crest 1.5-3.3, under the events' 6-8: a
siren is a held tone, not a blow - as the cartoon set's 2-4.
To settle with the pick: A's yelp through junctions (live); the pitch
bending as a car goes by (Doppler, about a semitone at 50 km/h) - live too.
Verdict: V14 - B, bent as the car goes by by the distance model (V13's
BEND, as the cars' engines and horns; LEDGER.md).
