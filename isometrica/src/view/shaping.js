/**
 * Shaping the ground, the same for every view: what is done to the picked
 * tiles (cleared, raised, lowered), what it is quoted at and the command
 * that does it, why it is turned down, and the rings round the picked
 * tiles that show the ground's shape under water. City-sim's terrain mode
 * on 2D (client/terrainman) draws them with its hilites; view/tools on any
 * view through the contract. Skill buildings (core.md, commands).
 */
import Terrain from "../core/terrain";
import ErrorCode from "../core/errorcode";

/** What the player is told when shaping the ground is turned down. */
export var errorText = {};
errorText[ErrorCode.NOT_ENOUGH_RES] = "no money";
errorText[ErrorCode.TILE_TAKEN] = "building in the way";
errorText[ErrorCode.TERRAFORM_TOO_LARGE] = "too much land";
errorText[ErrorCode.NOTHING_TO_CLEAR] = "nothing to clear";
errorText[ErrorCode.BEING_CLEARED] = "being cleared";

/** How far round the picked tiles the ground is ringed, tiles. */
export var HALO_RADIUS = 3;

/**
 * The toggles, one to each thing done to the ground (city-sim's icons, by
 * name), in the order they stand between cancel and the tick.
 */
export var TOOLS = [
  { mode: "clear", icon: "clear" },
  { mode: "raise", icon: "raise" },
  { mode: "lower", icon: "lower" },
];

/** The question each asks, by mode; and the way the ground goes. */
export var QUESTIONS = {
  clear: "Clear these tiles",
  raise: "Raise this land",
  lower: "Lower this land",
};

var DIRECTION = { raise: 1, lower: -1 };

/**
 * The ring each tile round the picked ones is in (1..HALO_RADIUS, the
 * nearest picked tile's distance), by tile: {tile: ring}, not the picked.
 */
export function rings(tiles) {
  var picked = Object.create(null),
    ring = Object.create(null),
    i;

  for (i = 0; i < tiles.length; i++) picked[tiles[i]] = true;

  for (i = 0; i < tiles.length; i++) {
    var x = Terrain.extractX(tiles[i]),
      y = Terrain.extractY(tiles[i]);

    for (var dx = -HALO_RADIUS; dx <= HALO_RADIUS; dx++)
      for (var dy = -HALO_RADIUS; dy <= HALO_RADIUS; dy++) {
        var near = Terrain.convertToIndex(x + dx, y + dy),
          r = Math.max(Math.abs(dx), Math.abs(dy));

        if (
          picked[near] !== true &&
          (ring[near] === undefined || r < ring[near])
        )
          ring[near] = r;
      }
  }

  return ring;
}

/** What mode would come to on tiles in city: {cost, error, blocked?}. */
export function quote(city, mode, tiles) {
  return mode === "clear"
    ? city.quoteClear(tiles)
    : city.quoteTerraform(tiles, DIRECTION[mode]);
}

/** The command that does mode to tiles in city (core/commands). */
export function command(city, mode, tiles) {
  return mode === "clear"
    ? { type: "clear", city: city.id(), tiles: tiles }
    : {
        type: "terraform",
        city: city.id(),
        tiles: tiles,
        direction: DIRECTION[mode],
      };
}

/** The tiles x0, y0, size of tiles' bounding box: {tile, sizeX, sizeY}. */
export function areaOf(bounds) {
  return {
    tile: Terrain.convertToIndex(bounds.x0, bounds.y0),
    sizeX: bounds.x1 - bounds.x0 + 1,
    sizeY: bounds.y1 - bounds.y0 + 1,
  };
}
