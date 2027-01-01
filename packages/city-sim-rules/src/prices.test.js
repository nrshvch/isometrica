/**
 * What everything costs, brings in and holds, of every code there is, held by
 * value (fixtures/prices): asked of a city as the player and the world ask it,
 * never read from where the numbers are kept.
 */
import { describe, expect, it, vi } from "vitest";
import Data from "isometrica/data/buildings";
import City from "isometrica/core/city";
import ErrorCode from "isometrica/core/errorcode";
import Replacement from "isometrica/core/replacement";
import Terrain from "isometrica/core/terrain";
import Economy from "./economy";
import * as Prices from "./prices";
import { founded, lots, moneyOf, newWorld, stand } from "../fixtures/play";
import { MAINTENANCE, OTHER, PRICES } from "../fixtures/prices";
import { citiesOf } from "./world";

var ROAD = 4,
  PUMP = 11,
  RUBBLE = 31,
  FLATS = 640,
  MATERIALS = [undefined, "gravel", "cobble", "asphalt"],
  SPOT = Terrain.convertToIndex(48 * 600, 48 * 700),
  RICH = 1e12,
  codes = Object.keys(Data).map(Number),
  isHouse = (code) => Data[code].citizenCapacity > 0;

function rich(world) {
  var city = founded(world, SPOT);

  city.resources.addMoney(RICH);

  return city;
}

// what is taken for doing something, off the city's money
function paid(city, does) {
  var had = moneyOf(city);

  does();

  return had - moneyOf(city);
}

/**
 * Everything standing in a city that has all of it - a road by it, the mains,
 * people for every job - a tick on: code -> what a tick of it came to.
 */
function working(level) {
  var world = newWorld(),
    city = rich(world),
    X = Terrain.extractX(SPOT),
    Y = Terrain.extractY(SPOT),
    at = (x, y) => Terrain.convertToIndex(X + x, Y + y),
    asked = codes.filter(
      (code) =>
        ![ROAD].includes(code) && Data[code].classCode !== Data[28].classCode,
    ),
    there = new Map(),
    homes = [],
    residents = {},
    x = 0;

  asked.forEach(function (code) {
    there.set(code, stand(city, code, at(x, 1)));
    x += Data[code].sizeX;
  });
  // who works in them: blocks of flats as high as they go, on the other side
  for (var h = 0; h * 3 < x; h++) homes.push(stand(city, FLATS, at(h * 3, -2)));
  homes.forEach((b) => (b.level = 10));
  if (level !== undefined)
    there.forEach(function (b) {
      if (b.level > 0) b.level = level;
    });
  for (var r = 0; r < x; r++) stand(city, ROAD, at(r, 0));
  for (r = 0; r < x; r += 20) {
    stand(city, PUMP, at(r, 5));
    stand(city, ROAD, at(r, 4));
  }
  city.buildings.getBuildings().forEach(function (b) {
    if (isHouse(b.buildingCode)) residents[b.tile] = b.bedsAtLevel();
  });
  city.population.load({ residents: residents, joining: 0 });
  world.tick();

  return { city: city, there: there };
}

describe("what everything costs, brings in and holds", function () {
  var is = {};

  codes.forEach((code) => (is[code] = {}));

  it("put up, and cleared away", function () {
    var world = newWorld(),
      city = rich(world),
      lot = lots(world, SPOT, 4);

    codes.forEach(function (code) {
      var row = is[code],
        tile = lot.next().value;

      MATERIALS.forEach(function (material) {
        var look = material && { material: material },
          quote = city.buildingService.quoteSelection(
            code,
            [tile],
            0,
            look && [look],
          )[0],
          name = "cost" + (code === ROAD && look ? " in " + material : "");

        expect(quote.error).toBe(ErrorCode.NONE);
        // a look costs nothing, but a road's
        if (row[name] !== undefined) expect(quote.cost).toBe(row[name]);
        row[name] = quote.cost;
      });

      // and what is taken for it is what was said
      var build = () =>
        world.command({ type: "build", code: code, tile: tile, rotation: 0 });

      expect(paid(city, build)).toBe(row.cost);

      var b = world.buildingService.get(tile);

      expect(b.expense).toBe(row.cost);

      b = stand(city, code, lot.next().value);
      row.clearing = city.quoteClear([b.tile]).cost;
      if (Replacement.replaceable(b))
        row.replaced = city.quoteReplace(b.tile, code, 0).cost;
      row.beds = city.bedsOf(b) || undefined;

      var gone = paid(city, () =>
        world.command({ type: "clear", tiles: [b.tile] }),
      );

      expect(gone).toBe(row.clearing);
    });
  });

  it("a tick of it, with the people for it", function () {
    var now = working();

    now.there.forEach(function (b, code) {
      var row = is[code];

      expect(now.city.missing(b)).toBe(null);
      row.made = b.producing.money || undefined;
      row.upkeep = b.demanding.money || undefined;
      row.beds = now.city.bedsOf(b) || undefined;
      row.jobs = now.city.jobsOf(b) || undefined;
      // (two move in or out a tick: by the head)
      row.tax = isHouse(code)
        ? now.city.population.getTaxes(b) / now.city.population.getResidents(b)
        : undefined;
      expect(now.city.jobs.getWorkers(b)).toBe(now.city.jobsOf(b));
      expect(now.city.getBuildingIncome(b)).toBe(
        (b.producing.money || 0) -
          (b.demanding.money || 0) +
          now.city.population.getTaxes(b),
      );
    });
  });

  it("which houses need jobs", function () {
    var world = newWorld(),
      city = rich(world),
      lot = lots(world, SPOT, 4);

    // (near enough to nothing, they have no beds: as they are)
    city.bedsOf = (b) => b.bedsAtLevel();
    codes.filter(isHouse).forEach(function (code) {
      var b = stand(city, code, lot.next().value);

      world.time.now += 1;
      is[code].jobless = city.population.isShortOfJobs(b) ? undefined : true;
    });
  });

  it("upgraded, a level after another", function () {
    var tall = [1, 5, 10].map((level) => working(level).there),
      world = newWorld(),
      city = rich(world),
      lot = lots(world, SPOT, 4);

    codes.forEach(function (code) {
      var b = stand(city, code, lot.next().value),
        costs = [];

      if (!(b.level > 0)) {
        expect(city.quoteUpgrade(b.tile).error).toBe(ErrorCode.CANT_UPGRADE);
        return;
      }
      for (; b.level < 10; b.level++)
        costs.push(city.quoteUpgrade(b.tile).cost);
      expect(city.quoteUpgrade(b.tile).error).toBe(ErrorCode.TOP_LEVEL);
      is[code].upgrades = costs.join(" ");
      is[code].at1and5and10 = tall
        .map(function (there) {
          var t = there.get(code);

          return [t.producing.money || 0, t.bedsAtLevel(), t.jobsAtLevel()];
        })
        .join(" ");
    });
  });

  // what the catalogue tells with no world there, by the same numbers
  it("is what the catalogue says", function () {
    codes.forEach(function (code) {
      var row = is[code],
        say = (n) => n || undefined;

      expect(Prices.costOf(code)).toEqual(Economy.costOf(code));
      expect(Prices.costOf(code).money || 0).toBe(row.cost);
      if (row.jobs || row.made)
        expect(say(Prices.madeBy(code).money)).toBe(row.made);
      if (row.upkeep)
        expect(Prices.keepOf(code)).toEqual({ money: row.upkeep });
      if (row.tax) expect(Prices.taxOf(code)).toBe(row.tax);
      if (isHouse(code)) expect(Prices.needsJobs(code)).toBe(!row.jobless);
    });
  });

  // (nothing where there is nothing: no key of it either, the card lists them)
  it("the catalogue says nothing of what makes and costs nothing", function () {
    var money = (n) => (n ? { money: n } : {});

    codes.forEach(function (code) {
      expect(Prices.madeBy(code)).toEqual(money(is[code].made));
      expect(Prices.keepOf(code)).toEqual(money(is[code].upkeep));
      expect(Prices.costOf(code)).toEqual(money(is[code].cost));
    });
  });

  it("no level is to be had over the top one, nor of what has none", function () {
    codes.forEach((code) =>
      expect([10, 11].map((level) => Economy.upgradeCost(code, level))).toEqual(
        [-1, -1],
      ),
    );
  });

  it("is what it was, of every code", function () {
    expect(
      Object.fromEntries(
        codes.map((code) => [
          code + " " + Data[code].name,
          Object.entries(is[code])
            .filter((e) => e[1] !== undefined)
            .map((e) => e.join(" "))
            .join(", "),
        ]),
      ),
    ).toEqual(PRICES);
  });
});

it("the rest of it: a road paved over, the ground, what a city starts with", function () {
  var world = newWorld(),
    city = founded(world, SPOT),
    lot = lots(world, SPOT, 4),
    tile = lot.next().value,
    is = { start: city.resources.save() };

  // the first of a city, out of what it starts with
  is.foundingWithin = City.quoteFounding(
    citiesOf(world),
    4222,
    Array.from({ length: 8 }, () => lot.next().value),
  )
    .map((q) => q.cost + ":" + q.error)
    .join(" ");

  city.resources.addMoney(1e7);
  is.paving = ["gravel", "cobble", "asphalt"].map((material) =>
    paid(city, () =>
      world.command({
        type: "build",
        code: ROAD,
        tile: tile,
        rotation: 0,
        look: { material: material },
      }),
    ),
  );
  tile = lot.next().value;
  is.raised = paid(city, () =>
    world.command({ type: "terraform", tiles: [tile], direction: 1 }),
  );

  // a block of rock out of a hill, and put back
  var hill = Terrain.off(tile, 20, 0),
    plan = { points: {}, tiles: [] },
    dug = { type: "dig", blocks: [[Terrain.off(hill, 5, 5), 4]] };

  for (var x = 0; x < 12; x++)
    for (var y = 0; y < 12; y++) {
      plan.points[Terrain.off(hill, x, y)] = 24;
      plan.tiles.push(Terrain.off(hill, x, y));
    }
  world.terrain.modify(plan);
  is.dug = paid(city, () => world.command(dug));
  is.filled = paid(city, () =>
    world.command({
      type: "fill",
      cells: world.terrain.hollows.under(dug.blocks[0][0]).map((o) => o.cell),
    }),
  );

  // out of the sea; a tree cleared; a tree in the way of a house
  var wet = find(world, (t) => world.terrain.getTerrainType(t) === 0),
    shaded = find(
      world,
      (t) =>
        world.envService.hasScenery(t) &&
        world.buildingService.test(4022, t, 0) === ErrorCode.NONE,
    );

  is.outOfTheSea = city.quoteTerraform([wet], 1).cost;
  is.deeper = city.quoteTerraform([wet], -1).cost;
  is.amongTrees = city.buildingService.quoteSelection(
    4022,
    [shaded],
    0,
  )[0].cost;
  // enough for the house, not for the trees in its way
  var spare = moneyOf(city) - is.amongTrees + 1;

  city.resources.subMoney(spare);
  is.amongTreesShort = paid(city, () =>
    world.command({ type: "build", code: 4022, tile: shaded, rotation: 0 }),
  );
  city.resources.addMoney(spare);
  is.amongTreesPaid = paid(city, () =>
    world.command({ type: "build", code: 4022, tile: shaded, rotation: 0 }),
  );

  var wood = find(world, (t) => world.envService.hasScenery(t));

  is.tree = paid(city, () => world.command({ type: "clear", tiles: [wood] }));

  expect(is).toEqual(OTHER);
});

function find(world, is) {
  for (var y = 0; y < 400; y++)
    for (var x = 0; x < 400; x++) {
      var tile = Terrain.off(SPOT, x + 100, y);

      if (is(tile)) return tile;
    }

  throw new Error("none");
}

// what it is to keep a building up as it ages (told by City#toJSON, charged to
// nobody)
it("maintenance by a building's age", function () {
  var world = newWorld(),
    city = founded(world, SPOT),
    b = stand(city, 4222, SPOT),
    year = 365 * 300000,
    was = b.createdAt,
    of = (years) => {
      b.createdAt = was - years * year;

      return city.statsService.getCityBuildingMaintenanceCost().money || 0;
    };

  expect([0, 10, 11, 35, 60, 61, 200].map(of)).toEqual(MAINTENANCE);
});

// as it is (an old fault: what one costs is not cleared for the next): rubble,
// which costs nothing, is told the keep of what went up before it
it("maintenance of a building with no price is the one's before it", function () {
  var world = newWorld(),
    city = founded(world, SPOT),
    year = 365 * 300000,
    told = () => city.statsService.getCityBuildingMaintenanceCost().money,
    b = stand(city, 4222, SPOT);

  expect(Economy.costOf(RUBBLE)).toEqual({});
  b.createdAt -= 200 * year;
  expect(told()).toBe(MAINTENANCE[6]);
  stand(city, RUBBLE, Terrain.off(SPOT, 9, 9));
  expect(told()).toBe(2 * MAINTENANCE[6]);
});

// (a save may have any word for it)
it("a road of no material there is costs what asphalt does", function () {
  var city = rich(newWorld()),
    tile = lots(city.world, SPOT, 4).next().value,
    cost = (look) =>
      city.buildingService.quoteSelection(ROAD, [tile], 0, [look])[0].cost;

  [{ material: "mud" }, { material: null }, {}].forEach(function (look) {
    expect(Economy.costOf(ROAD, look)).toEqual({ money: 1000 });
    expect(cost(look)).toBe(cost({ material: "asphalt" }));
  });
});

it("a building without a price is found out as the prices load", async function () {
  vi.resetModules();

  var { default: data } = await import("isometrica/data/buildings");

  expect(data).not.toBe(Data);
  data[99999] = Object.assign({}, data[ROAD]);
  await expect(import("./prices")).rejects.toThrow(
    "No price for building 99999",
  );
  // a variant goes by its type's
  vi.resetModules();
  data = (await import("isometrica/data/buildings")).default;
  data[99999] = Object.assign({}, data[ROAD], { variantOf: ROAD });
  expect((await import("./prices")).costOf(99999)).toEqual({ money: 1000 });
  vi.resetModules();
});
