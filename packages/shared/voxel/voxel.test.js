import { describe, expect, it } from "vitest";
import { ACROSS, ALONG, noise3, surface } from "./index.js";

// a field n samples a side out of a function of x, y, z
function field(n, fn) {
  var f = new Float32Array(n * n * n);

  for (var k = 0; k < n; k++)
    for (var i = 0; i < n; i++)
      for (var j = 0; j < n; j++) f[(k * n + i) * n + j] = fn(i, j, k);

  return f;
}

function ball(r) {
  return function (x, y, z) {
    return r - Math.hypot(x - 10, y - 10, z - 10);
  };
}

// the volume the triangles close in, over 0 where they face out
function volume(g) {
  var v = 0,
    p = g.at;

  for (var t = 0; t < g.indices.length; t += 3) {
    var a = g.indices[t] * 3,
      b = g.indices[t + 1] * 3,
      c = g.indices[t + 2] * 3;

    v +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }

  return v / 6;
}

// how many edges are not shared by two triangles, each its own way
function open(g) {
  var seen = new Map(),
    n = 0;

  for (var t = 0; t < g.indices.length; t += 3)
    for (var e = 0; e < 3; e++) {
      var a = g.indices[t + e],
        b = g.indices[t + ((e + 1) % 3)];

      seen.set(a + "," + b, (seen.get(a + "," + b) || 0) + 1);
    }
  seen.forEach(function (c, k) {
    if (seen.get(k.split(",").reverse().join(",")) !== c) n++;
  });

  return n;
}

describe("surface", function () {
  it("closes a ball, facing out", function () {
    var g = surface(field(21, ball(6)), 21, 21, 21, [0, 21, 0, 21]);

    expect(open(g)).toBe(0);
    expect(volume(g) / ((4 / 3) * Math.PI * 216)).toBeCloseTo(1, 1);
  });

  it("leaves a hollow inside the rock, facing in: a cave", function () {
    var f = field(21, function (x, y, z) {
        return Math.min(ball(8)(x, y, z), -ball(4)(x, y, z));
      }),
      g = surface(f, 21, 21, 21, [0, 21, 0, 21]);

    expect(open(g)).toBe(0);
    expect(volume(g) / ((4 / 3) * Math.PI * (512 - 64))).toBeCloseTo(1, 1);
  });

  it("lays flat ground flat, seen from above", function () {
    var f = field(8, function (x, y) {
        return 3.25 - y;
      }),
      g = surface(f, 8, 8, 8, [1, 7, 1, 7]),
      p = g.at;

    expect(g.indices.length).toBe(36 * 6);
    for (var v = 0; v < g.vertices; v++) expect(p[v * 3 + 1]).toBe(3.25);

    var [a, b, c] = [...g.indices.slice(0, 3)].map((q) => q * 3);

    // (q - p) x (s - p), up
    expect(
      (p[b + 2] - p[a + 2]) * (p[c] - p[a]) -
        (p[b] - p[a]) * (p[c + 2] - p[a + 2]),
    ).toBeGreaterThan(0);
  });

  it("puts vertices where it is told, none of the triangles left flat", function () {
    // a step from 2 to 5 up between two flats, its wall put on one line
    var f = field(10, function (x, y) {
        return (x < 5 ? 2.5 : 5.5) - y;
      }),
      g = surface(f, 10, 10, 10, [1, 9, 1, 9], function (i, j, k, p) {
        p[0] = i + 0.5;
        p[1] = i === 4 && j > 2 ? 5.5 : i < 5 ? 2.5 : 5.5;
        p[2] = k + 0.5;
      }),
      p = g.at,
      area = 0;

    for (var t = 0; t < g.indices.length; t += 3) {
      var [a, b, c] = [0, 1, 2].map((n) => g.indices[t + n] * 3),
        u = [0, 1, 2].map((n) => p[b + n] - p[a + n]),
        v = [0, 1, 2].map((n) => p[c + n] - p[a + n]),
        s = Math.hypot(
          u[1] * v[2] - u[2] * v[1],
          u[2] * v[0] - u[0] * v[2],
          u[0] * v[1] - u[1] * v[0],
        );

      expect(s).toBeGreaterThan(0);
      area += s / 2;
    }
    // eight by eight from above, and a wall three high
    expect(area).toBeCloseTo(64 + 24, 4);
  });

  it("leaves out the quads it is told to and says what the others are", function () {
    var f = field(21, ball(6)),
      whole = surface(f, 21, 21, 21, [0, 21, 0, 21]),
      sides = surface(f, 21, 21, 21, [0, 21, 0, 21], null, (o, way) => way),
      top = surface(f, 21, 21, 21, [0, 21, 0, 21], null, (o, way) =>
        // (up from rock to air)
        way === 0 && f[o] > 0 ? 7 : -1,
      );

    expect(whole.tags).toBe(null);
    expect(sides.indices).toEqual(whole.indices);
    expect(sides.tags.length).toBe(whole.indices.length / 3);
    expect([...new Set(sides.tags)].sort()).toEqual([0, 1, 2]);
    expect(top.tags.every((t) => t === 7)).toBe(true);
    expect(top.indices.length).toBeGreaterThan(100);
    expect(top.indices.length).toBeLessThan(whole.indices.length / 4);
  });

  it("cuts a quad the way it is told to", function () {
    var f = field(8, (x, y) => 3.25 - y),
      cut = (way) => surface(f, 8, 8, 8, [3, 4, 3, 4], null, () => 5 + way);

    [
      [ALONG, [2.5, 2.5, 3.5, 3.5]],
      [ACROSS, [2.5, 3.5, 3.5, 2.5]],
    ].forEach(function ([way, ends]) {
      var g = cut(way),
        two = [...new Set(g.indices)].filter(
          (v) => g.indices.filter((i) => i === v).length === 2,
        ),
        at = two
          .map((v) => [g.at[v * 3], g.at[v * 3 + 2]])
          .sort((a, b) => a[0] - b[0]);

      expect(g.tags).toEqual(new Uint8Array([5, 5]));
      expect(at.flat()).toEqual(ends);
    });
  });

  it("two pieces make the whole", function () {
    var f = field(21, ball(6)),
      a = surface(f, 21, 21, 21, [0, 10, 0, 21]),
      b = surface(f, 21, 21, 21, [10, 21, 0, 21]);

    expect(volume(a) + volume(b)).toBeCloseTo(
      volume(surface(f, 21, 21, 21, [0, 21, 0, 21])),
      2,
    );
  });
});

describe("noise3", function () {
  it("is the same every time, smooth, and about -1..1", function () {
    var most = 0;

    expect(noise3(1, 3, 4, 5)).toBeCloseTo(0, 12);
    for (var i = 0; i < 5000; i++) {
      var x = i * 0.37,
        v = noise3(7, x, x * 0.61, -x * 0.23);

      expect(noise3(7, x, x * 0.61, -x * 0.23)).toBe(v);
      expect(
        Math.abs(noise3(7, x + 1e-4, x * 0.61, -x * 0.23) - v),
      ).toBeLessThan(1e-3);
      most = Math.max(most, Math.abs(v));
    }
    expect(most).toBeGreaterThan(0.6);
    expect(most).toBeLessThan(1.1);
    expect(noise3(8, 0.5, 0.4, 0.3)).not.toBe(noise3(7, 0.5, 0.4, 0.3));
  });
});
