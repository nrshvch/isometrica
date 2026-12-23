import { describe, expect, it } from "vitest";
import {
  houseModels,
  lookModels,
  ridged,
  rubbleModel,
  atlas,
  CELLS,
  COLS,
  CELL,
  convert,
} from "./models";
import { MODELS, lookOf } from "./buildings";
import {
  FOOTPRINTS,
  lookFor,
  housesOf,
  houseBoxes,
} from "../shared/gen/houses";
import BuildingData from "../data/buildings";
import { pensFor } from "./animals";

// triangles each level may take a tile (measured step 11 on the croft:
// 1156-1161, 292, 12 - level 0 was 828-833 before what lies on a wall was
// paint in its plane, the wall's face cut round each piece; level 1 keeps
// the windows, shutters and doors since the review; a site's furthest is
// its level 1)
var BUDGET = [1200, 320, 20];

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

// a footprint's designs and layouts, each once, the other options in turn
function looksOf(footprint) {
  var designs = FOOTPRINTS[footprint],
    out = [],
    turn = 0;

  designs.forEach(function (d, di) {
    d.axes.layout.forEach(function (layout) {
      var rolls = [(di + 0.5) / designs.length],
        i = 0;

      Object.keys(d.axes).forEach(function (axis) {
        var of = d.axes[axis],
          at = axis === "layout" ? of.indexOf(layout) : turn++ % of.length;

        rolls.push((at + 0.5) / of.length);
      });
      out.push(
        lookFor(footprint, function () {
          return rolls[i++];
        }),
      );
    });
  });
  return out;
}

describe("the farms (step 11)", function () {
  // triangles a tile of footprint each level may take
  var A_TILE = [1000, 200, 12];

  Object.keys(MODELS).forEach(function (code) {
    var data = BuildingData[code],
      tiles = data.sizeX * data.sizeY;

    it(
      code +
        " " +
        data.name +
        ": every design and layout a model in budget, in its footprint",
      function () {
        var looks = looksOf(MODELS[code].footprint);

        expect(looks.length).toBeGreaterThanOrEqual(3);
        looks.forEach(function (look) {
          var levels = lookModels(look, 0);

          levels.forEach(function (g, k) {
            expect(g.triangles).toBeGreaterThan(0);
            expect(g.triangles).toBeLessThanOrEqual(A_TILE[k] * tiles);
            expect(g.bounds[0]).toBeGreaterThanOrEqual(-1e-4);
            expect(g.bounds[2]).toBeGreaterThanOrEqual(-1e-4);
            expect(g.bounds[3]).toBeLessThanOrEqual(data.sizeX + 1e-4);
            expect(g.bounds[5]).toBeLessThanOrEqual(data.sizeY + 1e-4);
          });
          // going up, both stages
          expect(lookModels(look, 1)[0].triangles).toBeGreaterThan(0);
          expect(lookModels(look, 2)[0].triangles).toBeGreaterThan(0);
        });
      },
    );

    it(
      code +
        ": nothing stands on edge on a roof - a ridge is a low cap on both slopes",
      function () {
        looksOf(MODELS[code].footprint).forEach(function (look) {
          housesOf(look).forEach(function (h) {
            var boxes = houseBoxes(h.id),
              out = ridged(boxes),
              caps = 0;

            out.forEach(function (b, i) {
              if (b === boxes[i]) return;
              caps++;
              // was a unit across and two high; now three across, sloped,
              // its top a third of a unit over the slopes' meeting
              expect(Math.min(b.x1 - b.x0, b.y1 - b.y0)).toBeCloseTo(3, 5);
              expect(b.cuts.length).toBe(2);
              expect(b.z1).toBeLessThan(boxes[i].z1);
              expect(b.z1 - b.z0).toBeLessThanOrEqual(1.21);
            });
            // every gable has its ridge
            expect(caps).toBeGreaterThan(0);
          });
        });
      },
    );
  });

  it("a building's look is the core's where it keeps one, else its tile's, the same each time", function () {
    var kept = looksOf("village-1x3")[2];

    expect(lookOf(kept, 5, 4013)).toBe(kept);
    expect(lookOf(null, 5, 4013)).toBe(lookOf(null, 5, 4013));
    expect(lookOf({ material: "x" }, 5, 4013)).toBe(lookOf(null, 5, 4013));

    var seen = new Set();

    for (var tile = 0; tile < 200; tile++)
      seen.add(housesOf(lookOf(null, tile * 977, 4013))[0].id);
    // three layouts, four walls, three roofs: most of the 36 in 200 farms
    expect(seen.size).toBeGreaterThan(25);
  });

  it("a farm's pens turn with it and stay on its footprint", function () {
    var look = looksOf("village-2x2").find(function (l) {
        return /farmyard22\/cows/.test(l.tiles[0].parts[0]);
      }),
      first = pensFor(look, 2, 2, 0, 100, 200);

    expect(first.length).toBeGreaterThan(0);
    expect(first[0].kind).toBe("cows");
    [0, 1, 2, 3].forEach(function (turns) {
      pensFor(look, 2, 2, turns, 100, 200).forEach(function (pen) {
        pen.rects.forEach(function (r) {
          expect(r[0]).toBeGreaterThanOrEqual(99.5);
          expect(r[1]).toBeLessThanOrEqual(101.5);
          expect(r[2]).toBeGreaterThanOrEqual(199.5);
          expect(r[3]).toBeLessThanOrEqual(201.5);
          expect(r[1]).toBeGreaterThan(r[0]);
        });
      });
    });
    // a quarter turn: (x, y) to (y, X - x)
    var r0 = first[0].rects[0],
      r1 = pensFor(look, 2, 2, 1, 100, 200)[0].rects[0];

    expect(r1[0] - 100).toBeCloseTo(r0[2] - 200, 5);
    expect(r1[3] - 200).toBeCloseTo(1 - (r0[0] - 100), 5);
  });
});
