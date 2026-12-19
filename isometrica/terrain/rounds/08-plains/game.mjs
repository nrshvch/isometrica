/** Round 08: the game's Earth as it is (the baseline). */
import { makeEarth } from "./earth.mjs";

var earth = makeEarth();

export default { ...earth, name: "game" };
export var probe = earth.probe;
