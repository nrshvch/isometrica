import { describe, expect, it } from "vitest";
import Data from "isometrica/data/buildings";
import Logic from "isometrica/core/logic";
import ErrorCode from "isometrica/core/errorcode";
import Replacement from "isometrica/core/replacement";
import Terrain from "isometrica/core/terrain";
import rules from "./economy";
import { worldOptions } from "./index";
import { costOf } from "./prices";
import { clearingCost, replacementCost } from "./replacing";

var X = 48 * 600,
  Y = 48 * 700,
  codes = Object.keys(Data);

// a rich city on land nobody shaped, with nothing in it but what a test puts up
function city() {
  var world = new Logic(
    Object.assign(worldOptions(), { initialCity: null, rules: rules }),
  );

  world.cities.establishCity(Terrain.convertToIndex(X, Y), "Testville");

  var c = world.cities.getCities()[0];

  c.resourcesModule.addResource("money", 1e9);

  return c;
}

// one of code standing, n lots along
function stand(c, n, code, rotation, progress, more) {
  return c.buildingService.restore(
    code,
    Terrain.convertToIndex(X + 20 + (n % 60) * 8, Y + 20 + ((n / 60) | 0) * 8),
    rotation,
    progress,
    undefined,
    undefined,
    undefined,
    more,
  );
}

describe("a replacement's price", function () {
  it("is what the core charges, for everything in place of everything", function () {
    var c = city(),
      n = 0,
      asked = 0,
      off = [];

    codes.forEach(function (from) {
      if (!Replacement.replaceable({ data: Data[from] })) return;
      for (var rotation = 0; rotation < 4; rotation++) {
        var there = stand(c, n++, from, rotation),
          clearing = clearingCost(there);

        for (var to of codes) {
          var turn = Replacement.turnFor(c.world, to, there);

          if (turn < 0) continue;

          var quote = c.quoteReplace(there.tile, to, turn);

          asked++;
          if (
            quote.clearing !== clearing ||
            quote.cost !== replacementCost(there, to)
          )
            off.push([from, rotation, to, quote]);
        }
      }
    });

    expect(off).toEqual([]);
    expect(asked).toBeGreaterThan(10000);
  });

  it("is what is taken for it", function () {
    var c = city(),
      house = stand(c, 0, 4012, 0),
      to = codes.find(function (code) {
        return (
          +code !== 4012 &&
          costOf(code).money > 0 &&
          Replacement.turnFor(c.world, code, house) === 0 &&
          c.quoteReplace(house.tile, code, 0).error === ErrorCode.NONE
        );
      }),
      price = replacementCost(house, to),
      had = c.resources.getResources().money;

    expect(c.replace(house.tile, to, 0).error).toBe(ErrorCode.NONE);
    expect(had - c.resources.getResources().money).toBe(price);
  });

  // where the two part: the card tells the whole price still, as it did
  // before it was here
  it("is told with the clearing for a site called off, which the core clears for nothing", function () {
    var c = city(),
      site = stand(c, 0, 4012, 0, 0);

    site.tiles().forEach(function (t) {
      c.world.terrain.startClearing(t);
    });
    site.awaitClearing();

    var quote = c.quoteReplace(site.tile, 4012, 0);

    expect(quote.error).toBe(ErrorCode.NONE);
    expect(quote.clearing).toBe(0);
    expect(clearingCost(site)).toBeGreaterThan(0);
    expect(replacementCost(site, 4012) - quote.cost).toBe(clearingCost(site));
  });

  it("is told with the clearing for one coming down already, paid for before", function () {
    var c = city(),
      house = stand(c, 0, 4012, 0);

    house.demolishing = true;

    var quote = c.quoteReplace(house.tile, 4012, 0);

    expect(quote.error).toBe(ErrorCode.NONE);
    expect(quote.clearing).toBe(0);
    expect(replacementCost(house, 4012) - quote.cost).toBe(clearingCost(house));
  });
});
