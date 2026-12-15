/**
 * Round 07, option B - "Wetter country": rivers reach thirteen times further
 * up the drainage (riverFlow 3 cells, the game's 40), so the land is
 * threaded with them and a start anywhere has one near; starts as the game.
 */
import { makeEarth } from "./earth.mjs";
import { startSpotOf } from "./lib.mjs";

var earth = makeEarth({
  O: { riverFlow: +(globalThis.process.env.RIVERFLOW || 3) },
});

export default { ...earth, name: "B - wetter country" };
export var probe = earth.probe;
export var startSpot = (random) => startSpotOf(earth, random);
