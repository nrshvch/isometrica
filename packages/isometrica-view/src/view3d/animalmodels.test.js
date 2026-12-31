import { describe, expect, it } from "vitest";
import { POSES, KINDS as GEN } from "isometrica/shared/gen/animals";
import { KINDS, HERDS, animalModel, herdModel, UNITS } from "./animalmodels";

// triangles a kind in a pose may take, and a herd's whole geometry
var BUDGET = 220;

describe("the farms' animals as models (step 11)", function () {
  KINDS.forEach(function (kind) {
    it(
      kind +
        ": every pose a model in budget, on the ground, its size the generator's",
      function () {
        POSES.forEach(function (name, pose) {
          var g = animalModel(kind, pose),
            b = g.bounds;

          expect(g.triangles).toBeGreaterThan(40);
          expect(g.triangles).toBeLessThanOrEqual(BUDGET);
          // standing on the ground (a leg lifted in a step is another's down)
          expect(b[1]).toBeCloseTo(0, 4);
          // as long as the generator says (a grazing head reaches out a little)
          expect((b[3] - b[0]) * UNITS).toBeGreaterThan(GEN[kind].length - 1);
          expect((b[3] - b[0]) * UNITS).toBeLessThan(GEN[kind].length + 1.2);
          expect(Math.abs(b[2] + b[5]) * UNITS).toBeLessThan(0.3);
        });
      },
    );
  });

  it("grazing, its head is down", function () {
    var up = animalModel("cow", 0).bounds[4],
      down = animalModel("cow", 3).bounds[4];

    expect(down).toBeLessThan(up);
  });

  it("a herd is one geometry posed by vertex: each pose fills the whole model's box, both coats one shape", function () {
    Object.keys(HERDS).forEach(function (name) {
      var g = herdModel(name),
        to = [null, g.to1, g.to2, g.to3];

      expect(g.colorsb.length).toBe(g.colors.length);
      // a bear is a herd of one coat: a brown one has a hump, a polar none
      if (HERDS[name].length > 1) expect(g.colorsb).not.toEqual(g.colors);
      else expect(g.colorsb).toEqual(g.colors);
      expect(g.triangles).toBeLessThanOrEqual(260);
      POSES.forEach(function (pose, k) {
        var b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

        for (var i = 0; i < g.positions.length; i++) {
          var v = g.positions[i] + (to[k] ? to[k][i] : 0);

          b[i % 3] = Math.min(b[i % 3], v);
          b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], v);
        }

        var whole = animalModel(HERDS[name][0], k).bounds;

        for (var j = 0; j < 6; j++) expect(b[j]).toBeCloseTo(whole[j], 4);
      });
      // standing, the neck is shut: some triangles have no area
      var flat = 0;

      for (var t = 0; t < g.indices.length; t += 3) {
        var a = g.indices[t] * 3,
          c = g.indices[t + 1] * 3,
          d = g.indices[t + 2] * 3,
          p = g.positions;

        if (
          p[a] === p[c] &&
          p[a] === p[d] &&
          p[a + 1] === p[c + 1] &&
          p[a + 1] === p[d + 1]
        )
          flat++;
      }
      expect(flat).toBe(12);
    });
  });
});
