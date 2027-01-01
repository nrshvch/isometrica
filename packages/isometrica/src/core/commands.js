/**
 * What can be done to a world by a word, as plain objects - {type, ...} - and
 * the one place they are done (Logic#command): so that they can be sent from
 * anywhere, a worker or a server, and played again the same. Three are the
 * world's own; the game played in it adds its own (add), and a word nobody added
 * throws. See packages/isometrica/.claude/skills/buildings/core.md (Commands).
 */

var OWN = {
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
};

/**
 * @param world {Logic}
 * @constructor
 */
function Commands(world) {
  this.world = world;
  this.does = Object.assign(Object.create(null), OWN);
}

/**
 * The game's commands, by their words.
 *
 * @param words {Object<string, function(Logic, Object): *>} what each does to
 *        the world, given the command, and what it came to
 */
Commands.prototype.add = function (words) {
  for (var type in words) {
    if (this.does[type] !== undefined)
      throw new Error("There is such a command: " + type);
    this.does[type] = words[type];
  }
};

/**
 * Does a command to the world.
 *
 * @param command {{type: string}}
 * @returns {*} what it came to, by its type
 */
Commands.prototype.run = function (command) {
  var does = this.does[command && command.type];

  if (does === undefined)
    throw new Error("No such command: " + (command && command.type));

  return does(this.world, command);
};

export default Commands;
