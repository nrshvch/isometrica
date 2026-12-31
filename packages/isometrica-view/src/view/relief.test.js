import { describe, it, expect } from "vitest";
import { TILE, arrow, band, drape, heightAt, square, walls } from "./relief";

// the corners' heights at the tile's own corners, by u, v
function corner(c, u, v) {
  return c[u + v * 2];
}

// the triangles of out (x, h, y triples) as [[x, h, y] x 3]
function triangles(out) {
  var list = [];

  for (var k = 0; k < out.length; k += 9)
    list.push([
      out.slice(k, k + 3),
      out.slice(k + 3, k + 6),
      out.slice(k + 6, k + 9),
    ]);

  return list;
}

function area(out) {
  return triangles(out).reduce(function (sum, t) {
    return (
      sum +
      Math.abs(
        (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]) -
          (t[2][0] - t[0][0]) * (t[1][2] - t[0][2]),
      ) /
        2
    );
  }, 0);
}

// every kind of tile: flat, a ramp, a corner up (split b-c), a corner up
// the other way (split a-d), a saddle
var SHAPES = [
  [3, 3, 3, 3],
  [4, 4, 3, 3],
  [3, 3, 3, 4],
  [3, 4, 3, 3],
  [4, 3, 3, 4],
  [3, 4, 4, 3],
  [2, 5, 3, 4],
];

describe("relief: a tile's top", function () {
  it("is its corners' heights at its corners", function () {
    SHAPES.forEach(function (c) {
      for (var v = 0; v <= 1; v++)
        for (var u = 0; u <= 1; u++)
          expect(heightAt(c, u, v)).toBe(corner(c, u, v));
    });
  });

  it("is the ground's two triangles: split on the diagonal of nearer heights", function () {
    // d up: a and d are further apart than b and c, split b-c - the
    // middle is on the b-c edge, not lifted by d
    expect(heightAt([3, 3, 3, 4], 0.5, 0.5)).toBe(3);
    // b up: split a-d, the middle on the a-d edge
    expect(heightAt([3, 4, 3, 3], 0.5, 0.5)).toBe(3);
    // a ramp is one plane
    expect(heightAt([4, 4, 3, 3], 0.25, 0.5)).toBe(3.5);
  });

  it("is continuous across its split", function () {
    SHAPES.forEach(function (c) {
      for (var k = 0; k <= 10; k++) {
        var u = k / 10;

        expect(heightAt(c, u, 1 - u - 1e-9)).toBeCloseTo(
          heightAt(c, u, 1 - u + 1e-9),
          6,
        );
        expect(heightAt(c, u, u - 1e-9)).toBeCloseTo(
          heightAt(c, u, u + 1e-9),
          6,
        );
      }
    });
  });
});

describe("relief: a shape draped over a tile", function () {
  it("covers the whole tile with a whole tile, every corner on the ground", function () {
    SHAPES.forEach(function (c) {
      var out = [];

      expect(drape(c, TILE, 10, 20, 0, out)).toBe(2);
      expect(area(out)).toBeCloseTo(1, 9);
      triangles(out).forEach(function (t) {
        t.forEach(function (p) {
          expect(p[1]).toBeCloseTo(heightAt(c, p[0] - 10, p[2] - 20), 9);
        });
      });
    });
  });

  it("lies on the relief all over, not only at its corners: no triangle crosses the split", function () {
    var shapes = [
      arrow(1, 0),
      arrow(0, -1),
      square(),
      band(0, 0.06),
      band(3, 0.06),
    ];

    SHAPES.forEach(function (c) {
      shapes.forEach(function (shape) {
        var out = [];

        drape(c, shape, 0, 0, 0, out);
        triangles(out).forEach(function (t) {
          // a triangle's middle and its edges' middles are on the ground
          // too, which they are only if it lies on one of the two facets
          var points = [
            [0, 1, 2],
            [0, 1],
            [1, 2],
            [2, 0],
          ].map(function (ids) {
            return [0, 1, 2].map(function (k) {
              return (
                ids.reduce(function (s, i) {
                  return s + t[i][k];
                }, 0) / ids.length
              );
            });
          });

          points.forEach(function (p) {
            expect(p[1]).toBeCloseTo(heightAt(c, p[0], p[2]), 9);
          });
        });
      });
    });
  });

  it("keeps the shape's area, and adds the lift", function () {
    var out = [];

    drape([3, 4, 4, 3], square(), 0, 0, 0.5, out);
    // 2D's square: 0.11 of a tile either way from the middle
    expect(area(out)).toBeCloseTo(0.22 * 0.22, 9);
    triangles(out).forEach(function (t) {
      t.forEach(function (p) {
        expect(p[1]).toBeCloseTo(heightAt([3, 4, 4, 3], p[0], p[2]) + 0.5, 9);
      });
    });
  });

  it("an arrow points the way its handle pulls", function () {
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].forEach(function (d) {
      var a = arrow(d[0], d[1]),
        tip = [a[0] - 0.5, a[1] - 0.5],
        base = [(a[2] + a[4]) / 2 - 0.5, (a[3] + a[5]) / 2 - 0.5];

      // 2D's arrow: the tip 0.11 of a tile out, the base 0.11 back, 0.44 wide
      expect(tip[0] * d[0] + tip[1] * d[1]).toBeCloseTo(0.11, 9);
      expect(base[0] * d[0] + base[1] * d[1]).toBeCloseTo(-0.11, 9);
      expect(Math.hypot(a[2] - a[4], a[3] - a[5])).toBeCloseTo(0.44, 9);
      a.forEach(function (v) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(1);
      });
    });
  });

  it("a band lies along its side, inside the tile", function () {
    var sides = [
      [0.5, 0.03],
      [0.97, 0.5],
      [0.5, 0.97],
      [0.03, 0.5],
    ];

    sides.forEach(function (middle, side) {
      var b = band(side, 0.06),
        u = (b[0] + b[2] + b[4] + b[6]) / 4,
        v = (b[1] + b[3] + b[5] + b[7]) / 4;

      expect(u).toBeCloseTo(middle[0], 9);
      expect(v).toBeCloseTo(middle[1], 9);
    });
  });
});

describe("relief: a planned road's sides over the ground", function () {
  it("has none where the surface lies on the ground", function () {
    var out = [];

    expect(walls([3, 3, 4, 4], [3, 3, 4, 4], 0, 0, 0, out)).toBe(0);
    expect(out.length).toBe(0);
  });

  it("level across a slope: a wall down the low side, its ends tapering along the slope", function () {
    // the ground falls towards -y (a, b low): the road level at 4
    var out = [],
      n = walls([3, 3, 4, 4], [4, 4, 4, 4], 5, 7, 0, out),
      low = Infinity,
      high = -Infinity;

    // the -y side whole, the two sides along the slope; none at +y
    expect(n).toBe(6);
    triangles(out).forEach(function (t) {
      t.forEach(function (p) {
        low = Math.min(low, p[1]);
        high = Math.max(high, p[1]);
        // never under the ground nor over the road
        expect(p[1]).toBeGreaterThanOrEqual(
          heightAt([3, 3, 4, 4], p[0] - 5, p[2] - 7) - 1e-9,
        );
        expect(p[1]).toBeLessThanOrEqual(4);
      });
    });
    expect(low).toBe(3);
    expect(high).toBe(4);
  });
});
