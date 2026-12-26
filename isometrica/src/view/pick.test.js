import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { castRay } from "./pick";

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
    hit = new Float64Array(3);

  it("whole, is where the look meets the hill", () => {
    expect(castRay(ray, world(), hit)).toBe(at(100, 50));
  });

  it("is where the rock is cut through, inside the hill", () => {
    // the cut at 10 steps: met there, 15 tiles on
    expect(castRay(ray, world(), hit, 2.5)).toBe(at(105, 50));
    expect(hit[2]).toBeCloseTo(15, 6);
  });

  it("goes on to the ground lower than the cut, and is as it was with one over it", () => {
    var far = [110.5, 50.5, 40, 1, 0, -2];

    // through where the hill's edge was
    expect(castRay(far, world(), hit, 2.5)).toBe(at(128, 50));
    expect(hit[2]).toBeCloseTo(18, 6);
    expect(castRay(ray, world(), hit, 100)).toBe(at(100, 50));
  });
});
