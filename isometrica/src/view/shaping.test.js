import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { heights, rings } from "./shaping";
import { cliffs } from "../terragen/cliffs";

// a step at x 12, the sea's bed under x 5
function world() {
  var t = new Terrain({ buildingService: { get: () => null } });

  t.rock = () => 1;
  t.getGridPointHeight = function (i, y) {
    var x = y === undefined ? i & 0xffff : i;

    return x < 5 ? -2 : x < 12 ? 3 : x < 40 ? 4 : 7;
  };

  return t;
}

function square(x, y, n) {
  var out = [];

  for (var j = 0; j < n; j++)
    for (var i = 0; i < n; i++) out.push(Terrain.convertToIndex(x + i, y + j));

  return out;
}

describe("the heights shown while the ground is shaped", () => {
  it("has each corner of the picked and ringed ground once, against the picked", () => {
    // the southern half: its indexes are negative
    var terrain = world(),
      tiles = square(8, 40000, 2),
      list = heights(terrain, tiles, rings(tiles)),
      at = (x) => list.find((c) => c.x === x && c.y === 40000);

    expect(new Set(list.map((c) => c.x + "," + c.y)).size).toBe(9 * 9);
    // (the sea's cliff at x 5: both its sides)
    expect(list.length).toBe(9 * 10);
    expect(at(9)).toMatchObject({ h: 3, over: 0 });
    expect(at(12)).toMatchObject({ h: 4, over: 1 });
  });

  it("numbers the picked ground alone when there is much, none of too much", () => {
    var terrain = world(),
      tiles = square(60, 20, 25);

    expect(heights(terrain, tiles, rings(tiles)).length).toBe(26 * 26);
    tiles = square(60, 20, 40);
    expect(heights(terrain, tiles, rings(tiles))).toEqual([]);
  });

  it("has the ground as it is where it was dug, and both sides of a break", () => {
    var terrain = world(),
      was = Terrain.MAX_SLOPE,
      at = (x, y) =>
        heights(terrain, square(x - 1, y - 1, 2), {})
          .filter((c) => c.x === x && c.y === y)
          .map((c) => c.h);

    terrain.dug.add([23.5, 30.5, 1], [26.5, 30.5, 1], 2);
    // four dug tiles about it; the first tile left as it was
    expect(at(25, 31)[0]).toBeLessThan(-3);
    expect(at(20, 31)).toEqual([4]);
    expect(at(25, 34)).toEqual([4]);
    expect(at(40, 60)).toEqual([7]);
    Terrain.MAX_SLOPE = 2;
    cliffs.lean = false;
    expect([at(40, 60)[0], at(40, 60).pop()]).toEqual([4, 7]);
    cliffs.lean = true;
    Terrain.MAX_SLOPE = was;
  });
});
