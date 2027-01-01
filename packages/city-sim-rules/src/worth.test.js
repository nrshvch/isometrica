/**
 * What a building is said to be worth and to go without, on its card
 * (worth.js) and over it (the rules' want and wordFor), held by value.
 */
import { expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import { founded, newWorld, stand } from "../fixtures/play";
import { describe } from "./card";

var ROAD = 4,
  PUMP = 11,
  FLATS = 430,
  OFFICE = 1130,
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

// what of a card goes by its level, its site and its fire
it("a card of a block higher or lower than it went up, a site and a fire", function () {
  var world = newWorld(),
    city = founded(world, SPOT),
    farm = stand(city, FARM, at(0, 1)),
    shop = stand(city, SHOP, at(9, 1)),
    flats = stand(city, FLATS, at(1, 1)),
    office = stand(city, OFFICE, at(4, 1)),
    is = {};

  function note(name, b) {
    var c = describe(city, b);

    is[name] =
      [c.progress, c.fire, c.health, c.income].join(" ") +
      "; " +
      [c.capacity, c.workers + "/" + c.jobs].join(" ") +
      "; " +
      [c.name, c.level, c.storeys, c.upgradeCost].join(" ");
  }

  for (var x = 0; x < 12; x++) stand(city, ROAD, at(x, 0));
  stand(city, PUMP, at(7, 1));
  // (five at work in it: what it makes is no round number)
  city.population.load({ residents: { [farm.tile]: 5 }, joining: -9 });
  world.advance(1000);
  expect(city.getBuildingIncome(shop)).toBe(37.5);
  note("a shop, a few of its people there", shop);
  [1, 2, 4, 10].forEach(function (level) {
    flats.level = office.level = level;
    city.population.load({
      residents: { [farm.tile]: 5, [flats.tile]: 20 },
      joining: -9,
    });
    world.advance(1000);
    note("flats, level " + level, flats);
    note("offices, level " + level, office);
  });
  world.command({ type: "build", code: FARM, tile: at(11, 1), rotation: 0 });
  for (var i = 0; i < 12; i++) world.advance(1000);
  note("a site, 12 s on", world.buildings.get(at(11, 1)));
  farm.health = 50;
  farm.ignite(world.time.now);
  for (i = 0; i < 2; i++) world.advance(1000);
  note("a house on fire, two ticks on", farm);
  farm.burn(Infinity);
  note("burnt out", farm);

  // (how far up, its fire, its health, its income; who it holds; what it is,
  // its level, its storeys, its next level's price)
  expect(is).toEqual({
    "a house on fire, two ticks on": " burning 49 0; 5 0/0; Farmstead 0 0 -1",
    "a shop, a few of its people there": "  100 38; 0 5/16; Corner shop 0 0 -1",
    "a site, 12 s on": "0.3  100 0; 5 0/0; Farmstead 0 0 -1",
    "burnt out": " ruin 0 0; 5 0/0; Farmstead 0 0 -1",
    "flats, level 1": "  100 150; 35 0/0; 2-storey block with a yard 1 2 36000",
    "flats, level 10":
      "  100 230; 191 0/0; 11-storey block with a yard 10 11 -1",
    "flats, level 2": "  100 170; 52 0/0; 3-storey block with a yard 2 3 36000",
    "flats, level 4":
      "  100 200; 87 0/0; 5-storey block with a yard 4 5 144000",
    "offices, level 1": "  100 64; 0 9/29; 2-storey office tower 1 2 15500",
    "offices, level 10": "  100 63; 0 9/161; 11-storey office tower 10 11 -1",
    "offices, level 2": "  100 63; 0 9/44; 3-storey office tower 2 3 15500",
    "offices, level 4": "  100 63; 0 9/73; 5-storey office tower 4 5 62000",
  });
});

// (the page's "3/5": what is left of one a blast, or the bulldozers, were at)
it("a card of a building partly down: its parts, and those still standing", function () {
  var flats = stand(founded(newWorld(), SPOT), FLATS, at(1, 1)),
    [first, second, third, yard] = flats.tiles(),
    parts = () => {
      var { parts, standing } = describe(null, flats);

      return standing + "/" + parts;
    },
    is = [parts()];

  flats.knock([first]);
  is.push(parts());
  flats.knock([first, second]);
  is.push(parts());
  // (a yard is no part of it, wrecked or not)
  flats.yards = [yard];
  is.push(parts());
  flats.knock([yard]);
  is.push(parts());
  flats.knock([third]);
  is.push(parts());
  expect(is).toEqual(["4/4", "3/4", "2/4", "1/3", "1/3", "0/3"]);
});
