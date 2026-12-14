/**
 * Option A - round 02's world with every landform on (world.mjs).
 */
import { makeWorld, heightOf, landforms } from "./world.mjs";

var O = {},
  W = makeWorld(O);

export default {
  name: "A - grouped continents, cliffs",
  replicates: "tectonics-lite + stream power; strata, sea cliffs, crags",
  built: W.built,
  height: (x, y) => heightOf(W, O, x, y),
};

export var probe = (x, y) => landforms(W, x, y);
