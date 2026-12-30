/**
 * Round 14 - the whistling of a polar storm, over the far north's plain
 * wind (OPTIONS.md). Each a scene as the game plays the wilds: a bed (the
 * storm all the while, whistling) and gusts scattered over it, the
 * whistles in both, rising and falling with the wind. The pieces:
 * whistle.mjs; the wind is round 08's C.
 */
import * as D from "../../../src/shared/gen/dsp.js";
import { gust, lin, steady } from "../08-wind/wind.mjs";
import { models, storm } from "./whistle.mjs";

//the far north: a storm all the while - harder than the arctic's (round
//08 north 0.45) - gusting hard and often
var BED = { mean: 0.55, depth: 0.15, every: 6, secs: 47 },
  GUSTS = { n: 8, secs: [6, 14], top: [0.75, 1], every: [5, 11] };

function scene(tag, rate, list, o) {
  var rnd = D.seeded(D.seedOf(tag + " gusts")),
    W = steady(
      D.seeded(D.seedOf(tag + " bed")),
      BED.secs,
      BED.mean,
      BED.depth,
      BED.every,
    ),
    bed = storm(tag + " bed", rate, BED.secs, W, list, o, true),
    pool = [];

  for (var k = 0; k < GUSTS.n; k++) {
    var secs = lin(GUSTS.secs[0], GUSTS.secs[1], rnd()),
      top = lin(GUSTS.top[0], GUSTS.top[1], rnd()),
      // the bed's wind under it, the gust on top
      g = gust(rnd, secs, top),
      s = storm(tag + " gust " + k, rate, secs, (t) => g(t), list, o),
      edge = Math.round(0.25 * rate);

    for (var c = 0; c < 2; c++)
      for (var i = 0; i < edge; i++) {
        s[c][i] *= i / edge;
        s[c][s[c].length - 1 - i] *= i / edge;
      }
    pool.push(s);
  }

  //the loudest gust's peak at 1, the rest as they come
  var most = Math.max(
    ...pool.map((s) =>
      Math.max(
        ...s.map((c) => c.reduce((a, x) => Math.max(a, Math.abs(x)), 0)),
      ),
    ),
  );

  pool.forEach((s) => D.scale(s, 1 / most));

  return {
    beds: [{ loop: bed, sway: [6, 0.3], gain: 1 }],
    kinds: {
      gusts: {
        pool,
        every: GUSTS.every,
        gain: [0.6, 1],
        pitch: 0,
        pan: 0.4,
        avoid: 3,
      },
    },
  };
}

//A: three free edges, near, thin to thick - each its own whistle
var EDGES = [
  { d: 0.003, lag: 0.2, pan: -0.45, turb: 0.03, loud: 1, from: 13 },
  { d: 0.0045, lag: 0.7, pan: 0.5, turb: 0.035, loud: 0.8, from: 11 },
  { d: 0.0065, lag: 1.2, pan: 0.1, turb: 0.04, loud: 0.6, from: 10 },
];

//B: two lines held taut, each singing at its modes
var LINES = [
  { d: 0.004, f0: 170, lag: 0.3, pan: -0.35, turb: 0.02, loud: 1, from: 11 },
  { d: 0.0055, f0: 230, lag: 0.9, pan: 0.4, turb: 0.02, loud: 0.8, from: 10 },
];

//C: a dozen edges all round, most of them far - none leading
function field() {
  var rnd = D.seeded(D.seedOf("polar whistle field")),
    out = [];

  for (var k = 0; k < 12; k++)
    out.push({
      d: lin(0.0022, 0.006, rnd()),
      lag: lin(0, 3, rnd()),
      pan: lin(-0.95, 0.95, rnd()),
      turb: lin(0.025, 0.05, rnd()),
      far: lin(0.2, 0.9, rnd()),
      loud: lin(0.35, 1, rnd()),
      from: lin(9, 16, rnd()),
    });

  return out;
}

var FIELD = field();

export default {
  name: "polar-whistle",
  kind: "scene",
  secs: 60,
  rms: 0.12,
  options: {
    A: {
      about:
        "three aeolian tones (Selfridge et al.'s compact source): each a narrow band gliding with the wind as it reaches it",
      make: (rnd, rate) =>
        scene("A", rate, EDGES, {
          name: "A",
          model: models.free,
          q: 30,
          drag: 0.12,
          over: 0.9,
        }),
    },
    B: {
      about:
        "an aeolian harp (Selfridge et al. 2017): taut lines holding a pitch, handing it up or down a mode as the wind changes",
      make: (rnd, rate) =>
        scene("B", rate, LINES, {
          name: "B",
          model: models.line,
          q: 90,
          drag: 0,
          over: 1.2,
        }),
    },
    C: {
      about:
        "a field of a dozen aeolian tones all round, most far and dull: a whistling everywhere, none leading",
      make: (rnd, rate) =>
        scene("C", rate, FIELD, {
          name: "C",
          model: models.free,
          q: 24,
          drag: 0.1,
          over: 1.0,
        }),
    },
  },
};
