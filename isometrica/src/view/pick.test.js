import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { castRay, CUT } from "./pick";

// a hill of 20 steps from x 100 to 120, over flat ground at 4
function world() {
  var t = new Terrain({ buildingService: { get: () => null } });

  t.getGridPointHeight = function (i, y) {
    var x = y === undefined ? i & 0xffff : i;

    return x >= 100 && x < 120 ? 20 : 4;
  };

  return t;
}

describe("the tile under a pixel, the world cut open", () => {
  var at = (x, y) => Terrain.convertToIndex(x, y),
    // down and along x: 2 steps down a tile
    ray = [90.5, 50.5, 40, 1, 0, -2],
    hit = new Float64Array(4);

  it("whole, is where the look meets the hill", () => {
    expect(castRay(ray, world(), hit)).toBe(at(100, 50));
  });

  // open at 10 steps, 60 tiles round
  var open = { x: 105, y: 50, r: 60, h: 10 };

  it("is no tile where the rock is cut through, inside the hill", () => {
    // the cut at 10 steps: met there, 15 tiles on
    expect(castRay(ray, world(), hit, open)).toBe(-1);
    expect(Array.from(hit)).toEqual([105, 50, expect.closeTo(15), CUT]);
  });

  it("goes on to the ground lower than the cut, and is as it was with one over it", () => {
    var far = [110.5, 50.5, 40, 1, 0, -2];

    // through where the hill's edge was
    expect(castRay(far, world(), hit, open)).toBe(at(128, 50));
    expect(hit[2]).toBeCloseTo(18, 6);
    expect(castRay(ray, world(), hit, { ...open, h: 100 })).toBe(at(100, 50));
    // and where it is not cut at all
    expect(castRay(ray, world(), hit, { ...open, r: 4 })).toBe(at(100, 50));
  });

  it("is the floor of a hollow, through its way in or the cut", () => {
    var t = world(),
      blocks = [];

    for (var x = 100; x < 120; x++) blocks.push([at(x, 50), 4]);
    t.reshape(t.hollows.dig(blocks));

    var inside = castRay([96.5, 50.5, 9, 1, 0, -1], t, hit),
      over = castRay([105.5, 50.5, 40, 0, 0, -1], t, hit, { ...open, h: 6 });

    expect(inside).toBe(Terrain.cellOf(at(101, 50), 20));
    expect(over).toBe(Terrain.cellOf(at(105, 50), 20));
    expect(castRay([105.5, 50.5, 40, 0, 0, -1], t, hit)).toBe(at(105, 50));
  });
});
