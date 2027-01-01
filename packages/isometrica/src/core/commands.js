/**
 * What the player does to the world, as plain objects - {type, ...} - and
 * the one place they are done (Logic#command): so that they can be sent
 * from anywhere, a worker or a server later, and played again the same.
 * See packages/isometrica/.claude/skills/buildings/core.md (Commands).
 */
import * as Blast from "./blast";

//the city a command is for: the one it names, or the world's first
function cityOf(world, command) {
  return command.city !== undefined && command.city !== null
    ? world.cities.getCity(command.city) || null
    : world.cities.getCities()[0] || null;
}

var run = {
  /**
   * {type: "build", code, tile, rotation, look, surface} - something put up
   * (core/city/citybuildings buildBuilding): a building, a road.
   */
  build: function (world, c) {
    return cityOf(world, c).buildingService.buildBuilding(
      c.code,
      c.tile,
      c.rotation,
      c.look,
      c.surface,
    );
  },

  /**
   * {type: "clear", tiles} - the ground and whatever stands on it cleared,
   * every tile on its own, and the bulldozers sent (core/works). Over a
   * share's edge (core/share): beyond, the tiles the next share cleared, to
   * crew with these; crew false, none sent from here (the first share's
   * are).
   *
   * @returns {{cleared: number[], cost: number}} the tiles cleared, and what
   *          it all came to
   */
  clear: function (world, c) {
    var city = cityOf(world, c),
      cost = 0,
      cleared = world.works.clear(
        c.tiles,
        function (tile) {
          var tiles = city.clearTile(tile);

          //every tile is charged on its own - with the rest of a building on
          //it
          cost +=
            tiles.cost !== undefined
              ? tiles.cost
              : tiles.length * world.rules.prices.clearTile;

          return tiles;
        },
        c.beyond,
        c.crew,
      );

    return { cleared: cleared, cost: cost };
  },

  /**
   * {type: "replace", tile, code, rotation, look} - what stands on tile
   * brought down for another to go up (City#replace), the bulldozers sent.
   *
   * @returns {Object} City#replace's result, and the tiles cleared
   */
  replace: function (world, c) {
    var city = cityOf(world, c),
      result = null,
      cleared = world.works.clear([c.tile], function (tile) {
        result = city.replace(tile, c.code, c.rotation, c.look);

        return result.tiles;
      });

    result.cleared = cleared;
    return result;
  },

  /**
   * {type: "explode", tile, yards} - blown up, for nothing (core/blast
   * explode), what is left lying the city's; yards, the tiles that are only
   * yards as whoever draws them knows, or none.
   */
  explode: function (world, c) {
    var city = cityOf(world, c),
      yards = null;

    if (Array.isArray(c.yards)) {
      yards = Object.create(null);
      c.yards.forEach(function (t) {
        yards[t] = true;
      });
    }

    return Blast.explode(
      city.world,
      c.tile,
      yards === null
        ? undefined
        : function (t) {
            return yards[t] === true;
          },
      city.id(),
    );
  },

  /** {type: "fire", tile} - set on fire (core/blast fireUp). */
  fire: function (world, c) {
    return Blast.fireUp(cityOf(world, c).world, c.tile);
  },

  /**
   * {type: "upgrade", tile} - a storey more on a block of flats or offices,
   * to its next level (City#upgrade): {error, cost, level}.
   */
  upgrade: function (world, c) {
    return cityOf(world, c).upgrade(c.tile);
  },

  /**
   * {type: "terraform", tiles, direction} - the ground raised or lowered a
   * step; or, with moves, as it was pulled (Terrain#planMoves).
   */
  terraform: function (world, c) {
    return cityOf(world, c).terraform(c.tiles, c.direction, c.moves);
  },

  /**
   * {type: "dig", blocks: [[tile, floor's height]], taller: [cells]} - rock
   * dug out into a cave or a tunnel (City#dig).
   */
  dig: function (world, c) {
    return cityOf(world, c).dig(c.blocks || [], c.taller);
  },

  /** {type: "fill", cells} - and put back. */
  fill: function (world, c) {
    return cityOf(world, c).fill(c.cells);
  },

  /**
   * {type: "look", tile, look} - what stands on tile to look so from now on
   * (kept with it, saved): a block's parts picked as it is first drawn
   * (client/compoundbuilding), a road made a bus stop (client/carman).
   */
  look: function (world, c) {
    var b = world.buildings.get(c.tile);

    if (b !== null) b.look = c.look;

    return b;
  },

  /**
   * {type: "release", name} - a bulldozer let go of, to the share its next
   * tile is in (core/share; Works#release): what it is, or null.
   */
  release: function (world, c) {
    return world.works.release(c.name);
  },

  /** {type: "adopt", dozer} - one handed over from another share. */
  adopt: function (world, c) {
    return world.works.adopt(c.dozer);
  },

  /** {type: "found", tile, name} - a city founded (CityService). */
  found: function (world, c) {
    return world.cities.establishCity(c.tile, c.name);
  },
};

/**
 * Does a command to the world.
 *
 * @param world {Logic}
 * @param command {{type: string}}
 * @returns {*} what it came to, by its type
 */
function runCommand(world, command) {
  var does = run[command && command.type];

  if (typeof does !== "function")
    throw new Error("No such command: " + (command && command.type));

  return does(world, command);
}

export default { run: runCommand, types: Object.keys(run) };
