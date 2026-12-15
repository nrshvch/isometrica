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
import { massif, troughRiver, DEFAULTS } from "./massif.mjs";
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

//the ground's grain (round 04): lumps of a step or two over the plains,
//as the game's ground has now, more on mountain slopes - never at the
//shore or a river, never below the land's first step
function grain(x, y, h) {
  if (h < 1) return h;

  var s = W.seed,
    m = Math.max(0, Math.min(1, W.macro.sample(W.belt, x, y))),
    D = O.drain(x, y),
    //off the water and its bank only: the floodplain gets it too
    bank = 1 + 1.6 * Math.log2(1 + D.fm / 40),
    near =
      smoothstep(4, 14, W.macro.sample(W.coast, x, y)) *
      smoothstep(bank + 1, bank + 5, D.dm),
    rock = smoothstep(0.05, 0.4, m),
    //in patches (~300 tiles): stretches lumpy, stretches smooth - no
    //even pattern over the land
    patch =
      0.25 + 1.1 * smoothstep(-0.35, 0.35, fbm(s + 307, x / 300, y / 300, 2)),
    g =
      (1.8 * patch + 1.4 * rock) * fbm(s + 301, x / 24, y / 24, 2) +
      0.5 * patch * fbm(s + 305, x / 11, y / 11, 1) +
      1.6 * smoothstep(0.1, 0.5, m) * fbm(s + 303, x / 6, y / 6, 2);

  //on floors at the land's first steps it can't dig: hummocks instead
  var up = h <= 1 ? 1 : h <= 2 ? 0.5 : 0;

  g = g * (1 - up) + Math.abs(g) * up;

  return Math.max(1, Math.round(h + near * g));
}

export default {
  name: "A - round 02's world, round 03's massifs",
  replicates:
    "plates + stream power; ridges, troughs, gullies (erosion filter)",
  built: W.built,
  height: (x, y) => grain(x, y, heightOf(W, O, x, y)),
  //rivers on the low ground's valleys, and down the massifs' troughs
  water: (x, y) =>
    riverAt(W, O, x, y) ||
    (W.macro.sample(W.belt, x, y) > 0.25 && troughRiver(W.seed, x, y, M)),
};

export var probe = (x, y) => landforms(W, x, y);
