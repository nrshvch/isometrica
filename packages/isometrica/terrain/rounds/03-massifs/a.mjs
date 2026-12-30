/**
 * Round 03, option A: round 02's world (grouped continents, coasts,
 * escarpments, mesas) with its mountains from massif.mjs - grown through
 * rounds 04-05 and moved to the game as Terragen's Earth (round 06):
 * packages/terragen/src/earth.js.
 */
import { makeEarth } from "terragen/earth";

var earth = makeEarth();

export default earth;
export var probe = earth.probe;
