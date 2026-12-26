import { describe, expect, it } from "vitest";
import { fill, STEP } from "./solid.js";

var BOX = { x: 30000, y: 36000, w: 48, h: 48 };

// rolling land, a step a tile at the most; and the same with a cliff in it
function hills(x, y) {
  return Math.round(60 + 9 * Math.sin(x / 11) + 7 * Math.cos(y / 13));
}

function cliff(x, y) {
  return hills(x, y) + (x > 30024 ? 24 : 0);
}

// each column: how high its topmost rock ends, tiles
function skin(s) {
  return Array.from({ length: s.nx * s.nz }, function (_, c) {
    for (var j = s.ny - 2; j >= 0; j--) {
      var a = s.f[c * s.ny + j],
        b = s.f[c * s.ny + j + 1];

      if (a > 0) return s.z0 + (j + a / (a - b)) / s.layers;
    }
  });
}

describe("solid", function () {
  it("leaves the map's ground where the map has it", function () {
    var s = fill(hills, BOX, 3),
      top = skin(s);

    // a tile's corners the map's, its middle on it
    for (var y = 0; y < 48; y++)
      for (var x = 0; x < 48; x++) {
        var c = (y + 1) * s.nx + x + 1,
          own = [0, 1, 2, 3].map(
            (q) => hills(BOX.x + x + (q & 1), BOX.y + y + (q >> 1)) * STEP,
          );

        expect(s.skin(c)[0].own.slice(0, 4)).toEqual(own);
        expect(top[c]).toBeCloseTo(s.skin(c)[0].own[4], 4);
        expect(top[c]).toBeGreaterThanOrEqual(Math.min(...own) - 1e-4);
        expect(top[c]).toBeLessThanOrEqual(Math.max(...own) + 1e-4);
      }
  });

  it("has the ground by a cliff as the map has it, up to the wall", function () {
    var s = fill(cliff, BOX, 3);

    skin(s).forEach((top, c) =>
      expect(top).toBeCloseTo(s.skin(c)[0].own[4], 4),
    );
  });

  it("breaks the ground where it rises more than the slope allows", function () {
    // three steps between two flats
    var step = (x) => (x > 30024 ? 63 : 60),
      row = (slope) => {
        var s = fill(step, BOX, slope),
          c = 20 * s.nx + 25;

        return s.skin(c)[0].own.slice(0, 4);
      };

    expect(row(3)).toEqual([15, 15.75, 15, 15.75]);
    expect(row(2)).toEqual([15, 15, 15, 15]);
  });
});
