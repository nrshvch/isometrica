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
  FLOOR = +(env.TERRAIN_FLOOR || 0),
  TROUGH = +(env.TERRAIN_TROUGH || 0),
  BAND = +(env.TERRAIN_BAND || 0),
  S = +(env.TERRAIN_S || 420); //tiles across a mountain

function base(x, y) {
  //rolling plain, never dead flat
  var plain = 6 + 5 * fbm(SEED + 2, x / 160, y / 160, 3),
    wx = x / S + 0.7 * fbm(SEED + 3, x / 900, y / 900, 3),
    wy = y / S + 0.7 * fbm(SEED + 4, x / 900 + 5.2, y / 900, 3),
    //where the mountains are, rising over a foothill belt
    m = Math.min(
      1,
      Math.max(0, 0.5 + 1.6 * fbm(SEED + 7, x / 1400, y / 1400, 2)),
    ),
    //ridges and the valleys between them
    r = ridged(SEED + 5, wx, wy, 4),
    //valley floors: the lowest part of the ridges' field laid flat, eased
    //into the flanks (FLOOR of the range, 0 = none)
    fl = FLOOR,
    rf = r <= fl ? 0 : r < fl + 0.12 ? (r - fl) ** 2 / 0.24 : r - fl - 0.06,
    t = m * m * (3 - 2 * m);

  var h = plain + PEAK * t * Math.pow(Math.max(0, rf / (1 - fl)), 1.6);

  if (TROUGH) {
    //troughs: where a broad noise crosses zero, a U valley - a flat floor
    //at the plain's height, steep sides, cut through the range
    var tn = Math.abs(
        fbm(SEED + 11, x / 1600, y / 1600, 3) +
          0.15 * fbm(SEED + 12, x / 300, y / 300, 2),
      ),
      u = Math.min(1, Math.max(0, (tn - TROUGH) / (TROUGH * 1.6)));

    u = u * u * (3 - 2 * u);
    h = plain + 2 + (h - plain - 2) * u;
    TU = u;
  } else TU = 1;

  return h;
}

var TU = 1; //the last base()'s trough side: 0 floor .. 1 outside

export function height(x, y) {
  var h = base(x, y),
    side = TU < 1 && TU > 0.02;

  if (GULLY) {
    var gx = (base(x + 1, y) - base(x - 1, y)) / 2,
      gy = (base(x, y + 1) - base(x, y - 1)) / 2;

    //no gullies dug below the plain: they fade in up the mountain's foot
    h +=
      Math.min(1, h / 40) *
      gullies(SEED + 9, x, y, gx, gy, {
        size: +(env.TERRAIN_GSIZE || 96),
        amp: +(env.TERRAIN_GAMP || 16),
        octaves: +(env.TERRAIN_OCT || 4),
        gain: 0.5,
        slope: 1.2,
        sharp: +(env.TERRAIN_SHARP || 0),
        norm: +(env.TERRAIN_NORM || 0.35),
        round: +(env.TERRAIN_ROUND || 0),
        fade: (h / PEAK) * 2 - 1,
      });
  }

  //a trough's sides in rock bands (the fjord): BAND steps apart, each a
  //bench at a third of the slope and one wall
  if (BAND && side) {
    var off = BAND * 0.5 * (1 + fbm(SEED + 13, x / 400, y / 400, 2)),
      hb = h + off,
      b = Math.floor(hb / BAND) * BAND;

    h = b + (hb - b) * 0.3 - off;
  }

  return Math.max(1, Math.round(h + 3));
}

export default { name: "round 03: a massif with gullies", height };
