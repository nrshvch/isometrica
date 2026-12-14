/**
 * A test massif (round 03): a smooth warped mountain field, then gullies
 * carved into it - a source for measure.mjs and iso.mjs round the world's
 * middle. TERRAIN_GULLY=0 leaves them out.
 */
import { fbm, ridged, SEED } from "../01-world-shape/lib.mjs";
import { gullies } from "./gullies.mjs";

var env = globalThis.process?.env || {},
  PEAK = +(env.TERRAIN_PEAK || 260),
  GULLY = +(env.TERRAIN_GULLY ?? 1),
  S = 420; //tiles across a mountain

function base(x, y) {
  var wx = x / S + 0.8 * fbm(SEED + 3, x / 900, y / 900, 3),
    wy = y / S + 0.8 * fbm(SEED + 4, x / 900 + 5.2, y / 900, 3),
    r =
      0.6 * ridged(SEED + 5, wx, wy, 3) +
      0.4 * (0.5 + fbm(SEED + 6, wx, wy, 4)),
    t = Math.min(1, Math.max(0, (r - 0.25) / 0.75));

  return PEAK * t * t;
}

export function height(x, y) {
  var h = base(x, y);

  if (GULLY) {
    var gx = (base(x + 1, y) - base(x - 1, y)) / 2,
      gy = (base(x, y + 1) - base(x, y - 1)) / 2;

    h += gullies(SEED + 9, x, y, gx, gy, {
      size: +(env.TERRAIN_GSIZE || 96),
      amp: +(env.TERRAIN_GAMP || 16),
      octaves: 4,
      gain: 0.5,
      slope: 1.2,
      sharp: +(env.TERRAIN_SHARP || 0),
      fade: (h / PEAK) * 2 - 1,
    });
  }

  return Math.max(1, Math.round(h + 3));
}

export default { name: "round 03: a massif with gullies", height };
