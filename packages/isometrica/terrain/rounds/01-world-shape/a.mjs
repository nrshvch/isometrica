/**
 * Option A - warped noise: a continent mask of domain-warped fBm (Quilez's
 * warping), sea level set by land share, mountain belts from ridged
 * multifractal noise (Musgrave) along warped lines, masked to land.
 * The cheap upgrade of today's: no geology, only noise shaped well.
 */
import { SEED, Macro, fbm, ridged, quantile, smoothstep } from "./lib.mjs";

var LAND = 0.3,
  PEAK = 70,
  macro = new Macro(512),
  base = macro.channel(),
  belt = macro.channel(),
  hills = macro.channel(),
  t0 = Date.now();

for (var i = 0; i < base.length; i++) {
  var [x, y] = macro.at(i),
    u = x / 24000,
    v = y / 24000,
    //warp once, as Quilez: the noise read where other noise pushes it
    wx = fbm(SEED + 7, u, v, 4),
    wy = fbm(SEED + 9, u + 5.2, v + 1.3, 4);

  base[i] = fbm(SEED, u + 1.6 * wx, v + 1.6 * wy, 7, 0.55);

  //belts: the ridged field's crests, kept where a slow field allows
  var r = ridged(SEED + 3, x / 14000 + wx, y / 14000 + wy, 3, 0.5),
    allow = smoothstep(0.05, 0.35, fbm(SEED + 5, x / 30000, y / 30000, 2));

  belt[i] = Math.pow(r, 3) * allow;
  hills[i] = smoothstep(-0.1, 0.4, fbm(SEED + 21, x / 9000, y / 9000, 3));
}

var sea = quantile(base, 1 - LAND),
  hi = quantile(base, 0.995);

for (i = 0; i < base.length; i++) {
  var land = (base[i] - sea) / (hi - sea);

  //land: low plains near the coast, rising inland; sea: shelf then deep
  base[i] =
    land > 0
      ? 2 + 10 * land * land
      : Math.max(-30, land * 80 - (land > -0.1 ? 0 : 10));
  belt[i] *= smoothstep(0, 0.15, land);
}

var built = Date.now() - t0;

export default {
  name: "A - warped noise",
  replicates: "Quilez domain warping, Musgrave ridged multifractal",
  built,
  height(x, y) {
    var b = macro.sample(base, x, y),
      m = Math.max(0, Math.min(1, macro.sample(belt, x, y))),
      hl = b > 0 ? Math.max(0, macro.sample(hills, x, y)) : 0,
      //plains: a step or two of swell
      d = fbm(SEED + 11, x / 700, y / 700, 4) * 2,
      h = b + d;

    //hills: rounded, 100-400 tiles across
    if (hl > 0.01)
      h += hl * 14 * (0.5 + 0.5 * fbm(SEED + 17, x / 260, y / 260, 4));

    //a massif: the belt lifts the land and raises crowded ridged peaks,
    //~150 tiles apart, foothills where the belt thins
    if (m > 0.01) {
      var r = ridged(SEED + 13, x / 320, y / 320, 5, 0.5);

      h += m * 18 + Math.pow(m, 1.5) * PEAK * r;
    }

    return Math.round(h);
  },
};
