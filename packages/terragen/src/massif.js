/**
 * Mountains (round 03): a warped ridged field shaped into peaks, troughs
 * cut through it (U valleys, flat floors), gullies carved on its flanks
 * (gullies.mjs, creases rounded). Heights in steps above the land round
 * it; `m` (0..1) is how much mountain a place is - the world's belt.
 * Tuned to the real Alps at 60 m a tile, relief /6 (LEDGER V3, V4).
 */
import D from "shared/detmath";
import { fbm, ridged } from "./lib.js";
import { gullies } from "./gullies.js";

export var DEFAULTS = {
  peak: 200, //steps, at m = 1 on the highest ridge
  spacing: 600, //tiles: the ridges' scale
  trough: 0.04, //how wide a trough's floor is (in its noise; 0 = none)
  troughSide: 3.5, //its sides, as many floors wide
  river: 2.5, //steps: the channel down a trough's floor
  wall: 22, //steps: the rock wall along a trough's side (0 = a smooth side)
  spur: 180, //tiles: a second ridge field, the spurs and side valleys
  spurWeight: 0.35,
  gully: { size: 160, amp: 16, octaves: 4, gain: 0.5, slope: 1.2 },
  norm: 0.7,
  round: 0.5,
  patch: 0, //tiles: gullies strong in patches this size, faint between (0 = even)
  wallPatch: 0, //tiles: the trough's wall in stretches this long (0 = unbroken)
  meander: 0, //tiles: the gullies' and the wall's lines wander this far
  wallFrom: 0, //steps: no trough wall under a mountain lower than this
  gullyFrom: 40, //steps: the gullies whole from this high up the mountain
};

// @hot every height on a mountain belt
function smoother(u) {
  return u * u * u * (u * (u * 6 - 15) + 10);
}

//the smooth mountain: {h, u} - u the trough, 0 on its floor .. 1 outside
export function massifBase(seed, x, y, m, o = DEFAULTS) {
  baseInto(seed, x, y, m, o);

  return { h: BASE[0], u: BASE[1], smooth: BASE[2], wallAt: BASE[3] };
}

//massifBase's h, u, smooth and wallAt into BASE: five of them a height
var BASE = new Float64Array(4);

// @hot the smooth mountain, five times a height in the mountains
function baseInto(seed, x, y, m, o) {
  var S = o.spacing,
    wx = x / S + 0.7 * fbm(seed + 3, x / 900, y / 900, 3),
    wy = y / S + 0.7 * fbm(seed + 4, x / 900 + 5.2, y / 900, 3),
    r =
      (1 - o.spurWeight) * ridged(seed + 5, wx, wy, 4) +
      o.spurWeight *
        ridged(seed + 6, (wx * S) / o.spur + 3.1, (wy * S) / o.spur, 3),
    t = m * m * (3 - 2 * m),
    h = o.peak * t * D.pow(Math.max(0, r), 1.6),
    u = 1,
    smooth = h, //the mountain without the trough's wall: the gullies' guide
    wallAt = -1; //how far (in v) from the wall line, -1 none

  if (o.trough) {
    var tn = Math.abs(
      fbm(seed + 11, x / 1600, y / 1600, 3) +
        0.15 * fbm(seed + 12, x / 300, y / 300, 2) +
        (o.meander ? 0.05 * fbm(seed + 19, x / 110, y / 110, 3) : 0),
    );

    var v = Math.min(
      1,
      Math.max(0, (tn - o.trough) / (o.trough * o.troughSide)),
    );

    u = smoother(v);
    smooth = h * u;

    //the trough's side, where the mountain is tall: a talus ramp from the
    //floor, one rock wall following the valley, a bench, then the
    //mountain (the fjord); blended in, so no seam where it starts
    var k =
      o.wall *
      smoother(Math.min(1, Math.max(0, (t - 0.4) / 0.2))) *
      smoother(Math.min(1, Math.max(0, (h - 30) / 30)));

    //a wall only with a mountain over it: 40+ steps above its top, and
    //8+ steps itself - else the side stays a slope
    k *= smoother(Math.min(1, Math.max(0, (h * 0.7 - o.wall - 40) / 30)));
    if (h * 0.25 < 8) k = 0;
    //o.wallFrom (round 04): no wall on foothills lower than this - a row
    //of short walls there reads as teeth
    if (o.wallFrom)
      k *= smoother(Math.min(1, Math.max(0, (h - o.wallFrom) / 30)));
    //in stretches along the valley, a slope between them (round 04)
    if (o.wallPatch)
      k *= smoother(
        Math.min(
          1,
          Math.max(
            0,
            0.5 + 2.5 * fbm(seed + 15, x / o.wallPatch, y / o.wallPatch, 2),
          ),
        ),
      );

    if (k > 0) {
      var vw = 0.35 + 0.08 * fbm(seed + 14, x / 40, y / 40, 2),
        bench = 0.12,
        J = Math.min(o.wall, h * 0.25),
        foot = h * 0.3,
        side =
          v < vw
            ? foot * smoother(v / vw)
            : v < vw + bench
              ? foot + J + 2 * ((v - vw) / bench) //the bench: a shelf
              : Math.min(
                  h,
                  foot +
                    J +
                    2 +
                    (h - foot - J - 2) *
                      D.pow(smoother((v - vw - bench) / (1 - vw - bench)), 1.5),
                );

      h = h * u + (side - h * u) * (k / o.wall);
      wallAt = (v - vw) * (k / o.wall);
    } else h *= u;
  }

  //a river down the trough's middle: a channel 2-3 steps deep
  if (o.trough && o.river) {
    var c = Math.min(1, tn / (o.trough * 0.3));

    h -= o.river * (1 - c * c);
  }

  BASE[0] = h;
  BASE[1] = u;
  BASE[2] = smooth;
  BASE[3] = wallAt;
}

//massif's gullies' options: one object, set for each height (gullies only
//reads them: what o.gully says, o's norm and round, how far up the mountain)
var GULLY = {
  size: 0.5,
  amp: 0.5,
  octaves: 0,
  gain: 0.5,
  slope: 0.5,
  sharp: undefined,
  norm: 0.5,
  round: 0.5,
  fade: 0.5,
};

//the mountain with its gullies, steps above the land round it
// @hot every height in the mountains
export function massif(seed, x, y, m, o = DEFAULTS) {
  if (m <= 0) return 0;

  baseInto(seed, x, y, m, o);

  var h = BASE[0],
    smooth = BASE[2],
    wallAt = BASE[3],
    east,
    south,
    gx,
    gy;

  //the slope of the smooth mountain over 3 tiles either way: no wall in
  //it, no spinning on domes
  baseInto(seed, x + 3, y, m, o);
  east = BASE[2];
  baseInto(seed, x - 3, y, m, o);
  gx = (east - BASE[2]) / 6;
  baseInto(seed, x, y + 3, m, o);
  south = BASE[2];
  baseInto(seed, x, y - 3, m, o);
  gy = (south - BASE[2]) / 6;

  var peak = o.peak * m,
    gully = o.gully,
    G = GULLY,
    //gullies fade in up the mountain's foot, keep off the trough's wall
    //and its bench, and never make a slope past 3 a tile
    w =
      Math.min(1, h / (o.gullyFrom || 40)) *
      Math.min(1, 3 / Math.max(1e-6, D.hypot(gx, gy))) *
      (wallAt < -0.04 || wallAt > 0.2
        ? 1
        : wallAt < 0
          ? (-0.04 - wallAt) / -0.04
          : Math.max(0, (wallAt - 0.16) / 0.04)) *
      //patchy: whole stretches of flank smooth, so no comb (round 04)
      (o.patch
        ? 0.25 +
          0.75 *
            smoother(
              Math.min(
                1,
                Math.max(
                  0,
                  0.5 + 2 * fbm(seed + 16, x / o.patch, y / o.patch, 3),
                ),
              ),
            )
        : 1);

  G.size = gully.size;
  G.amp = gully.amp;
  G.octaves = gully.octaves;
  G.gain = gully.gain;
  G.slope = gully.slope;
  G.sharp = gully.sharp;
  G.norm = o.norm;
  G.round = o.round;
  G.fade = Math.min(1, (smooth / Math.max(1, peak)) * 2 - 1);

  return (
    h +
    w *
      gullies(
        seed + 9,
        x + (o.meander || 0) * fbm(seed + 17, x / 90, y / 90, 2),
        y + (o.meander || 0) * fbm(seed + 18, x / 90 + 7.3, y / 90, 2),
        gx,
        gy,
        G,
      )
  );
}

//the river down a trough's floor (round 04): where massif() cuts its
//channel - drawn as water
//how far into a trough (round 04): its noise, 0 on the valley's line
export function troughAt(seed, x, y, o = DEFAULTS) {
  return Math.abs(
    fbm(seed + 11, x / 1600, y / 1600, 3) +
      0.15 * fbm(seed + 12, x / 300, y / 300, 2) +
      (o.meander ? 0.05 * fbm(seed + 19, x / 110, y / 110, 3) : 0),
  );
}

export function troughRiver(seed, x, y, o = DEFAULTS) {
  if (!o.trough || !o.river) return false;

  var tn = Math.abs(
    fbm(seed + 11, x / 1600, y / 1600, 3) +
      0.15 * fbm(seed + 12, x / 300, y / 300, 2) +
      (o.meander ? 0.05 * fbm(seed + 19, x / 110, y / 110, 3) : 0),
  );

  return tn < o.trough * 0.3 * 0.55;
}
