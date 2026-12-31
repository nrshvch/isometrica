/**
 * How a city is started: the towns offered, and the one a new player is
 * given. Only numbers and ids (isometrica citygen SIZES): the words are the
 * screens', and what generates a city is loaded by whoever starts one.
 */

//the generated cities offered, smallest first
export var SIZES = ["tiny", "town", "city", "metropolis"];

//how near its start spot (isometrica land startSpot) a new player's town is
//put, tiles, if it fits there: where the slopes are in sight, not the
//flattest land for 900 tiles round
export var START_SPREAD = 40;

/**
 * A brand new player's first town.
 *
 * @param seed {number}
 * @param near {number[]} the start spot: x, y
 * @returns {{size: string, seed: number, near: number[], spread: number}}
 *          what to generate (isometrica citygen)
 */
export function firstTown(seed, near) {
  return { size: "town", seed: seed, near: near, spread: START_SPREAD };
}
