// view3d/trees: a fir's tiers share one rotation; a crown is one mesh of
// few triangles (go3d step 09c).
import { describe, expect, it } from "vitest";
import { writer, finish } from "shared/mesh";
import { tree, turnsOf, KINDS } from "./trees";

// the triangles of g as [[x, y, z] x 3]
function triangles(g) {
  var out = [];

  for (var i = 0; i < g.indices.length; i += 3)
    out.push(
      [0, 1, 2].map(function (k) {
        var v = g.indices[i + k] * 3;

        return [g.positions[v], g.positions[v + 1], g.positions[v + 2]];
      }),
    );
  return out;
}

function grown(name, level, a, lies) {
  var w = writer(256, 512);

  tree(w, level, KINDS[name], 0, 0, 0, 1, a, 0.5, lies || 0, 11, 23);
  return finish(w);
}

describe("the fir (step 09c)", function () {
  it("every tier has the tree's one turn", function () {
    expect(turnsOf(3, 1.234)).toEqual([1.234, 1.234, 1.234]);
    expect(turnsOf(2, 0.5)).toEqual([0.5, 0.5]);
  });

  ["spruce", "pine", "snowspruce", "snowpine"].forEach(function (name) {
    it(
      name + ": its tiers' corners point the same ways, one over another",
      function () {
        var a = 0.7,
          // a tier's base: a level triangle about the trunk
          bases = triangles(grown(name, 0, a)).filter(function (t) {
            return t[0][1] === t[1][1] && t[1][1] === t[2][1];
          });

        expect(bases.length).toBe(KINDS[name].tiers);
        bases.forEach(function (t) {
          var turns = t
            .map(function (p) {
              var third = (Math.PI * 2) / 3,
                d = (((Math.atan2(p[2], p[0]) - a) % third) + third) % third;

              return Math.min(d, third - d);
            })
            .sort();

          // every corner at the tree's turn, a third of a turn apart
          turns.forEach(function (d) {
            expect(d).toBeLessThan(1e-4);
          });
        });
        // stacked: each starts inside the one under it, and is narrower
        var by = bases
          .map(function (t) {
            return [t[0][1], Math.hypot(t[0][0], t[0][2])];
          })
          .sort(function (p, q) {
            return p[0] - q[0];
          });

        for (var i = 1; i < by.length; i++) {
          expect(by[i][0]).toBeGreaterThan(by[i - 1][0]);
          expect(by[i][1]).toBeLessThan(by[i - 1][1]);
        }
      },
    );

    it(
      name + ": two or three pyramids on one trunk, one pyramid further off",
      function () {
        var tiers = KINDS[name].tiers;

        expect(tiers === 2 || tiers === 3).toBe(true);
        expect(grown(name, 0, 0).triangles).toBe(3 + tiers * 4);
        expect(grown(name, 1, 0).triangles).toBe(4);
      },
    );
  });
});

describe("the oak (step 09c)", function () {
  ["oak", "beech", "ash", "alder", "birch"].forEach(function (name) {
    it(
      name + ": one crown of few triangles on a trunk, wider than its trunk",
      function () {
        var g = grown(name, 0, 0.3),
          q = KINDS[name];

        expect(g.triangles).toBe(23);
        expect(grown(name, 1, 0.3).triangles).toBe(10);
        // as wide and tall as 2D grew it, within the lumps of its rings
        var x0 = Infinity,
          x1 = -Infinity,
          top = -Infinity;

        for (var i = 0; i < g.positions.length; i += 3) {
          x0 = Math.min(x0, g.positions[i]);
          x1 = Math.max(x1, g.positions[i]);
          top = Math.max(top, g.positions[i + 1]);
        }
        expect(x1 - x0).toBeGreaterThan(q.reach * 1.5);
        expect(x1 - x0).toBeLessThan(q.reach * 2.3);
        expect(top).toBeCloseTo(q.tall, 5);
      },
    );
  });
});

describe("snow on a tree (step 09c)", function () {
  it("rides in each vertex's detail: none on bark, the climate's on leaves", function () {
    var bare = grown("spruce", 0, 0, 0),
      snowed = grown("spruce", 0, 0, 0.6),
      cold = grown("snowspruce", 0, 0, 0);

    function most(g) {
      var m = 0;

      for (var i = 0; i < g.details.length; i += 4)
        m = Math.max(m, g.details[i]);
      return m;
    }
    expect(most(bare)).toBe(0);
    expect(most(snowed)).toBe(Math.round(0.6 * 255));
    // a kind of the cold is snowy whatever the climate
    expect(most(cold)).toBeGreaterThan(200);
    // the same mesh with and without: no second set of triangles
    expect(snowed.triangles).toBe(bare.triangles);
    // the trunk (the first three triangles) bare
    for (var v = 0; v < 9; v++) expect(snowed.details[v * 4]).toBe(0);
  });
});

describe("a dead tree (step 09c, the review)", function () {
  ["snag", "snowsnag", "deadtree"].forEach(function (name) {
    it(
      name + ": a trunk with a flat broken top and stubs, not a spike",
      function () {
        var q = KINDS[name],
          g = grown(name, 0, 0.3, 0),
          far = grown(name, 1, 0.3, 0),
          high = [],
          x0 = Infinity,
          x1 = -Infinity;

        expect(g.triangles).toBe(7 + 3 * q.stubs);
        expect(far.triangles).toBe(7);
        // the top: three corners apart (the trunk's width there), aslant
        for (var i = 0; i < 3; i++) {
          var o = (18 + i) * 3;

          if (far.positions[o + 1] > q.tall * 0.7)
            high.push(far.positions[o + 1]);
        }
        expect(high.length).toBe(3);
        expect(Math.max.apply(null, high)).toBeLessThanOrEqual(q.tall + 1e-6);
        expect(
          Math.max.apply(null, high) - Math.min.apply(null, high),
        ).toBeGreaterThan(0);
        for (i = 0; i < 3; i++) {
          x0 = Math.min(x0, far.positions[(18 + i) * 3]);
          x1 = Math.max(x1, far.positions[(18 + i) * 3]);
        }
        expect(x1 - x0).toBeGreaterThan(q.top);
        // the stubs reach out of the trunk
        x0 = Infinity;
        x1 = -Infinity;
        for (i = 0; i < g.positions.length; i += 3) {
          x0 = Math.min(x0, g.positions[i]);
          x1 = Math.max(x1, g.positions[i]);
        }
        expect(x1 - x0).toBeGreaterThan(q.foot * 2.5);
        // grey in the light, as 2D's bark (linear bytes)
        expect(g.colors[0]).toBeGreaterThan(60);
      },
    );
  });

  it("snow only on the broken top, a little on the snowy kind whatever the climate", function () {
    var g = grown("snowsnag", 1, 0, 0),
      d = g.details;

    for (var v = 0; v < 18; v++) expect(d[v * 4]).toBe(0);
    for (v = 18; v < 21; v++) expect(d[v * 4]).toBe(Math.round(0.1 * 255));
  });
});

describe("a dead tree's trunk (step 09c, the reviews)", function () {
  // not judged from a point: its seven triangles wind one way (a shared
  // edge runs opposite ways in its two triangles) and enclose a volume
  it("is wound one way and outwards, whatever the tile and the turn", function () {
    ["snag", "snowsnag", "deadtree"].forEach(function (name) {
      for (var n = 0; n < 400; n++) {
        var w = writer(256, 512),
          seen = {},
          volume = 0;

        tree(w, 0, KINDS[name], 0, 0, 0, 1, n * 0.37, 0.5, 0, n * 7, n * 13);
        triangles(finish(w))
          .slice(0, 7)
          .forEach(function (t) {
            var key = t.map(function (p) {
              return p
                .map(function (v) {
                  return v.toFixed(4);
                })
                .join(",");
            });

            for (var e = 0; e < 3; e++) {
              var edge = key[e] + ">" + key[(e + 1) % 3];

              expect(seen[edge]).toBe(undefined);
              seen[edge] = true;
            }
            // from the foot's own plane, so the open foot adds nothing
            var a = t[0],
              b = t[1],
              c = t[2],
              y = -0.05;

            volume +=
              a[0] * ((b[1] - y) * c[2] - b[2] * (c[1] - y)) -
              (a[1] - y) * (b[0] * c[2] - b[2] * c[0]) +
              a[2] * (b[0] * (c[1] - y) - (b[1] - y) * c[0]);
          });
        // every edge but the foot's three has its opposite
        var lone = Object.keys(seen).filter(function (edge) {
          var ends = edge.split(">");

          return !seen[ends[1] + ">" + ends[0]];
        });

        expect(lone.length).toBe(3);
        expect(volume).toBeGreaterThan(0);
      }
    });
  });
});

describe("a far tree (step 10)", function () {
  it("is one open pyramid, three triangles, whatever its kind", function () {
    for (var name of ["spruce", "oak"]) {
      var far = grown(name, 2, 0.7),
        near = grown(name, 0, 0.7);

      if (far.indices.length !== 9) throw new Error(name);
      expect(far.indices.length).toBeLessThan(near.indices.length);

      // as tall and as wide as the near one, within a tenth of a tile
      var top = (g) =>
        Math.max(
          ...triangles(g)
            .flat()
            .map((p) => p[1]),
        );

      expect(Math.abs(top(far) - top(near))).toBeLessThan(0.1);
    }
  });
});
