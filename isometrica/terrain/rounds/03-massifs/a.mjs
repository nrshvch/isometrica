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
import { smoothstep } from "../01-world-shape/lib.mjs";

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
    cliffMin: 4,
    islands: 90,
    escarpFrom: 0.25,
    escarpVary: true,
    mesaWithin: 17000,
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
