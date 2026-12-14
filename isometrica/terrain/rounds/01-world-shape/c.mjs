/**
 * Option C - plates, then rivers: B's macro map worn down by stream power
 * erosion (Braun & Willett's implicit solver, Barnes' priority flood;
 * knowledge/erosion.md) for valleys that branch and drain to the sea; the
 * peaks calmed where much water gathers (valley floors).
 */
import { SEED, relief, smoothstep } from "./lib.mjs";
import { erode } from "./lib.mjs";
import { tectonics } from "./tectonics.mjs";

var t0 = Date.now(),
  { macro, base, belt, hills } = tectonics(SEED),
  N = base.length,
  h = new Float32Array(N),
  up = new Float32Array(N);

for (var i = 0; i < N; i++) {
  h[i] = base[i] + (base[i] > 0 ? belt[i] * 40 : 0);
  up[i] = base[i] > 0 ? belt[i] * 1.5 + 0.1 : 0;
}

var area = erode(macro, h, up, 25, 0.03),
  built = Date.now() - t0;

export default {
  name: "C - plates and rivers",
  replicates:
    "tectonics-lite + stream power (Braun & Willett 2013, Cordonnier et al. 2016)",
  built,
  height(x, y) {
    var b = macro.sample(h, x, y),
      m = Math.max(0, Math.min(1, macro.sample(belt, x, y))),
      wet = smoothstep(5, 11, macro.sample(area, x, y));

    //the belt's lift is in the eroded macro already: only its peaks here
    return relief(
      SEED,
      b - (b > 0 ? m * 14 : 0),
      m,
      Math.max(0, macro.sample(hills, x, y)) * (1 - wet),
      x,
      y,
      60,
      wet,
    );
  },
};
