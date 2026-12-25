import { describe, expect, it } from "vitest";
import { Dug } from "../terragen/solid";
import { solidOf, BARE } from "./solidmesh";

var X = 48 * 600,
  Y = 48 * 700,
  colours = new Uint8Array(50 * 50 * 3);

// a world with its rock and no more: how high it is at a grid point, steps
function world(high) {
  return {
    dug: new Dug(),
    rock: () => 1,
    getGridPointHeight: high,
  };
}

// the triangles a line straight down at x, z goes through: their heights,
// and whether each looks up
function down(g, x, z) {
  var out = [],
    p = g.positions;

  for (var t = 0; t < g.cast; t += 3) {
    var [a, b, c] = [0, 1, 2].map((n) => g.indices[t + n] * 3),
      d =
        (p[b] - p[a]) * (p[c + 2] - p[a + 2]) -
        (p[c] - p[a]) * (p[b + 2] - p[a + 2]);

    if (Math.abs(d) < 1e-9) continue;

    var u =
        ((x - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (z - p[a + 2])) /
        d,
      v =
        ((p[b] - p[a]) * (z - p[a + 2]) - (x - p[a]) * (p[b + 2] - p[a + 2])) /
        d;

    if (u < 0 || v < 0 || u + v > 1) continue;
    out.push([
      p[a + 1] + u * (p[b + 1] - p[a + 1]) + v * (p[c + 1] - p[a + 1]),
      d < 0,
    ]);
  }

  return out.sort((a, b) => b[0] - a[0]);
}

describe("solidOf", function () {
  it("leaves whole gentle ground to the tiles' mesh", function () {
    var t = world((x) => 40 + (x % 3));

    expect(solidOf(t, X, Y, 48, 48, colours)).toBe(null);
  });

  it("a tunnel under a hill: the hill's top, a ceiling and a floor", function () {
    var t = world(() => 60);

    t.dug.add([X + 5, Y + 20, 7], [X + 40, Y + 26, 7], 2);
    // a way in, for some light
    t.dug.add([X + 5, Y + 20, 7], [X + 5, Y + 20, 16], 2);

    var g = solidOf(t, X, Y, 48, 48, colours),
      hits = down(g, 12.2, 21.3);

    expect(hits.length).toBe(3);
    expect(hits.map((h) => h[1])).toEqual([true, false, true]);
    expect(hits[0][0]).toBeCloseTo(15, 1);
    expect(hits[1][0]).toBeCloseTo(9, 0);
    expect(hits[2][0]).toBeCloseTo(5, 0);
    // far in no day comes: kept back for when the ground is cut open
    expect(g.seen).toBeLessThan(g.indices.length);
    // and what was cut is bare
    expect(Math.max(...g.colors)).toBe(255);
  });

  it("a ditch bent across the tiles is open to the day, and bare", function () {
    var t = world(() => 60),
      way = [
        [X + 4, Y + 8, 15],
        [X + 20, Y + 14, 15],
        [X + 30, Y + 30, 15],
      ];

    t.dug.add(way[0], way[1], 1.5);
    t.dug.add(way[1], way[2], 1.5);

    var g = solidOf(t, X, Y, 48, 48, colours);

    expect(g.seen).toBe(g.indices.length);
    expect(down(g, 20.1, 14.1)[0][0]).toBeCloseTo(13.5, 0);
    expect(down(g, 25.1, 22.1)[0][0]).toBeCloseTo(13.5, 0);
    expect(down(g, 30.1, 10.1)[0][0]).toBeCloseTo(15, 4);

    for (var v = 0, any = 0; v < g.hem; v++)
      if (g.positions[v * 3 + 1] < 14) {
        expect(g.colors[v * 3 + 1]).toBeGreaterThanOrEqual(BARE);
        any++;
      }
    expect(any).toBeGreaterThan(100);
  });

  it("two chunks a tunnel goes through meet with no gap", function () {
    var t = world(() => 60);

    t.dug.add([X + 40, Y + 20, 7], [X + 60, Y + 25, 8], 2.3);

    var a = solidOf(t, X, Y, 48, 48, colours),
      b = solidOf(t, X + 48, Y, 48, 48, colours),
      seen = new Set();

    for (var v = 0; v < b.hem; v++)
      seen.add(
        [
          b.positions[v * 3] + 48,
          b.positions[v * 3 + 1],
          b.positions[v * 3 + 2],
        ]
          .map((n) => n.toFixed(3))
          .join(),
      );
    for (var v2 = 0, shared = 0; v2 < a.hem; v2++)
      if (a.positions[v2 * 3] > 47.5 && a.positions[v2 * 3] <= 48.5) {
        var k = [0, 1, 2].map((n) => a.positions[v2 * 3 + n].toFixed(3)).join();

        if (seen.has(k)) shared++;
      }
    // the ground's row and the tunnel's ring, both
    expect(shared).toBeGreaterThan(100);
  });
});
