/**
 * Round 07, option A - "Start by the water": the world as it is (round 06's
 * Earth); a city starts within 30 tiles of a river or the sea, as most real
 * towns did. Water the game must draw: the rivers and lakes round 05 kept.
 */
import { makeEarth } from "./earth.mjs";
import { startSpotOf } from "./lib.mjs";

var earth = makeEarth();

export default { ...earth, name: "A - start by the water" };
export var probe = earth.probe;
export var startSpot = (random) =>
  startSpotOf(earth, random, { near: 30, ring: 60, ringOk: 5 });
