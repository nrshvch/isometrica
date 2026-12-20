import { describe, expect, it } from "vitest";
import { houseModels, atlas, CELLS, COLS, CELL, convert } from "./models";
import { MODELS } from "./buildings";

// triangles each level may take (go3d STYLE.md budgets, measured step 09)
var BUDGET = [1600, 480, 60];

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

  it("the atlas has a cell for every material's side", function () {
    var t = atlas();

    expect(t.width).toBe(COLS * CELL);
    expect(t.height).toBeGreaterThanOrEqual(Math.ceil(CELLS / COLS) * CELL);
    // cell 0 is plain
    expect(t.data[0]).toBe(128);
  });
});
