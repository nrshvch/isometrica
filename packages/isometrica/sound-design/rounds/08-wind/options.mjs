/**
 * Round 08 - the wind of the open north and of the desert (OPTIONS.md):
 * three ways of making it, each heard over the snow and over the sand.
 * Each a scene: a bed going on (the wind as it blows all the while, its
 * swells put on live) and gusts scattered over it, never coming round.
 * The pieces: wind.mjs.
 */
import * as D from "../../../src/shared/gen/dsp.js";
import { farnell, gust, lin, octaves, steady, stereo, woosh } from "./wind.mjs";

/**
 * The two places: the bed's wind (how hard, how much it wanders, how
 * often, how long a loop of it is, how loud under the scene's level) and
 * the gusts (how long, how hard at most, how often, how loud).
 */
var PLACES = {
  //the open north: the wind all the while, gusting hard and often
  north: {
    bed: { mean: 0.45, depth: 0.15, every: 6, secs: 47, gain: 1 },
    gusts: { secs: [5, 12], top: [0.7, 1], every: [5, 11], gain: [0.6, 1] },
  },
  //the desert: hardly a breath, and now and then a gust - silence between
  desert: {
    bed: { mean: 0.06, depth: 0.04, every: 8, secs: 41, gain: 0.12 },
    gusts: { secs: [4, 9], top: [0.45, 1], every: [9, 22], gain: [0.4, 1] },
  },
};

var GUSTS = 8;

function scene(tag, rate, place, make, o) {
  var b = place.bed,
    g = place.gusts,
    rnd = D.seeded(D.seedOf(tag + " gusts")),
    W = steady(
      D.seeded(D.seedOf(tag + " bed")),
      b.secs,
      b.mean,
      b.depth,
      b.every,
    ),
    bed = stereo(tag + " bed", rate, b.secs, W, make, o, true),
    pool = [];

  for (var k = 0; k < GUSTS; k++) {
    var secs = lin(g.secs[0], g.secs[1], rnd()),
      top = lin(g.top[0], g.top[1], rnd());

    pool.push(
      stereo(tag + " gust " + k, rate, secs, gust(rnd, secs, top), make, o),
    );
  }

  //the loudest gust's peak at 1, the rest as they come: a weak one quieter
  var most = Math.max(...pool.map((s) => Math.max(...s.map(peakOf))));

  pool.forEach((s) => D.scale(s, 1 / most));

  return {
    beds: [{ loop: bed, sway: [6, 0.3], gain: b.gain }],
    kinds: {
      gusts: {
        pool,
        every: g.every,
        gain: g.gain,
        pitch: 1,
        pan: 0.5,
        avoid: 3,
      },
    },
  };
}

function peakOf(c) {
  var t = 0;

  for (var i = 0; i < c.length; i++) t = Math.max(t, Math.abs(c[i]));

  return t;
}

//C's edges: under 200 Hz and over 600 (opening with the wind), fitted
var CUT = { floor: 0.05, cut: [200, 600] };

var SAND = { band: [2000, 9000], threshold: 0.4, lag: 0.6, grainy: 0.25 };

export default {
  name: "wind",
  kind: "scene",
  secs: 60,
  rms: 0.12,
  options: {
    "A-north": {
      about:
        "Farnell P18: band-passed noise, and his two howls gliding up with the gusts",
      make: (rnd, rate) =>
        scene("A north", rate, PLACES.north, farnell, { floor: 0.2, howl: 1 }),
    },
    "A-desert": {
      about:
        "Farnell P18 without the howls (nothing to howl round); his leaves made sand",
      make: (rnd, rate) =>
        scene("A desert", rate, PLACES.desert, farnell, {
          floor: 0,
          grains: SAND,
        }),
    },
    "B-north": {
      about:
        "the game's woosh opening with the gusts; snow drifting, a hiss at 3-5 kHz",
      make: (rnd, rate) =>
        scene("B north", rate, PLACES.north, woosh, {
          low: 200,
          high: 1400,
          floor: 0.25,
          cut: 150,
          hiss: { at: [2800, 5000], threshold: 0.45, lag: 0.8, loud: 0.5 },
        }),
    },
    "B-desert": {
      about:
        "the game's woosh, darker, to nothing between gusts; sand blown, a hiss up high",
      make: (rnd, rate) =>
        scene("B desert", rate, PLACES.desert, woosh, {
          low: 150,
          high: 900,
          floor: 0,
          cut: 150,
          hiss: { at: [4000, 7000], threshold: 0.5, lag: 0.6, loud: 0.35 },
        }),
    },
    "C-north": {
      about:
        "octaves fitted to a real wind's spectrum, each moving a little on its own; nothing else",
      make: (rnd, rate) => scene("C north", rate, PLACES.north, octaves, CUT),
    },
    "C-desert": {
      about:
        "the same fitted wind, to nothing between gusts; no sand: wind and silence only",
      make: (rnd, rate) =>
        scene("C desert", rate, PLACES.desert, octaves, { ...CUT, floor: 0 }),
    },
  },
};
