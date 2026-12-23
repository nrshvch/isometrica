import { describe, expect, it } from "vitest";
import {
  houseModels,
  lookModels,
  FAR_PX,
  ridged,
  rubbleModel,
  atlas,
  CELLS,
  COLS,
  CELL,
  convert,
} from "./models";
import { MODELS, lookOf, limitsFor } from "./buildings";
import { meshFor, framed } from "./thumbnail";
import {
  FOOTPRINTS,
  lookFor,
  housesOf,
  houseBoxes,
} from "../shared/gen/houses";
import BuildingData from "../data/buildings";
import { pensFor } from "./animals";

// triangles each level may take (measured step 11 on the croft: 1156-1161,
// 1063-1087, 151-155 - a further level is the one before less what cannot
// be seen from where it starts, boxmodel seen, so the middle one saves
// little; a site's are its timbers, all seen)
var BUDGET = [1200, 1150, 170];
// how far a level's colour over all its surface may be from the whole's,
// of 255 (the furthest is darker by surface: a field's rows count their
// gold sides in the whole, and are one slab with the earth mixed in there)
var MEAN = [3, 22];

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
      expect(levels[1].triangles).toBeLessThanOrEqual(levels[0].triangles);
      expect(levels[2].triangles).toBeLessThanOrEqual(levels[1].triangles);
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

  it("its rubble: the building come down as 2D's generator has it, a tile at a time, low and in the tile", function () {
    for (var j = 0; j < 3; j++) {
      var g = rubbleModel(made.looks[0], 1, 3, 0, j);

      expect(g).not.toBe(null);
      expect(g.triangles).toBeGreaterThan(0);
      // (measured: 1054 at the most on the house's tile)
      expect(g.triangles).toBeLessThanOrEqual(1200);
      expect(g.bounds[0]).toBeGreaterThanOrEqual(-1e-4);
      expect(g.bounds[3]).toBeLessThanOrEqual(1 + 1e-4);
      expect(g.bounds[2]).toBeGreaterThanOrEqual(j - 1e-4);
      expect(g.bounds[5]).toBeLessThanOrEqual(j + 1 + 1e-4);
      // lower than the house stood (its ridge 0.7 of a tile up): the
      // stubs of its walls and a heap in them
      if (j === 0) expect(g.bounds[4]).toBeLessThan(0.5);
    }
    expect(rubbleModel(made.looks[0], 1, 3, 0, 0)).toBe(
      rubbleModel(made.looks[0], 1, 3, 0, 0),
    );
    // on the house's tile it is a heap, not the lot's flat ground alone
    expect(rubbleModel(made.looks[0], 1, 3, 0, 0).bounds[4]).toBeGreaterThan(
      0.1,
    );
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
  // (measured: 617, 567, 109 at the most)
  var A_TILE = [1000, 650, 120];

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

  it("a further level is the one before less what cannot be seen: the lot's ground, every roof and the trees stay", function () {
    Object.keys(MODELS).forEach(function (code) {
      looksOf(MODELS[code].footprint).forEach(function (look) {
        var levels = lookModels(look, 0),
          data = BuildingData[code];

        [1, 2].forEach(function (k) {
          var g = levels[k],
            b = g.bounds,
            was = levels[0].bounds;

          // as wide as the lot: its lawn and yard are there
          expect(b[3] - b[0]).toBeGreaterThan(data.sizeX - 0.1);
          expect(b[5] - b[2]).toBeGreaterThan(data.sizeY - 0.1);
          // as high as the whole but for a chimney's top or a ridge
          expect(b[4]).toBeGreaterThan(was[4] - 0.15);
          expect(g.triangles).toBeLessThanOrEqual(levels[k - 1].triangles);
        });
        // the colours of level 0, by area, are level 1's and 2's: no
        // colour that covers a twentieth of the model is gone
        var whole = shares(levels[0]);

        [1, 2].forEach(function (k) {
          var part = shares(levels[k]),
            m0 = meanOf(whole),
            m1 = meanOf(part);

          // and all of it together is the colour it was: what is dropped
          // is mixed into what it was on (boxmodel tinted)
          for (var ch = 0; ch < 3; ch++)
            expect(
              Math.abs(m1[ch] - m0[ch]),
              code + " level " + k + " mean " + m0 + " " + m1,
            ).toBeLessThan(MEAN[k - 1]);

          Object.keys(whole).forEach(function (c) {
            // (the furthest drops a plinth, half a pixel high there; a
            // field's rows are the field, in their colours' mean)
            if (whole[c] < (k === 1 ? 0.05 : 0.1)) return;

            var rgb = c.split(",").map(Number),
              near = 0;

            Object.keys(part).forEach(function (q) {
              var o = q.split(",").map(Number);

              // (the furthest: a field is its rows and the earth between
              // them mixed)
              // (and a wall its windows' and beams' colour mixed in)
              var off = k === 1 ? 30 : 110;

              if (
                Math.abs(o[0] - rgb[0]) <= off &&
                Math.abs(o[1] - rgb[1]) <= off &&
                Math.abs(o[2] - rgb[2]) <= off
              )
                near += part[q];
            });
            expect(near, code + " level " + k + " " + c).toBeGreaterThan(
              whole[c] * 0.4,
            );
          });
        });
      });
    });
  });

  it("the levels' pixels a unit are where buildings.js switches them", function () {
    var limits = limitsFor(40, 700),
      perPixel = (2 * Math.tan((40 * Math.PI) / 360)) / 700;

    FAR_PX.forEach(function (px, k) {
      // a unit, 1/32 of a tile, at the limit's distance
      expect(1 / 32 / (limits[k] * perPixel)).toBeCloseTo(px, 6);
    });
  });

  it("burnt down, a farm is a ruin of itself each way 2D had; every code has a picture", function () {
    Object.keys(MODELS).forEach(function (code) {
      var look = looksOf(MODELS[code].footprint)[0],
        whole = lookModels(look, 0)[0];

      ["k", "s", "b"].forEach(function (kind) {
        var levels = lookModels(look, 0, kind);

        expect(levels[0].triangles).toBeGreaterThan(100);
        expect(levels[0]).not.toBe(whole);
        // on its lot's own ground, and no higher than it stood
        expect(levels[0].bounds[3] - levels[0].bounds[0]).toBeGreaterThan(
          BuildingData[code].sizeX - 0.1,
        );
        expect(levels[0].bounds[4]).toBeLessThanOrEqual(whole.bounds[4] + 1e-4);
        // roofless or fallen in: lower than it stood, but gutted
        if (kind !== "k")
          expect(levels[0].bounds[4]).toBeLessThan(whole.bounds[4] - 0.05);
      });

      var mesh = meshFor(+code),
        camera = framed(mesh.positions, mesh.vertices, {
          x: -10,
          y: 8,
          z: -10,
        });

      expect(mesh.vertices).toBeGreaterThan(100);

      // a building being placed is looked up the same way, by its tile
      var placed = lookModels(lookOf(null, 12345, +code), 0)[0];

      expect(placed.indices.length).toBeGreaterThan(300);
      // the model fills nine tenths of the picture one way
      expect(camera.right - camera.left).toBeGreaterThan(0.5);
      expect(camera.top - camera.bottom).toBeCloseTo(
        camera.right - camera.left,
        6,
      );
    });
    expect(meshFor(4011)).not.toBe(null);
  }, 30000);
});

// a model's colour over all its surface, from shares
function meanOf(part) {
  var m = [0, 0, 0];

  Object.keys(part).forEach(function (c) {
    c.split(",").forEach(function (v, i) {
      m[i] += v * part[c];
    });
  });
  return m.map(Math.round);
}

// the share of a model's surface each colour covers, by "r,g,b"
function shares(g) {
  var out = {},
    total = 0,
    p = g.positions;

  for (var t = 0; t < g.indices.length; t += 3) {
    var a = g.indices[t] * 3,
      b = g.indices[t + 1] * 3,
      c = g.indices[t + 2] * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      area =
        Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2,
      key = [g.colors[a], g.colors[a + 1], g.colors[a + 2]].join(",");

    out[key] = (out[key] || 0) + area;
    total += area;
  }
  Object.keys(out).forEach(function (k) {
    out[k] /= total;
  });
  return out;
}
