import { describe, expect, it } from "vitest";
import { Dug, fill, RES, STEP } from "./solid.js";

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

      if (a > 0) return s.z0 + (j + a / (a - b)) / RES;
    }
  });
}

describe("solid", function () {
  it("leaves the map's ground where the map has it", function () {
    var s = fill(1, hills, BOX, []),
      top = skin(s);

    for (var y = 0; y <= 48; y++)
      for (var x = 0; x <= 48; x++)
        expect(top[y * RES * s.nx + x * RES]).toBeCloseTo(
          hills(BOX.x + x, BOX.y + y) * STEP,
          4,
        );
  });

  it("moves the ground at a cliff only, and hangs rock over air there", function () {
    var s = fill(1, cliff, BOX, []),
      top = skin(s),
      over = 0;

    for (var y = 0; y <= 48; y++)
      for (var x = 0; x <= 48; x++) {
        if (x > 20 && x < 29) continue;
        expect(top[y * RES * s.nx + x * RES]).toBeCloseTo(
          cliff(BOX.x + x, BOX.y + y) * STEP,
          4,
        );
      }
    for (var c = 0; c < s.nx * s.nz; c++)
      for (var j = 1; j < s.ny; j++)
        if (s.f[c * s.ny + j - 1] <= 0 && s.f[c * s.ny + j] > 0) {
          over++;
          break;
        }
    expect(over).toBeGreaterThan(20);
  });

  function at(s, x, y, z) {
    return s.f[
      ((y - BOX.y) * RES * s.nx + (x - BOX.x) * RES) * s.ny + (z - s.z0) * RES
    ];
  }

  it("digs a tunnel: air with rock over it, along the stroke alone", function () {
    var dug = new Dug();

    dug.add([30010, 36010, 6], [30038, 36010, 6], 2);
    expect(dug.near(30048, 36000, 30096, 36048)).toEqual([]);

    var s = fill(1, hills, BOX, dug.near(30000, 36000, 30048, 36048));

    for (var x = 30010; x <= 30038; x++) {
      expect(at(s, x, 36010, 6)).toBeCloseTo(-2, 4);
      expect(at(s, x, 36010, 9)).toBeGreaterThan(0);
      expect(at(s, x, 36010, 3)).toBeGreaterThan(0);
      expect(at(s, x, 36014, 6)).toBeGreaterThan(0);
    }
    expect(at(s, 30042, 36010, 6)).toBeGreaterThan(0);
  });

  it("digs a ditch along the ground, and heaps a dam across it", function () {
    var dug = new Dug(),
      flat = () => 60;

    dug.add([30005, 36020, 15], [30040, 36024, 15], 1.5);
    dug.add([30020, 36015, 14], [30020, 36030, 14], 1.5, true);

    var s = fill(1, flat, BOX, dug.strokes),
      top = skin(s),
      c = (x, y) => top[(y * s.nx + x) * RES];

    expect(c(10, 20.5)).toBeLessThan(13.8);
    expect(c(10, 28)).toBeCloseTo(15, 4);
    expect(c(20, 21.5)).toBeGreaterThan(15.2);
  });
});
