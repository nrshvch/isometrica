import { afterEach, describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { Dug } from "../terragen/solid";
import { cliffs } from "../terragen/cliffs";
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
  afterEach(function () {
    Object.assign(cliffs, { lean: true, carved: true });
  });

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
    Object.assign(cliffs, { lean: false, carved: false });

    var t = world((x) => 60 + (x - X) * 2),
      was = Terrain.MAX_SLOPE;

    Terrain.MAX_SLOPE = 1;

    var g = solidOf(t, X, Y, 48, 48, colours);

    Terrain.MAX_SLOPE = was;
    // each tile level at its lower side, all the rest a wall
    for (var y = 1; y < 47; y += 5)
      for (var x = 1; x < 47; x++) {
        expect(down(g, x + 0.4, y + 0.3)[0][0]).toBeCloseTo(15 + x / 2, 3);
      }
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

  it("by a high cliff every tile is its own to its lines, the wall flat on them", function () {
    cliffs.carved = false;

    var high = (x, y) =>
        60 +
        Math.round(2 * Math.sin((x - X) / 5)) +
        (x - X + Math.round(3 * Math.sin((y - Y) / 6)) > 24 ? 17 : 0),
      t = real(high, () => false),
      was = Terrain.MAX_SLOPE;

    for (var slope of [1, 2, 3, 4]) {
      Terrain.MAX_SLOPE = slope;

      var g = solidOf(t, X, Y, 48, 48, colours),
        flat = 0;

      for (var y = 1; y < 47; y += 9)
        for (var x = 1; x < 47; x++) {
          var c = t.tileCorners(Terrain.convertToIndex(X + x, Y + y), []);

          if (Math.max(...c) === Math.min(...c)) flat++;
          expect(off(g, t, x, y)).toBeLessThan(1e-3);
        }
      for (var v of new Set(g.indices.slice(0, g.cast))) {
        var [vx, vh, vy] = g.positions.slice(v * 3, v * 3 + 3);

        expect(vx).toBeCloseTo(Math.round(vx), 3);
        expect(vy).toBeCloseTo(Math.round(vy), 3);
        // whole steps up and down
        expect(vh * 4).toBeCloseTo(Math.round(vh * 4), 3);
      }
      expect(flat).toBeGreaterThan(50);
    }
    Terrain.MAX_SLOPE = was;
  });

  it("level ground by a cliff is lit as level, and no ledge in a wall is grass", function () {
    var t = real(
        (x) => (x - X > 24 ? 100 : 60),
        () => false,
      ),
      g = solidOf(t, X, Y, 48, 48, colours),
      n = 0;

    for (var v of new Set(g.indices.slice(0, g.cast))) {
      var h = g.positions[v * 3 + 1],
        up = g.normals[v * 3 + 1] / 32767;

      // (what looks up between the foot and the brow)
      if (h > 15.01 && h < 24.99) {
        n++;
        expect(up).toBeLessThan(0.4);
      } else if (Math.abs(g.positions[v * 3] - 25) > 0.9)
        expect(up).toBeCloseTo(1, 3);
    }
    expect(n).toBeGreaterThan(100);
  });

  it("the sea comes up to the line of a cliff's tiles", function () {
    var t = real(
        (x) => (x - X > 24 ? 20 : -4),
        () => false,
      ),
      g = solidOf(t, X, Y, 48, 48, colours),
      out = 0;

    for (var v of new Set(g.indices.slice(0, g.cast)))
      if (Math.abs(g.positions[v * 3] - 25) < 0.9) {
        if (g.positions[v * 3 + 1] < 0.5)
          expect(g.positions[v * 3] % 1).toBeCloseTo(0, 4);
        else if (g.positions[v * 3] % 1) out++;
      }
    expect(out).toBeGreaterThan(5);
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

  it("a round tunnel's section is round, a hall's roof is flat, and a block hangs from it", function () {
    var t = real(
        () => 80,
        () => false,
      ),
      // its floor and ceiling at z across it, steps, the dark of it too
      section = (z) => {
        var g = solidOf(t, X, Y, 48, 48, colours),
          all = Object.assign({}, g, { cast: g.indices.length }),
          hits = down(all, 30.2, z).map((h) => h[0] * 4);

        return [hits[2], hits[1]];
      },
      r = 2.5,
      ring = new Set();

    t.dug.hollow([X + 5.5, Y + 20.5, 10], [X + 40.5, Y + 20.5, 10], r);

    var g = solidOf(t, X, Y, 48, 48, colours);

    for (var v of new Set(g.indices)) {
      var [x, y, z] = g.positions.slice(v * 3, v * 3 + 3);

      if (Math.abs(x - 30) > 0.1 || y > 15 || y < 5) continue;
      // none further off the circle than half a step and a step's rounding
      expect(Math.abs(Math.hypot(y - 10, z - 20.5) - r)).toBeLessThan(0.27);
      ring.add([y, z].map((n) => n.toFixed(2)).join());
      expect((z * 4) % 1).toBeCloseTo(0, 3);
    }
    expect(ring.size).toBeGreaterThan(11);
    // the same all four ways
    for (var at of ring) {
      var [up, side] = at.split(",").map(Number);

      expect(ring.has([20 - up, side].map((n) => n.toFixed(2)).join())).toBe(
        true,
      );
      expect(ring.has([up, 41 - side].map((n) => n.toFixed(2)).join())).toBe(
        true,
      );
    }

    for (var beside of [17.5, 18.5, 19.5, 21.5, 22.5, 23.5])
      t.dug.hollow([X + 5.5, Y + beside, 10], [X + 40.5, Y + beside, 10], r);
    for (var across of [19.1, 20.5, 21.9])
      expect(section(across)[1]).toBeCloseTo(50, 2);

    t.dug.hollow([X + 28.5, Y + 20.5, 13], [X + 32.5, Y + 20.5, 13], r, true);
    expect(section(20.5)[1]).toBeCloseTo(42, 2);
  });

  it("a carved cliff: whole steps into the rock, its corners cut to the brow, and none of it lost by a tunnel", function () {
    var high = (x, y) => (x - X + ((y - Y) >> 3) > 26 ? 100 : 60),
      wall = (t) => {
        var g = solidOf(t, X, Y, 48, 48, colours),
          p = g.positions,
          out = new Set(),
          area = 0;

        for (var n = 0; n < g.cast; n += 3) {
          var q = [0, 1, 2].map((k) => g.indices[n + k] * 3);

          // clear of the tunnel
          if (q.some((k) => p[k + 2] > 24)) continue;
          area += Math.abs(
            (p[q[1] + 2] - p[q[0] + 2]) * (p[q[2] + 1] - p[q[0] + 1]) -
              (p[q[2] + 2] - p[q[0] + 2]) * (p[q[1] + 1] - p[q[0] + 1]),
          );
          q.forEach((k) => out.add([p[k], p[k + 1], p[k + 2]].join()));
        }

        return [out, area];
      },
      t = real(high, () => false),
      deep = 0,
      corners = 0;

    Object.assign(cliffs, { lean: false, carved: false });

    var flat = solidOf(t, X, Y, 48, 48, colours);

    cliffs.carved = true;

    var [plain, area] = wall(t);

    plain.forEach((at) => {
      var [x, h, y] = at.split(",").map(Number);

      [x, h, y].forEach((n) =>
        expect(Math.abs((n * 4) % 1)).toBeLessThan(1e-3),
      );
      if (x < 1 || y < 1 || x > 46 || y > 46) return;
      // the brow is whole but for the corners: both ways the same
      if (h === 25) expect(Math.min(x % 1, 1 - (x % 1)) % 1).toBe(y % 1);
      if (h === 25 && x % 1) corners++;
      if (h > 15 && h < 25) {
        deep = Math.max(deep, x % 1, y % 1);
        // into the rock, never out
        if (x % 1 || y % 1)
          expect(
            Math.max(
              down(flat, x - 0.01, y - 0.01)[0][0],
              down(flat, x + 0.01, y + 0.01)[0][0],
            ),
          ).toBeCloseTo(25, 3);
      }
    });
    expect(deep).toBeGreaterThan(0.4);
    expect(corners).toBeGreaterThan(0);

    t.dug.hollow([X + 5, Y + 40.5, 17], [X + 45, Y + 40.5, 17], 1.5);

    var [dug, still] = wall(t);

    expect(still).toBeCloseTo(area, 3);
    expect([...dug].sort()).toEqual([...plain].sort());
  });

  it("carved walls do not go through each other, however thin the rock", function () {
    var t = real(
        (x, y) => 60 + ((((x >> 2) * 7 + (y >> 2) * 13) * 37) % 24),
        () => false,
      ),
      g = solidOf(t, X, Y, 48, 48, colours),
      at = (v) => Array.from(g.positions.slice(v * 3, v * 3 + 3)),
      sub = (a, b) => a.map((n, i) => n - b[i]),
      cross = (a, b) =>
        [0, 1, 2].map(
          (i) =>
            a[(i + 1) % 3] * b[(i + 2) % 3] - a[(i + 2) % 3] * b[(i + 1) % 3],
        ),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      tris = [],
      through = 0;

    for (var n = 0; n < g.cast; n += 3)
      tris.push([0, 1, 2].map((k) => at(g.indices[n + k])));
    tris = tris.filter((q) => q.every((p) => p[0] < 24 && p[2] < 24));

    for (var q of tris)
      for (var o of tris) {
        if (Math.abs(o[0][0] - q[0][0]) > 2 || Math.abs(o[0][2] - q[0][2]) > 2)
          continue;

        var e1 = sub(q[1], q[0]),
          e2 = sub(q[2], q[0]);

        for (var k = 0; k < 3; k++) {
          var d = sub(o[(k + 1) % 3], o[k]),
            h = cross(d, e2),
            det = dot(e1, h);

          if (Math.abs(det) < 1e-7) continue;

          var s = sub(o[k], q[0]),
            u = dot(s, h) / det,
            r = cross(s, e1),
            w = dot(d, r) / det,
            l = dot(e2, r) / det;

          if (Math.min(u, w, 1 - u - w, l, 1 - l) > 1e-3) through++;
        }
      }
    expect(tris.length).toBeGreaterThan(1000);
    expect(through).toBe(0);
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
