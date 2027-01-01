/**
 * The world the game is played in: isometrica's, which knows no game, with the
 * city builder's cities in it on the game's economy. Every world of the game is
 * made here - the page's, its worker's, the server's shares and their copies -
 * or they would not be the same. All of the core comes with it.
 */
import Cities from "isometrica/core/citysrv";
import Logic from "isometrica/core/logic";
import economy from "./economy";

/**
 * @param options {Object} `Logic`'s: index.js worldOptions, and what is the
 *        place's own
 * @returns {Logic} not started, its cities on it (`cities`)
 */
export function newWorld(options) {
  var world = new Logic(options);

  world.cities = new Cities(world, economy);

  return world;
}
