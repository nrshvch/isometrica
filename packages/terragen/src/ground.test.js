import { describe, expect, it } from "vitest";
import { makeGround, workBlock } from "./ground.js";

// a cliff of 6 steps, one of 20, a needle, and the sea
function height(x, y) {
  if (x === 10 && y === 10) return 40;
  if (x < 4) return -2;

  return x < 5 ? 0.3 : x < 20 ? 3 : x < 40 ? 9 : 29;
}

describe("the ground's blocks", function () {
  it("has the heights as they are, land a step over the sea", function () {
    var g = makeGround({ seed: 1, height });

    // (clear of the cliffs, which lean)
    expect([3, 4, 5, 15, 25, 35, 45].map((x) => g.pointHeight(x, 30))).toEqual([
      -2, 1, 3, 3, 9, 9, 29,
    ]);
    expect(g.pointHeight(10, 10)).toBe(40);
  });

  it("goes to the nearest step, whatever the Earth hands it", function () {
    var g = makeGround({ seed: 1, height: (x) => 3 + (x >> 4) / 4 });

    expect([8, 24, 40, 56].map((x) => g.pointHeight(x, 8))).toEqual([
      3, 3, 4, 4,
    ]);
  });

  it("keeps the first of a block's heights, handed in twice", function () {
    var g = makeGround({ seed: 1, height }),
      n = g.BLOCK * g.BLOCK;

    expect(n).toBe(workBlock({ height }, 0, 0).length);
    g.put(2, 3, new Int16Array(n).fill(7));
    g.put(2, 3, new Int16Array(n).fill(8));
    expect(g.pointHeight(2 * g.BLOCK, 3 * g.BLOCK)).toBe(7);
    expect(g.counts).toEqual({ worked: 0, put: 1 });
  });

  it("asks a point's height once, and no other's but two round", function () {
    var asked = 0,
      g = makeGround({ seed: 1, height: () => (asked++, 5) });

    g.pointHeight(70, 70);
    g.pointHeight(127, 127);
    expect(asked).toBe(68 * 68);
  });

  it("says which world it is, and its heights unshaped: as they are, and to the step", function () {
    var g = makeGround({ seed: 7, height });

    expect(g.seed).toBe(7);
    // (4 is over the sea by less than half a step; 19 and 20 are a cliff)
    expect([3, 4, 19, 20].map((x) => g.height(x, 30))).toEqual([-2, 0.3, 3, 9]);
    expect([3, 4, 19, 20].map((x) => g.roughHeight(x, 30))).toEqual([
      -2, 0, 3, 9,
    ]);
    g = makeGround({ seed: 7, height: (x) => x / 4 });
    expect([1, 2, 3, 5, 7].map((x) => g.roughHeight(x, 0))).toEqual([
      0, 1, 1, 1, 2,
    ]);
    expect(g.counts.worked).toBe(0);
  });

  it("tells every block of the world from every other", function () {
    var high = (x, y) => 5 + (x >> 6) + 2000 * (y >> 6),
      g = makeGround({ seed: 1, height: high });

    // a row of them kept, then the next one's first
    for (var bx = 1; bx < 1024; bx++) g.pointHeight(bx * 64 + 32, 32);
    [0, 1, 511, 1023].forEach((n) =>
      expect(g.pointHeight(n * 64 + 32, 64 + 32)).toBe(n + 2005),
    );
  });

  // the heights along x, all the ways they go for the places along y
  function ways(high, xs) {
    var g = makeGround({ seed: 1, height: high }),
      out = new Set();

    for (var y = 0; y < 400; y++)
      out.add(xs.map((x) => g.pointHeight(x, y)).join());

    return [...out].sort();
  }

  it("goes down two steps at most to a cliff and up two from its foot, in places", function () {
    // the top, its foot, and what is a tile back from each
    var all = ways((x) => (x < 20 ? 9 : 29), [18, 19, 20, 21]);

    expect(all.length).toBeGreaterThan(5);
    all.forEach((row) => expect(row).toMatch(/^9,(9|10|11),(27|28|29),29$/));
  });

  it("makes a step of a tile's height a slope two tiles long", function () {
    expect(ways((x) => (x < 20 ? 9 : 13), [18, 19, 20, 21])).toEqual([
      "9,9,11,13",
      "9,9,13,13",
    ]);
    // and one of six three tiles
    expect(ways((x) => (x < 20 ? 9 : 15), [18, 19, 20, 21])).toContain(
      "9,11,13,15",
    );
  });

  it("leaves a ledge and a ridge a tile wide as high as they were", function () {
    expect(ways((x) => (x === 20 || x === 21 ? 29 : 9), [20, 21])).toEqual([
      "29,29",
    ]);
    expect(ways((x) => (x < 20 ? 9 : x < 22 ? 29 : 49), [20, 21])).toEqual([
      "29,29",
    ]);
  });

  it("goes down to the sea over a cliff, not on a beach, and never up from it", function () {
    var all = ways((x) => (x < 20 ? -4 : 15), [19, 20, 21]);

    expect(all).toEqual(["-4,13,15", "-4,14,15", "-4,15,15"]);
    expect(ways((x) => Math.min(6, x - 20), [19, 20, 21, 22, 25])).toEqual([
      "-1,0,1,2,5",
    ]);
    expect(ways((x) => (x < 20 ? -4 : 2), [19, 20, 21])).toEqual(["-4,2,2"]);
  });
});
