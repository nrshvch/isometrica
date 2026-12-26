import { afterEach, describe, expect, it } from "vitest";
import { makeGround, smoothing } from "./ground.js";

// a cliff of 6 steps, one of 20, a needle, and the sea
function height(x, y) {
  if (x === 10 && y === 10) return 40;
  if (x < 4) return -2;

  return x < 5 ? 0.3 : x < 20 ? 3 : x < 40 ? 9 : 29;
}

describe("the ground's blocks", function () {
  afterEach(function () {
    smoothing.on = false;
  });

  it("has the heights as they are, land a step over the sea", function () {
    var g = makeGround({ seed: 1, height });

    expect([3, 4, 5, 19, 20, 39, 40].map((x) => g.pointHeight(x, 30))).toEqual([
      -2, 1, 3, 3, 9, 9, 29,
    ]);
    expect(g.pointHeight(10, 10)).toBe(40);
  });

  it("asks a point's height once, and no other's", function () {
    var asked = 0,
      g = makeGround({ seed: 1, height: () => (asked++, 5) });

    g.pointHeight(70, 70);
    g.pointHeight(127, 127);
    expect(asked).toBe(64 * 64);
  });

  it("smoothing on: a low cliff a slope, a high one left, no needle", function () {
    var g = makeGround({ seed: 1, height }),
      row = () =>
        Array.from({ length: 64 }, (_, x) => g.pointHeight(x, 30)).map(
          (h, x, r) => (x ? h - r[x - 1] : 0),
        );

    expect(Math.max(...row().slice(12, 30))).toBe(6);
    smoothing.on = true;
    // kept till it is told
    expect(Math.max(...row().slice(12, 30))).toBe(6);
    g.renew();
    expect(Math.max(...row().slice(12, 30))).toBeLessThan(4);
    expect(row()[40]).toBeGreaterThan(15);
    expect(g.pointHeight(10, 10)).toBeLessThan(10);
  });
});
