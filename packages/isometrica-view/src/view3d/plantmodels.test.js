// view3d/plantmodels: every kind the world grows and the stones as models,
// at four levels (go3d step 12), against the generators' own plans.
import { describe, expect, it } from "vitest";
import TREES from "isometrica/data/trees";
import Rocks from "isometrica/data/rocks";
import { model } from "isometrica/shared/gen/trees";
import {
  castModel,
  coverOf,
  ENVELOPE,
  wholeModel,
  LEVELS,
  meanColour,
  plantModel,
  MATERIAL,
  TIERS,
  TRUNK,
} from "./plantmodels";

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
  // the triangles a level may take: the first to the one to the fog
  // (measured, a little over: step 12's REPORT.md)
  BUDGET = [225, 70, 55, 40],
  STONE = [140, 36, 12, 7],
  // of what woods are made of, by the thousand (a far pine keeps its four
  // lots of tufts: two had another pattern of snow, review 2)
  WOODS = { spruce: [12, 12, 12, 3], pine: [96, 42, 15, 15] },
  CROWNS = [85, 28, 18, 13],
  ALL = [0, 1, 2, 3];

function budgetOf(name) {
  var kind = name.replace(/-.*/, "");

  if (/^(oak|beech|ash|alder|birch)$/.test(kind)) return CROWNS;

  return WOODS[kind] || (/stone/.test(kind) ? STONE : BUDGET);
}

describe("a plant's model", function () {
  KINDS.concat(STONES).forEach(function (name) {
    it(
      name + ": four levels within their triangles, none more than the last",
      function () {
        var t = ALL.map(function (k) {
            return plantModel(name, k).triangles;
          }),
          most = budgetOf(name);

        expect(LEVELS).toBe(4);
        for (var k = 0; k < 4; k++) {
          expect(t[k]).toBeGreaterThan(0);
          expect(t[k]).toBeLessThanOrEqual(most[k]);
        }
        // (a spruce is one tree at its first three levels)
        if (/^spruce/.test(name)) expect(t[1]).toBe(t[0]);
        else expect(t[1]).toBeLessThan(t[0]);
        expect(t[2]).toBeLessThanOrEqual(t[1]);
        expect(t[3]).toBeLessThanOrEqual(t[2]);
      },
    );

    it(
      name + ": as tall and as wide at every level, its colour kept",
      function () {
        var a = plantModel(name, 0),
          tall = a.bounds[4],
          // roots, stubs and twigs thinner than a pixel go: what is left is
          // as wide within that
          thin = /snag|stump|log|deadtree/.test(name) ? 0.2 : 0.14,
          want = meanColour(a);

        [1, 2, 3].forEach(function (k) {
          var b = plantModel(name, k),
            has = meanColour(b);

          // no trunk shows of a far spruce: its tiers' own colour
          if (k === 3 && /^spruce/.test(name))
            want = meanColour(castModel(name, false));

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

  it("stones and saguaros take as much of the picture far off as near", function () {
    STONES.concat(["cactus-1", "cactus-2"]).forEach(function (name) {
      var want = coverOf(plantModel(name, 0));

      [2, 3].forEach(function (k) {
        var has = coverOf(plantModel(name, k));

        expect(Math.abs(has / want - 1), name + " " + k).toBeLessThan(0.1);
      });
    });
  });

  it("a far spruce is one pyramid all of its tiers and trunk are in", function () {
    var g = plantModel("spruce-1", 3),
      [foot, top, wide] = ENVELOPE;

    expect(g.triangles).toBe(3);
    for (var v = 0; v < g.details.length; v += 4)
      expect(g.details[v]).toBe(MATERIAL.TIERS);
    TIERS.concat([TRUNK]).forEach(function (t) {
      // its rim, or where it comes in at the pyramid's foot
      var from = Math.max(t[0], foot),
        r = (t[2] * (t[1] - from)) / (t[1] - t[0]);

      expect(r).toBeLessThanOrEqual(
        (wide * (top - from)) / (top - foot) + 0.15,
      );
      expect(t[1]).toBeLessThanOrEqual(top);
    });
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
      return ALL.every(function (k) {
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

  // the snow's height over what it lies on (trees.js brings it down from
  // the top): 0 where none comes
  it("snow comes from the top of each tier, none on what is upright", function () {
    ALL.slice(0, 3).forEach(function (k) {
      var g = plantModel("spruce-1", k),
        d = g.details;

      for (var t = 0; t < g.indices.length; t += 3) {
        var v = [0, 1, 2]
          .map((i) => g.indices[t + i])
          .sort((a, b) => g.positions[a * 3 + 1] - g.positions[b * 3 + 1]);

        if (d[v[0] * 4] === MATERIAL.PLAIN) {
          // (the trunk)
          v.forEach((i) => expect(d[i * 4 + 1]).toBeLessThan(10));
          continue;
        }
        expect(d[v[0] * 4 + 1]).toBe(0);
        if (g.normals[v[0] * 3 + 1] > 0)
          expect(d[v[2] * 4 + 1]).toBeGreaterThan(200);
      }
    });

    // a stone's top over its foot
    ALL.slice(0, 3).forEach(function (k) {
      var s = plantModel("stone", k),
        high = 0;

      for (var v = 0; v < s.vertices; v++) {
        if (s.positions[v * 3 + 1] <= 0)
          expect(s.details[v * 4 + 1]).toBeLessThan(10);
        high = Math.max(high, s.details[v * 4 + 1]);
      }
      expect(high).toBeGreaterThan(200);
    });
  });

  it("three tiers, each narrower and over the one it is pulled down on, the trunk under them (the owner's)", function () {
    ["spruce-1", "spruce-2"].forEach(function (name) {
      ALL.slice(0, 3).forEach(function (k) {
        var g = plantModel(name, k),
          p = g.positions,
          tiers = new Map(),
          trunk = [Infinity, -Infinity],
          v;

        for (var t = 0; t < g.indices.length; t += 3) {
          var at = [0, 1, 2].map((i) => g.indices[t + i] * 3),
            ys = at.map((o) => p[o + 1]),
            low = Math.min(...ys),
            high = Math.max(...ys);

          if (g.details[(at[0] / 3) * 4] === MATERIAL.PLAIN) {
            trunk = [Math.min(trunk[0], low), Math.max(trunk[1], high)];
            continue;
          }
          if (g.normals[at[0] + 1] <= 0) continue;

          var key = Math.round(low * 320),
            s = tiers.get(key) || { low: low, high: high, wide: 0 };

          for (v of at)
            for (var u of at)
              s.wide = Math.max(
                s.wide,
                Math.hypot(p[v] - p[u], p[v + 2] - p[u + 2]),
              );
          tiers.set(key, s);
        }

        var up = [...tiers.values()].sort((a, b) => a.low - b.low);

        expect(up.length).toBe(3);
        for (var i = 1; i < 3; i++) {
          expect(up[i].wide).toBeLessThan(up[i - 1].wide * 0.85);
          // it comes down over the one under it, whose point is inside it
          expect(up[i].low).toBeLessThan(up[i - 1].high);
          expect(up[i].low).toBeGreaterThan(up[i - 1].low);
          expect(up[i].high).toBeGreaterThan(up[i - 1].high);
        }
        expect(trunk[0]).toBeLessThan(0);
        expect(trunk[1]).toBeGreaterThan(up[0].low);
        // enough of it under the lowest to see: a tenth of the tree
        expect(up[0].low).toBeGreaterThan(up[2].high * 0.15);
      });
    });
  });

  it("one that falls has the undersides one that stands is spared", function () {
    ["spruce-1", "pine-2"].forEach(function (name) {
      function under(g) {
        var n = 0;

        for (var t = 0; t < g.indices.length; t += 3)
          if (
            g.details[g.indices[t] * 4] === MATERIAL.LEAVES &&
            g.normals[g.indices[t] * 3 + 1] < -20
          )
            n++;
        return n;
      }
      expect(under(plantModel(name, 0))).toBe(0);
      expect(under(wholeModel(name))).toBeGreaterThan(2);
    });
  });

  it("what casts for the further ones is within what is seen", function () {
    KINDS.concat(STONES).forEach(function (name) {
      [false, true].forEach(function (far) {
        var c = castModel(name, far),
          g = plantModel(name, far ? 2 : 1);

        if (c === null) {
          expect(name).toMatch(/stone|log|stump/);
          return;
        }
        expect(c.triangles).toBeLessThanOrEqual(g.triangles);
        expect(c.bounds[4]).toBeLessThan(g.bounds[4] * 1.13 + 0.05);
      });
    });
  });

  it("every face is wound the way it is lit, at every level", function () {
    KINDS.concat(STONES).forEach(function (name) {
      ALL.forEach(function (k) {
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
      ALL.forEach(function (k) {
        var g = plantModel(name, k),
          first = null;

        // where a tier's sides look, round the trunk, in degrees: three
        // sides a third of a turn apart, one way modulo that
        for (var v = 0; v < g.vertices; v++) {
          var x = g.normals[v * 3],
            y = g.normals[v * 3 + 1],
            z = g.normals[v * 3 + 2];

          if (![MATERIAL.LEAVES, MATERIAL.TIERS].includes(g.details[v * 4]))
            continue;
          if (y <= 0) continue;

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
