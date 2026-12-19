/**
 * Round 07, option C - "Seas between": a game's world - more, smaller
 * continents set further apart (12 clusters, the game's 5), the same land
 * share, so every coast is nearer and seas lie between; a city starts near
 * the coast (a harbour town within 40 tiles of the sea).
 */
import { makeEarth } from "./earth.mjs";
import { startSpotOf } from "./lib.mjs";

var env = (k, d) =>
    globalThis.process.env[k] ? +globalThis.process.env[k] : d,
  earth = makeEarth({
    world: {
      continents: env("CONT", 12),
      grow: env("GROW", 0.14),
      gap: env("GAP", 18),
    },
  });

export default { ...earth, name: "C - seas between" };
export var probe = earth.probe;
export var startSpot = (random) =>
  startSpotOf(earth, random, { near: 40, sea: true, ring: 60, ringOk: 4 });
