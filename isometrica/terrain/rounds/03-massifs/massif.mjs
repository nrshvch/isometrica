/**
 * Mountains (round 03): a warped ridged field shaped into peaks, troughs
 * cut through it (U valleys, flat floors), gullies carved on its flanks
 * (gullies.mjs, creases rounded). Heights in steps above the land round
 * it; `m` (0..1) is how much mountain a place is - the world's belt.
 * Tuned to the real Alps at 60 m a tile, relief /6 (LEDGER V3, V4).
 */
import { fbm, ridged } from "../01-world-shape/lib.mjs";
import { gullies } from "./gullies.mjs";

export var DEFAULTS = {
  peak: 280, //steps, at m = 1 on the highest ridge
  spacing: 600, //tiles: the ridges' scale
  trough: 0.04, //how wide a trough's floor is (in its noise; 0 = none)
  troughSide: 3.5, //its sides, as many floors wide
  gully: { size: 96, amp: 10, octaves: 4, gain: 0.5, slope: 1.2 },
  norm: 0.7,
  round: 0.5,
};

function smoother(u) {
  return u * u * u * (u * (u * 6 - 15) + 10);
}

//the smooth mountain: {h, u} - u the trough, 0 on its floor .. 1 outside
export function massifBase(seed, x, y, m, o = DEFAULTS) {
  var S = o.spacing,
    wx = x / S + 0.7 * fbm(seed + 3, x / 900, y / 900, 3),
    wy = y / S + 0.7 * fbm(seed + 4, x / 900 + 5.2, y / 900, 3),
    r = ridged(seed + 5, wx, wy, 4),
    t = m * m * (3 - 2 * m),
    h = o.peak * t * Math.pow(Math.max(0, r), 1.6),
    u = 1;

  if (o.trough) {
    var tn = Math.abs(
      fbm(seed + 11, x / 1600, y / 1600, 3) +
        0.15 * fbm(seed + 12, x / 300, y / 300, 2),
    );

    u = smoother(
      Math.min(1, Math.max(0, (tn - o.trough) / (o.trough * o.troughSide))),
    );
    h *= u;
  }

  return { h, u };
}

//the mountain with its gullies, steps above the land round it
export function massif(seed, x, y, m, o = DEFAULTS) {
  if (m <= 0) return 0;

  var h = massifBase(seed, x, y, m, o).h,
    gx =
      (massifBase(seed, x + 1, y, m, o).h -
        massifBase(seed, x - 1, y, m, o).h) /
      2,
    gy =
      (massifBase(seed, x, y + 1, m, o).h -
        massifBase(seed, x, y - 1, m, o).h) /
      2,
    peak = o.peak * m;

  //no gullies dug into the foot: they fade in up the mountain
  return (
    h +
    Math.min(1, h / 40) *
      gullies(seed + 9, x, y, gx, gy, {
        ...o.gully,
        norm: o.norm,
        round: o.round,
        fade: Math.min(1, (h / Math.max(1, peak)) * 2 - 1),
      })
  );
}
