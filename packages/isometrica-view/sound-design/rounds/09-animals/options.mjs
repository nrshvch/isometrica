/**
 * Round 09 - the farms' animals calling (OPTIONS.md): a cow's moo and a
 * sheep's bleat, made three ways, heard as the game would play them - a
 * field near silent, the calls scattered over it, never the same twice in a
 * row. The pieces: voice.mjs.
 */
import { call, field } from "./voice.mjs";

//calls of each kind made, a quarter of them low (mouth closed)
var CALLS = 8;

function scene(tag, rate, way) {
  var pool = (what) =>
    Array.from({ length: CALLS }, (_, k) => call(what, k, rate, way));

  return {
    beds: [{ loop: field(tag, rate, 37), sway: [5, 0.3], gain: 0.15 }],
    kinds: {
      moo: {
        pool: pool("moo"),
        every: [5, 15],
        gain: [0.55, 1],
        pitch: 1,
        pan: 0.7,
        avoid: 3,
      },
      baa: {
        pool: pool("baa"),
        every: [3, 9],
        gain: [0.45, 0.9],
        pitch: 1,
        pan: 0.7,
        avoid: 3,
      },
    },
  };
}

export default {
  name: "animals",
  kind: "scene",
  secs: 60,
  rms: 0.12,
  options: {
    A: {
      about:
        "Farnell P29's creature factory: a cosine pulse through eight resonances, one arc moving it all",
      make: (rnd, rate) => scene("A", rate, "A"),
    },
    B: {
      about:
        "MiRo's voice by body size: a sawtooth through three formants from the tract's length, the mouth opening",
      make: (rnd, rate) => scene("B", rate, "B"),
    },
    C: {
      about:
        "B rough, as real calls are: jitter, shimmer, a subharmonic at the moo's height, the bleat's quaver",
      make: (rnd, rate) => scene("C", rate, "C"),
    },
  },
};
