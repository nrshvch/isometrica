/**
 * What a building is said to be worth and to go without, on its card
 * (worth.js) and over it (the rules' want and wordFor), held by value.
 */
import { expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import { founded, newWorld, stand } from "../fixtures/play";
import { describe } from "./worth";

var ROAD = 4,
  PUMP = 11,
  FLATS = 430,
  SHOP = 3011,
  FARM = 4012,
  CROFT = 4013,
  SPOT = Terrain.convertToIndex(48 * 600, 48 * 700),
  at = (x, y) => Terrain.off(SPOT, x, y);

it("a card, and the words over a building, whatever it is short of", function () {
  var world = newWorld(),
    city = founded(world, SPOT),
    is = {},
    shop = stand(city, SHOP, at(0, 1)),
    farm = stand(city, FARM, at(1, 1)),
    flats = stand(city, FLATS, at(2, 1)),
    apart = stand(city, CROFT, at(60, 1));

  function note(name, b) {
    var want = city.rules.want(city, b),
      card = describe(city, b);

    is[name] = [
      want,
      want === null ? null : city.rules.wordFor(want),
      Object.entries(card)
        // (what it has not got left out)
        .filter((e) => e[1] !== 0 && e[1] !== null && e[1] !== false)
        .map((e) => e[0] + " " + e[1])
        .join(", "),
    ];
  }
  function road(material) {
    for (var x = 0; x < 8; x++)
      if (world.buildings.get(at(x, 0)) === null)
        stand(city, ROAD, at(x, 0), { material: material });
      else world.buildings.get(at(x, 0)).look = { material: material };
  }

  city.resources.addMoney(1e6);
  road("gravel");
  note("a farmstead by a lane", farm);
  note("a croft out in the fields", apart);
  note("a shop by a lane", shop);

  // (the roads are looked over again once one goes up)
  world.command({ type: "clear", tiles: [at(7, 0)] });
  for (var x = 0; x < 7; x++)
    world.command({
      type: "build",
      code: ROAD,
      tile: at(x, 0),
      rotation: 0,
      look: { material: "cobble" },
    });
  for (var i = 0; i < 60; i++) world.advance(1000);
  note("a shop with no water", shop);
  stand(city, PUMP, at(4, 1));
  note("a shop with nobody in town", shop);
  note("flats, with some work", flats);
  city.population.load({
    residents: { [farm.tile]: 5, [flats.tile]: 9 },
    joining: 0,
  });
  world.advance(1000);
  note("a shop with people", shop);
  note("flats with people", flats);
  note("a house with people", farm);
  world.command({ type: "upgrade", tile: flats.tile });
  world.advance(1000);
  note("flats, a storey more going up", flats);
  world.command({ type: "clear", tiles: [shop.tile] });
  note("a shop coming down", shop);
  world.advance(1000);
  note("flats with no work", flats);
  world.command({ type: "fire", tile: farm.tile });
  note("a house on fire", farm);
  world.command({ type: "build", code: FARM, tile: at(6, 1), rotation: 0 });
  note("a site", world.buildings.get(at(6, 1)));
  expect(describe(null, shop).income).toBe(0);

  expect(is).toEqual({
    "a croft out in the fields": [
      "cutOff",
      "cut off",
      "name Croft, classCode 3, parts 3, standing 3, health 100, capacity 8, wants cut off, upgradeCost -1",
    ],
    "a farmstead by a lane": [
      null,
      null,
      "name Farmstead, classCode 3, parts 2, standing 2, health 100, capacity 5, upgradeCost -1",
    ],
    "a house on fire": [
      "cutOff",
      "cut off",
      "name Farmstead, classCode 3, fire burning, parts 2, standing 2, health 100, capacity 5, upgradeCost -1",
    ],
    "a house with people": [
      null,
      null,
      "name Farmstead, classCode 3, parts 2, standing 2, health 100, income 100, residents 5, capacity 5, upgradeCost -1",
    ],
    "a shop by a lane": [
      "road",
      "no road",
      "name Corner shop, classCode 5, parts 1, standing 1, health 100, jobs 16, wants no road (cobble), upgradeCost -1",
    ],
    "a shop coming down": [
      null,
      null,
      "name Corner shop, classCode 5, demolishing true, parts 1, standing 1, health 100, income 120, workers 16, jobs 16, upgradeCost -1",
    ],
    "a shop with no water": [
      "water",
      "no water",
      "name Corner shop, classCode 5, parts 1, standing 1, health 100, jobs 16, wants no water, upgradeCost -1",
    ],
    "a shop with nobody in town": [
      "noWorkers",
      "no workers",
      "name Corner shop, classCode 5, parts 1, standing 1, health 100, jobs 16, wants no workers, upgradeCost -1",
    ],
    "a shop with people": [
      null,
      null,
      "name Corner shop, classCode 5, parts 1, standing 1, health 100, income 105, workers 14, jobs 16, upgradeCost -1",
    ],
    "a site": [
      "cutOff",
      "cut off",
      "name Farmstead, classCode 3, parts 2, standing 2, health 100, capacity 5, upgradeCost -1",
    ],
    "flats with no work": [
      "noJobs",
      "no jobs",
      "name 3-storey block with a yard, classCode 3, parts 4, standing 4, health 100, income 120, residents 12, capacity 52, wants no jobs, level 2, levels 10, storeys 3, upgrade 0.032, upgradeCost 36000",
    ],
    "flats with people": [
      null,
      null,
      "name 3-storey block with a yard, classCode 3, parts 4, standing 4, health 100, income 110, residents 11, capacity 52, level 2, levels 10, storeys 3, upgradeCost 36000",
    ],
    "flats, a storey more going up": [
      null,
      null,
      "name 3-storey block with a yard, classCode 3, parts 4, standing 4, health 100, income 130, residents 13, capacity 52, level 2, levels 10, storeys 3, upgrade 0.016, upgradeCost 36000",
    ],
    "flats, with some work": [
      null,
      null,
      "name 3-storey block with a yard, classCode 3, parts 4, standing 4, health 100, capacity 52, level 2, levels 10, storeys 3, upgradeCost 36000",
    ],
  });
});
