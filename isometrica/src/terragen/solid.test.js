import { describe, expect, it } from "vitest";
import { Dug, fill, STEP } from "./solid.js";
import { cliffs } from "./cliffs.js";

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
    var s = fill(hills, BOX, [], 3),
      top = skin(s);

    // a tile's corners the map's, its middle on it
    for (var y = 0; y < 48; y++)
      for (var x = 0; x < 48; x++) {
        var c = (y + 1) * s.nx + x + 1,
          own = [0, 1, 2, 3].map(
            (q) => hills(BOX.x + x + (q & 1), BOX.y + y + (q >> 1)) * STEP,
          );

        expect(s.skin(c)[0].own.slice(0, 4)).toEqual(own);
        expect(top[c]).toBeCloseTo(s.tops[c], 4);
        expect(top[c]).toBeGreaterThanOrEqual(Math.min(...own) - 1e-4);
        expect(top[c]).toBeLessThanOrEqual(Math.max(...own) + 1e-4);
      }
  });

  it("has the ground by a cliff as the map has it, up to the wall", function () {
    var s = fill(cliff, BOX, [], 3);

    skin(s).forEach((top, c) => expect(top).toBeCloseTo(s.tops[c], 4));
  });

  it("digs a hollow by the tiles: whole steps at their corners, a slope's at most", function () {
    var dug = new Dug(),
      flat = () => 100;

    // down six tiles over thirty
    dug.hollow([30005, 36020.3, 16], [30035, 36020.3, 10], 1.7);

    var s = fill(flat, BOX, dug.strokes, 3),
      n = 0;

    for (var x = 6; x < 34; x++) {
      var list = s.skin((20 + 1) * s.nx + x + 1);

      if (list.length < 3) continue;
      n++;
      expect(list.length).toBe(3);
      list.forEach((at) => {
        expect(at.own).not.toBe(null);
        at.own.slice(0, 4).forEach((h) => expect((h / STEP) % 1).toBe(0));
        expect(Math.max(...at.own) - Math.min(...at.own)).toBeLessThan(1);
      });
      // the floor goes on into the next tile's
      var next = s.skin((20 + 1) * s.nx + x + 2)[0].own;

      expect(next[0]).toBe(list[0].own[1]);
    }
    expect(n).toBeGreaterThan(20);
    // back from a save the same
    var again = new Dug();

    dug.rows().forEach((r) => again.put(r));
    expect(fill(flat, BOX, again.strokes, 3).f).toEqual(s.f);
  });

  it("breaks the ground where it rises more than the slope allows", function () {
    // three steps between two flats
    var step = (x) => (x > 30024 ? 63 : 60),
      row = (slope) => {
        var s = fill(step, BOX, [], slope),
          c = 20 * s.nx + 25;

        return s.skin(c)[0].own.slice(0, 4);
      };

    cliffs.lean = false;
    expect(row(3)).toEqual([15, 15.75, 15, 15.75]);
    expect(row(2)).toEqual([15, 15, 15, 15]);
    // its foot goes up to it, two steps at most
    cliffs.lean = true;
    row(2).forEach((h, i) => {
      expect(h).toBeGreaterThanOrEqual(15);
      expect(h).toBeLessThanOrEqual(i & 1 ? 15.5 : 15);
    });
  });

  // at a tile's middle
  function at(s, x, y, z) {
    return s.f[
      ((y - BOX.y + 1) * s.nx + (x - BOX.x + 1)) * s.ny + (z - s.z0) * s.layers
    ];
  }

  it("digs a tunnel: air with rock over it, along the stroke alone", function () {
    var dug = new Dug();

    dug.add([30010, 36010.5, 6], [30039, 36010.5, 6], 2);
    expect(dug.near(30048, 36000, 30096, 36048)).toEqual([]);

    var s = fill(hills, BOX, dug.near(30000, 36000, 30048, 36048), 3);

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

    var s = fill(flat, BOX, dug.strokes, 3),
      top = skin(s),
      c = (x, y) => top[(y + 1) * s.nx + x + 1];

    expect(c(10, 20)).toBeLessThan(13.8);
    expect(c(10, 28)).toBeCloseTo(15, 4);
    expect(c(19, 21)).toBeGreaterThan(15.2);
  });
});
