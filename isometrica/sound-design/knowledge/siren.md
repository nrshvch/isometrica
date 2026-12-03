# Sirens

Researched 2026-12-02 for round 13 (a police car's siren, called out to a
fire or a blast).

## Farnell, _Designing Sound_, Practical 5: Police (Pure Data, read)

The page has the patches, no prose. _sourced_
(mitp-content-server.mit.edu/.../designing_sound.zip/practical05.html)

- **The RC curve oscillator** (logosc): a phasor shaped into a rise as a
  capacitor charges, 1 - (1 - 2p)^e, then a fall, (2 - 2p)^(e/2) - the
  shape of the old timer-chip siren drivers. Used twice: as the sweep and
  as the tone's own wave (unipolar, 0..1). _sourced_ (the patch), the
  formula read off its objects _inferred_
- **The sweep**: the slow one's output times 800 plus 300 - the tone glides
  300-1100 Hz; the sweep at 0.1 Hz, a message of 3 Hz beside it (a yelp).
  _sourced_
- **The plastic horn**: clip -0.2..0.2 (on a 0..1 wave: a pulse with
  rounded edges), then band-pass 1500 Hz, Q 4 - the horn speaker. _sourced_
- **The environment**: three delays, 33, 121, 165 ms, fed back 0.1, echo
  0.5 under the direct 0.7 - streets throwing it back. Not for us: no
  echoes, the city is open (V3).

## What a real one does

- **Wail and yelp** (California, Title 13 §1028): the wail an automatic
  rise and fall of pitch and level, 10-30 a minute; the yelp the same, fast,
  150-250 a minute. Its loudest on the axis in the 1 or 2 kHz octave band;
  nothing under 100 Hz or over 5 kHz counts. NIJ's siren guide gives 20 and
  240 a minute as its examples. _sourced_ (search snippets of
  law.cornell.edu, regulations.justia.com; the NIJ guide, www.ojp.gov,
  unreachable)
- **Pitch**: SAE J1849 covers 500-1800 Hz; 100 W electronic sirens are
  rated 725-1575 Hz, or 725-1800. _sourced_ (search snippets; J1849 itself
  is paywalled)
- **Yelp in traffic**: about three a second, or as fast as practical
  (Fire Engineering); officers switch from wail to yelp through
  junctions - _inferred_ (common practice, not checked).
- **Warning signals in general** (DGUV/IFA): two main components between
  500 and 1500 Hz, pulsed at 0.5-4 Hz preferred. _sourced_ (search snippet)
- **Two-tone horns** (Europe): DIN 14610 sets the German "Folgetonhorn" -
  its sequence and fundamentals are in sections we could not read. The
  tones a fourth apart (the "tatü-tata", A and D: 440 / 587 Hz) and about
  0.6-0.7 s each - _inferred_, not checked. Pneumatic: a compressor blows
  two trumpets in turn, each through a reed - _inferred_.
- **Motor sirens** (electromechanical, Federal Signal's Q): a motor spins a
  rotor whose vanes force air out through a stator's ports, chopping it -
  a puff a port, so the pitch is the rotor's speed times its ports; a
  coaster clutch gives a long coast-down, an electric brake silences it;
  123 dB at 10 ft. _sourced_ (fedsig.com via search snippets) Its ports,
  speed and top pitch _inferred_ (about 1.1 kHz at full speed).
- **Doppler**: a car at 50 km/h shifts a siren about 4% coming and going
  (14 m/s over 343) - near a semitone; from high above, less. _inferred_

## Could not be read (hosts blocked in the cloud session)

en.wikipedia.org (Siren (alarm), Q2B, Two-tone horn), de.wikipedia.org
(Martinshorn), wiki.airraidsirens.net (the Q's rotor), www.ojp.gov (NIJ
siren guide's tables), www.mikrocontroller.net (measured Martinshorn
tones). No recording of a siren could be had to measure against
(`tools/texture.mjs`): the options rest on the numbers above.
