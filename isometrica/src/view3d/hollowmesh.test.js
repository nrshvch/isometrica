import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { hollowsOf, mouthsOf } from "./hollowmesh";
import { solidOf } from "./solidmesh";

var at = Terrain.convertToIndex,
  X = 48 * 600,
  Y = 48 * 700,
  colours = new Uint8Array(50 * 50 * 3);

// a hill 24 steps high from tile X + 10 to X + 29, the plain at 4, and a
// tunnel through it along y + 20
function world() {
  var t = new Terrain({}),
    blocks = [];

  t.rock = () => 1;
  t.getGridPointHeight = function (i, y) {
    var x = y === undefined ? i & 0xffff : i;

    return x >= X + 10 && x <= X + 30 ? 24 : 4;
  };
  for (var x = 10; x < 30; x++) blocks.push([at(X + x, Y + 20), 4]);
  t.reshape(t.hollows.dig(blocks));

  return t;
}

// what a line from a along d meets of g: how far off each, and whether it
// is seen from there
function hits(g, a, d) {
  var out = [],
    p = g.positions,
    n = g.cast === undefined ? g.indices.length : g.cast;

  for (var t = 0; t < n; t += 3) {
    var [A, B, C] = [0, 1, 2].map((q) => {
        var o = g.indices[t + q] * 3;

        return [p[o], p[o + 1], p[o + 2]];
      }),
      sub = (u, v) => u.map((c, i) => c - v[i]),
      dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
      cross = (u, v) => [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ],
      e = sub(B, A),
      f = sub(C, A),
      h = cross(d, f),
      k = dot(e, h);

    if (Math.abs(k) < 1e-9) continue;

    var s = sub(a, A),
      u = dot(s, h) / k,
      q = cross(s, e),
      v = dot(d, q) / k,
      far = dot(f, q) / k;

    if (u < 0 || v < 0 || u + v > 1 || far < 0) continue;
    out.push([far, dot(cross(e, f), d) < 0]);
  }

  return out.sort((x, y) => x[0] - y[0]);
}

describe("hollowmesh", () => {
  it("has a tunnel flat under foot, its walls straight, shut all round", () => {
    var g = hollowsOf(world(), X, Y, 48, 48, () => false),
      from = [20.3, 1.8, 20.4];

    // (4 steps the floor, 10 the ceiling: 1 and 2.5 tiles)
    expect(hits(g, from, [0, -1, 0])[0]).toEqual([expect.closeTo(0.8), true]);
    expect(hits(g, from, [0, 1, 0])[0]).toEqual([expect.closeTo(0.7), true]);
    expect(hits(g, from, [0, 0, 1])[0]).toEqual([expect.closeTo(0.6), true]);
    expect(hits(g, from, [0, 0, -1])[0]).toEqual([expect.closeTo(0.4), true]);
    // nothing across it, one way or the other
    expect(hits(g, from, [1, 0, 0])).toEqual([]);
    expect(hits(g, from, [-1, 0, 0])).toEqual([]);
  });

  it("is let out through the cliff, and nowhere but there", () => {
    var t = world(),
      g = solidOf(t, X, Y, 48, 48, colours);

    expect(mouthsOf(t, X, Y, 48, 48).length).toBe(2);
    [0.05, 0.5, 0.95].forEach(function (z) {
      [1.05, 1.8, 2.45].forEach(function (y) {
        expect(hits(g, [20, y, 20 + z], [-1, 0, 0])).toEqual([]);
        expect(hits(g, [20, y, 20 + z], [1, 0, 0])).toEqual([]);
      });
      // over it and beside it the cliff stands
      expect(hits(g, [20, 2.6, 20 + z], [-1, 0, 0]).length).toBe(1);
      expect(hits(g, [0, 3.2, 20 + z], [1, 0, 0])[0][0]).toBeCloseTo(10);
    });
    expect(hits(g, [20, 1.8, 21.3], [-1, 0, 0]).length).toBe(1);
    expect(hits(g, [20, 1.8, 19.7], [1, 0, 0]).length).toBe(1);
  });

  it("is brighter by its ways out than deep inside", () => {
    var g = hollowsOf(world(), X, Y, 48, 48, () => false),
      day = {};

    for (var v = 0; v < g.vertices; v++)
      day[g.positions[v * 3]] = g.colors[v * 3];
    expect(day[10]).toBe(255);
    expect(day[20]).toBeLessThan(110);
  });
});
