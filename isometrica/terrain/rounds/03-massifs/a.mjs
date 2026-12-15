/**
 * Round 03, option A: round 02's world (grouped continents, coasts,
 * escarpments, mesas) with its mountains from massif.mjs.
 */
import {
  makeWorld,
  heightOf,
  landforms,
  riverAt,
  routeHeight,
  valleyReach,
} from "../02-cliffs/world.mjs";
import { massif, troughRiver, troughAt, DEFAULTS } from "./massif.mjs";
import { smoothstep, fbm } from "../01-world-shape/lib.mjs";
import { gullies } from "./gullies.mjs";
import { makeDrainage } from "./drainage.mjs";

//gullies and walls that wander (round 04)
var M = {
  ...DEFAULTS,
  gully: { ...DEFAULTS.gully, amp: 7 },
  meander: 25,
  wallFrom: 130,
  gullyFrom: 140,
};

//continents kept apart, of more even sizes (round 04)
var W = makeWorld({
    apart: true,
    even: true,
    continents: 5,
    land: 0.24,
    grow: 0.2,
    gap: 14,
    smoothShore: true,
    cratonsWithin: 21000,
    cratonsApart: 8500,
    beltLift: 10,
  }),
  O = {
    shore: 4,
    coastWarp: 160,
    coves: true,
    shoreVary: true,
    cliffFrom: 0.02,
    bigWarp: 800,
    shoreSlope: 2,
    valleys: 5,
    rills: 3.5,
    knobs: 5,
    benches: 3,
    downs: 20,
    cliffMin: 12,
    cliffLow: 12,
    cliffTilt: 150,
    cliffVary: true,
    islands: 90,
    escarpFrom: 0.25,
    escarpVary: true,
    mesaWithin: 6000,
    mesaFrom: -0.15,
    mesaInland: 600,
    //hill country (round 04): a smooth swell at 600 tiles with gullies
    //running down it (the erosion filter): valleys that branch, no grain
    hills: (x, y, amp) => {
      var f = (u, v) => fbm(W.seed + 17, u / 600, v / 600, 4, 0.5),
        s = f(x, y),
        k = (2.4 * amp) / 16 / 0.12, //slope, in 0.12-steps-a-tile units
        gx = (f(x + 8, y) - f(x - 8, y)) * k,
        gy = (f(x, y + 8) - f(x, y - 8)) * k;

      return (
        amp * (1 + 2.4 * s) +
        //wandering, so a broad flank's gullies don't run as a comb
        gullies(
          W.seed + 301,
          x + 35 * fbm(W.seed + 303, x / 110, y / 110, 2),
          y + 35 * fbm(W.seed + 304, x / 110, y / 110, 2),
          gx,
          gy,
          {
            size: 260,
            amp: amp * 0.6,
            octaves: 3,
            gain: 0.5,
            slope: 1,
            norm: 0.7,
            round: 0.5,
            fade: Math.max(-1, Math.min(1, s * 3)),
          },
        )
      );
    },
    massif: (x, y, m, wet) =>
      //ranges on the belts' cores only: chains, not plateaus
      massif(W.seed, x, y, smoothstep(0.15, 0.6, m), M) * (1 - 0.4 * wet),
  };

//water routed over the land's broad shape, once (round 04): valleys and
//rivers that branch like trees and run to the sea; the channels meander
//off the grid's straight segments
var DR = makeDrainage({
  size: 65536,
  cell: 64,
  mouth: 0.85,
  height: (x, y) => routeHeight(W, O, x, y),
  jitter: (x, y) =>
    2.5 * fbm(W.seed + 221, x / 260, y / 260, 2) +
    1.2 * fbm(W.seed + 222, x / 110, y / 110, 2),
});

O.drain = (x, y) => {
  var wx = x + 34 * fbm(W.seed + 223, x / 120, y / 120, 2),
    wy = y + 34 * fbm(W.seed + 224, x / 120, y / 120, 2),
    //reach 5 cells (320 tiles): past the widest valley's profile, so no
    //seam where the search window moves on
    a = DR.query(wx, wy, 40, 5, (d, f) => valleyReach(O, d, f)),
    b = DR.query(wx, wy, 6, 2),
    c = DR.query(wx, wy, 2, 1);

  return { dm: a.d, fm: a.flow, ds: b.d, dc: c.d };
};

//the ground's detail (round 04, the owner's notes): no lumps - the
//steps' edges dithered, so contours run ragged instead of as clean
//terraces (heightOf's quant); rock texture on the massifs only
//DITHER=amp,tiles,amp2,tiles2 for comparing scales (dither-scales.png)
var DI = (globalThis.process?.env.DITHER || "0.42,5,0.18,1.7")
  .split(",")
  .map(Number);

O.dither = (x, y) =>
  DI[0] * fbm(W.seed + 311, x / DI[1], y / DI[1], 2) +
  DI[2] * fbm(W.seed + 313, x / DI[3], y / DI[3], 1);

function grain(x, y, h) {
  if (h < 1) return h;

  var m = Math.max(0, Math.min(1, W.macro.sample(W.belt, x, y))),
    g =
      1.4 * smoothstep(0.05, 0.4, m) * fbm(W.seed + 301, x / 24, y / 24, 2) +
      1.6 * smoothstep(0.1, 0.5, m) * fbm(W.seed + 303, x / 6, y / 6, 2);

  return g ? Math.max(1, Math.round(h + g)) : h;
}

//fjords (round 04): where a massif meets the sea, its troughs drowned -
//the floor under the sea for up to ~1,500 tiles inland, rising to the
//valley at its head, the mountain's sides left standing over it
function fjord(x, y, h) {
  var m = W.macro.sample(W.belt, x, y);

  if (m < 0.12 || h <= 0) return h;

  var inland = W.macro.sample(W.coast, x, y),
    L =
      900 +
      600 * smoothstep(-0.3, 0.3, fbm(W.seed + 321, x / 2000, y / 2000, 2));

  if (inland > L) return h;

  var tn = troughAt(W.seed, x, y, M),
    e = M.trough * 1.1,
    mk = smoothstep(0.12, 0.3, m);

  //beyond the wall's foot: the mountain as it is
  if (tn > e * 1.45 || mk <= 0) return h;

  //the water's level along it: deep at the mouth, the head at the valley
  var head = smoothstep(0.55 * L, L, inland),
    T = -4 + 10 * head;

  //the floor drowned, its edge sharp
  if (tn < e) {
    var on = mk * (1 - smoothstep(e * 0.92, e, tn));

    return h > T ? Math.round(h - on * (h - T)) : h;
  }

  //the fjord's wall: rock straight out of the water, 18-30 steps, then
  //the mountain's side above it; low at the head, where the valley begins
  var Wh =
    mk *
    (1 - head) *
    (18 + 12 * smoothstep(-0.3, 0.3, fbm(W.seed + 323, x / 300, y / 300, 2)));

  return Math.max(
    h,
    Math.round(T + Wh * (1 - smoothstep(e * 1.15, e * 1.45, tn))),
  );
}

export default {
  name: "A - round 02's world, round 03's massifs",
  replicates:
    "plates + stream power; ridges, troughs, gullies (erosion filter)",
  built: W.built,
  height: (x, y) => fjord(x, y, grain(x, y, heightOf(W, O, x, y))),
  //rivers on the low ground's valleys, and down the massifs' troughs
  water: (x, y) =>
    riverAt(W, O, x, y) ||
    (W.macro.sample(W.belt, x, y) > 0.25 && troughRiver(W.seed, x, y, M)),
};

export var probe = (x, y) => landforms(W, x, y);
