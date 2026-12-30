/**
 * Option B - plate tectonics, lite: the macro map from tectonics.mjs, the
 * ground over it the same as A's (lib relief). Ranges where plates meet,
 * not where noise happens to crest.
 */
import { SEED, relief2 } from "./lib.mjs";
import { tectonics } from "./tectonics.mjs";

//how high a massif's peaks rise over its lifted floor; TERRAIN_PEAK to try
var PEAK = +(globalThis.process?.env?.TERRAIN_PEAK || 70),
  t0 = Date.now(),
  { macro, base, belt, hills, axc, axs } = tectonics(SEED),
  built = Date.now() - t0;

export default {
  name: "B - plates",
  replicates: "tectonics-lite (Cortial et al. 2019, Undiscovered Worlds)",
  built,
  height(x, y) {
    return relief2(
      SEED,
      macro.sample(base, x, y),
      Math.max(0, Math.min(1, macro.sample(belt, x, y))),
      Math.max(0, Math.min(1, macro.sample(hills, x, y))),
      macro.sample(axc, x, y),
      macro.sample(axs, x, y),
      x,
      y,
      PEAK,
    );
  },
};
