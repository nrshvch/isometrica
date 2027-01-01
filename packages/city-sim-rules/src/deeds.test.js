/**
 * What is done to a city and its world, by value and in full (fixtures/deeds):
 * every command's whole answer and every quote's, above all where several
 * things stand in the way at once - which of them is told -, who hears of it
 * and when it is paid for, and that no question takes a name. Changed and meant
 * to be: the failed test says what to write in fixtures/deedpins.
 */
import { describe, expect, it } from "vitest";
import Events from "shared/events";
import { tileDown } from "isometrica/core/clearing";
import Terrain from "isometrica/core/terrain";
import { useTerragen } from "isometrica/land/index";
import { HILL, at, said, scene, short } from "../fixtures/deeds";
import PINS from "../fixtures/deedpins";

var OAK = 0,
  HALL = 3,
  ROAD = 4,
  PUMP = 11, // two by two
  TREE = 28, // any of its kinds
  TOWER4 = 140, // a tile, four storeys
  BLOCK = 430, // two by two, three storeys
  OFFICE = 1130,
  LODGE = 4011, // a tile
  FARM = 4012, // one by two
  CROFT = 4013, // one by three
  BIG = 4022, // two by two
  PARK = 5022, // two by two, all of it yard
  RICH = 1e8;

function pinned(name, does) {
  it(name, function () {
    expect(does()).toEqual(PINS[name]);
  });
}

// a building put up by hand, as far along as the scene needs it
function quoteOf(s, code, x, y, looks, rotation) {
  return () =>
    s.city.buildings.quoteSelection(
      code,
      [].concat(x).map((x0) => at(x0, y)),
      rotation || 0,
      looks,
    );
}

describe("put up", function () {
  function build(s, code, x, y, more) {
    s.does(
      Object.assign(
        { type: "build", code: code, tile: at(x, y), rotation: 0 },
        more,
      ),
    );
  }

  // each thing in the way taken out of it, the first told first
  pinned("what is in the way of a building, one after another", function () {
    var s = scene(0);

    s.stand(HALL, 20, 0);
    s.stand(FARM, 2, 0);
    s.shut(HALL);
    for (var x of [2, 5]) {
      s.ask("hall at " + x, quoteOf(s, HALL, x, 0));
      build(s, HALL, x, 0);
    }
    s.city.lab.getAvailableBuildings()[HALL] = true;
    s.ask("hall, one is there", quoteOf(s, HALL, 5, 0));
    build(s, HALL, 5, 0);
    s.ask("farm, no money", quoteOf(s, FARM, 5, 0));
    build(s, FARM, 5, 0);
    s.shut(FARM);
    build(s, FARM, 5, 0);
    s.city.lab.getAvailableBuildings()[FARM] = true;
    s.have(4500);
    s.stand(OAK, 9, 0);
    // (planted, it is in nobody's way and on nobody's bill)
    s.ask("farm over a tree", quoteOf(s, FARM, 9, 0));
    s.ask("and two more", quoteOf(s, FARM, [2, 5, 7], 0));
    s.ask("by its type", quoteOf(s, TREE, [5, 7], 0));
    s.have(9000);
    s.ask("two of three", quoteOf(s, "4012", [5, 7, 11], 0));
    s.shut(FARM);
    s.ask("farm, not to be had", quoteOf(s, FARM, [5, 7], 0));
    build(s, FARM, 5, 0);

    return s.lines;
  });

  pinned("a hall offered to a selection once", function () {
    var s = scene(RICH);

    s.ask("halls", quoteOf(s, HALL, [1, 3, 5], 0));
    build(s, HALL, 1, 0);
    s.ask("halls", quoteOf(s, HALL, [3, 5], 0));
    s.does({ type: "clear", tiles: [at(1, 0)] });
    s.ask("halls", quoteOf(s, HALL, [3, 5], 0));

    return s.lines;
  });

  pinned(
    "what is told of a building, a tree and a road, and when",
    function () {
      var s = scene(RICH);

      build(s, "4012", 2, 0, { look: { seen: 1 } });
      build(s, BIG, 4, 0, { rotation: 1, surface: [8, 8, 8, 8] });
      build(s, TREE, 7, 0);
      build(s, FARM, 7, 0);
      build(s, ROAD, 2, 3, {
        look: { material: "gravel", way: 1 },
        surface: [8, 9, 8, 9],
      });
      build(s, HALL, 9, 0);
      s.say("on");
      s.wait(25);
      for (var [x, y] of [
        [2, 0],
        [4, 0],
        [7, 0],
        [2, 3],
      ])
        s.say(s.row(x, y));

      return s.lines;
    },
  );

  // ground never touched: trees and stones of the world's own
  pinned("trees of the world's in the way", function () {
    var s = scene(RICH),
      wild = (t) => s.world.envService.hasScenery(t),
      spots = [];

    for (var x = 70; x < 200 && spots.length < 2; x++)
      for (var y = 0; y < 100 && spots.length < 2; y += 4)
        if (
          [0, 1].every((i) => wild(at(x, y + i))) &&
          s.world.buildingService.test(FARM, at(x, y), 0) === 0
        )
          spots.push([x, y]);

    s.have(9499);
    s.ask("both", () =>
      s.city.buildings.quoteSelection(
        FARM,
        spots.map((o) => at(o[0], o[1])),
        0,
      ),
    );
    build(s, FARM, spots[0][0], spots[0][1]);
    build(s, FARM, spots[1][0], spots[1][1]);
    s.have(RICH);
    build(s, HALL, spots[1][0], spots[1][1]);
    s.say(String(s.world.buildings.get(at(...spots[0])).expense));

    return s.lines;
  });

  pinned("a road laid over another", function () {
    var s = scene(0),
      road = (material, more) => ({
        look: Object.assign({ material: material }, more),
      });

    s.stand(ROAD, 2, 0, { material: "gravel", stop: true, way: 3, other: 1 });
    s.stand(ROAD, 3, 0);
    s.stand(FARM, 4, 0);
    s.shut(ROAD);
    s.ask(
      "not to be had",
      quoteOf(
        s,
        ROAD,
        [2, 3, 4],
        0,
        [1, 2, 3].map(() => road("cobble").look),
      ),
    );
    build(s, ROAD, 2, 0, road("cobble"));
    s.city.lab.getAvailableBuildings()[ROAD] = true;
    s.ask(
      "no money",
      quoteOf(
        s,
        ROAD,
        [2, 3, 4],
        0,
        [1, 2, 3].map(() => road("cobble").look),
      ),
    );
    build(s, ROAD, 2, 0, road("cobble"));
    s.have(RICH);
    // what it is laid in already, less, nothing said, no such thing
    build(s, ROAD, 2, 0, road("gravel"));
    build(s, ROAD, 2, 0);
    build(s, ROAD, 2, 0, road("mud"));
    build(s, ROAD, 3, 0, road("asphalt"));
    build(s, ROAD, 4, 0, road("asphalt"));
    s.ask(
      "over gravel",
      quoteOf(
        s,
        ROAD,
        [2, 3, 4, 6],
        0,
        ["cobble", "asphalt", "asphalt"].map((m) => road(m).look),
      ),
    );
    build(s, ROAD, 2, 0, road("cobble", { way: 1 }));
    s.say(s.row(2, 0));
    build(s, ROAD, 2, 0, road("asphalt"));
    s.say(s.row(2, 0));
    s.say(String(s.world.buildings.get(at(2, 0)).expense));
    // (a type of many kinds is no road)
    build(s, TREE, 2, 0, road("asphalt"));

    return s.lines;
  });
});

describe("cleared", function () {
  function clear(s, ...tiles) {
    tiles = tiles.map((o) => at(o[0], o[1]));
    s.ask("clear", () => s.city.quoteClear(tiles));
    s.does({ type: "clear", tiles: tiles });
  }

  pinned("what there is to clear and the money for it", function () {
    var s = scene(0);

    s.stand(FARM, 2, 0);
    s.stand(ROAD, 4, 0);
    s.stand(OAK, 5, 0);
    clear(s, [2, 1]);
    clear(s, [4, 0]);
    clear(s, [9, 9]);
    clear(s, [9, 9], [2, 0]);
    s.have(500);
    // (a road, and then not the money for the rest)
    clear(s, [4, 0], [2, 0], [5, 0], [4, 0], [5, 0]);
    clear(s, [4, 0], [5, 0]);
    s.have(RICH);
    clear(s, [2, 1], [2, 0]);
    clear(s, [2, 1]);
    clear(s, [2, 1], [4, 0], [9, 9]);

    return s.lines;
  });

  pinned("a building down a tile at a time, and told of", function () {
    var s = scene(RICH);

    s.stand(BIG, 2, 0);
    s.ask("big", () => s.city.quoteClear([at(2, 0), at(3, 1)]));
    clear(s, [3, 1], [2, 0]);
    s.say("on");
    s.wait(9);
    s.say(s.row(2, 0));
    s.say(
      "bare " +
        [0, 2, 3].map((x) => s.world.terrain.bareFor(at(x, 0))).join(" "),
    );
    // asked again with a tile of it down: sent for again, for nothing
    clear(s, [3, 1]);
    s.world.terrain.restartClearing();
    for (var t of s.world.buildings.get(at(2, 0)).tiles())
      delete s.world.terrain.clearing[t];
    s.have(0);
    clear(s, [3, 1]);
    s.wait(30);

    return s.lines;
  });

  // (every tile of it on the bill, and the rest of it alone to clear)
  pinned("a building with a part of it down already", function () {
    var s = scene(RICH);

    s.stand(BIG, 2, 0).down = [at(2, 0)];
    clear(s, [3, 1]);
    clear(s, [3, 1]);

    return s.lines;
  });

  pinned("a site called off", function () {
    var s = scene(RICH);

    for (var x of [2, 5, 8])
      s.does({ type: "build", code: BIG, tile: at(x, 0), rotation: 0 });
    s.have(0);
    clear(s, [3, 1]);
    s.wait(8, true);
    // some of its ground done with: what of it is not
    s.ask("half done", () => s.city.quoteClear([at(5, 0)]));
    clear(s, [5, 0]);
    s.wait(30, true);
    // up by now, and paid for
    clear(s, [8, 0]);
    s.have(RICH);
    clear(s, [8, 0]);
    // being brought down, its ground clear (as if): it does not go up
    s.does({ type: "build", code: BIG, tile: at(12, 0), rotation: 0 });
    s.world.buildings.get(at(12, 0)).demolishing = true;
    for (var tile of s.world.buildings.get(at(12, 0)).tiles())
      delete s.world.terrain.clearing[tile];
    s.world.tick();
    s.say(s.row(12, 0));

    return s.lines;
  });

  // (nobody comes for it: it is done with so long after it was begun)
  pinned("a site called off, its ground by the clock", function () {
    var s = scene(RICH),
      since = () =>
        Object.keys(s.world.terrain.clearing)
          .map((t) => said(+t, "tile") + " " + s.world.terrain.clearing[t])
          .join("; ");

    s.does({ type: "build", code: BIG, tile: at(2, 0), rotation: 0 });
    s.wait(2, true);
    s.say(since());
    clear(s, [2, 0]);
    s.say(since());

    return s.lines;
  });

  pinned("for who has no money written down", function () {
    var s = scene();

    s.does({ type: "build", code: FARM, tile: at(2, 0), rotation: 0 });
    s.stand(FARM, 4, 0);
    s.stand(FARM, 6, 0).demolishing = true;
    s.city.resources.load({});
    clear(s, [2, 0]);
    clear(s, [4, 0]);
    clear(s, [6, 0]);
    s.ask("build", quoteOf(s, FARM, 9, 0));
    s.ask("replace", () => s.city.quoteReplace(at(6, 0), OFFICE, 0));
    s.ask("fill", () => s.city.quoteFill([at(9, 9)]));
    s.say(said(s.city.resources.save()));

    return s.lines;
  });
});

describe("put up in the place of another", function () {
  function replace(s, code, x, y, rotation, look) {
    var tile = at(x, y);

    s.ask(code + " for", () => s.city.quoteReplace(tile, code, rotation || 0));
    s.does({
      type: "replace",
      tile: tile,
      code: code,
      rotation: rotation || 0,
      look: look,
    });
  }

  pinned("what is in the way of a replacement, one after another", function () {
    var s = scene(0);

    s.stand(HALL, 20, 0);
    s.stand(OAK, 1, 0);
    s.stand(ROAD, 3, 0);
    s.stand(FARM, 5, 0);
    s.stand(LODGE, 7, 0);
    s.stand(FARM, 9, 0).demolishing = true;
    s.world.terrain.startClearing(at(9, 0));
    s.world.terrain.startClearing(at(9, 1));
    s.shut(HALL);
    s.shut(OFFICE);
    replace(s, 99999, 1, 0);
    replace(s, 99999, 3, 0);
    replace(s, 99999, 30, 9);
    replace(s, 99999, 5, 1);
    replace(s, ROAD, 5, 1);
    replace(s, BLOCK, 9, 1);
    replace(s, OFFICE, 9, 1);
    replace(s, OFFICE, 5, 1, 1);
    replace(s, OFFICE, 5, 1);
    replace(s, HALL, 7, 0);
    s.city.lab.getAvailableBuildings()[HALL] = true;
    replace(s, HALL, 7, 0);
    // but the hall in its own place
    replace(s, HALL, 20, 0);
    s.have(RICH);
    replace(s, HALL, 20, 0);
    s.ask("halls", quoteOf(s, HALL, [30], 0));

    return s.lines;
  });

  pinned("brought down for it, and up on the same ground", function () {
    var s = scene(5000);

    s.stand(FARM, 5, 0);
    s.stand(FARM, 8, 0);
    replace(s, OFFICE, 5, 0);
    replace(s, CROFT, 5, 1);
    replace(s, "4012", 5, 1, 2, { seen: 2 });
    s.say(said(s.city.saveHead().replacing));
    s.have(0);
    // kept for it, and nothing else goes up there; another put up in its turn
    s.ask("build there", quoteOf(s, LODGE, [5, 6], 0));
    replace(s, FARM, 5, 1);
    s.have(RICH);
    replace(s, OFFICE, 8, 0);
    s.say("on");
    s.wait(12);
    s.say(said(s.city.saveHead().replacing));
    s.say(s.row(5, 0));
    s.say(
      said(
        s.city.buildings
          .getBuildings()
          .map((b) => [b, b.rotation, b.expense, b.look]),
      ),
    );

    return s.lines;
  });

  // (their ground clear at the same moment: the one asked for first goes first)
  pinned("two at once, a hall one of them", function () {
    var s = scene(RICH);

    s.stand(LODGE, 9, 0);
    s.stand(LODGE, 5, 0);
    s.does({ type: "replace", tile: at(9, 0), code: HALL, rotation: 0 });
    s.does({ type: "replace", tile: at(5, 0), code: LODGE, rotation: 0 });
    for (var x of [5, 9]) {
      s.world.terrain.clear(at(x, 0));
      delete s.world.terrain.clearing[at(x, 0)];
    }
    s.say("on");
    s.world.tick();
    s.ask("halls", quoteOf(s, HALL, [20], 0));

    return s.lines;
  });

  // (up as one of its kinds, picked as it is asked for; by its turned size)
  pinned("by its type, and turned", function () {
    var s = scene(RICH);

    for (var x of [1, 3, 5, 7]) {
      s.stand(LODGE, x, 0);
      replace(s, TREE, x, 0);
    }
    s.does({ type: "build", code: FARM, tile: at(10, 0), rotation: 1 });
    s.wait(30, true);
    replace(s, OFFICE, 10, 0);
    replace(s, OFFICE, 11, 0, 1);
    s.say(said(s.city.saveHead().replacing));
    s.wait(20, true);
    for (x of [1, 3, 5, 7]) s.say(s.row(x, 0));

    return s.lines;
  });

  // (ground done with that nobody told of: whoever asks next, it goes up)
  pinned("up as another is asked for", function () {
    var s = scene(RICH);

    s.stand(LODGE, 5, 0);
    s.stand(LODGE, 9, 0);
    replace(s, LODGE, 5, 0);
    s.world.terrain.clear(at(5, 0));
    delete s.world.terrain.clearing[at(5, 0)];
    replace(s, LODGE, 9, 0);

    return s.lines;
  });

  // (a site called off is free to clear, and gone at once)
  pinned("of a site, called off", function () {
    var s = scene(RICH);

    s.does({ type: "build", code: BIG, tile: at(5, 0), rotation: 0 });
    replace(s, PUMP, 6, 1);
    // it waits for the ground the bulldozers are at
    s.ask("there", quoteOf(s, BIG, 5, 0));
    s.wait(14);

    return s.lines;
  });
});

describe("a storey more", function () {
  function upgrade(s, x, y) {
    s.ask("upgrade", () => s.city.quoteUpgrade(at(x, y)));
    s.does({ type: "upgrade", tile: at(x, y) });
  }

  pinned("what is in the way of a storey more, one after another", function () {
    var s = scene(0);

    s.stand(FARM, 1, 0);
    s.stand(OFFICE, 3, 0);
    s.stand(OFFICE, 5, 0).level = 10;
    s.stand(OFFICE, 7, 0).level = 10;
    s.stand(OFFICE, 9, 0);
    s.stand(OFFICE, 11, 0);
    s.stand(OFFICE, 13, 0).level = 9;
    s.world.buildings.get(at(5, 0)).demolishing = true;
    s.world.buildings.get(at(9, 0)).demolishing = true;
    s.does({ type: "fire", tile: at(7, 0) });
    s.does({ type: "fire", tile: at(11, 0) });
    s.does({ type: "build", code: OFFICE, tile: at(15, 0), rotation: 0 });
    for (var x of [0, 1, 3, 5, 7, 9, 11, 13]) upgrade(s, x, 0);
    s.have(RICH);
    s.does({ type: "build", code: OFFICE, tile: at(15, 0), rotation: 0 });
    for (x of [3, 3, 13, 15]) upgrade(s, x, 1);
    s.wait(80);
    upgrade(s, 13, 0);
    upgrade(s, 3, 0);
    s.say(s.row(3, 0));
    s.wait(10, true);
    s.say(s.row(3, 0));

    return s.lines;
  });
});

// raised, lowered or pulled: quoted, and done
function shape(s, tiles, direction, moves) {
  tiles = tiles.map((o) => at(o[0], o[1]));
  s.ask("shape", () => s.city.quoteTerraform(tiles, direction, moves));
  s.does({
    type: "terraform",
    tiles: tiles,
    direction: direction,
    moves: moves,
  });
}

describe("the ground", function () {
  pinned(
    "what is in the way of the ground moved, one after another",
    function () {
      var s = scene(0);

      s.stand(FARM, 2, 0);
      s.stand(BIG, 4, 0);
      s.world.terrain.startClearing(at(7, 0));
      s.world.buildings.reserve([at(9, 0)]);
      // further than there is room to
      shape(s, [[2, 0]], 1, [{ by: 400 }]);
      // on buildings, one being cleared further on, and before
      shape(
        s,
        [
          [2, 0],
          [4, 1],
        ],
        1,
      );
      shape(
        s,
        [
          [2, 0],
          [4, 0],
          [7, 0],
        ],
        1,
      );
      shape(s, [[7, 0]], 1);
      shape(s, [[9, 0]], -1);
      shape(s, [[12, 0]], 1);
      // pulled: round what is in the way, and all of it in the way
      shape(
        s,
        [
          [2, 0],
          [7, 0],
        ],
        0,
        [{ by: 1 }],
      );
      shape(s, [[7, 0]], 0, [{ by: 1 }]);
      shape(s, [[9, 0]], 0, [{ by: 1 }]);
      shape(
        s,
        [
          [9, 0],
          [10, 0],
        ],
        0,
        [{ by: 1 }],
      );
      shape(s, [[12, 0]], 0, [{ by: 1 }]);

      return s.lines;
    },
  );

  pinned("moved, and what stood on it stays or goes", function () {
    var s = scene(RICH);

    s.road(0, 0, 6);
    s.stand(FARM, 2, 1);
    s.stand(OAK, 9, 0);
    s.stand(OAK, 10, 0);
    // a step down: a road and a house on it stay, on a step of concrete
    shape(s, [[2, 1]], -1);
    shape(s, [[2, 1]], -1);
    shape(s, [[9, 0]], 1);
    shape(s, [[10, 0]], 0, [{ by: 2, corner: 1 }]);
    shape(
      s,
      [
        [5, 1],
        [6, 1],
      ],
      0,
      [{ by: 3 }, { by: -1, corner: 2, sharp: true }],
    );
    s.say(s.row(2, 1));
    s.say(s.row(2, 0));

    return s.lines;
  });

  // (ground nobody has touched is cleared as it moves, but for what stays)
  pinned("moved for the first time, a house on it", function () {
    var s = scene(RICH),
      found = null;

    for (var x = 70; x < 300 && !found; x++)
      for (var y = 0; y < 100 && !found; y++)
        if (
          s.world.buildingService.test(FARM, at(x, y), 0) === 0 &&
          s.city.quoteTerraform([at(x, y)], -1).error === 0
        )
          found = [x, y];
    s.stand(FARM, ...found);
    shape(s, [found], -1);

    return s.lines;
  });

  // (the plain's edge down to the world's own ground, the sea it may be in)
  pinned("trees of the world's on it, and water", function () {
    var s = scene(RICH),
      wild = null,
      wet = null;

    for (var x = 70; x < 600 && !(wild && wet); x++)
      for (var y = 0; y < 200; y += 3) {
        if (!wild && s.world.envService.hasScenery(at(x, y))) wild = [x, y];
        if (
          !wet &&
          s.world.terrain.getTerrainType(at(x, y)) === 0 &&
          s.world.terrain.getTerrainType(at(x + 2, y)) !== 0
        )
          wet = [x, y];
      }

    for (var tile of [wild, wet]) {
      for (var by of [1, -1]) {
        s.ask("a step", () => s.city.quoteTerraform([at(...tile)], by));
        s.ask("two", () =>
          s.city.quoteTerraform([at(...tile)], 0, [{ by: by * 2 }]),
        );
      }
      shape(s, [tile], 1);
    }

    return s.lines.filter((l) => !/ (cleared|ended) /.test(l));
  });
});

describe("under the hill", function () {
  var FLOOR = 8;

  function dug(money) {
    var s = scene(RICH),
      cells = (x, y) =>
        s.world.terrain.hollows.under(at(x, y)).map((o) => o.cell);

    function dig(...tiles) {
      var blocks = tiles.map((o) => [at(HILL + o[0], o[1]), o[2] || FLOOR]);

      s.ask("dig", () => s.city.quoteDig(blocks));
      s.does({ type: "dig", blocks: blocks });
    }

    s.does({
      type: "dig",
      blocks: [3, 4, 5].flatMap((x) =>
        [0, 1].map((y) => [at(HILL + x, y), FLOOR]),
      ),
    });
    s.have(money);

    return Object.assign(s, {
      dig: dig,
      cell: (x, y) => cells(HILL + x, y)[0],
    });
  }

  pinned("dug, its floor moved, its ceiling raised and filled", function () {
    var s = dug(0);

    function taller(...cells) {
      s.ask("taller", () => s.city.quoteDig([], cells));
      s.does({ type: "dig", taller: cells });
    }
    function fill(...cells) {
      s.ask("fill", () => s.city.quoteFill(cells));
      s.does({ type: "fill", cells: cells });
    }
    function shift(by, ...cells) {
      s.ask("shift", () => s.city.quoteTerraform(cells, by));
      s.does({ type: "terraform", tiles: cells, direction: by });
    }

    // nothing to, before anything else there is
    s.dig();
    s.dig([3, 0]);
    fill(at(1, 0));
    taller(at(1, 0));
    shift(0, s.cell(3, 0));
    // no money
    s.dig([6, 0], [7, 0]);
    fill(s.cell(3, 0));
    shift(1, s.cell(3, 0));
    taller(s.cell(3, 0));
    // too thin, out of the hill
    s.dig([6, 0, FLOOR + 4]);
    s.dig([6, 0, 36]);
    s.dig([-3, 0, 7]);
    // something stands there; being cleared; kept for something
    s.does({
      type: "build",
      code: LODGE,
      tile: s.cell(4, 0),
      rotation: 0,
    });
    s.have(RICH);
    s.does({
      type: "build",
      code: FARM,
      tile: s.cell(4, 0),
      rotation: 0,
    });
    s.have(0);
    fill(s.cell(3, 0), s.cell(4, 1));
    shift(1, s.cell(4, 0));
    s.wait(30, true);
    s.world.terrain.startClearing(s.cell(3, 0));
    s.world.buildings.reserve([s.cell(5, 0)]);
    fill(s.cell(3, 0), s.cell(4, 1));
    fill(s.cell(3, 0));
    fill(s.cell(5, 0));
    s.world.buildings.release([s.cell(5, 0)]);
    s.world.terrain.endClearing(s.cell(3, 0));
    // and done
    s.have(RICH);
    s.dig([6, 0], [7, 0], [3, 0]);
    shift(-1, s.cell(7, 0), s.cell(6, 0));
    taller(s.cell(3, 0));
    fill(s.cell(7, 0), s.cell(7, 0));
    // the ground over it, and the building's ground under it
    for (var i = 0; i < 2; i++)
      s.ask("over it", () =>
        s.city.quoteTerraform([at(HILL + 4, 0)], 0, [{ by: [-20, -26][i] }]),
      );
    s.ask("over it", () => s.city.quoteTerraform([at(HILL + 4, 0)], -1));
    // a step of rock over one, and a house on it
    s.dig([9, 0, 33]);
    s.stand(LODGE, HILL + 9, 0);
    s.ask("over it", () => s.city.quoteTerraform([at(HILL + 9, 0)], -1));

    return s.lines;
  });

  // (a hollow is seven steps high)
  pinned("no higher than there is room for", function () {
    var s = dug(RICH),
      replace = (code) =>
        s.ask(code + " for", () => s.city.quoteReplace(s.cell(3, 0), code, 0)),
      upgrade = () => s.ask("upgrade", () => s.city.quoteUpgrade(s.cell(5, 0))),
      build = (code, x) =>
        s.does({ type: "build", code: code, tile: s.cell(x, 0), rotation: 0 });

    s.ask("block", () =>
      s.city.buildings.quoteSelection(BLOCK, [s.cell(3, 0)], 0),
    );
    build(BLOCK, 3);
    build(PUMP, 3);
    build(TOWER4, 5);
    s.wait(200, true);
    // (a floor raised under it since, as if)
    s.world.buildings.get(s.cell(5, 0)).surface = [12, 12, 12, 12];
    s.stand(HALL, 1, 0);
    s.ask("hall for", () => s.city.quoteReplace(s.cell(5, 0), HALL, 0));
    s.world.terrain.clear(at(1, 0));
    s.ask("hall for", () => s.city.quoteReplace(s.cell(5, 0), HALL, 0));
    s.world.buildings.get(s.cell(5, 0)).surface = [8, 8, 8, 8];
    for (var taller = 0; taller < 2; taller++) {
      s.have(0);
      replace(BLOCK);
      replace(BIG);
      upgrade();
      s.does({ type: "upgrade", tile: s.cell(5, 0) });
      s.have(RICH);
      replace(BLOCK);
      upgrade();
      s.shut(BLOCK);
      replace(BLOCK);
      s.city.lab.getAvailableBuildings()[BLOCK] = true;
      if (!taller)
        s.does({
          type: "dig",
          taller: [3, 4, 5].flatMap((x) => [0, 1].map((y) => s.cell(x, y))),
        });
    }

    return s.lines;
  });
});

describe("fire, a blast, a fall", function () {
  // what stands round there, and how it is
  function round(s) {
    return s.city.buildings
      .getBuildings()
      .map((b) =>
        s.row(
          Terrain.extractX(b.tile) - Terrain.extractX(at(0, 0)),
          Terrain.extractY(b.tile) - Terrain.extractY(at(0, 0)),
        ),
      );
  }

  pinned("set on fire, and what cannot be", function () {
    var s = scene(0),
      fire = (x, y) => s.does({ type: "fire", tile: at(x, y) });

    s.stand(OAK, 1, 0);
    s.stand(ROAD, 2, 0);
    s.stand(FARM, 3, 0);
    s.stand(FARM, 5, 0).demolishing = true;
    s.have(4500);
    s.does({ type: "build", code: FARM, tile: at(7, 0), rotation: 0 });
    for (var x of [0, 1, 2, 5, 7, 3, 3]) fire(x, 0);
    s.say(s.row(3, 0));
    s.wait(90, true);
    s.say(said(s.world.buildings.get(at(3, 0)).getState()));
    fire(3, 1);

    return s.lines;
  });

  // a house every tile further off, four ways
  pinned("a blast by how far off it is", function () {
    var s = scene(0);

    s.stand(BLOCK, 0, 0);
    for (var d = 1; d <= 5; d++) {
      s.stand(FARM, 1 + d, -4 + 2 * d);
      s.stand(BLOCK, -1 - d, -5 + 2 * d);
      s.stand(OFFICE, 2 * d - 5, 1 + d);
    }
    s.does({ type: "explode", tile: at(1, 1) });

    return s.lines.concat(round(s));
  });

  pinned("a blast, and what it does not bring down as the rest", function () {
    var s = scene(0);

    s.stand(ROAD, 1, 2);
    s.stand(OAK, 2, 2);
    s.stand(BIG, 0, 0, { seen: 1 });
    s.stand(FARM, 3, 0).demolishing = true;
    // burnt down by then, one near and one further
    s.stand(OFFICE, -3, 0);
    s.stand(OFFICE, 5, 0);
    s.stand(OFFICE, 6, 0);
    s.does({ type: "fire", tile: at(-3, 0) });
    s.does({ type: "fire", tile: at(5, 0) });
    s.does({ type: "fire", tile: at(6, 0) });
    s.wait(90, true);
    s.stand(PARK, 0, -3);
    s.stand(PARK, 0, -6);
    s.does({ type: "build", code: BIG, tile: at(-3, 3), rotation: 0 });
    s.have(50000);
    s.does({ type: "build", code: BIG, tile: at(-3, 3), rotation: 0 });
    s.world.buildings.get(at(5, 0)).level = 5;
    for (var x of [1, 2, 3, 20]) s.does({ type: "explode", tile: at(x, 2) });
    s.does({ type: "explode", tile: at(3, 0) });
    s.does({ type: "explode", tile: at(1, 1) });
    // and once more, off what is left
    s.does({ type: "explode", tile: at(5, 0) });

    return s.lines.concat(round(s));
  });

  // (the yards as whoever draws them knows: here a half of each)
  pinned("a blast, the yards told", function () {
    var s = scene(0),
      yards = [];

    for (var x = -6; x <= 8; x++)
      for (var y = -6; y <= 8; y++) if (x % 2 === 0) yards.push(at(x, y));
    s.stand(BIG, 0, 0);
    s.stand(BLOCK, 3, 0).level = 4;
    s.stand(BLOCK, 0, 3);
    s.stand(BLOCK, -5, 0);
    s.stand(LODGE, -2, 2);
    s.stand(BLOCK, 4, 3);
    s.does({ type: "explode", tile: at(0, 0), yards: yards });
    s.does({ type: "explode", tile: at(-5, 0), yards: [] });

    return s.lines.concat(round(s));
  });

  // (nothing of its yard there yet to wreck)
  pinned("a site blown up, its yard told", function () {
    var s = scene(RICH);

    s.does({ type: "build", code: BIG, tile: at(1, 0), rotation: 0 });
    s.stand(BIG, 20, 0);
    for (var x of [1, 20])
      s.does({ type: "explode", tile: at(x, 1), yards: [at(x, 0), at(x, 1)] });

    return s.lines.concat(round(s));
  });

  pinned("a blast among trees", function () {
    var s = scene(0);

    for (var x = -3; x <= 3; x++)
      for (var y = -3; y <= 3; y++) if (x || y) s.stand(OAK, x, y);
    s.stand(LODGE, 0, 0);
    s.stand(31, 2, 0);
    s.does({ type: "explode", tile: at(0, 0) });

    return s.lines.slice(0, 1).concat(round(s), s.world.named + " named");
  });

  pinned("a blast among trees of the world's", function () {
    var s = scene(0),
      found = null;

    for (var x = 70; x < 300 && !found; x++)
      for (var y = 0; y < 100 && !found; y++)
        if (
          [-1, 0, 1].filter((i) =>
            s.world.envService.hasScenery(at(x + i, y + 1)),
          ).length > 1 &&
          s.world.buildingService.test(FARM, at(x, y), 0) === 0
        )
          found = [x, y];
    s.stand(FARM, ...found);
    s.does({ type: "explode", tile: at(...found) });

    return s.lines;
  });

  // (what is down is hit no more; a shell, by its yard alone in reach, falls)
  pinned("a blast by what is down, and a shell behind its yard", function () {
    var s = scene(0);

    s.stand(LODGE, 0, 0);
    s.stand(BIG, 3, 0);
    for (var x of [-5, 4]) s.stand(BIG, x, 4);
    for (x of [-5, 4]) s.does({ type: "fire", tile: at(x, 4) });
    s.wait(90, true);
    s.stand(BIG, 0, 3);
    s.world.buildings.get(at(0, 3)).down = [at(0, 3)];
    s.world.buildings.get(at(3, 0)).down = [at(3, 0), at(3, 1)];
    s.world.buildings.get(at(-5, 4)).yards = [at(-4, 4), at(-4, 5)];
    s.world.buildings.get(at(4, 4)).yards = [at(4, 4), at(5, 4)];
    s.does({ type: "explode", tile: at(0, 0) });

    return s.lines.concat(round(s));
  });

  // (a heap of rubble is no tree to go over)
  pinned("a blast by a tree turned round, and by rubble", function () {
    var s = scene(RICH);

    s.does({ type: "build", code: 1, tile: at(2, 0), rotation: 3 });
    s.stand(6901, 0, 1, { pile: 3 });
    s.stand(LODGE, 0, 0);
    s.does({ type: "explode", tile: at(0, 0) });

    return s.lines.concat(round(s));
  });

  // both chances of it, and what is told before and after
  pinned("one that falls by itself", function () {
    var s = scene(0);

    s.stand(BIG, 1, 0, { seen: 1 }).health = 0;
    s.stand(BLOCK, 4, 0).health = 0;
    s.stand(FARM, 7, 0).health = 10;
    s.stand(FARM, 9, 0).health = 20;
    s.stand(OFFICE, 11, 0).health = 49;
    s.world.buildings.get(at(1, 0)).yards = [at(2, 1)];
    s.world.buildings.get(at(4, 0)).down = [at(4, 0)];
    for (var i = 0; i < 150; i++) {
      var n = s.lines.length;

      s.wait(1);
      if (s.lines.length > n) s.lines.splice(n, 0, "after " + (i + 1));
    }

    return s.lines.concat(round(s));
  });

  // gutted to a frame, some hours after
  pinned("one that falls long burnt", function () {
    var s = scene(0);

    for (var x = 0; x < 8; x++) {
      s.stand(OFFICE, x * 2, 0);
      s.world.buildings.get(at(x * 2, 0)).ignite(s.world.time.now);
    }
    s.world.buildings.get(at(2, 0)).demolishing = true;
    for (var i = 0; i < 400; i++) {
      var n = s.lines.length;

      s.wait(1);
      if (s.lines.length > n) s.lines.splice(n, 0, "after " + (i + 1));
    }

    return s.lines.concat(round(s));
  });
});

// (the price floats up over it as it is told of)
it("what a building cost is on it by the time it is told of", function () {
  var s = scene(RICH),
    b = s.world.buildings,
    told = [];

  Events.on(b, b.events.buildingBuilt, (sender, site) =>
    told.push(short(site) + " " + site.expense),
  );
  for (var [code, x] of [
    [FARM, 1],
    [HALL, 3],
    [ROAD, 5],
  ])
    s.does({ type: "build", code: code, tile: at(x, 0), rotation: 0 });
  expect(told).toEqual(["4012@1,0 4500", "3@3,0 0", "4@5,0 1000"]);
});

it("a tile down is down once, and the building's region told of", function () {
  var s = scene(RICH),
    world = s.world,
    touch = world.touch,
    touched = [],
    b = s.stand(FARM, 1, 0);

  s.does({ type: "clear", tiles: [at(1, 0)] });
  world.touch = function (tile) {
    touched.push(tile);
    touch.call(world, tile);
  };
  tileDown(world, at(1, 1));
  tileDown(world, at(1, 1));
  expect(b.down).toEqual([at(1, 1)]);
  // (the building's, the ground's, the building's state)
  expect(touched).toEqual([at(1, 0), at(1, 1), at(1, 0)]);
  tileDown(world, at(1, 0));
  tileDown(world, at(1, 0));
  expect(world.buildings.get(at(1, 1))).toBe(null);
  // (of ground bare by then nothing is down)
  expect(b.down).toEqual([at(1, 1), at(1, 0)]);
});

it("a word nobody knows throws", function () {
  var s = scene(0);

  ["", "raze", undefined].forEach((type) => s.does({ type: type }));
  s.does({ type: "look", tile: at(1, 1), look: { seen: 1 } });
  s.stand(ROAD, 1, 1);
  s.does({ type: "look", tile: at(1, 1), look: { stop: true } });
  s.say(s.row(1, 1));
  s.does({ type: "release", name: 5 });
  expect(s.lines).toEqual(PINS.words);
  expect(() => s.world.command()).toThrow("No such command: undefined");
});

// on the ground players stand on, whose rock walls are made of (and so the last
// of these): a wall pulled up, the scree it gets, none under what stands there
pinned("pulled up into a wall", function () {
  useTerragen();

  var s = scene(RICH),
    wall = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((y) => [
      [10, y],
      [11, y],
    ]),
    lean = () =>
      s.world.terrain
        .save()
        .lean.map((o) => said(o[0], "tile") + " " + o.slice(1).join("/"))
        .join("; ");

  shape(s, wall, 0, [{ by: 14, sharp: true }]);
  s.say(lean());
  s.stand(LODGE, 9, 7);
  s.world.terrain.startClearing(at(9, 5));
  s.world.buildings.reserve([at(12, 5)]);
  shape(s, wall, 0, [{ by: 1, sharp: true }]);
  s.say(lean());

  return s.lines;
});
