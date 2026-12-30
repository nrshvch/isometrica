import { describe, expect, it } from "vitest";
import Skin from "./index.js";

function ball(x, y, z, r) {
  return function (a, b, c) {
    return Math.hypot(a - x, b - y, c - z) - r;
  };
}

function volume(m) {
  var p = m.points,
    f = m.faces,
    v = 0;

  for (var i = 0; i < f.length; i += 3) {
    var a = f[i] * 3,
      b = f[i + 1] * 3,
      c = f[i + 2] * 3;

    v +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}

describe("skin", function () {
  var lumpy = function (x, y, z) {
      return Math.min(
        ball(0, 10, 0, 6)(x, y, z),
        ball(5, 12, 1, 4)(x, y, z),
        ball(-3, 15, -2, 4)(x, y, z),
      );
    },
    s = new Skin(lumpy, { x: 0, y: 11, z: 0, reach: 14 });

  it("feels a ball's size where it is", function () {
    var b = new Skin(ball(3, 4, 5, 2), { x: 3, y: 4, z: 5, reach: 5 });

    expect(Math.cbrt(b.size)).toBeCloseTo(2, 1);
    expect(b.low).toBeCloseTo(2, 1);
    expect(b.high).toBeCloseTo(6, 1);
  });

  it("is closed and faces out at every detail", function () {
    [
      [3, 1],
      [4, 2],
      [5, 2],
      [6, 3],
      [7, 4],
      [6, 5],
    ].forEach(function (d) {
      var m = s.mesh(d[0], d[1], 0.3),
        edges = new Map();

      expect(m.triangles).toBe(2 * d[0] * d[1]);
      for (var i = 0; i < m.faces.length; i++) {
        var a = m.faces[i],
          b = m.faces[i % 3 === 2 ? i - 2 : i + 1];

        edges.set(a + ":" + b, (edges.get(a + ":" + b) || 0) + 1);
      }
      edges.forEach(function (n, key) {
        expect(n).toBe(1);
        expect(edges.has(key.split(":").reverse().join(":"))).toBe(true);
      });
      expect(volume(m)).toBeGreaterThan(0);
    });
  });

  it("is as big and as tall as the shape at every detail", function () {
    [
      [4, 1],
      [5, 2],
      [7, 4],
    ].forEach(function (d) {
      var m = s.mesh(d[0], d[1], 0),
        low = Infinity,
        high = -Infinity;

      for (var i = 1; i < m.points.length; i += 3) {
        low = Math.min(low, m.points[i]);
        high = Math.max(high, m.points[i]);
      }
      expect(low).toBeCloseTo(s.low, 3);
      expect(high).toBeCloseTo(s.high, 3);
      expect(volume(m) / ((4 / 3) * Math.PI * s.size)).toBeCloseTo(1, 2);
    });
  });

  it("is the same every time", function () {
    expect(s.mesh(6, 3, 1).points).toEqual(s.mesh(6, 3, 1).points);
  });
});
