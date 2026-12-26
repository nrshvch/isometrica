import { afterEach, describe, expect, it } from "vitest";
import { makeGround } from "./ground.js";
import { cliffs } from "./cliffs.js";

// a cliff of 6 steps, one of 20, a needle, and the sea
function height(x, y) {
  if (x === 10 && y === 10) return 40;
  if (x < 4) return -2;

  return x < 5 ? 0.3 : x < 20 ? 3 : x < 40 ? 9 : 29;
}

describe("the ground's blocks", function () {
  afterEach(function () {
    cliffs.lean = 2;
  });

  it("has the heights as they are, land a step over the sea", function () {
    cliffs.lean = 0;

    var g = makeGround({ seed: 1, height });

    expect([3, 4, 5, 19, 20, 39, 40].map((x) => g.pointHeight(x, 30))).toEqual([
      -2, 1, 3, 3, 9, 9, 29,
    ]);
    expect(g.pointHeight(10, 10)).toBe(40);
  });

  it("asks a point's height once, and no other's but one round", function () {
    var asked = 0,
      g = makeGround({ seed: 1, height: () => (asked++, 5) });

    g.pointHeight(70, 70);
    g.pointHeight(127, 127);
    expect(asked).toBe(66 * 66);
  });

  it("comes down two steps at most over a cliff, which stays one", function () {
    var g = makeGround({ seed: 1, height }),
      drops = new Set();

    for (var y = 20; y < 130; y++) {
      drops.add(9 - g.pointHeight(20, y)).add(29 - g.pointHeight(40, y));
      // six steps: no more than one of them
      expect(g.pointHeight(20, y)).toBeGreaterThan(7);
      expect([5, 19, 21, 39, 41].map((x) => g.pointHeight(x, y))).toEqual([
        3, 3, 9, 9, 29,
      ]);
    }
    expect([...drops].sort()).toEqual([0, 1, 2]);
    cliffs.lean = 0;
    g.renew();
    expect(g.pointHeight(40, 30)).toBe(29);
  });

  it("leaning steeper, a cliff low enough is two tiles' even slope", function () {
    // six steps, and twenty
    var g = makeGround({ seed: 1, height }),
      of = (lean) => {
        cliffs.lean = lean;
        g.renew();

        return [20, 40].map((x) => g.pointHeight(x, 30));
      };

    expect(of(4)[0]).toBe(6);
    expect(of(8)[0]).toBe(6);
    expect(of(12)).toEqual([6, 19]);
    // too high for eight and eight: a wall is left
    expect(of(8)[1]).toBeGreaterThanOrEqual(21);
  });
});
