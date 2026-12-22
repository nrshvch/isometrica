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

// triangles each level may take (measured step 11: 1156-1161, 56-61, 12 -
// level 0 was 828-833 before what lies on a wall was paint in its plane,
// the wall's face cut round each piece; a site's furthest is its level 1,
// 18)
var BUDGET = [1200, 70, 20];

describe("the converted house (step 09)", function () {
  var made = MODELS[4013];

  // step 11, the buildings' rule: at level 0 nothing as thin as a window's
  // frame, its pane or a shutter (0.25-0.6 units) stands out of the house's
  // walls - they are paint in the wall's plane
  it("windows, shutters and beams lie in the walls' planes", function () {
    made.looks.forEach(function (id) {
      var g = houseModels(id)[0],
        // the house's walls (its biggest box: x 3..25, y 7..24, up to
        // 15), tiles
        x0 = 3 / 32,
        x1 = 25 / 32,
        z0 = 7 / 32,
        z1 = 24 / 32,
        on = 0;

      for (var v = 0; v < g.vertices; v++) {
        var x = g.positions[v * 3],
          y = g.positions[v * 3 + 1],
          z = g.positions[v * 3 + 2];

        // between the plinth's top and the eaves, up the wall
        if (y < 2 / 32 || y > 12 / 32) continue;
        [
          [x, x0, -1, z, z0, z1],
          [x, x1, 1, z, z0, z1],
          [z, z0, -1, x, x0, x1],
          [z, z1, 1, x, x0, x1],
        ].forEach(function (f) {
          var out = (f[0] - f[1]) * f[2] * 32;

          if (f[3] < f[4] + 0.01 || f[3] > f[5] - 0.01) return;
          // on the wall, or standing well off it (a window box, the
          // roof): never a board's depth out
          if (Math.abs(out) < 1e-3) on++;
          expect(
            out > 0.05 && out < 0.7,
            id + " " + [out, x * 32, y * 32, z * 32].join(" "),
          ).toBe(false);
        });
      }
      expect(on).toBeGreaterThan(100);
    });
  });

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
