import { describe, expect, it } from "vitest";
import Climate from "isometrica/core/climate";
import {
  APRON,
  CHANNELS,
  EARTH,
  SAND,
  SEA,
  SHORE,
  Sampling,
  WORLD,
  highOf,
  printOf,
  texel,
} from "./sample";
import { across, levelsOf } from "./levels";
import { Changes } from "./changes";

function hills(x, y) {
  return Math.round(12 * Math.sin(x / 40) + 9 * Math.cos(y / 31));
}

function whole(x0, y0, step, size) {
  var s = new Sampling(hills, x0, y0, step, size);

  expect(s.run(Infinity)).toBe(true);

  return s;
}

describe("worldmap", () => {
  it("tells land from sea by the texel, whatever its height", () => {
    for (var h = 1; h < 260; h++) expect(highOf(h)).toBeGreaterThan(SHORE);
    for (h = 0; h > -90; h--) expect(highOf(h)).toBeLessThanOrEqual(SEA);
    expect(highOf(0.2)).toBeGreaterThan(SHORE);
  });

  it("has a tile's apron as the tile beside it has it, at any step", () => {
    [1, 2, 8, 16].forEach(function (step) {
      var n = 32,
        a = whole(37000, 30000, step, n),
        b = whole(37000 + n * step, 30000, step, n);

      for (var j = 0; j < a.side; j++)
        for (var i = 0; i < 2 * APRON; i++)
          for (var c = 0; c < CHANNELS; c++)
            expect(a.data[(j * a.side + n + i) * CHANNELS + c]).toBe(
              b.data[(j * b.side + i) * CHANNELS + c],
            );
    });
  });

  it("comes out the same a slice at a time", () => {
    var s = new Sampling(hills, 37000, 30000, 2, 32),
      slices = 0;

    // a deadline gone by already does nothing, and loses nothing
    expect(s.run(-1)).toBe(false);
    while (!s.run(performance.now() + 0.05)) slices++;
    expect(slices).toBeLessThan(10000);
    expect(s.data).toEqual(whole(37000, 30000, 2, 32).data);
  });

  it("knows one world from another, and from itself changed", () => {
    var print = printOf(1, hills);

    expect(printOf(1, hills)).toBe(print);
    expect(printOf(2, hills)).not.toBe(print);
    expect(
      printOf(1, function (x, y) {
        return hills(x, y) + (x > 60000 ? 1 : 0);
      }),
    ).not.toBe(print);
  });

  it("covers the world with whole tiles at every level, finer each", () => {
    [true, false].forEach(function (made) {
      var levels = levelsOf(made);

      levels.forEach(function (level, l) {
        expect(across(level) % 1).toBe(0);
        expect(across(level) * level.step * level.size).toBe(WORLD);
        // a tile's key has a byte for each way
        expect(across(level)).toBeLessThanOrEqual(256);
        if (l) expect(level.step).toBeLessThan(levels[l - 1].step);
      });
    });
  });

  it("has the desert sand and the bare ground earth", () => {
    var out = new Uint8Array(CHANNELS),
      c = Climate.CENTER;

    texel(out, 0, c[0], c[1], 5, 0, 0, false);
    expect(out[1] & 7).toBe(SAND);
    texel(out, 0, c[0], c[1], 5, 0, 0, true);
    expect(out[1] & 7).toBe(EARTH);
  });

  it("reads what players changed, and each change once", () => {
    var at = (50000 << 16) ^ 37000,
      shaped = { [at]: 7 },
      terrain = {
        shapedHeight: (p) => shaped[p],
        shapedPoints: () => Object.keys(shaped).map(Number),
        clearedTiles: { [at + 1]: true },
        getRoughHeight: function (x, y) {
          var p = shaped[(y << 16) ^ x];

          return p === undefined ? 3 : p;
        },
        bareFor: function () {
          return -1;
        },
        beingCleared: function () {
          return false;
        },
      },
      changes = new Changes({ terrain: terrain });

    var list = changes.ground();

    expect(list.length).toBe(10);
    expect(list.slice(0, 3)).toEqual([37000, 50000, highOf(7)]);
    expect(changes.ground()).toEqual([]);
    shaped[at] = 0;
    expect(changes.ground().slice(0, 3)).toEqual([37000, 50000, SEA]);
  });
});
