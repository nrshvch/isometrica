/**
 * Buildings fading round a selection (2D's client/buildman fadeAround): so
 * that a tower in front of the tiles being picked does not hide them,
 * whatever stands within RADIUS tiles of them is drawn see-through, the
 * nearer the fainter - by whichever of its tiles is nearest. Roads lie
 * flat and trees are no taller than what goes among them: they stay. The
 * numbers; a view draws by them (view3d/fade.js).
 */
import Terrain from "../core/terrain";
import BuildingClassCode from "../data/classcode";

/** How far round the picked tiles buildings fade, tiles. */
export var RADIUS = 3;
/** How see-through by how many tiles off: on them, next to them, ... */
export var OPACITY = [0.2, 0.4, 0.6, 0.8];

/** How far each tile within RADIUS of tiles is from the nearest, 0 on them. */
export function ringsAround(tiles) {
  var rings = new Map();

  for (var i = 0; i < tiles.length; i++) {
    var x = Terrain.extractX(tiles[i]),
      y = Terrain.extractY(tiles[i]);

    for (var dy = -RADIUS; dy <= RADIUS; dy++)
      for (var dx = -RADIUS; dx <= RADIUS; dx++) {
        var near = Terrain.convertToIndex(x + dx, y + dy),
          r = Math.max(Math.abs(dx), Math.abs(dy)),
          was = rings.get(near);

        if (was === undefined || r < was) rings.set(near, r);
      }
  }

  return rings;
}

function fades(b) {
  var c = b.data.classCode;

  return c !== BuildingClassCode.road && c !== BuildingClassCode.tree;
}

/**
 * What fades round tiles: a Map from every tile of every building near
 * them (buildings: the core's buildingService) to the opacity it is drawn
 * at, under 1. Empty for no tiles.
 */
export function fadeAround(buildings, tiles) {
  var rings = ringsAround(tiles),
    seen = new Set(),
    out = new Map();

  rings.forEach(function (ring, tile) {
    var b = buildings.get(tile);

    if (b === null || seen.has(b.tile) || !fades(b)) return;
    seen.add(b.tile);

    var iter = b.occupiedTiles(),
      own = [],
      opacity = 1;

    while (!iter.done) {
      var t = iter.next(),
        r = rings.get(t);

      own.push(t);
      if (r !== undefined) opacity = Math.min(opacity, OPACITY[r]);
    }
    for (var i = 0; i < own.length; i++) out.set(own[i], opacity);
  });

  return out;
}
