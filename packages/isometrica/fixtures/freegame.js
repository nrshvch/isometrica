/**
 * A game with no city in it, the least that is one: a player puts buildings up and
 * takes them down, for nothing. What it is, it adds to a world from outside
 * (core/logic Logic): the world holds any, and core/game.test.js plays this one
 * as the city builder is played - saved, on a worker, in shares.
 */
import * as Blast from "../src/core/blast";
import * as Clearing from "../src/core/clearing";
import ErrorCode from "../src/core/errorcode";
import Logic from "../src/core/logic";
import RoadGraph from "../src/core/roadgraph";
import * as Sites from "../src/core/sites";
import Events from "shared/events";

/** Whose all of it is: the one player's. */
export var PLAYER = 0;

// what a player can do
var commands = {
  /** {type: "build", code, tile, rotation, look}: an ErrorCode */
  build: function (world, c) {
    var code = Sites.variantIn(world, c.code, c.tile),
      error = world.buildings.test(code, c.tile, c.rotation);

    if (error === ErrorCode.NONE)
      world.sites.putUp(Object.assign({}, c, { code: code }), PLAYER);

    return error;
  },

  /** {type: "clear", tiles}: {cleared} the tiles */
  clear: function (world, c) {
    var cleared = world.works.clear(
      c.tiles,
      function (tile) {
        var plan = Clearing.planOf(world, tile);

        Clearing.carryOut(world, plan);

        return plan.tiles;
      },
      c.beyond,
      c.crew,
    );

    return { cleared: cleared };
  },

  /** {type: "explode", tile} */
  explode: function (world, c) {
    return Blast.explode(world, c.tile, undefined, PLAYER);
  },

  /** {type: "fire", tile} */
  fire: function (world, c) {
    return Blast.fireUp(world, c.tile);
  },
};

// every road there is, together
function networkOf(world) {
  var graph = new RoadGraph(world),
    version = 0,
    changed = () => void version++,
    b = world.buildings;

  [
    b.events.buildingBuilt,
    b.events.buildingRemoved,
    b.events.buildingStateChange,
  ].forEach((event) => Events.on(b, event, changed));

  return {
    id: PLAYER,
    tiles: () =>
      b.all.map((o) => o.tile).filter((tile) => graph.getRoad(tile) !== null),
    has: (tile) => graph.getRoad(tile) !== null,
    version: () => version,
    busy: () => 0,
    center: () => ({ x: 0, y: 0 }),
  };
}

/**
 * The game's world: what `make` is to a worker, a server and a copy.
 *
 * @param options {Object} Logic's
 * @returns {Logic} with the game's own beside it: `game`, {ticks, tile}: the
 *          ticks of buildings it was told of, and where it is played
 */
export function newWorld(options) {
  var world = new Logic(options),
    game = { ticks: 0, tile: 0 },
    // (a save's part is called a city's: core/persistence/regions)
    head = () => ({
      id: PLAYER,
      name: "",
      tile: game.tile,
      resources: { ticks: game.ticks },
      population: { joining: 0 },
    });

  function begin(data) {
    game.tile = data.tile;
    game.ticks = data.resources.ticks;
    (data.buildings || []).forEach((row) => world.sites.restore(row, PLAYER));
    world.sites.loadReplacing(data.replacing, PLAYER);
    world.persistence.keep({
      head: head,
      whole: () =>
        Object.assign(head(), {
          population: { residents: {}, joining: 0 },
          buildings: world.buildings.all.map(world.sites.row),
        }),
      numberOf: () => 0,
      made: () => game.ticks,
    });
  }

  world.commands.add(commands);
  world.networks.push(networkOf(world));
  world.digests.push(function (table, row) {
    table.set(row, 0, game.ticks);
  });
  world.buildings.ticked = () => void game.ticks++;
  world.persistence.opens = begin;
  Events.on(world, world.events.tick, () => world.sites.settle(PLAYER));
  world.game = game;

  return world;
}
