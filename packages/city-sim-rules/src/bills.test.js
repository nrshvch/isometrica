/**
 * What is charged, refused and counted where prices.test.js and towns.test.js
 * do not come: nothing twice, exactly enough money and a dollar less, a tree
 * in the way, ground pulled, a hollow's floor moved, a treasury out of a save.
 * Asked of a city, as the player asks it.
 */
import { describe, expect, it } from "vitest";
import ErrorCode from "isometrica/core/errorcode";
import Terrain from "isometrica/core/terrain";
import { materialOf } from "isometrica/core/roadrules";
import {
  SECOND,
  founded,
  lots,
  moneyOf,
  newWorld,
  opened,
  stand,
} from "../fixtures/play";
import { citiesOf } from "./world";

var OAK = 0,
  HALL = 3,
  ROAD = 4,
  PUMP = 11,
  OFFICE = 1130, // two tiles, makes money
  FARM = 4012, // two tiles, $4500
  BIG = 4022, // four tiles, $12000
  OLDTOWN = 7012, // ten jobs, $80, no street nor water wanted
  CHURCH = 9112,
  SPOT = Terrain.convertToIndex(48 * 600, 48 * 700),
  { NONE, NOT_ENOUGH_RES, BEING_CLEARED, NOTHING_TO_CLEAR } = ErrorCode;

function start() {
  var world = newWorld(),
    city = founded(world, SPOT),
    lot = lots(world, SPOT, 4);

  city.resources.addMoney(1e7);

  return { world, city, lot: () => lot.next().value };
}

// exactly so much in the treasury
function have(city, amount) {
  city.resources.addMoney(amount - moneyOf(city));
}

// what a command took, and what it came to
function done(city, command) {
  var had = moneyOf(city),
    r = city.world.command(command);

  return { paid: had - moneyOf(city), r: r };
}

// the first tiles by the city, n of them, which are so
function find(world, is, n) {
  var out = [];

  for (var y = 0; y < 400; y++)
    for (var x = 0; x < 400; x++) {
      var tile = Terrain.off(SPOT, x + 100, y);

      if (is(tile, out) && out.push(tile) === (n || 1)) return out;
    }

  throw new Error("none");
}

function wooded(world) {
  return (t) => world.envService.hasScenery(t);
}

// sites for code with trees on them, no two over each other
function sites(world, code, n) {
  return find(
    world,
    (t, out) =>
      world.envService.hasScenery(t) &&
      world.buildingService.test(code, t, 0) === NONE &&
      out.every(
        (o) =>
          Math.abs(Terrain.extractX(o) - Terrain.extractX(t)) > 3 ||
          Math.abs(Terrain.extractY(o) - Terrain.extractY(t)) > 3,
      ),
    n,
  );
}

describe("clearing", function () {
  it("counts a building once, and a tile once, whatever is picked of them", function () {
    var { world, city, lot } = start(),
      b = stand(city, BIG, lot()),
      road = stand(city, ROAD, lot()),
      [tree] = find(world, wooded(world));

    expect(city.quoteClear(b.tiles()).cost).toBe(1000);
    expect(city.quoteClear([b.tile, b.tile]).cost).toBe(1000);
    expect(city.quoteClear([tree, tree, road.tile, road.tile])).toEqual({
      error: NONE,
      tile: tree,
      cost: 500,
    });
    expect(
      city.quoteClear([tree, b.tile, road.tile].concat(b.tiles())).cost,
    ).toBe(1500);
  });

  it("says what is cleared already, and what has nothing on it", function () {
    var { world, city, lot } = start(),
      b = stand(city, FARM, lot()),
      bare = lot(),
      [tree] = find(world, wooded(world)),
      error = (tiles) => city.quoteClear(tiles).error;

    expect(error([tree])).toBe(NONE);
    expect(error([b.tile])).toBe(NONE);
    expect(error([bare])).toBe(NOTHING_TO_CLEAR);
    expect(error([])).toBe(NOTHING_TO_CLEAR);
    world.command({ type: "clear", tiles: [tree] });
    world.command({ type: "clear", tiles: [b.tile] });
    expect(error([tree])).toBe(BEING_CLEARED);
    expect(error([b.tile])).toBe(BEING_CLEARED);
    expect(error([bare, tree])).toBe(BEING_CLEARED);
  });

  it("is charged as it was told, a site called off nothing", function () {
    var { world, city, lot } = start(),
      site = lot(),
      house = stand(city, FARM, lot()),
      trees = find(world, wooded(world), 3);

    world.command({ type: "build", code: FARM, tile: site, rotation: 0 });

    var off = done(city, { type: "clear", tiles: [site] }),
      down = done(city, { type: "clear", tiles: [house.tile] }),
      wood = done(city, { type: "clear", tiles: trees });

    expect([off.paid, off.r.cost, off.r.cleared.length]).toEqual([0, 0, 2]);
    expect([down.paid, down.r.cost, down.r.cleared.length]).toEqual([
      500, 500, 2,
    ]);
    expect([wood.paid, wood.r.cost, wood.r.cleared.length]).toEqual([
      750, 750, 3,
    ]);
  });
});

describe("exactly enough money is enough, a dollar less is not", function () {
  it("to clear", function () {
    var { city, lot } = start(),
      b = stand(city, FARM, lot());

    have(city, 499);
    expect(city.quoteClear([b.tile]).error).toBe(NOT_ENOUGH_RES);
    expect(done(city, { type: "clear", tiles: [b.tile] }).paid).toBe(0);
    have(city, 500);
    expect(city.quoteClear([b.tile]).error).toBe(NONE);
    expect(done(city, { type: "clear", tiles: [b.tile] }).paid).toBe(500);
  });

  it("to build", function () {
    var { city, lot } = start(),
      build = { type: "build", code: FARM, tile: lot(), rotation: 0 },
      quote = () => city.buildings.quoteSelection(FARM, [build.tile], 0)[0];

    have(city, 4499);
    expect(quote()).toMatchObject({ error: NOT_ENOUGH_RES, cost: 4500 });
    expect(done(city, build).paid).toBe(0);
    have(city, 4500);
    expect(quote()).toMatchObject({ error: NONE, cost: 4500 });
    expect(done(city, build).paid).toBe(4500);
  });

  it("to put one in the place of another, the clearing of it too", function () {
    var { city, lot } = start(),
      was = stand(city, FARM, lot()),
      replace = { type: "replace", tile: was.tile, code: FARM, rotation: 0 },
      quote = () => city.quoteReplace(was.tile, FARM, 0);

    have(city, 4999);
    expect(quote()).toMatchObject({ error: NOT_ENOUGH_RES, cost: 5000 });
    expect(done(city, replace).paid).toBe(0);
    have(city, 5000);
    expect(quote()).toMatchObject({ error: NONE, cost: 5000, clearing: 500 });
    expect(done(city, replace).paid).toBe(5000);
  });

  it("to upgrade", function () {
    var { city, lot } = start(),
      b = stand(city, OFFICE, lot()),
      upgrade = { type: "upgrade", tile: b.tile };

    have(city, 15499);
    b.level = 1;

    var short = done(city, upgrade);

    expect([short.paid, short.r.error, short.r.cost]).toEqual([
      0,
      NOT_ENOUGH_RES,
      15500,
    ]);
    expect(b.upgrading()).toBe(false);
    have(city, 15500);

    var paid = done(city, upgrade);

    expect([paid.paid, paid.r.error, paid.r.level]).toEqual([15500, NONE, 2]);
    expect(b.upgrading()).toBe(true);
  });

  it("to pave a road over", function () {
    var { world, city, lot } = start(),
      tile = lot(),
      road = (material) => ({
        type: "build",
        code: ROAD,
        tile: tile,
        rotation: 0,
        look: { material: material },
      }),
      made = () => materialOf(world.buildings.get(tile));

    world.command(road("gravel"));
    have(city, 699);
    expect(done(city, road("cobble")).paid).toBe(0);
    expect(made()).toBe("gravel");
    have(city, 700);
    expect(done(city, road("cobble")).paid).toBe(700);
    expect(made()).toBe("cobble");
  });

  it("to shape the ground", function () {
    var { city, lot } = start(),
      raise = { type: "terraform", tiles: [lot()], direction: 1 };

    // (nine tiles, a tree on one)
    have(city, 90249);
    expect(done(city, raise).r).toMatchObject({ error: NOT_ENOUGH_RES });
    have(city, 90250);
    expect(done(city, raise).paid).toBe(90250);
  });
});

describe("trees in the way of a building", function () {
  it("are on its bill, and told as what it cost", function () {
    var { world, city } = start(),
      [tile] = sites(world, FARM, 1),
      bill = city.buildings.quoteSelection(FARM, [tile], 0)[0].cost,
      paid = done(city, { type: "build", code: FARM, tile, rotation: 0 }).paid;

    expect(bill).toBeGreaterThan(4500);
    expect(paid).toBe(bill);
    expect(world.buildings.get(tile).expense).toBe(bill);
  });

  it("are held against the next of a selection", function () {
    var { world, city } = start(),
      two = sites(world, FARM, 2),
      quote = () => city.buildings.quoteSelection(FARM, two, 0),
      [first, second] = quote();

    have(city, first.cost + second.cost);
    expect(quote().map((q) => q.error)).toEqual([NONE, NONE]);
    have(city, first.cost + second.cost - 1);
    expect(quote().map((q) => q.error)).toEqual([NONE, NOT_ENOUGH_RES]);
  });

  // (the quote tells them all the same)
  it("go for nothing under a town hall", function () {
    var { world, city } = start(),
      [tile] = sites(world, HALL, 1),
      quote = city.buildings.quoteSelection(HALL, [tile], 0)[0];

    expect(quote).toMatchObject({ error: NONE, cost: 250 });
    expect(
      done(city, { type: "build", code: HALL, tile, rotation: 0 }).paid,
    ).toBe(0);
    expect(world.buildings.get(tile).expense).toBe(0);
  });
});

describe("the ground", function () {
  it("with a tree planted on it is shaped for the clearing of it too", function () {
    var { city, lot } = start(),
      tile = lot(),
      raise = { type: "terraform", tiles: [tile], direction: 1 },
      bare = city.quoteTerraform([tile], 1).cost;

    stand(city, OAK, tile);
    expect([bare, city.quoteTerraform([tile], 1).cost]).toEqual([90250, 90500]);
    expect(done(city, raise).paid).toBe(90500);
  });

  it("pulled is paid for by the step, out of the sea ten times over", function () {
    var { world, city, lot } = start(),
      tile = lot(),
      // (the middle of a sea: water all round)
      wet = (t) => world.terrain.getTerrainType(t) === 0,
      [sea] = find(world, (t) =>
        [-6, 0, 6].every((x) =>
          [-6, 0, 6].every((y) => wet(Terrain.off(t, x, y))),
        ),
      ),
      pull = (t, by) => city.quoteTerraform([t], 0, [{ by: by }]).cost;

    expect(
      [-2, -1, 1, 2, 3].map((by) => [by, pull(tile, by), pull(sea, by)]),
    ).toEqual([
      [-2, 180250, 180000],
      [-1, 90250, 90000],
      [1, 90250, 900000],
      [2, 180250, 1800000],
      [3, 270250, 2700000],
    ]);

    var paid = done(city, {
      type: "terraform",
      tiles: [tile],
      direction: 0,
      moves: [{ by: 2 }],
    });

    expect([paid.paid, paid.r.error]).toEqual([180250, NONE]);
  });

  it("under a hill: dug, its floor moved and filled", function () {
    var { world, city, lot } = start(),
      hill = Terrain.off(lot(), 20, 0),
      plan = { points: {}, tiles: [] },
      inside = Terrain.off(hill, 5, 5),
      took = [];

    for (var x = 0; x < 14; x++)
      for (var y = 0; y < 14; y++) {
        plan.points[Terrain.off(hill, x, y)] = 40;
        plan.tiles.push(Terrain.off(hill, x, y));
      }
    world.terrain.modify(plan);

    var cells = () => world.terrain.hollows.under(inside).map((o) => o.cell);

    took.push(done(city, { type: "dig", blocks: [[inside, 4]] }));

    var cell = cells()[0];

    expect(city.quoteTerraform([cell], 1)).toMatchObject({
      error: NONE,
      cost: 10000,
    });
    took.push(done(city, { type: "terraform", tiles: [cell], direction: 1 }));
    took.push(done(city, { type: "fill", cells: cells() }));
    expect(took.map((t) => [t.r.error, t.paid, t.r.cost])).toEqual([
      [NONE, 5000, 5000],
      [NONE, 10000, 10000],
      [NONE, 5000, 5000],
    ]);
  });
});

it("a business is paid for the storeys it has while another goes up", function () {
  var { world, city } = start(),
    at = (x, y) => Terrain.off(SPOT, x, y),
    office = stand(city, OFFICE, at(0, 1)),
    homes = [],
    residents = {};

  office.level = 1;
  for (var x = 0; x < 20; x++) stand(city, ROAD, at(x, 0));
  stand(city, PUMP, at(4, 1));
  for (x = 0; x < 10; x++) homes.push(stand(city, FARM, at(x, -2)));
  homes.forEach((b) => (residents[b.tile] = 5));
  city.population.load({ residents: residents, joining: 0 });
  world.advance(SECOND);

  var made = city.getBuildingIncome(office);

  expect(city.missing(office)).toBe(null);
  expect(made).toBeCloseTo(616 / 3, 9);
  expect(done(city, { type: "upgrade", tile: office.tile }).r.error).toBe(NONE);

  var had = moneyOf(city);

  office.producing.money = 0;
  world.advance(SECOND);
  expect(office.upgrading()).toBe(true);
  expect(city.getBuildingIncome(office)).toBe(made);
  expect(moneyOf(city) - had).toBeCloseTo(city.getBudget().net, 6);
});

// (only a save of before there were data/civic's has one)
it("the first town hall's keep is the hall's, and off what is left", function () {
  var { world, city } = start(),
    at = (x, y) => Terrain.off(SPOT, x, y),
    home = stand(city, FARM, at(0, 1));

  for (var x = 0; x < 8; x++) stand(city, ROAD, at(x, 0));
  stand(city, HALL, at(2, 1));
  stand(city, CHURCH, at(4, 1));
  city.population.load({ residents: { [home.tile]: 5 }, joining: 0 });
  world.advance(SECOND);

  expect(city.getBudget()).toEqual({
    taxes: 100,
    commerce: 0,
    income: 100,
    water: 0,
    cityHall: 40,
    other: 25,
    upkeep: 65,
    net: 35,
  });
});

it("what the city is said to make and cost is a tick's, however often it is asked", function () {
  var { world, city } = start(),
    at = (x, y) => Terrain.off(SPOT, x, y),
    home = stand(city, FARM, at(0, 1)),
    stats = city.statsService;

  for (var x = 0; x < 8; x++) stand(city, ROAD, at(x, 0));
  stand(city, OLDTOWN, at(2, 1));
  stand(city, PUMP, at(4, 1));
  city.population.load({ residents: { [home.tile]: 5 }, joining: 0 });
  for (var i = 0; i < 3; i++) {
    world.advance(SECOND);
    expect([
      stats.getCityResourceProduce(),
      stats.getCityResourceProduce(),
      stats.getCityResourceDemand(),
      stats.getCityResourceDemand(),
    ]).toEqual([{ money: 40 }, { money: 40 }, { money: 200 }, { money: 200 }]);
  }
});

// (City#toJSON tells them so, and a building is asked its own)
it("nothing made or charged yet is nothing written, and nought once there was", function () {
  var { world, city } = start(),
    at = (x, y) => Terrain.off(SPOT, x, y),
    home = stand(city, FARM, at(0, 1)),
    stats = city.statsService,
    shop,
    told = () => [
      stats.getCityResourceProduce(),
      stats.getCityResourceDemand(),
      shop.producing,
      home.producing,
      home.demanding,
    ];

  for (var x = 0; x < 8; x++) stand(city, ROAD, at(x, 0));
  shop = stand(city, OLDTOWN, at(2, 1));
  world.advance(SECOND);
  // (nobody at work in it: that is a nought already, of its own)
  expect(told()).toEqual([{}, {}, { money: 0 }, {}, {}]);

  city.population.load({ residents: { [home.tile]: 5 }, joining: 0 });
  world.advance(SECOND);
  expect(told()).toEqual([{ money: 40 }, {}, { money: 40 }, {}, {}]);

  // (shut: the bulldozers are at it)
  shop.demolishing = true;
  world.advance(SECOND);
  expect(told()).toEqual([{ money: 0 }, {}, { money: 0 }, {}, {}]);
});

describe("the treasury out of a save", function () {
  // a town saved, its resources so, and opened again
  function kept(resources) {
    var world = newWorld(),
      data;

    world.persistence.open("economy00004");
    founded(world, SPOT);
    data = JSON.parse(JSON.stringify(world.persistence.snapshot()));
    if (resources === undefined) delete data.city.resources;
    else data.city.resources = resources;

    return citiesOf(opened(data)).getCities()[0];
  }

  it("is what was saved of what the city keeps books on", function () {
    expect(kept({ money: -5.5, wood: 7 }).resources.save()).toEqual({
      money: -5.5,
    });
  });

  // (as it is: not what it starts with, as with no books at all)
  it("with no money in it has none, and pays for nothing", function () {
    var city = kept({});

    expect(city.resources.save()).toEqual({});
    expect(
      city.buildings.quoteSelection(FARM, [Terrain.off(SPOT, 1, 1)], 0)[0],
    ).toMatchObject({ error: NOT_ENOUGH_RES });
  });

  // (nothing paid in writes nothing down; a dollar does)
  it("with no money in it has none written till some comes or goes", function () {
    var city = kept({}),
      books = () => city.resources.save();

    city.resources.add({});
    city.resources.add({ money: 0 });
    city.resources.sub({});
    city.resources.sub({ money: 0 });
    city.world.advance(SECOND);
    expect(books()).toEqual({});
    // not enough for what costs nothing, either way it is asked
    expect(city.resources.hasEnoughResource("money", 0)).toBe(false);
    expect(city.resources.hasEnough({ money: 0 })).toBe(false);
    expect(city.resources.hasEnough({})).toBe(true);

    city.resources.addMoney(5);
    expect(books()).toEqual({ money: 5 });
    expect(city.resources.hasEnoughResource("money", 5)).toBe(true);

    city = kept({});
    city.resources.subMoney(5);
    expect(books()).toEqual({ money: -5 });
    // nought is written down once there was any
    city.resources.add({ money: 5 });
    expect(books()).toEqual({ money: 0 });
  });

  it("of before it was kept is what a city is founded with", function () {
    expect(kept(undefined).resources.save()).toEqual({ money: 100000 });
  });
});
