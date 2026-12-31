/**
 * What test:play3d plays: which parts of which starts, a process each. For
 * play3d.mjs, which plays them, and jobs.mjs, which holds CI's jobs to them.
 */

// Math.random's seeds, a town each: the first in full, the others in brief
export var SEEDS = [9, 1, 14];

// the first start's: the game opened, panned and turned; the plants, stones
// and bears; the tools and what they build; the farms' levels
var FIRST = ["play", "nature", "tools", "farms"],
  // and what only that start's land has: the floors under a cliff, the ground
  // shaped, the same at a cliff's foot
  GOLDEN = ["floors", "shaping", "foot"];

export var PARTS = FIRST.concat(GOLDEN);

/**
 * @param o {{seeds: number[], brief: boolean, parts: string[]}} parts - these
 *        alone; none: all there are, a start in brief all of it at once
 * @returns {{seed: number, part: string, full: boolean}[]}
 */
export function plan(o) {
  return o.seeds.flatMap(function (seed, i) {
    var full = i === 0 && !o.brief,
      parts = o.parts.length
        ? o.parts
        : full
          ? FIRST.concat(seed === SEEDS[0] ? GOLDEN : [])
          : ["all"];

    return parts.map((part) => ({ seed, part, full }));
  });
}
