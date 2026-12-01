/**
 * Fits burn's numbers to a real fire's statistics: a (1+1) evolution
 * strategy (the one-fifth rule) over the numbers on their ranges, each try
 * made with the same chance so the tries compare, scored by
 * tools/texture.mjs likeness. Writes fitted.json beside it.
 *
 * Usage: node sound-design/rounds/02-fire/fit.mjs <reference.wav> [tries] [seed] [start.json]
 *   writes fitted-<seed>.json; run several seeds side by side and copy the
 *   best (its "like", on other chances) to fitted.json
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { likeness, readWav, stats } from "../../tools/texture.mjs";
import { burn, FIREPLACE } from "./fire.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  RATE = 22050,
  SECS = 6;

//each number's range; log for the ones that are sizes or rates
var RANGES = {
  roarHz: [60, 1500, "log"],
  roarLow: [10, 120, "log"],
  roar: [0.05, 20, "log"],
  flutterHz: [1, 60, "log"],
  flutter: [0, 1.5],
  couple: [0, 3],
  hissLap: [0, 1.5],
  rate: [1, 200, "log"],
  cluster: [0, 0.95],
  clusterMs: [5, 400, "log"],
  tail: [1.05, 4],
  clicks: [1, 15, "log"],
  spanMs: [1, 80, "log"],
  decayLo: [0.05, 3, "log"],
  decayHi: [0.3, 20, "log"],
  crackleHz: [150, 4000, "log"],
  bigHz: [40, 2000, "log"],
  bigAt: [1, 40, "log"],
  crackle: [0.02, 20, "log"],
  fizz: [0, 0.9],
  fizzLo: [3, 80, "log"],
  fizzHi: [20, 500, "log"],
  fizzGain: [0, 1.5],
  sizzle: [10, 3000, "log"],
  sizzleHz: [800, 6000, "log"],
  sizzleGain: [0.005, 3, "log"],
  hiss: [0.0005, 0.5, "log"],
  hissHz: [300, 6000, "log"],
};

var KEYS = Object.keys(RANGES);

function toParams(u) {
  var p = { ...FIREPLACE };

  KEYS.forEach(function (k, i) {
    var [a, b, kind] = RANGES[k],
      x = Math.min(1, Math.max(0, u[i]));

    p[k] = kind === "log" ? a * Math.pow(b / a, x) : a + (b - a) * x;
  });

  p.decayMs = [Math.min(p.decayLo, p.decayHi), Math.max(p.decayLo, p.decayHi)];
  p.fizzMs = [Math.min(p.fizzLo, p.fizzHi), Math.max(p.fizzLo, p.fizzHi)];

  return p;
}

function toUnit(p) {
  var q = {
    ...p,
    decayLo: p.decayMs[0],
    decayHi: p.decayMs[1],
    fizzLo: p.fizzMs[0],
    fizzHi: p.fizzMs[1],
  };

  return KEYS.map(function (k) {
    var [a, b, kind] = RANGES[k];

    return kind === "log"
      ? Math.log(q[k] / a) / Math.log(b / a)
      : (q[k] - a) / (b - a);
  });
}

export function score(ref, p, seed = 7) {
  var ch = burn(D.seeded(seed), RATE, SECS, p),
    mono = ch[0].map((v, i) => (v + ch[1][i]) / 2);

  return likeness(ref, stats(mono, RATE));
}

function main() {
  var wav = readWav(process.argv[2]),
    ref = stats(wav.x, wav.rate),
    tries = Number(process.argv[3]) || 300,
    seed = Number(process.argv[4]) || 11,
    start = process.argv[5]
      ? JSON.parse(fs.readFileSync(process.argv[5]))
      : FIREPLACE,
    rnd = D.seeded(seed),
    gauss = () =>
      Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()),
    u = toUnit(start),
    best = score(ref, toParams(u)).all,
    sigma = 0.15;

  console.log("start", best.toFixed(2));

  for (var t = 0; t < tries; t++) {
    //a few numbers at a time; when the steps have shrunk to nothing, wide again
    var v = u.map((x) =>
        Math.min(1, Math.max(0, x + sigma * gauss() * (rnd() < 0.3 ? 1 : 0))),
      ),
      s = score(ref, toParams(v)).all;

    if (s > best) {
      best = s;
      u = v;
      sigma = Math.min(0.3, sigma * 1.5);
      console.log(t, best.toFixed(2), "sigma", sigma.toFixed(3));
    } else sigma *= Math.pow(1.5, -0.25);
    if (sigma < 0.02) sigma = 0.2;
  }

  var p = toParams(u);

  for (var k of ["decayLo", "decayHi", "fizzLo", "fizzHi", "like"]) delete p[k];
  for (k in p)
    p[k] = Array.isArray(p[k])
      ? p[k].map((x) => +x.toPrecision(3))
      : +(+p[k]).toPrecision(3);

  var check = [1, 2, 3].map((k) => score(ref, p, k + 100).all),
    mean = check.reduce((a, b) => a + b, 0) / 3,
    file = path.join(HERE, "fitted-" + seed + ".json");

  //scored on other chances than it was fitted on; the best seed's is copied to fitted.json
  p.like = +mean.toFixed(2);
  fs.writeFileSync(file, JSON.stringify(p, null, 2) + "\n");
  console.log(
    "best",
    best.toFixed(2),
    "other chances",
    check.map((v) => v.toFixed(2)).join(" "),
    p,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
