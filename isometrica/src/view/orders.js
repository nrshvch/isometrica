/**
 * What a tool sends the world, the same for every view: quotes, the build,
 * clear, replace, blast, fire and upgrade commands and why the world turned
 * one down, in words. Moved out of client/buildman in go3d step 06; the
 * view says the words and shows the costs (view/tools, view3d words). See the buildings skill (core.md, Commands).
 */
import Events from "events";
import Core from "../core/main";
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import ErrorCode from "../core/errorcode";
import Replacement from "../core/replacement";
import * as RoadRules from "../core/roadrules";

var Terrain = Core.Terrain,
  TileIterator = Core.TileIterator;

/** Green under what would go up, red under what would not. */
export var HILITE = {
  fill: "rgba(146,203,68,0.12)",
  border: "rgba(146,203,68,0.7)",
  blockedFill: "rgba(222,98,96,0.25)",
  blockedBorder: "rgba(222,98,96,0.7)",
};

/** What the player is told when an order is turned down, by ErrorCode. */
export var errorText = {};
errorText[ErrorCode.CITY_HALL_ALREADY_BUILT] = "town hall exists";
errorText[ErrorCode.BUILDING_NOT_AVAIL] = "not available";
errorText[ErrorCode.NOT_ENOUGH_RES] = "no money";
errorText[ErrorCode.CANT_BUILD_ON_WATER] = "on water";
errorText[ErrorCode.CANT_BUILD_HERE] = "can't build here";
errorText[ErrorCode.WRONG_RESOURCE_TILE] = "no deposit";
errorText[ErrorCode.LAND_NOT_SUITABLE] = "too steep";
errorText[ErrorCode.FLAT_LAND_REQUIRED] = "not flat";
errorText[ErrorCode.TILE_TAKEN] = "occupied";
errorText[ErrorCode.BEING_CLEARED] = "being cleared";
errorText[ErrorCode.ON_SHORE] = "on shore";
errorText[ErrorCode.WRONG_FOOTPRINT] = "doesn't fit";
errorText[ErrorCode.NOTHING_TO_CLEAR] = "nothing there";
errorText[ErrorCode.CANT_BURN] = "won't burn";
errorText[ErrorCode.CANT_UPGRADE] = "can't upgrade";
errorText[ErrorCode.TOP_LEVEL] = "top level";

/**
 * The error in a command's result: a number for a fire, {error} otherwise -
 * and -1 ("can't build") for one the copy could not play (core/mirror).
 */
export function errorOf(result) {
  if (result === undefined || result === null) return -1;

  return typeof result === "number" ? result : result.error;
}

/** Before there is a city, what goes up first founds it. */
export function founding(core) {
  return !core.cities.getCity(0);
}

/**
 * What each building of a selection would cost and whether it can go up:
 * founding a city (City.quoteFounding) or in the player's.
 *
 * @param [looks] {Object[]} a road's, per tile (citybuildings upgradeOf)
 */
export function quoteOf(core, code, tiles, rotation, looks) {
  if (founding(core))
    return Core.City.quoteFounding(core.world, code, tiles, rotation);

  return core.cities
    .getCity(0)
    .buildingService.quoteSelection(code, tiles, rotation, looks);
}

/**
 * Puts code down on each of anchors through host, and says why whatever did
 * not go in was turned down - each reason once, where it first came up;
 * "occupied" only when nothing went in at all.
 *
 * @param codes {number[]} what goes up on each (a type's variant)
 * @param looks {Array<Object|null>} its look (client/compoundbuilding)
 * @param [surfaces] {Array<number[]>} a road's planned surface (Road.plan)
 * @param say {function(number, string)} a reason said over a tile
 * @param [relaid] {function(Object)} a road there laid again in more
 * @param [levels] {Array<number|undefined>} the ground each is on in what
 *        was dug, steps (core/commands build)
 */
export function build(
  core,
  host,
  code,
  anchors,
  rotation,
  codes,
  looks,
  surfaces,
  say,
  relaid,
  levels,
) {
  var messaging = core.messagingService,
    errors = [],
    left = anchors.length,
    i;

  //what the world says as it does them - at once in the page, as their
  //frame is played from a worker (view/host)
  var sub = Events.on(
    messaging,
    Core.MessagingService.events.tileMessage,
    function (sender, message) {
      if (message.type === Core.MessageType.tileError) errors.push(message);
    },
  );

  function built(there, was) {
    if (was !== null && RoadRules.materialOf(there) !== was && relaid)
      relaid(there);

    if (--left === 0) said();
  }

  function said() {
    var seen = {};

    Events.off(messaging, Core.MessagingService.events.tileMessage, sub);

    for (var k = 0; k < errors.length; k++) {
      var reason = errors[k].text;

      if (
        seen[reason] ||
        (reason === ErrorCode.TILE_TAKEN && errors.length < anchors.length)
      )
        continue;

      seen[reason] = true;
      say(errors[k].tile, errorText[reason] || "can't build");
    }
  }

  if (left === 0) return said();

  for (i = 0; i < anchors.length; i++) {
    //a road there, which a road laid in more may pave over
    var there = core.buildingService.get(anchors[i]),
      was =
        there !== null && there.data.classCode === BuildingClassCode.road
          ? RoadRules.materialOf(there)
          : null;

    try {
      host.command(
        {
          type: "build",
          city: 0,
          code: codes[i],
          tile: anchors[i],
          rotation: rotation,
          look: looks[i],
          surface: surfaces ? surfaces[i] : undefined,
          level: levels ? levels[i] : undefined,
        },
        built.bind(null, there, was),
      );
    } catch (e) {
      Events.off(messaging, Core.MessagingService.events.tileMessage, sub);
      throw e;
    }
  }
}

/** A city founded on tile, named: done(city or null). */
export function found(host, tile, name, done) {
  host.command({ type: "found", tile: tile, name: name }, done);
}

/**
 * The building on tile that a tool may act on, and its city - or the error
 * why not (nothing there that can be cleared or replaced).
 *
 * @returns {{building: Object, city: Object, error: number}}
 */
export function target(core, tile) {
  var building = core.buildingService.get(tile),
    city = building !== null ? building.getCity() : null;

  if (!city || building === null || !Replacement.replaceable(building))
    return { building: null, city: null, error: ErrorCode.NOTHING_TO_CLEAR };

  return { building: building, city: city, error: ErrorCode.NONE };
}

/**
 * Clearing the building on tile away (core/city quoteClear, the "clear"
 * command): the command to send, or the error why not.
 *
 * @returns {{error: number, building: Object, command: Object}}
 */
export function clearOf(core, tile) {
  var t = target(core, tile),
    tiles = [],
    quote;

  if (t.error !== ErrorCode.NONE) return t;

  var iter = t.building.occupiedTiles();

  while (!iter.done) tiles.push(TileIterator.next(iter));

  quote = t.city.quoteClear(tiles);
  t.error = quote.error;
  t.command = {
    type: "clear",
    city: t.city.id(),
    tiles: [t.building.tile],
  };

  return t;
}

/** The ground's tiles x, y round tile one way to the next (-x, -y, +x, +y). */
export var WAY_STEPS = [-1, -Terrain.dy, 1, Terrain.dy];

/**
 * The toggles a road is laid with, by what it is laid in (city-sim's icons,
 * by name): off, both ways, one way, one way the other way round.
 */
export var ROAD_TOOLS = [
  {
    material: "gravel",
    off: "gravel",
    two: "gravel-two",
    one: "gravel-one",
    back: "gravel-back",
  },
  {
    material: "cobble",
    off: "cobble",
    two: "cobble-two",
    one: "cobble-one",
    back: "cobble-back",
  },
  {
    material: "asphalt",
    off: "asphalt",
    two: "asphalt-two",
    one: "asphalt-one",
    back: "asphalt-back",
  },
];

/** Which ways a road toggled on again goes next. */
export var NEXT_WAY = { two: "one", one: "back", back: "two" };

/**
 * The way each tile of a one-way road goes, 0..3 for -x, -y, +x, +y
 * (client/road wayOf): from the end nearest where it was started (start),
 * on along the run, each tile the way it is come into; turned (turn odd)
 * or "back", the other way. roadAt(tile) a road there or null.
 */
export function flowOf(tiles, start, turn, way, roadAt) {
  var on = Object.create(null),
    out = Object.create(null),
    first = -1,
    best = Infinity;

  tiles.forEach(function (tile) {
    on[tile] = true;
  });

  function around(tile) {
    return WAY_STEPS.filter(function (step) {
      return on[tile + step] === true;
    }).length;
  }

  //a single tile along +x - or along +y where it carries on a road that
  //runs that way, so that it can be laid, and flipped, along it
  if (tiles.length === 1) {
    var tile = tiles[0],
      alongY =
        (roadAt(tile + Terrain.dy) !== null ||
          roadAt(tile - Terrain.dy) !== null) &&
        roadAt(tile + 1) === null &&
        roadAt(tile - 1) === null;

    out[tile] = ((alongY ? 3 : 2) + turn + (way === "back" ? 2 : 0)) % 4;
    return out;
  }

  tiles.forEach(function (tile) {
    if (around(tile) > 1) return;

    var d =
      start === -1
        ? 0
        : Math.abs(Terrain.extractX(tile) - Terrain.extractX(start)) +
          Math.abs(Terrain.extractY(tile) - Terrain.extractY(start));

    if (d < best) {
      best = d;
      first = tile;
    }
  });

  if (first === -1) first = on[start] === true ? start : tiles[0];

  var queue = [first],
    seen = Object.create(null);

  seen[first] = true;

  for (var head = 0; head < queue.length; head++)
    WAY_STEPS.forEach(function (step, side) {
      var next = queue[head] + step;

      if (on[next] !== true || seen[next] === true) return;

      seen[next] = true;
      out[next] = side;
      if (out[queue[head]] === undefined) out[queue[head]] = side;
      queue.push(next);
    });

  if ((turn % 2 === 1) !== (way === "back"))
    Object.keys(out).forEach(function (tile) {
      out[tile] = (out[tile] + 2) % 4;
    });

  return out;
}

/** A building's data by code (for a tool's footprint). */
export function dataOf(code) {
  return BuildingData[code];
}
