/**
 * Option B - plate tectonics, lite: the macro map from tectonics.mjs, the
 * ground over it the same as A's (lib relief). Ranges where plates meet,
 * not where noise happens to crest.
 */
import { SEED, relief } from "./lib.mjs";
import { tectonics } from "./tectonics.mjs";

var t0 = Date.now(),
  { macro, base, belt, hills } = tectonics(SEED),
  built = Date.now() - t0;

export default {
  name: "B - plates",
  replicates: "tectonics-lite (Cortial et al. 2019, Undiscovered Worlds)",
  built,
  height(x, y) {
    return relief(
      SEED,
      macro.sample(base, x, y),
      Math.max(0, Math.min(1, macro.sample(belt, x, y))),
      Math.max(0, macro.sample(hills, x, y)),
      x,
      y,
      70,
    );
  },
};
