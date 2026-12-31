/**
 * Round 13 - a police car's siren (OPTIONS.md): three ways a siren is
 * made, the first in both its modes. Each a loop, dry and close, as the
 * game will play it under a car on a call (client/audio/soundman sirens).
 * The pieces: siren.mjs; the research: knowledge/siren.md.
 */
import { electronic, fill, motor, twoTone } from "./siren.mjs";

export default {
  name: "siren",
  kind: "loop",
  secs: 20,
  rms: 0.12,
  options: {
    "A-wail": {
      about:
        "the electronic siren, wail: Farnell's P5 (RC-curve tone and sweep, clipped, his 1.5 kHz horn), at a real one's pitch and pace (725-1575 Hz, 13 a minute)",
      make: (rnd, secs, rate) =>
        fill(
          electronic(rate, {
            lo: 725,
            hi: 1575,
            turn: 4.6,
            rise: 0.4,
            turns: 2,
          }),
          rate,
          secs,
        ),
    },
    "A-yelp": {
      about:
        "the same siren, yelp - four turns a second (NIJ's 240 a minute), what police switch to through a junction",
      make: (rnd, secs, rate) =>
        fill(
          electronic(rate, {
            lo: 725,
            hi: 1575,
            turn: 0.25,
            rise: 0.55,
            turns: 24,
          }),
          rate,
          secs,
        ),
    },
    B: {
      about:
        "two-tone horns, the European way: two trumpets a fourth apart blown in turn by a compressor (440/587 Hz, 0.65 s each - guessed, the DIN text unread)",
      make: (rnd, secs, rate) =>
        fill(
          twoTone(rnd, rate, { lo: 440, hi: 587, each: 0.65, turns: 6 }),
          rate,
          secs,
        ),
    },
    C: {
      about:
        "the motor siren of old (as Federal's Q): a rotor chopping air, wound up under the thumb and coasting down on its clutch - its pitch the rotor's speed",
      make: (rnd, secs, rate) =>
        fill(
          motor(rnd, rate, {
            top: 1150,
            up: 0.8,
            down: 2.6,
            ports: 10,
            presses: [
              [2.4, 2.2],
              [3.1, 1.8],
              [2.0, 2.6],
            ],
          }),
          rate,
          secs,
        ),
    },
  },
};
