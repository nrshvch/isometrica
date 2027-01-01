/**
 * A player that does whatever comes to hand, drawn from a seed: everything a
 * screen asks of a city and every command of a world, good and bad, rich and
 * poor - what towns.js's plans do not think of. For src/player.test.js.
 */
import Data from "isometrica/data/buildings";
import Terrain from "isometrica/core/terrain";
import Replacement from "isometrica/core/replacement";
import { SECOND, moneyOf, opened } from "./play.js";
import { booksOf } from "./towns.js";
import { citiesOf } from "../src/world.js";

var codes = Object.keys(Data).map(Number),
  ROAD = 4,
  MATERIALS = [undefined, "gravel", "cobble", "asphalt"];

// what a turn was told, in words; a building in it by its name alone: it holds the world
function told(what) {
  if (typeof what === "string") return what;

  return JSON.stringify(what, (k, v) =>
    v && typeof v === "object" && v.buildingCode !== undefined && v.world
      ? "b" + v.id
      : v instanceof Set
        ? Array.from(v)
        : v,
  );
}

/**
 * @param save {Object} the town it has
 * @param seconds {number}
 * @param each {function(string)} told what it asked and was told, and after
 *        every second all the city's books
 * @returns {Logic} the world at the end: saved and opened again on the way
 */
export function playAtRandom(save, seconds, each) {
  var log = console.log;

  // (the world says there what it refuses to build)
  console.log = function () {};
  try {
    return played(save, seconds, each);
  } finally {
    console.log = log;
  }
}

function played(save, seconds, each) {
  var world = opened(save),
    drawn = 0,
    any = (n) => Math.floor(world.chance(7, 7, drawn++) * n),
    one = (list) => list[any(list.length)],
    city;

  function near() {
    return Terrain.off(city.tile(), any(50) - 25, any(50) - 25);
  }
  function byRoad() {
    var roads = city.roads.networkTiles();

    return roads.length === 0
      ? near()
      : Terrain.off(one(roads), any(5) - 2, any(5) - 2);
  }
  // mostly something to do anything with: not a road, nor a tree
  function standing() {
    var list = city.buildings.getBuildings(),
      real = list.filter(Replacement.replaceable);

    return one(real.length > 0 && any(8) ? real : list);
  }
  function does(command) {
    var had = moneyOf(city),
      answer = told(world.command(command));

    return command.type + " " + answer + " paid " + (had - moneyOf(city));
  }

  var turns = [
    function build() {
      var code = one(codes),
        rotation = any(4),
        tile = byRoad();

      for (var i = 0; i < 20; i++)
        if (world.buildingService.test(code, tile, rotation) !== 0)
          tile = byRoad();

      return [
        city.buildings.quoteSelection(
          code,
          [tile, Terrain.off(tile, 2, 0), Terrain.off(tile, 0, 3)],
          rotation,
        ),
        does({ type: "build", code, tile, rotation }),
        expense(tile),
      ];
    },
    function road() {
      var from = byRoad(),
        along = any(2),
        material = one(MATERIALS),
        look = material && { material },
        tiles = [0, 1, 2, 3].map((i) =>
          Terrain.off(from, along ? i : 0, along ? 0 : i),
        );

      return [
        city.buildings.quoteSelection(
          ROAD,
          tiles,
          0,
          tiles.map(() => look),
        ),
      ].concat(
        tiles.map((tile) =>
          does({ type: "build", code: ROAD, tile, rotation: 0, look }),
        ),
      );
    },
    function clear() {
      var b = standing(),
        tiles = any(3)
          ? [b.tile, Terrain.off(b.tile, 1, 0), near(), b.tile]
          : [near(), near(), near()];

      return [
        city.quoteClear(tiles),
        does({ type: "clear", tiles: tiles.slice(0, 1 + any(4)) }),
        city.quoteClear(tiles),
      ];
    },
    function replace() {
      var b = standing(),
        alike = codes.filter(
          (code) =>
            Data[code].sizeX === b.data.sizeX &&
            Data[code].sizeY === b.data.sizeY,
        ),
        code = one(alike);

      return [
        city.quoteReplace(b.tile, code, b.rotation),
        does({ type: "replace", tile: b.tile, code, rotation: b.rotation }),
        city.quoteReplace(b.tile, code, b.rotation),
      ];
    },
    function upgrade() {
      var can = city.buildings.getBuildings().filter((b) => b.level > 0),
        b = can.length && any(8) ? one(can) : standing();

      return [
        city.quoteUpgrade(b.tile),
        does({ type: "upgrade", tile: b.tile }),
        city.quoteUpgrade(b.tile),
      ];
    },
    function shape() {
      var tile = any(2) ? near() : byRoad(),
        tiles = [tile, Terrain.off(tile, 1, 0), Terrain.off(tile, 0, 1)],
        direction = any(2) ? 1 : -1,
        moves = any(2) ? [{ by: any(9) - 4, corner: any(6) - 1 }] : undefined,
        quote = city.quoteTerraform(tiles, direction, moves);

      return [
        [quote.error, quote.tile, quote.cost],
        does({ type: "terraform", tiles, direction, moves }),
      ];
    },
    function dig() {
      var block = [near(), any(3)];

      return [
        city.quoteDig([block]).error,
        does({ type: "dig", blocks: [block] }),
      ];
    },
    function harm() {
      return [
        does({ type: any(3) ? "fire" : "explode", tile: standing().tile }),
      ];
    },
  ];

  function expense(tile) {
    var b = world.buildings.get(tile);

    return b && b.expense;
  }

  for (var s = 0; s < seconds; s++) {
    city = citiesOf(world).getCities()[0];
    if (any(4) === 0) {
      var turn = one(turns);

      each(s + " " + turn.name + " " + turn().map(told).join(" "));
    }
    // now money for anything, now hardly any
    var c = any(40);

    if (c < 2) city.resources.addMoney(3e6);
    if (c === 2)
      city.resources.subMoney(Math.max(0, moneyOf(city) - any(20000)));
    world.advance(SECOND);
    each(booksOf(city).all);
    if (s % 400 === 399) {
      var kept = world.persistence.snapshot();

      world.pause();
      world = opened(kept);
      each(told(world.persistence.snapshot().city));
    }
  }

  return world;
}
