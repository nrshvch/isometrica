/**
 * A chunk's ground out of the store in three axes (ground/mesh meshOf), where
 * the tiles' mesh cannot say it: a wall, a tile on corners of its own, anything
 * dug near. What the ground's library is told of the world is here: what
 * stands on which floor, how much daylight there is. No three about: the page
 * and the chunks' worker both make it.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import Terrain from "isometrica/core/terrain";
import { daylight, meshOf } from "ground/mesh";

/**
 * @param {Object} core the world
 * @param {number} x0 @param {number} y0 the chunk's corner, tiles
 * @param {number} w @param {number} h its size
 * @param {Uint8Array} colours what each tile shares out (chunkmesh tileOf),
 *        three a tile, a tile's margin round the chunk
 * @returns {Object|null} its ground, or null: the tiles' mesh is it
 */
export function fieldOf(core, x0, y0, w, h, colours) {
  var terrain = core.terrain,
    ground = terrain.store,
    seed = terrain.rock(),
    buildings = core.buildingService;

  // (the noise's ground has no rock: its walls are straight, the tiles' mesh's
  // - which knows of nothing dug)
  if (seed === null) {
    if (!ground.isDug(x0 - 2, y0 - 2, x0 + w + 1, y0 + h + 1)) return null;
    seed = 0;
  }

  return meshOf(ground, x0, y0, w, h, {
    seed: seed,
    colours: colours,
    day: daylight(ground),
    stands: function (x, y, floor) {
      var tile = Terrain.convertToIndex(x, y);

      if (floor === null) return buildings.get(tile) !== null;

      return terrain.hollows.under(tile).some(function (o) {
        return (
          o.floor.every(function (f, k) {
            return f === floor[k];
          }) && buildings.get(o.cell) !== null
        );
      });
    },
  });
}
