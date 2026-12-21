import { describe, expect, it } from "vitest";
import {
  houseModels,
  rubbleModel,
  atlas,
  CELLS,
  COLS,
  CELL,
  convert,
} from "./models";
import { MODELS } from "./buildings";

// triangles each level may take (go3d STYLE.md: about 830, 40, 10;
// measured step 09b: 828-833, 56-61, 12; a site's furthest is its level
// 1, 18)
var BUDGET = [900, 70, 20];

describe("the converted house (step 09)", function () {
  var made = MODELS[4013];

  made.looks.concat([made.site + 1, made.site + 2]).forEach(function (name) {
    it(name + ": three levels in budget, inside the footprint", function () {
      var levels = houseModels(name);

      expect(levels.length).toBe(3);
      levels.forEach(function (g, k) {
        expect(g.triangles).toBeGreaterThan(0);
        expect(g.triangles).toBeLessThanOrEqual(BUDGET[k]);
        // 1 x 3 tiles, standing on the ground
        expect(g.bounds[0]).toBeGreaterThanOrEqual(-1e-4);
        expect(g.bounds[2]).toBeGreaterThanOrEqual(-1e-4);
        expect(g.bounds[3]).toBeLessThanOrEqual(1 + 1e-4);
        expect(g.bounds[5]).toBeLessThanOrEqual(3 + 1e-4);
        expect(g.bounds[1]).toBeGreaterThanOrEqual(-1e-4);
        expect(g.details.length).toBe(g.vertices * 4);
      });
      expect(levels[1].triangles).toBeLessThan(levels[0].triangles);
    });
  });

  it("its two looks differ, and a conversion is the same twice", function () {
    var a = houseModels(made.looks[0])[0],
      b = houseModels(made.looks[1])[0],
      boxes = [
        { x0: 0, x1: 32, y0: 0, y1: 32, z0: 0, z1: 12, color: [200, 0, 0] },
      ];

    expect(a.colors).not.toEqual(b.colors);
    expect(convert(boxes)[0].positions).toEqual(convert(boxes)[0].positions);
  });

  it("its rubble: its own boxes down, a tile at a time, low and in the tile", function () {
    var total = 0;

    for (var j = 0; j < 3; j++) {
      var g = rubbleModel(made.looks[0], 1, 3, 0, j);

      expect(g).not.toBe(null);
      expect(g.triangles).toBeGreaterThan(0);
      expect(g.triangles).toBeLessThanOrEqual(80);
      expect(g.bounds[0]).toBeGreaterThanOrEqual(-1e-4);
      expect(g.bounds[3]).toBeLessThanOrEqual(1 + 1e-4);
      expect(g.bounds[2]).toBeGreaterThanOrEqual(j - 1e-4);
      expect(g.bounds[5]).toBeLessThanOrEqual(j + 1 + 1e-4);
      // lower than the house stood (its ridge 0.7 of a tile up)
      expect(g.bounds[4]).toBeLessThan(0.35);
      total += g.triangles;
    }
    expect(rubbleModel(made.looks[0], 1, 3, 0, 0)).toBe(
      rubbleModel(made.looks[0], 1, 3, 0, 0),
    );
    // the walls' white is in the heap: the building's own boxes
    var c = rubbleModel(made.looks[0], 1, 3, 0, 0).colors,
      white = false;

    for (var v = 0; v < c.length; v += 3)
      if (c[v] > 200 && c[v + 1] > 195 && c[v + 2] > 170) white = true;
    expect(white).toBe(true);
    // measured: 48, 16, 18
    expect(total).toBeLessThanOrEqual(120);
  });

  it("the atlas has a cell for every material's side", function () {
    var t = atlas();

    expect(t.width).toBe(COLS * CELL);
    expect(t.height).toBeGreaterThanOrEqual(Math.ceil(CELLS / COLS) * CELL);
    // cell 0 is plain
    expect(t.data[0]).toBe(128);
  });
});
