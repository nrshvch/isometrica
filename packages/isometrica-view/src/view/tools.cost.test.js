/**
 * What floats up over a building that went up: what it cost, as the world or
 * its rules have it - and nothing for one that came for nothing.
 */
import { expect, it } from "vitest";
import Events from "shared/events";
import Logic from "isometrica/core/logic";
import Terrain from "isometrica/core/terrain";
import FREE from "isometrica/fixtures/freerules";
import Tools from "./tools";

it("what went up floats what it cost, and nothing if it cost nothing", function () {
  var price = {},
    world = new Logic({
      initialCity: null,
      storage: null,
      rules: Object.assign({}, FREE, { costOf: () => price }),
    }),
    tools = new Tools({ core: world, view: {} }),
    tile = Terrain.convertToIndex(48 * 600, 48 * 700);

  world.cities.establishCity(tile, "Testville");

  var buildings = world.buildings,
    city = world.cities.getCities()[0],
    b = city.buildings.restore({ code: 4012, tile: tile }),
    say = function (expense) {
      b.expense = expense;
      tools.words.length = 0;
      Events.fire(buildings, buildings.events.buildingBuilt, b);

      return tools.words.map((w) => w.text);
    };

  expect(say(4750)).toEqual(["-$4,750"]);
  expect(say(0)).toEqual([]);
  // (never told what was paid for it: by the rules)
  expect(say(undefined)).toEqual([]);
  price = { money: 1000 };
  expect(say(undefined)).toEqual(["-$1,000"]);
  tools.dispose();
});
