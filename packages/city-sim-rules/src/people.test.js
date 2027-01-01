/**
 * Who lives where, where towns.test.js does not come: put back out of a save
 * of any age, leaving a town nobody likes, what the saves by region are told of
 * it; and the laboratory. Asked of a city and its save, never of where it is
 * kept.
 */
import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import TileParam from "isometrica/core/world/tileparam";
import {
  SECOND,
  founded,
  moneyOf,
  newWorld,
  opened,
  stand,
} from "../fixtures/play";
import { citiesOf } from "./world";

var ROAD = 4,
  SHOP = 3312, // twenty jobs, by a lane
  FARM = 4012, // five beds, no jobs needed
  TOWN = 4112, // eight, for who has work
  SPOT = Terrain.convertToIndex(48 * 600, 48 * 700),
  // (further down the map a tile is a number below nothing: SPOT is)
  at = (x, y) => Terrain.off(SPOT, x, y);

// a street with n farmsteads on it, the first the furthest along it
function street(n) {
  var world = newWorld(),
    homes = [];

  world.persistence.open("economy00005");

  var city = founded(world, SPOT);

  for (var x = 0; x < 2 * n + 4; x++) stand(city, ROAD, at(x, 0));
  for (x = n - 1; x >= 0; x--) homes.push(stand(city, FARM, at(x * 2, 1)));

  return { world, city, homes };
}

function live(city, homes, each, joining) {
  city.population.load({
    residents: Object.fromEntries(homes.map((b, i) => [b.tile, each[i]])),
    joining: joining || 0,
  });
}

function saved(world) {
  return JSON.parse(JSON.stringify(world.persistence.snapshot()));
}

var cityOf = (world) => citiesOf(world).getCities()[0],
  houses = (city) =>
    city.buildings.getBuildings().filter((b) => b.buildingCode === FARM),
  who = (city) => houses(city).map((b) => city.population.getResidents(b));

describe("people out of a save", function () {
  it("are written down by the tile, as the map goes, not as their houses went up", function () {
    var { city, homes } = street(4);

    // (two rows, either side of where a tile turns below nothing)
    homes.push(
      stand(city, FARM, Terrain.convertToIndex(48 * 600, 32000)),
      stand(city, FARM, Terrain.convertToIndex(48 * 600, 31000)),
    );
    live(city, homes, [1, 2, 3, 4, 5, 1]);

    var written = JSON.stringify(city.population.save());

    expect(Object.values(city.population.save().residents)).toEqual([
      1, 5, 4, 3, 2, 1,
    ]);
    expect(written).toBe(
      JSON.stringify({
        residents: Object.fromEntries(
          [5, 4, 3, 2, 1, 0].map((i) => [homes[i].tile, [1, 2, 3, 4, 5, 1][i]]),
        ),
        joining: 0,
      }),
    );
  });

  it("of when only their number was kept fill the oldest houses first", function () {
    var { world } = street(4),
      data = saved(world),
      with_ = (n) =>
        who(
          cityOf(
            opened(
              Object.assign({}, data, {
                city: Object.assign({}, data.city, { population: n }),
              }),
            ),
          ),
        );

    expect([0, 1, 7.9, 12, 1000, -3].map(with_)).toEqual([
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [5, 2, 0, 0],
      [5, 5, 2, 0],
      [5, 5, 5, 5],
      [0, 0, 0, 0],
    ]);
  });

  it("come with who was on the way, in or out", function () {
    var { city, homes } = street(2);

    [0.25, -0.75, 0].forEach(function (joining) {
      live(city, homes, [1, 1], joining);
      expect(city.population.getJoining()).toBe(joining);
      expect(city.population.save().joining).toBe(joining);
    });
  });

  it("come whole, and none where the save has less than one", function () {
    var { city, homes } = street(5);

    live(city, homes, [2.9, 0.9, -3, "no", 7.5]);
    expect(homes.map((b) => city.population.getResidents(b))).toEqual([
      2, 0, 0, 0, 5,
    ]);
    expect(city.population.getPopulation()).toBe(7);
    expect(Object.values(city.population.save().residents)).toEqual([5, 2]);
  });

  it("come with nobody on the way where the save has no number of them", function () {
    var { world, city, homes } = street(1),
      residents = { [homes[0].tile]: 2 };

    [undefined, NaN, Infinity].forEach(function (joining) {
      city.population.load({ residents: residents, joining: 0.5 });
      city.population.load({ residents: residents, joining: joining });
      expect(city.population.getJoining()).toBe(0);
    });
    // (and they go on coming)
    for (var i = 0; i < 20; i++) world.advance(SECOND);
    expect(who(city)).toEqual([5]);
  });

  // (asked before anything else has counted it: no tick since)
  it("have the room their houses have at once", function () {
    var { world, city, homes } = street(4);

    live(city, homes, [1, 2, 3, 4]);

    var people = cityOf(opened(saved(world))).population;

    expect(people.getCapacity()).toBe(20);
    expect(people.getPopulation()).toBe(10);
  });

  it("are at work at once", function () {
    var { city, homes } = street(4),
      shop = stand(city, SHOP, at(8, 1));

    stand(city, 11, at(8, -2));
    live(city, homes, [5, 5, 0, 0]);
    expect([city.jobs.getFilled(), city.jobs.getWorkers(shop)]).toEqual([
      10, 10,
    ]);
    // (the same tick still)
    live(city, homes, [5, 5, 5, 3]);
    expect([city.jobs.getFilled(), city.jobs.getWorkers(shop)]).toEqual([
      18, 18,
    ]);
  });
});

describe("a town nobody likes", function () {
  // the ground of all of it fouled, so that it is a tenth as green as it was
  function foul(world, city) {
    var tiles = {};

    city.buildings.getBuildings().forEach(function (b) {
      tiles[b.tile] = { [TileParam.Ecology]: -90 };
    });
    world.tileParams.add("foul", tiles);
  }

  it("is left by a hundredth of it a tick at most, out of its newest houses", function () {
    var { world, city, homes } = street(40),
      left = [];

    live(
      city,
      homes,
      homes.map(() => 5),
    );
    foul(world, city);
    for (var i = 0; i < 6; i++) {
      world.advance(SECOND);
      left.push(
        city.population.getPopulation() +
          " " +
          city.population.getJoining().toFixed(3),
      );
    }
    expect(left).toEqual([
      "199 -0.600",
      "197 -0.192",
      "196 -0.768",
      "194 -0.336",
      "193 -0.888",
      "191 -0.432",
    ]);
    expect(who(city)).toEqual(homes.map((b, i) => [1, 0][i - 38] ?? 5));
  });

  // (the newest of its houses, and not the city's: one a tick goes, as from
  // any house with no room, and none for what the town is like)
  it("keeps who lives cut off from it", function () {
    var { world, city, homes } = street(40),
      apart = stand(city, FARM, at(150, 1)),
      left = [];

    live(city, homes.concat(apart), homes.map(() => 5).concat(5));
    foul(world, city);
    for (var i = 0; i < 4; i++) {
      world.advance(SECOND);
      left.push(
        city.population.getResidents(apart) +
          " of " +
          city.population.getPopulation(),
      );
    }
    expect(left).toEqual(["4 of 199", "3 of 197", "2 of 196", "1 of 194"]);
  });

  // whoever has no room goes before the hundredth of the rest is counted
  it("is left by those with no room in it first", function () {
    var { world, city, homes } = street(8),
      full = stand(city, TOWN, at(17, 1)),
      left = [];

    stand(city, ROAD, at(17, 0));
    live(city, homes.concat(full), homes.map(() => 5).concat(8));
    foul(world, city);
    for (var i = 0; i < 4; i++) {
      world.advance(SECOND);
      left.push(
        city.population.getResidents(full) +
          " " +
          city.population.getJoining().toFixed(6),
      );
    }
    expect(left).toEqual([
      "7 -0.376000",
      "6 -0.744000",
      "4 -0.104000",
      "3 -0.448000",
    ]);
  });
});

it("a house somebody moved into, or out of, is in the next save by region", function () {
  var { world, city, homes } = street(2),
    far = stand(city, FARM, at(100, 1)),
    rows = null;

  stand(city, ROAD, at(100, 0));
  for (var x = 8; x < 100; x++) stand(city, ROAD, at(x, 0));
  live(city, homes.concat(far), [5, 5, 4]);
  world.persistence.saver = function (batch) {
    rows = batch.rows.map((r) => r[0]);
  };
  world.persistence.save();

  // nothing changed: nothing to write
  world.advance(1);
  rows = [];
  world.persistence.save();
  expect(rows).toEqual([]);

  for (x = 0; x < 200 && city.population.getResidents(far) < 5; x++)
    world.advance(SECOND);
  expect(city.population.getResidents(far)).toBe(5);
  world.persistence.save();
  expect(rows.length).toBe(1);
});

// as it is: nothing the game has asks for it, and it cannot be (an old fault:
// `research` is called, and is a record)
describe("the laboratory", function () {
  it("throws, asked to research", function () {
    var { city } = street(1);

    for (var direction = 0; direction < 4; direction++)
      expect(() => city.lab.research(direction)).toThrow(
        "research is not a function",
      );
    expect(moneyOf(city)).toBe(100000);
  });

  it("is done by the world's clock with what was going on, a level on, saved", function () {
    var { world, city } = street(1),
      going = city.lab.getResearchData()[2],
      levels = [];

    // (past what throws)
    going.state = null;
    city.lab.research(2);
    expect(moneyOf(city)).toBe(99000);
    for (var i = 0; i < 11; i++) {
      world.advance(SECOND);
      levels.push(city.lab.save()[2]);
    }
    expect(levels).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1]);
    expect(cityOf(opened(saved(world))).lab.save()).toEqual({
      0: 0,
      1: 0,
      2: 1,
      3: 0,
    });
  });

  it("out of a save knows nothing of a way there is none of", function () {
    var { world } = street(1),
      data = saved(world);

    data.city.research = { 7: 3, mining: 1, 2: 1 };
    expect(cityOf(opened(data)).lab.save()).toEqual({ 0: 0, 1: 0, 2: 1, 3: 0 });
  });

  // each way the same today, a level dearer and longer than the one before
  it("takes as long and as much as its level, whichever way it goes", function () {
    for (var direction = 0; direction < 4; direction++) {
      var { world, city } = street(1),
        going = city.lab.getResearchData()[direction],
        is = [];

      city.resources.subMoney(moneyOf(city));
      for (var level = 1; level < 4; level++) {
        going.state = null;
        city.lab.research(direction);

        var cost = -moneyOf(city),
          at4 = null,
          ticks = 0;

        city.resources.addMoney(cost);
        for (; ticks < 60 && going.level < level; ticks++) {
          if (ticks === 4) at4 = city.lab.getResearchProgress(direction);
          // (who lives there pays meanwhile)
          world.advance(SECOND);
        }
        city.resources.subMoney(moneyOf(city));
        is.push([cost, ticks, at4]);
      }
      // (what it took; how many seconds; how far it was after four)
      expect(is).toEqual([
        [1000, 10, 4 / 10],
        [2000, 20, 4 / 20],
        [3000, 30, 4 / 30],
      ]);
    }
  });
});
