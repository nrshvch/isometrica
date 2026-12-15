import { describe, expect, it } from "vitest";
import GridCache from "./index.js";

describe("GridCache", function () {
  it("gives the function's values, working each whole point out once", function () {
    var calls = 0,
      f = function (x, y) {
        calls++;

        return Math.sin(x * 0.37) * Math.cos(y * 0.11) + x / 7;
      },
      c = GridCache(f, { page: 16, pages: 16 });

    for (var r = 0; r < 3; r++)
      for (var y = -20; y < 20; y++)
        for (var x = -20; x < 20; x++) expect(c.get(x, y)).toBe(f(x, y));
    //40 x 40 points over 4 x 4 pages, each worked out once (and f's own
    //3 x 1600 calls above)
    expect(calls).toBe(1600 + 3 * 1600);
  });

  it("works out a point off the whole numbers each time", function () {
    var calls = 0,
      c = GridCache(function (x, y) {
        calls++;

        return x + y;
      });

    expect(c.get(0.5, 2)).toBe(2.5);
    expect(c.get(0.5, 2)).toBe(2.5);
    expect(c.get(2 ** 33, 1)).toBe(2 ** 33 + 1);
    expect(calls).toBe(3);
  });

  it("gives up the least recently used page, and stays right", function () {
    var calls = 0,
      c = GridCache(
        function (x, y) {
          calls++;

          return x * 1000 + y;
        },
        { page: 4, pages: 2 },
      );

    c.get(0, 0); //page 0, 0
    c.get(4, 0); //page 1, 0
    c.get(0, 1); //page 0, 0 again: 1, 0 the least recent
    c.get(8, 0); //page 2, 0 in place of 1, 0
    expect(c.size).toBe(2);
    expect(calls).toBe(4);
    c.get(0, 0); //still kept
    expect(calls).toBe(4);
    expect(c.get(4, 0)).toBe(4000); //given up: worked out again
    expect(calls).toBe(5);
    //pages far apart that share a place in the near table
    expect(c.get(32, 0)).toBe(32000);
    expect(c.get(0, 0)).toBe(0);
    expect(c.get(-5, -9)).toBe(-5009);
  });
});
