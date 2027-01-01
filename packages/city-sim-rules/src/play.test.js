/**
 * What the view is told by the game (play.js), before there is a city and after:
 * as the city itself has it.
 */
import { expect, it } from "vitest";
import { at, scene } from "../fixtures/deeds";
import { newWorld } from "../fixtures/play";
import { citiesOf, playOf } from "./world";

var HALL = 3,
  ROAD = 4,
  TOWER = 10,
  FARM = 4012,
  SHOP = 1130;

it("before there is a city: what the first of one would cost", function () {
  var cities = citiesOf(newWorld()),
    play = playOf(cities);

  expect([play.mine(), play.ownerOf({}), play.standing()]).toEqual([
    null,
    null,
    [],
  ]);
  expect(play.quoteBuild(FARM, [at(0, 0)], 0)).toEqual(
    cities.quoteFounding(FARM, [at(0, 0)], 0),
  );
  expect(play.costOf(FARM)).toBe(4500);
  expect(play.costOf(HALL)).toBe(0);
});

it("and after: what it says itself", function () {
  var s = scene(1e5),
    play = playOf(citiesOf(s.world)),
    b = s.stand(SHOP, 1, 0),
    look = [{ material: "gravel" }];

  expect([play.mine(), play.ownerOf(b)]).toEqual([0, 0]);
  expect(play.standing()).toBe(s.city.buildings.getBuildings());
  expect(play.quoteBuild(ROAD, [at(5, 0)], 0, look)).toEqual(
    s.city.buildings.quoteSelection(ROAD, [at(5, 0)], 0, look),
  );
  expect(play.quoteClear([b.tile])).toEqual(s.city.quoteClear([b.tile]));
  expect(play.quoteGround([at(9, 9)], 0, [{ by: 2 }])).toEqual(
    s.city.quoteTerraform([at(9, 9)], 0, [{ by: 2 }]),
  );
  s.stand(TOWER, 9, 0);
  expect([play.reachOf(SHOP), play.reachOf(TOWER) > 0]).toEqual([0, true]);
  expect(play.watered(TOWER, at(9, 0))).toContain(at(8, 0));
  expect(play.watered(SHOP, at(9, 0))).toEqual([]);
  s.world.tick();
  expect(play.wantOf(b)).toBe("no road");
});
