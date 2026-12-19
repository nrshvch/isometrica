/**
 * A test massif (round 03): massif.mjs on a rolling plain, mountains where
 * a broad noise says - a source for measure.mjs and iso.mjs. The spot
 * x 28718, y 29618 (seed 1) is the one the round was tuned on.
 */
import { fbm, SEED } from "../01-world-shape/lib.mjs";
import { massif, DEFAULTS } from "./massif.mjs";

var env = globalThis.process?.env || {},
  O = {
    ...DEFAULTS,
    peak: +(env.TERRAIN_PEAK || DEFAULTS.peak),
    trough: +(env.TERRAIN_TROUGH ?? DEFAULTS.trough),
    troughSide: +(env.TERRAIN_TSIDE || DEFAULTS.troughSide),
  };

export function height(x, y) {
  var plain = 6 + 5 * fbm(SEED + 2, x / 160, y / 160, 3),
    m = Math.min(
      1,
      Math.max(0, 0.5 + 1.6 * fbm(SEED + 7, x / 1400, y / 1400, 2)),
    );

  return Math.max(1, Math.round(plain + 3 + massif(SEED, x, y, m, O)));
}

export default { name: "round 03: a massif", height };
