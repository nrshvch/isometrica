import { describe, expect, it } from "vitest";
import {
  cast,
  castFloors,
  X,
  Y,
  T,
  FACE,
  TOP,
  WALL,
  CEILING,
  HEIGHT,
  AIR,
} from "./index.js";

// a grid of tiles from a function of grid points, every tile its own four
// corners (a wall wherever tiles are given their own heights)
function grid(height) {
  return function (x, y, out) {
    out[0] = height(x, y, 0);
    out[1] = height(x, y, 1);
    out[2] = height(x, y, 2);
    out[3] = height(x, y, 3);
  };
}

function point(f) {
  return function (x, y, k) {
    return f(x + (k & 1), y + (k >> 1));
  };
}

var out = new Float64Array(4);

describe("cast", function () {
  it("meets flat ground where the ray reaches its height", function () {
    var flat = grid(point(() => 2)),
      ray = [10.3, 4.6, 12, 0.5, 0.25, -1];

    expect(cast(ray, flat, 100, out)).toBe(true);
    // h 12 - t = 2 at t 10: x 15.3, y 7.1
    expect(out[T]).toBeCloseTo(10, 9);
    expect([out[X], out[Y], out[FACE]]).toEqual([15, 7, TOP]);
  });

  it("straight down hits the tile under it", function () {
    var flat = grid(point(() => 0));

    expect(cast([3.5, 8.5, 5, 0, 0, -1], flat, 10, out)).toBe(true);
    expect([out[X], out[Y], out[T]]).toEqual([3, 8, 5]);
  });

  it("follows a slope", function () {
    // rising one a tile along x
    var slope = grid(point((x) => x)),
      ray = [0.5, 0.5, 20, 1, 0, -1];

    // h 20 - t = 0.5 + t at t 9.75: x 10.25
    expect(cast(ray, slope, 100, out)).toBe(true);
    expect(out[T]).toBeCloseTo(9.75, 9);
    expect([out[X], out[FACE]]).toEqual([10, TOP]);
  });

  it("splits a tile on the diagonal of nearer heights", function () {
    // corners a 0, b 0, c 0, d 4: |a-d| 4 > |b-c| 0, split b-c; the
    // triangle a, c, b flat at 0, b, c, d rising to 4 at d
    var one = function (x, y, o) {
        o[0] = 0;
        o[1] = 0;
        o[2] = 0;
        o[3] = x === 0 && y === 0 ? 4 : 0;
      },
      near = cast([0.2, 0.2, 1, 0, 0, -1], one, 1, out);

    expect(near).toBe(true);
    expect(out[T]).toBeCloseTo(1, 9);
    // at (0.8, 0.8): h = 4 + 4 (u - 1) + 4 (v - 1) = 2.4
    expect(cast([0.8, 0.8, 5, 0, 0, -1], one, 1, out)).toBe(true);
    expect(out[T]).toBeCloseTo(2.6, 9);
  });

  it("gives a wall to the tile standing higher", function () {
    // tiles x >= 5 stand 10 up: a cliff at x = 5
    var cliff = grid(function (x) {
        return x >= 5 ? 10 : 0;
      }),
      ray = [0.5, 0.5, 4, 1, 0, -0.1];

    // never reaching the low ground before the cliff: h 4 - 0.45 at x 5
    expect(cast(ray, cliff, 100, out)).toBe(true);
    expect([out[X], out[Y], out[FACE]]).toEqual([5, 0, WALL]);
    expect(out[T]).toBeCloseTo(4.5, 9);
  });

  it("passes over a wall it clears, and down off a cliff", function () {
    var cliff = grid(function (x) {
      return x >= 5 ? 0 : 10;
    });

    // from over the high ground, going on past its edge to the low ground
    expect(cast([0.5, 0.5, 12, 1, 0, -0.2], cliff, 100, out)).toBe(true);
    // h 12 - 0.2 t: at x 5 (t 4.5) it is at 11.1, over the low ground at
    // t 60
    expect([out[X], out[FACE]]).toEqual([60, TOP]);
  });

  it("gives up after maxCells", function () {
    var flat = grid(point(() => 0));

    expect(cast([0.5, 0.5, 100, 1, 0, -0.01], flat, 20, out)).toBe(false);
  });

  it("goes the negative ways too", function () {
    var flat = grid(point(() => 0));

    expect(cast([10.5, 10.5, 2, -1, -1, -1], flat, 10, out)).toBe(true);
    expect([out[X], out[Y]]).toEqual([8, 8]);
  });

  it("agrees with a fine march over rough ground", function () {
    // a hilly grid of points, some tiles broken off it into walls
    function h(x, y) {
      return Math.floor(4 * Math.sin(x * 0.7) + 3 * Math.cos(y * 0.45));
    }
    var rough = grid(function (x, y, k) {
        var lift = (x * 7 + y * 3) % 11 === 0 ? 6 : 0;

        return h(x + (k & 1), y + (k >> 1)) + lift;
      }),
      c = new Float64Array(4),
      seed = 7,
      same = 0,
      near = 0;

    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }

    // the surface height under (px, py), by the same triangles
    function surface(px, py) {
      var x = Math.floor(px),
        y = Math.floor(py),
        u = px - x,
        v = py - y;

      rough(x, y, c);
      var a = c[0],
        b = c[1],
        cc = c[2],
        d = c[3];

      if (a + d === b + cc) return a + (b - a) * u + (cc - a) * v;
      if (Math.abs(a - d) <= Math.abs(b - cc))
        return v >= u
          ? a + (d - cc) * u + (cc - a) * v
          : a + (b - a) * u + (d - b) * v;
      return u + v <= 1
        ? a + (b - a) * u + (cc - a) * v
        : d + (d - cc) * (u - 1) + (d - b) * (v - 1);
    }

    for (var r = 0; r < 300; r++) {
      var yaw = rnd() * Math.PI * 2,
        ray = [
          rnd() * 40,
          rnd() * 40,
          30,
          Math.sin(yaw),
          Math.cos(yaw),
          -(0.3 + rnd()),
        ],
        hit = cast(ray, rough, 400, out),
        step = 0.0005,
        t;

      expect(hit).toBe(true);
      for (t = 0; t < 400; t += step)
        if (
          ray[2] + ray[5] * t <=
          surface(ray[0] + ray[3] * t, ray[1] + ray[4] * t)
        )
          break;

      if (
        Math.floor(ray[0] + ray[3] * t) === out[X] &&
        Math.floor(ray[1] + ray[4] * t) === out[Y]
      )
        same++;
      else if (Math.abs(t - out[T]) < 4 * step) near++;
    }

    // every ray the same tile, but for where the march straddles an edge
    expect(same + near).toBe(300);
    expect(same).toBeGreaterThan(290);
  });
});

describe("castFloors", () => {
  // ground 10 high from x 3 to 7, 0 elsewhere, a tunnel 0..4 through it
  // along y 2
  function columns(x, y, out) {
    var hill = x >= 3 && x <= 7,
      flat = (h) => [h, h, h, h];

    out.add("ground", flat(hill ? 10 : 0), null);
    if (hill && y === 2) out.add("tunnel", flat(0), flat(4));
  }

  function hit(ray) {
    var out = [];

    return castFloors(Float64Array.from(ray), columns, 100, out) ? out : null;
  }

  it("goes in by the way in and lands on the floor inside", () => {
    var h = hit([0.5, 2.5, 4, 1, 0, -0.8]);

    // (4 down at .8 a tile: 5 on)
    expect(h.slice(0, 4)).toEqual([5, 2, 5, TOP]);
    expect(h[AIR]).toBe("tunnel");
    expect(h[HEIGHT]).toBeCloseTo(0);
  });

  it("meets the ceiling from under it, and the wall at a tunnel's side", () => {
    var up = hit([0.5, 2.5, 1, 1, 0, 0.5]),
      side = hit([0.5, 1.5, 2, 1, 0.25, 0]),
      along = hit([4.5, 2.5, 20, 0, 0, -1]);

    expect(up.slice(0, 4)).toEqual([6, 2, 6, CEILING]);
    // (at y 2.125 where the hill begins: in by the way in, at its side out)
    expect(side.slice(0, 5)).toEqual([6, 3, 6, WALL, 1]);
    // from over the hill it is the hill's top that is met
    expect(along.slice(0, 4)).toEqual([4, 2, 10, TOP]);
    expect(along[AIR]).toBe("ground");
  });

  it("says which wall it met, how high, and from what air", () => {
    var cliff = hit([0.5, 0.5, 5, 1, 0, 0]),
      inside = hit([0.5, 2.5, 2, 1, 0.1, 0]);

    expect(cliff.slice(0, 6)).toEqual([3, 0, 2.5, WALL, 0, 5]);
    expect(cliff[AIR]).toBe("ground");
    expect(inside.slice(0, 5)).toEqual([5, 3, expect.closeTo(5), WALL, 1]);
    expect(inside[AIR]).toBe("tunnel");
  });

  it("is cast()'s where there is one floor alone", () => {
    var one = function (x, y, out) {
        corners(x, y, C);
        out.add(0, C, null);
      },
      corners = (x, y, out) => {
        for (var k = 0; k < 4; k++)
          out[k] =
            Math.floor(3 * Math.sin((x + (k & 1)) * 0.7 + (y + (k >> 1)))) +
            ((x * 7 + y * 3) % 11 === 0 ? 5 : 0);
      },
      C = [0, 0, 0, 0],
      a = [],
      b = [];

    for (var i = 0; i < 200; i++) {
      var ray = [i * 0.37, 3.3, 20, Math.cos(i), Math.sin(i), -0.9];

      expect(castFloors(ray, one, 200, b)).toBe(cast(ray, corners, 200, a));
      expect(b.slice(0, 4)).toEqual(a);
    }
  });
});
