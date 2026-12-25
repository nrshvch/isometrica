import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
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

  it("ground by a cliff keeps the tiles' corners, and a small wall stands where the slope allows less", function () {
    // a cliff at x 10, a wall of three steps at x 30; a hump between
    var t = world(
        (x) =>
          (x > X + 10 ? 100 : 60) +
          (x > X + 30 ? 3 : 0) +
          (x === X + 20 ? 1 : 0),
      ),
      was = Terrain.MAX_SLOPE,
      // the least a triangle by x looks up, 1 level
      steep = (g, x) => {
        var p = g.positions,
          least = 1;

        for (var i = 0; i < g.cast; i += 3) {
          var [a, b, c] = [0, 1, 2].map((n) => g.indices[i + n] * 3);

          if (Math.abs((p[a] + p[b] + p[c]) / 3 - x) > 1) continue;

          var u = [0, 1, 2].map((n) => p[b + n] - p[a + n]),
            v = [0, 1, 2].map((n) => p[c + n] - p[a + n]),
            up = u[2] * v[0] - u[0] * v[2];

          least = Math.min(
            least,
            up /
              Math.hypot(
                u[1] * v[2] - u[2] * v[1],
                up,
                u[0] * v[1] - u[1] * v[0],
              ),
          );
        }

        return least;
      };

    var g = solidOf(t, X, Y, 48, 48, colours);

    expect(down(g, 20, 20.3)[0][0]).toBeCloseTo(25.25, 4);
    expect(down(g, 20.5, 20.3)[0][0]).toBeCloseTo(25.125, 4);
    expect(down(g, 30.5, 20.3)[0][0]).toBeCloseTo(25.375, 4);
    expect(steep(g, 30.5)).toBeCloseTo(0.8, 2);
    Terrain.MAX_SLOPE = 2;
    g = solidOf(t, X, Y, 48, 48, colours);
    Terrain.MAX_SLOPE = was;
    expect(steep(g, 30.5)).toBeLessThan(0.6);
  });

  it("walls of two steps stand on a slope of them, held to one step", function () {
    var t = world((x) => 60 + (x - X) * 2),
      was = Terrain.MAX_SLOPE;

    Terrain.MAX_SLOPE = 1;

    var g = solidOf(t, X, Y, 48, 48, colours);

    Terrain.MAX_SLOPE = was;
    // each tile at its lower side: level, or scree a step up to the next
    var scree = 0;

    for (var y = 1; y < 47; y += 5)
      for (var x = 1; x < 47; x++) {
        var up = down(g, x + 0.4, y + 0.3)[0][0] - 15 - x / 2;

        expect(Math.min(Math.abs(up), Math.abs(up - 0.1))).toBeLessThan(1e-3);
        if (up > 0.05) scree++;
      }
    expect(scree / 460).toBeGreaterThan(0.3);
    expect(scree / 460).toBeLessThan(0.9);
  });

  it("a road's bed in a tunnel is level with the road", function () {
    var t = world(() => 60);

    t.dug.add([X + 5, Y + 20.5, 7], [X + 40, Y + 20.5, 7], 1.5);
    // a way in, for some light
    t.dug.add([X + 24, Y + 20.5, 7], [X + 24, Y + 20.5, 16], 1.5);
    // a slope up a step a tile, then level
    t.dug.bed(X + 19, Y + 20, 1, 1, [22, 23, 22, 23]);
    t.dug.bed(X + 20, Y + 20, 1, 1, [23, 23, 23, 23]);

    var g = solidOf(t, X, Y, 48, 48, colours),
      floor = (x) => down(g, x, 20.3).at(-1)[0];

    expect(floor(19.1)).toBeCloseTo(5.525, 3);
    expect(floor(19.9)).toBeCloseTo(5.725, 3);
    expect(floor(20.6)).toBeCloseTo(5.75, 3);
  });

  // the drawn ground of a tile in five places against its own corners
  function off(g, t, x, y) {
    var c = t.tileCorners(Terrain.convertToIndex(X + x, Y + y), []),
      most = 0;

    if (Math.max(...c) !== Math.min(...c)) return 0;
    for (var [u, v] of [
      [0.5, 0.52],
      [0.05, 0.06],
      [0.95, 0.06],
      [0.05, 0.94],
      [0.95, 0.94],
    ])
      // (a wall beside it may hang over it: the nearest)
      most = Math.max(
        most,
        Math.min(
          ...down(g, x + u, y + v).map((at) => Math.abs(at[0] - c[0] / 4)),
        ),
      );

    return most;
  }

  // a real terrain's rules on that ground, with something on some tiles
  function real(high, built) {
    var t = new Terrain({
      buildingService: {
        get: (i) =>
          built((i & 0xffff) - X, ((i >>> 16) & 0xffff) - Y) ? {} : null,
      },
    });

    t.rock = () => 1;
    t.getGridPointHeight = (i, y) =>
      y === undefined ? high(i & 0xffff, (i >>> 16) & 0xffff) : high(i, y);

    return t;
  }

  it("the ground by a pit lies as the tiles have it, and under a road to its corners", function () {
    var t = real(
      () => 60,
      (x, y) => y === 18 && x > 5,
    );

    t.dug.add([X + 20.5, Y + 20.5, 15], [X + 26.5, Y + 20.5, 15], 1.5);
    t.dug.add(
      [X + 20.5, Y + 15.5, 15.2],
      [X + 26.5, Y + 15.5, 15.2],
      1.5,
      true,
    );

    var g = solidOf(t, X, Y, 48, 48, colours);

    for (var x = 8; x < 40; x++) expect(off(g, t, x, 18)).toBeLessThan(1e-3);
    // left as it was, though right beside
    expect(down(g, 23.5, 22.52)[0][0]).toBeCloseTo(15, 3);
    expect(down(g, 23.5, 20.52)[0][0]).toBeLessThan(14);
  });

  it("at every slope a flat tile by the walls is flat to its lines, built on or not", function () {
    var high = (x, y) =>
        60 + Math.round(9 * Math.sin((x - X) / 4) + 8 * Math.cos((y - Y) / 3)),
      t = real(high, (x, y) => (x + 2 * y) % 5 === 0),
      was = Terrain.MAX_SLOPE;

    for (var slope of [1, 2]) {
      Terrain.MAX_SLOPE = slope;

      var g = solidOf(t, X, Y, 48, 48, colours),
        flat = 0;

      for (var y = 1; y < 47; y++)
        for (var x = 1; x < 47; x++) {
          var c = t.tileCorners(Terrain.convertToIndex(X + x, Y + y), []);

          if (Math.max(...c) !== Math.min(...c)) continue;
          flat++;
          expect(off(g, t, x, y)).toBeLessThan(1e-3);
        }
      expect(flat).toBeGreaterThan(25);
      // and no corner anywhere sticks out of the tiles that meet there
      for (var v of new Set(g.indices.slice(0, g.cast))) {
        var [vx, vh, vy] = g.positions.slice(v * 3, v * 3 + 3),
          own = [3, 2, 1, 0].map(
            (k) =>
              t.tileCorners(
                Terrain.convertToIndex(
                  X + Math.round(vx) - (k & 1),
                  Y + Math.round(vy) - (k >> 1),
                ),
                [],
              )[k] / 4,
          );

        expect(vh).toBeGreaterThan(Math.min(...own) - 1e-3);
        expect(vh).toBeLessThan(Math.max(...own) + 1e-3);
      }
    }
    Terrain.MAX_SLOPE = was;
  });

  it("by a high cliff every tile is its own to its lines, the wall's corners are on the voxel's points: 3, 5 or 7 each way", function () {
    var high = (x, y) =>
        60 +
        Math.round(2 * Math.sin((x - X) / 5)) +
        (x - X + Math.round(3 * Math.sin((y - Y) / 6)) > 24 ? 17 : 0),
      t = real(high, () => false),
      was = Terrain.MAX_SLOPE;

    for (var slope of [1, 2, 3]) {
      Terrain.MAX_SLOPE = slope;

      var g = solidOf(t, X, Y, 48, 48, colours),
        flat = 0,
        places = new Set(),
        along = new Set();

      for (var y = 1; y < 47; y += 9)
        for (var x = 1; x < 47; x++) {
          var c = t.tileCorners(Terrain.convertToIndex(X + x, Y + y), []);

          if (Math.max(...c) === Math.min(...c)) flat++;
          expect(off(g, t, x, y)).toBeLessThan(1e-3);
        }
      for (var v of new Set(g.indices.slice(0, g.cast))) {
        var [vx, vh, vy] = g.positions.slice(v * 3, v * 3 + 3),
          // steps sideways from the tiles' line, of the voxel's half
          sx = (vx - Math.round(vx)) * 2 * slope,
          sy = (vy - Math.round(vy)) * 2 * slope;

        expect(Math.abs(sx - Math.round(sx))).toBeLessThan(1e-3);
        expect(Math.abs(sy - Math.round(sy))).toBeLessThan(1e-3);
        if (Math.abs(sx) < 1e-3 && Math.abs(sy) < 1e-3) continue;
        places.add(Math.abs(Math.round(sx)));
        along.add(Math.round(sx) + "," + Math.round(sy));
        // and up and down too
        expect(
          Math.abs(vh * 2 * slope - Math.round(vh * 2 * slope)),
        ).toBeLessThan(1e-3);
      }
      expect(flat).toBeGreaterThan(50);
      for (var n = 1; n <= slope; n++) expect(places.has(n)).toBe(true);
      expect(Math.max(...places)).toBe(slope);
      // each way by itself: off in x, in y, in both (half a tile this way
      // and that are one place in a tile)
      if (slope === 1) expect(along.size).toBe(3);
    }
    Terrain.MAX_SLOPE = was;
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
        expect(g.colors[v * 3 + 1]).toBeGreaterThan(BARE - 10);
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
    expect(shared).toBeGreaterThan(60);
  });
});
