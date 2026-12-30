/**
 * Round 07, option D - the reviewer's mix (gate 1): C's seas with a milder
 * split (7 continents at the game's grow), B's rivers at a middle reach
 * (riverFlow 5), A's start - within 30 tiles of a river or the sea.
 */
import { makeEarth } from "./earth.mjs";
import { startSpotOf } from "./lib.mjs";

var env = (k, d) =>
    globalThis.process.env[k] ? +globalThis.process.env[k] : d,
  earth = makeEarth({
    world: {
      continents: env("CONT", 7),
      grow: env("GROW", 0.2),
      gap: env("GAP", 16),
    },
    O: { riverFlow: env("RIVERFLOW", 5) },
  });

export default { ...earth, name: "D - the mix" };
export var probe = earth.probe;
export var startSpot = (random) =>
  startSpotOf(earth, random, { near: 30, ring: 60, ringOk: 5 });
