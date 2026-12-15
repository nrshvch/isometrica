/**
 * Round 03, option A: round 02's world (grouped continents, coasts,
 * escarpments, mesas) with its mountains from massif.mjs.
 */
import {
  makeWorld,
  heightOf,
  landforms,
  riverAt,
} from "../02-cliffs/world.mjs";
import { massif, DEFAULTS } from "./massif.mjs";
import { smoothstep, fbm } from "../01-world-shape/lib.mjs";
import { gullies } from "./gullies.mjs";

//gullies and walls that wander (round 04)
var M = { ...DEFAULTS, meander: 25 };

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
    cliffFrom: 0.12,
    bigWarp: 800,
    shoreSlope: 2,
    valleys: 5,
    downs: 20,
    cliffMin: 8,
    islands: 90,
    escarpFrom: 0.25,
    escarpVary: true,
    mesaWithin: 17000,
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
        gullies(W.seed + 301, x, y, gx, gy, {
          size: 260,
          amp: amp * 0.6,
          octaves: 3,
          gain: 0.5,
          slope: 1,
          norm: 0.7,
          round: 0.5,
          fade: Math.max(-1, Math.min(1, s * 3)),
        })
      );
    },
    massif: (x, y, m, wet) =>
      //ranges on the belts' cores only: chains, not plateaus
      massif(W.seed, x, y, smoothstep(0.15, 0.6, m), M) * (1 - 0.4 * wet),
  };

export default {
  name: "A - round 02's world, round 03's massifs",
  replicates:
    "plates + stream power; ridges, troughs, gullies (erosion filter)",
  built: W.built,
  height: (x, y) => heightOf(W, O, x, y),
  water: (x, y) => riverAt(W, O, x, y),
};

export var probe = (x, y) => landforms(W, x, y);
