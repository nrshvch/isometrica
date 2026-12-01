/**
 * Round 02 - a fire burning, only that: a fireplace or a torch as a game
 * has them (OPTIONS.md). Dry and close: the space is round 03's, live.
 * fire.mjs makes them; fitted.json is burn's numbers fitted to a real fire
 * (fit.mjs); reference.json that fire's statistics (fire.mjs measure).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import * as D from "../../../src/shared/gen/dsp.js";
import { burn, FIREPLACE, smaller, texture } from "./fire.mjs";

var HERE = path.dirname(fileURLToPath(import.meta.url)),
  json = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f))),
  FITTED = {
    ...FIREPLACE,
    ...(fs.existsSync(path.join(HERE, "fitted.json"))
      ? json("fitted.json")
      : {}),
  };

/**
 * Two takes of a texture as one fire heard close: one in the middle, the
 * other the difference between the ears - as wide as `w` (1: two fires).
 */
function stereo(rnd, rate, ref, w = 0.5) {
  var m = texture(D.seeded(Math.floor(rnd() * 1e9)), rate, 20, ref),
    s = texture(D.seeded(Math.floor(rnd() * 1e9)), rate, 20, ref),
    L = new Float32Array(m.length),
    R = new Float32Array(m.length);

  for (var i = 0; i < m.length; i++) {
    L[i] = m[i] + s[i] * w;
    R[i] = m[i] - s[i] * w;
  }

  return [L, R];
}

export default {
  name: "fire",
  kind: "loop",
  dry: true,
  secs: 24,
  rms: 0.12,
  options: {
    A: {
      about:
        "a fireplace, physically informed: flames lapping, wood crackling in runs; its numbers fitted to a real fire",
      make: (rnd, secs, rate) => burn(rnd, rate, secs, FITTED),
    },
    B: {
      about:
        "a fireplace as statistics: noise made to have a real fire's band envelopes, rates and correlations (McDermott & Simoncelli)",
      //2^20 samples: 23.8 s at 44.1 kHz, circular, so seamless
      make: (rnd, secs, rate) => stereo(rnd, rate, json("reference.json")),
    },
    C: {
      about:
        "a torch: B's statistics made a small flame's - the flames' hump higher, fluttering faster, the wood's crackle 8 dB down",
      make: (rnd, secs, rate) =>
        stereo(
          rnd,
          rate,
          smaller(json("reference.json"), {
            shift: 4,
            faster: 1.6,
            woodHz: 1300,
            wood: 8,
          }),
        ),
    },
  },
};
