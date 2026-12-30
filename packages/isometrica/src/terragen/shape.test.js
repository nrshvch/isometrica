import { describe, expect, it } from "vitest";
import { shapeTile } from "./shape.js";

describe("a tile's own corners", function () {
  it("are the map's while no edge rises more than the slope", function () {
    expect(shapeTile([0, 4, 4, 8], 4, 0)).toEqual([0, 4, 4, 8]);
  });

  it("keep to one side of a break, the lower on a tie", function () {
    expect(shapeTile([20, 20, 1, 0], 4, 0)).toEqual([1, 1, 1, 0]);
    expect(shapeTile([20, 21, 20, 0], 4, 0)).toEqual([20, 21, 20, 20]);
  });

  it("never have an edge steeper than the slope, whatever the map's", function () {
    // each corner near the next one up, an edge ten steps still
    expect(shapeTile([162, 152, 156, 160], 4, 0)).toEqual([156, 152, 156, 156]);

    for (var max = 1; max <= 4; max++)
      for (var i = 0; i < 6 ** 4; i++) {
        var h = [0, 1, 2, 3].map((q) => (Math.floor(i / 6 ** q) % 6) * 2),
          [a, b, c, d] = shapeTile(h, max, 0);

        expect(
          Math.max(
            Math.abs(a - b),
            Math.abs(a - c),
            Math.abs(b - d),
            Math.abs(c - d),
          ),
        ).toBeLessThanOrEqual(max);
      }
  });
});
