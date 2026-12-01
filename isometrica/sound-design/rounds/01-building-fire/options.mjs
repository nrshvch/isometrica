/**
 * Round 01 - a building on fire: crackle, and now and then something inside
 * giving way, never coming round the same (OPTIONS.md). Each option is a
 * scene: beds and pools of one-shots, played by tools/scatter.mjs as the
 * game would play them live. The pieces: kit.mjs.
 */
import {
  bed,
  crack,
  debris,
  fall,
  glass,
  groan,
  inside,
  lin,
  pool,
  pop,
} from "./kit.mjs";

//small bits coming down inside: plaster, a board, embers (PhISEM)
function bits(rnd, rate, heavy) {
  return inside(
    debris(rnd, rate, {
      secs: lin(1, 2.2, rnd()),
      thud: heavy || rnd() < 0.5 ? lin(0.5, 0.9, rnd()) : 0,
      decay: heavy ? lin(0.45, 0.9, rnd()) : lin(0.25, 0.7, rnd()),
      density: lin(35, 70, rnd()),
      res: heavy ? [250, 2000] : [350, 2600],
      ring: [0.006, 0.04],
      bounce: rnd() < 0.5 ? 1 : 0,
    }),
    rate,
    lin(3000, 4500, rnd()),
  );
}

var pops = (rnd, rate, every) => ({
  pool: pool(rnd, 16, () => pop(rnd, rate)),
  every: every,
  gain: [0.3, 0.75],
  pitch: 3,
  pan: 0.6,
  avoid: 4,
});

export default {
  name: "building-fire",
  kind: "scene",
  secs: 60,
  rms: 0.12,
  options: {
    A: {
      about:
        "crackle, small things falling inside; one 24 s loop swaying live, pops and falls scattered",
      make: (rnd, rate) => ({
        beds: [
          {
            loop: bed(rnd, rate, 24, {
              lap: 300,
              lapTop: 700,
              lapG: 1,
              breathe: 0.7,
              breath: 0.1,
              hissG: 0.35,
              crackle: 28,
              crackleHz: [1500, 5500],
              crackleG: 0.2,
            }),
            sway: [0.8, 0.6],
          },
        ],
        kinds: {
          pops: pops(rnd, rate, [0.3, 2.6]),
          debris: {
            pool: pool(rnd, 8, () => bits(rnd, rate, false)),
            every: [6, 16],
            gain: [0.5, 0.85],
            pitch: 2,
            pan: 0.4,
            avoid: 3,
          },
        },
      }),
    },
    B: {
      about:
        "the timbers going: roar and crackle as 13 s and 17 s loops, cracks, groans, heavy falls",
      make: (rnd, rate) => ({
        beds: [
          {
            loop: bed(rnd, rate, 13, {
              lap: 220,
              lapTop: 450,
              lapG: 1,
              breathe: 1.1,
              breath: 0.1,
              hissG: 0.15,
              crackle: 0,
              crackleHz: [1000, 2000],
              crackleG: 0,
            }),
            sway: [1.2, 0.7],
          },
          {
            loop: bed(rnd, rate, 17, {
              lap: 500,
              lapTop: 1200,
              lapG: 0.35,
              breathe: 0.5,
              breath: 0.1,
              hissG: 0.25,
              crackle: 16,
              crackleHz: [1200, 4500],
              crackleG: 0.2,
            }),
            sway: [0.6, 0.5],
          },
        ],
        kinds: {
          pops: { ...pops(rnd, rate, [0.8, 4]), gain: [0.25, 0.55] },
          cracks: {
            pool: pool(rnd, 10, () =>
              inside(crack(rnd, rate, false), rate, 5000),
            ),
            every: [1.5, 6],
            gain: [0.3, 0.7],
            pitch: 2,
            pan: 0.5,
            avoid: 4,
          },
          groans: {
            pool: pool(rnd, 6, () =>
              inside(
                groan(rnd, rate, {
                  secs: lin(1, 2.5, rnd()),
                  slip: [20, 70],
                  scale: lin(0.8, 1.2, rnd()),
                }),
                rate,
                3000,
              ),
            ),
            every: [8, 22],
            gain: [0.3, 0.5],
            pitch: 2,
            pan: 0.4,
            avoid: 3,
          },
          falls: {
            pool: pool(rnd, 6, () => fall(rnd, rate)),
            every: [16, 36],
            gain: [0.75, 1],
            pitch: 1.5,
            pan: 0.3,
            avoid: 3,
          },
        },
      }),
    },
    C: {
      about:
        "no loop at all: the fire stitched from grains of a 30 s take; pops, windows cracking and bursting, bits falling",
      make: (rnd, rate) => ({
        beds: [
          {
            grains: bed(rnd, rate, 30, {
              lap: 280,
              lapTop: 650,
              lapG: 1,
              breathe: 0.8,
              breath: 0.45,
              hissG: 0.3,
              crackle: 26,
              crackleHz: [1500, 5500],
              crackleG: 0.2,
            }),
            len: [1.2, 3],
            fade: 0.4,
          },
        ],
        kinds: {
          pops: pops(rnd, rate, [0.4, 3]),
          glass: {
            pool: pool(rnd, 10, (i) => glass(rnd, rate, i % 3 === 0)),
            every: [5, 14],
            gain: [0.2, 0.5],
            pitch: 2,
            pan: 0.6,
            avoid: 4,
          },
          debris: {
            pool: pool(rnd, 8, () => bits(rnd, rate, true)),
            every: [10, 25],
            gain: [0.6, 0.9],
            pitch: 2,
            pan: 0.4,
            avoid: 3,
          },
        },
      }),
    },
  },
};
