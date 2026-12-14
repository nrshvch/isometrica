/**
 * Round 03, option A: round 02's world (grouped continents, coasts,
 * escarpments, mesas) with its mountains from massif.mjs.
 */
import { makeWorld, heightOf, landforms } from "../02-cliffs/world.mjs";
import { massif, DEFAULTS } from "./massif.mjs";

var W = makeWorld({}),
  O = {
    massif: (x, y, m, wet) =>
      massif(W.seed, x, y, Math.min(1, Math.pow(m, 0.6)), DEFAULTS) *
      (1 - 0.4 * wet),
  };

export default {
  name: "A - round 02's world, round 03's massifs",
  replicates:
    "plates + stream power; ridges, troughs, gullies (erosion filter)",
  built: W.built,
  height: (x, y) => heightOf(W, O, x, y),
};

export var probe = (x, y) => landforms(W, x, y);
