/**
 * The road networks of a world (Logic networks): which of its roads go together,
 * for whoever drives them - the traffic, the fire engines and the police - and
 * draws them as streets. The world has none of its own: the game played in it
 * adds them, the city builder's one a city, and the fires and blasts of what has
 * the network's id for its owner (Building owner) are answered by its roads.
 *
 * @typedef {{id: number, tiles: function(): number[],
 *          has: function(number): boolean, version: function(): number,
 *          busy: function(): number, center: function(): {x: number,
 *          y: number}}} Network tiles every road of it, the list itself, the
 *          same until version changes; has whether the road on a tile is of it;
 *          busy how full its roads get, 0..1 (core/congestion); center its middle
 */

/**
 * @param world {Logic}
 * @param id {number}
 * @returns {Network|null}
 */
export function networkNamed(world, id) {
  var networks = world.networks;

  for (var i = 0; i < networks.length; i++)
    if (networks[i].id === id) return networks[i];

  return null;
}

/**
 * The network a building is of, by its owner: the first for nobody's, none for
 * somebody's who has none.
 *
 * @param world {Logic}
 * @param building {Building}
 * @returns {Network|null}
 */
export function networkOf(world, building) {
  return building.owner === null
    ? world.networks[0] || null
    : networkNamed(world, building.owner);
}

/**
 * The network the road on a tile is of, the first that has it, or null.
 *
 * @param world {Logic}
 * @param tile {number}
 * @returns {Network|null}
 */
export function networkAt(world, tile) {
  var networks = world.networks;

  for (var i = 0; i < networks.length; i++)
    if (networks[i].has(tile)) return networks[i];

  return null;
}
