// view3d/plantmodels: every kind the world grows and the stones as models,
// at three levels (go3d step 12), against the generators' own plans.
import { describe, expect, it } from "vitest";
import TREES from "../data/trees";
import Rocks from "../data/rocks";
import { model } from "../shared/gen/trees";
import { plantModel, meanColour, MATERIAL } from "./plantmodels";

var KINDS = TREES.TREES.map(function (t) {
    return t.sprite;
  }).filter(function (n) {
    return !/^snow/.test(n);
  }),
  STONES = Rocks.map(function (r) {
    return r.path.replace("gen/scenery/", "");
  }).filter(function (n) {
    return !/^snow/.test(n);
  }),
  // the triangles a level may take: the first, the second, to the fog
  // (measured, a little over: step 12's REPORT.md)
  BUDGET = [225, 85, 60],
  // of what woods are made of, by the thousand
  WOODS = { spruce: [24, 20, 4], pine: [175, 75, 30] },
  CROWNS = [85, 28, 14];

function budgetOf(name) {
  var kind = name.replace(/-.*/, "");

  if (/^(oak|beech|ash|alder|birch)$/.test(kind)) return CROWNS;

  return WOODS[kind] || BUDGET;
}

describe("a plant's model", function () {
  KINDS.concat(STONES).forEach(function (name) {
    it(name + ": three levels within their triangles, each fewer", function () {
      var t = [0, 1, 2].map(function (k) {
          return plantModel(name, k).triangles;
        }),
        most = budgetOf(name);

      for (var k = 0; k < 3; k++) {
        expect(t[k]).toBeGreaterThan(0);
        expect(t[k]).toBeLessThanOrEqual(most[k]);
      }
      expect(t[1]).toBeLessThan(t[0]);
      expect(t[2]).toBeLessThan(t[1]);
    });

    it(
      name + ": as tall and as wide at every level, its colour kept",
      function () {
        var a = plantModel(name, 0),
          tall = a.bounds[4],
          // roots, stubs and twigs thinner than a pixel go: what is left is
          // as wide within that
          thin = /snag|stump|log|deadtree/.test(name) ? 0.2 : 0.14,
          want = meanColour(a);

        [1, 2].forEach(function (k) {
          var b = plantModel(name, k),
            has = meanColour(b);

          expect(Math.abs(b.bounds[4] - tall)).toBeLessThan(
            Math.max(0.05, tall * 0.12),
          );
          [0, 2].forEach(function (i) {
            expect(
              Math.abs(
                b.bounds[i + 3] - b.bounds[i] - a.bounds[i + 3] + a.bounds[i],
              ),
            ).toBeLessThan(
              Math.max(thin, (a.bounds[i + 3] - a.bounds[i]) * 0.3),
            );
          });
          // linear bytes: a colour's rounding is most of what is left
          for (var c = 0; c < 3; c++)
            expect(Math.abs(has[c] - want[c])).toBeLessThan(1 + want[c] * 0.05);
        });
      },
    );
  });

  it("both seeds of a kind are two trees", function () {
    for (var i = 0; i < KINDS.length; i += 2)
      expect(plantModel(KINDS[i], 0).positions).not.toEqual(
        plantModel(KINDS[i + 1], 0).positions,
      );
  });

  it("a crown is as big as the generator's own", function () {
    [
      "oak-1",
      "beech-2",
      "ash-1",
      "alder-2",
      "birch-1",
      "pine-1",
      "spruce-1",
    ].forEach(function (name) {
      var m = /(.*)-(.)/.exec(name),
        tree = model(m[1], +m[2]),
        top = 0;

      // the highest point of its shape, felt from above over a grid
      for (var x = -16; x <= 16; x++)
        for (var y = -16; y <= 16; y++)
          for (var z = 60; z > top; z -= 0.5)
            if (tree.shape([x, y, z]) < 0) top = z;
      expect(Math.abs(plantModel(name, 0).bounds[4] * 32 - top)).toBeLessThan(
        3,
      );
    });
  });

  it("goes into the ground at its foot, never stands over it", function () {
    KINDS.concat(STONES).forEach(function (name) {
      for (var k = 0; k < 3; k++)
        expect(plantModel(name, k).bounds[1]).toBeLessThan(0.03);
    });
  });

  it("wears its own materials: flecks, ribs, moss, leaves", function () {
    function has(name, m) {
      return [0, 1, 2].every(function (k) {
        var d = plantModel(name, k).details;

        for (var i = 0; i < d.length; i += 4) if (d[i] === m) return true;
        return false;
      });
    }
    expect(has("birch-1", MATERIAL.BIRCH)).toBe(true);
    expect(has("cactus-1", MATERIAL.RIBS)).toBe(true);
    expect(has("log-1", MATERIAL.MOSS)).toBe(true);
    expect(has("drylog-1", MATERIAL.MOSS)).toBe(false);
    expect(has("oak-1", MATERIAL.LEAVES)).toBe(true);
    expect(has("snag-1", MATERIAL.LEAVES)).toBe(false);
  });

  it("takes snow where it looks up, none on what stands upright", function () {
    var g = plantModel("spruce-1", 0),
      d = g.details,
      s = plantModel("stone", 0);

    for (var v = 0; v < g.vertices; v++)
      if (d[v * 4] === MATERIAL.PLAIN && Math.abs(g.normals[v * 3 + 1]) < 40)
        expect(d[v * 4 + 1]).toBe(0);
    for (v = 0; v < s.vertices; v++)
      if (s.normals[v * 3 + 1] > 110) expect(s.details[v * 4 + 1]).toBe(255);
  });

  it("every face is wound the way it is lit, at every level", function () {
    KINDS.concat(STONES).forEach(function (name) {
      [0, 1, 2].forEach(function (k) {
        var g = plantModel(name, k),
          p = g.positions,
          n = g.normals,
          bad = 0;

        for (var t = 0; t < g.indices.length; t += 3) {
          var a = g.indices[t] * 3,
            b = g.indices[t + 1] * 3,
            c = g.indices[t + 2] * 3,
            u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]],
            v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];

          if (
            (u[1] * v[2] - u[2] * v[1]) * n[a] +
              (u[2] * v[0] - u[0] * v[2]) * n[a + 1] +
              (u[0] * v[1] - u[1] * v[0]) * n[a + 2] <=
            0
          )
            bad++;
        }
        expect([name, k, bad]).toEqual([name, k, 0]);
      });
    });
  });

  it("a spruce's tiers all have the one turn (the owner's)", function () {
    ["spruce-1", "spruce-2"].forEach(function (name) {
      [0, 1].forEach(function (k) {
        var g = plantModel(name, k),
          first = null;

        // where a tier's sides look, round the trunk, in degrees: three
        // sides a third of a turn apart, one way modulo that
        for (var v = 0; v < g.vertices; v++) {
          var x = g.normals[v * 3],
            y = g.normals[v * 3 + 1],
            z = g.normals[v * 3 + 2];

          if (g.details[v * 4] !== MATERIAL.LEAVES || y <= 0) continue;

          var turn = (Math.atan2(z, x) * 180) / Math.PI;

          if (first === null) first = turn;
          expect(
            Math.abs(((((turn - first) % 120) + 180) % 120) - 60),
          ).toBeLessThan(2);
        }
        expect(first).not.toBe(null);
      });
    });
  });
});
