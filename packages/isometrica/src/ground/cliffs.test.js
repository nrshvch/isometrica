import { afterEach, describe, expect, it, vi } from "vitest";
import Terrain from "../core/terrain";
import { heightAt } from "../view/relief";
import { Ground, meshOf } from "./index.js";

/* A cliff and the ground by it, measured on the mesh: written for the mesher
 * of before go3d step 17, and true of this one. */

// a world's chunk drawn, at the slope the terrain allows now
function drawn(t, x, y, w, h, colours) {
  var g = t.store || new Ground(t.getGridPointHeight),
    own = t.world && t.world.buildingService;

  g.slope = Terrain.MAX_SLOPE;

  return meshOf(g, x, y, w, h, {
    seed: 1,
    colours: colours,
    stands: (i, j, floor) =>
      !!own && floor === null && own.get(Terrain.convertToIndex(i, j)) !== null,
  });
}

// the cliffs' carving, or flat walls to measure by
var carved = true;

vi.mock("../terragen/cliffs.js", async function (load) {
  var own = await load();

  return {
    ...own,
    carvedAt: (...at) => (carved ? own.carvedAt(...at) : 0),
    cornerAt: (...at) => (carved ? own.cornerAt(...at) : 0),
  };
});

var X = 48 * 600,
  Y = 48 * 700,
  colours = new Uint8Array(50 * 50 * 3);

// a world with its rock and no more: how high it is at a grid point, steps
function world(high) {
  return {
    rock: () => 1,
    hasOwn: () => false,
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

describe("a cliff in the ground's mesh", function () {
  afterEach(function () {
    carved = true;
  });

  it("leaves whole gentle ground to the tiles' mesh", function () {
    var t = world((x) => 40 + (x % 3));

    expect(drawn(t, X, Y, 48, 48, colours)).toBe(null);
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

    var g = drawn(t, X, Y, 48, 48, colours);

    expect(down(g, 20, 20.3)[0][0]).toBeCloseTo(25.25, 4);
    expect(down(g, 20.5, 20.3)[0][0]).toBeCloseTo(25.125, 4);
    expect(down(g, 30.5, 20.3)[0][0]).toBeCloseTo(25.375, 4);
    expect(steep(g, 30.5)).toBeCloseTo(0.8, 2);
    Terrain.MAX_SLOPE = 2;
    g = drawn(t, X, Y, 48, 48, colours);
    Terrain.MAX_SLOPE = was;
    expect(steep(g, 30.5)).toBeLessThan(0.6);
  });

  it("walls of two steps stand on a slope of them, held to one step", function () {
    carved = false;

    var t = world((x) => 60 + (x - X) * 2),
      was = Terrain.MAX_SLOPE;

    Terrain.MAX_SLOPE = 1;

    var g = drawn(t, X, Y, 48, 48, colours);

    Terrain.MAX_SLOPE = was;
    // each tile level at its lower side, all the rest a wall
    for (var y = 1; y < 47; y += 5)
      for (var x = 1; x < 47; x++) {
        expect(down(g, x + 0.4, y + 0.3)[0][0]).toBeCloseTo(15 + x / 2, 3);
      }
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
    var t = new Terrain(
      {
        buildingService: {
          get: (i) =>
            built((i & 0xffff) - X, ((i >>> 16) & 0xffff) - Y) ? {} : null,
        },
      },
      high,
    );

    t.rock = () => 1;

    return t;
  }

  // the tile on corners of its own
  function own(t, tile, c) {
    t.store.apply({ own: { [tile]: c } });
  }

  // the highest of the ground over x, y
  function top(g, x, y) {
    return down(g, x, y)[0][0];
  }

  it("a tile with corners of its own is drawn by them, the ones round it as they were", function () {
    carved = false;

    // a cliff at x 30, a slope before x 12
    var high = (x) =>
        (x > X + 30 ? 100 : 60) + Math.max(0, Math.min(8, X + 12 - x)),
      flat = (h) => [h, h, h, h],
      spots = [0.15, 0.5, 0.85];

    [
      [[20, 20, flat(61)]],
      [[20, 20, flat(59)]],
      [[20, 20, flat(69)]],
      [[20, 20, flat(51)]],
      [[20, 20, [63, 60, 60, 60]]],
      [[20, 20, [60, 60, 60, 57]]],
      [
        [20, 20, flat(62)],
        [21, 20, flat(65)],
      ],
      [
        [20, 20, flat(63)],
        [21, 21, flat(54)],
      ],
      [[6, 20, flat(68)]],
      [[30, 20, flat(62)]],
      [[30, 20, [60, 63, 60, 63]]],
      [[30, 20, flat(104)]],
      [[31, 20, flat(94)]],
      [[47, 20, flat(66)]],
    ].forEach((owns) => {
      var plain = real(high, () => false),
        t = real(high, () => false),
        was = drawn(plain, X, Y, 48, 48, colours),
        g;

      owns.forEach(([x, y, c]) => {
        own(t, Terrain.convertToIndex(X + x, Y + y), c);
      });
      g = drawn(t, X, Y, 48, 48, colours);
      owns.forEach(([x, y, c]) => {
        for (var j = -1; j < 2; j++)
          for (var i = -1; i < 2; i++) {
            if (x + i > 47) continue;

            var mine = owns.some((o) => o[0] === x + i && o[1] === y + j);

            for (var u of spots)
              for (var v of spots) {
                var h = top(g, x + i + u, y + j + v);

                if (!mine)
                  expect(h).toBeCloseTo(top(was, x + i + u, y + j + v), 2);
                else if (i === 0 && j === 0)
                  expect(h).toBeCloseTo(heightAt(c, u, v) / 4, 2);
              }
          }
      });
    });
  });

  // the sides of a mesh's triangles that no other triangle shares, by their
  // ends in the world, but for those in the chunk's own edges
  function open(g, dx, dy, into) {
    var at = (v) =>
      [0, 1, 2]
        .map((n) =>
          Math.round((g.positions[v * 3 + n] + [dx, 0, dy][n]) * 1000),
        )
        .join();

    for (var n = 0; n < g.cast; n += 3) {
      var v = [0, 1, 2].map((k) => at(g.indices[n + k]));

      for (var k = 0; k < 3; k++) {
        var a = v[k],
          b = v[(k + 1) % 3];

        // (one way round and the other: closed)
        if (into.get(b + ";" + a) > 0)
          into.set(b + ";" + a, into.get(b + ";" + a) - 1);
        else into.set(a + ";" + b, (into.get(a + ";" + b) || 0) + 1);
      }
    }
  }

  // whether two tiles' edges cross on the side segment p is on: they meet in a
  // point of neither's (closed to the eye, not by their vertices)
  function crossing(t, p) {
    var along = p[0][2] === p[1][2] ? 0 : 2,
      line = p[0][2 - along],
      i = Math.floor(Math.min(p[0][along], p[1][along])),
      c = (x, y) =>
        t.tileCorners(Terrain.convertToIndex(X + x, Y + y), [0, 0, 0, 0]),
      a = along ? c(line - 1, i) : c(i, line - 1),
      b = along ? c(line, i) : c(i, line);

    return along
      ? (a[1] - b[0]) * (a[3] - b[2]) < 0
      : (a[2] - b[0]) * (a[3] - b[1]) < 0;
  }

  it("carved, such tiles close with the cliffs round them, over a chunk's edge too", function () {
    var seed = 5,
      rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n,
      inWall = 0;

    for (var round = 0; round < 40; round++) {
      var t = real(
          round & 1
            ? () => 60
            : (x, y) => (x - X + ((y - Y) >> 2) > 48 ? 90 : 60),
          () => false,
        ),
        sides = new Map();

      for (var n = 0; n < 12; n++) {
        var h = 40 + rnd(60),
          c = rnd(3)
            ? [h, h, h, h]
            : [h, h + rnd(5), h + rnd(5), h + 2 + rnd(3)],
          tile = Terrain.convertToIndex(X + 42 + rnd(10), Y + 18 + rnd(10));

        own(t, tile, c);
      }
      [0, 48].forEach((dx) => {
        var g = drawn(t, X + dx, Y, 48, 48, colours);

        open(g, dx, 0, sides);
        for (var v of new Set(g.indices.slice(0, g.cast)))
          if (g.positions[v * 3] % 1 || g.positions[v * 3 + 2] % 1) inWall++;
      });

      var left = [];

      sides.forEach((many, key) => {
        if (many === 0) return;

        var p = key.split(";").map((q) => q.split(",").map((s) => s / 1000));

        // (the two chunks' outer edges)
        if ([0, 96].some((e) => p[0][0] === e && p[1][0] === e)) return;
        if ([0, 48].some((e) => p[0][2] === e && p[1][2] === e)) return;
        if (crossing(t, p)) return;
        left.push(p);
      });
      expect(left, "round " + round).toEqual([]);
    }
    expect(inWall).toBeGreaterThan(1000);
  });

  it("a wall of such a tile at a chunk's edge is drawn, by one chunk or the other", function () {
    carved = false;

    [47, 48].forEach((x) => {
      var t = real(
          () => 60,
          () => false,
        ),
        area = 0;

      own(t, Terrain.convertToIndex(X + x, Y + 20), [66, 66, 66, 66]);
      [0, 48].forEach((dx) => {
        var g = drawn(t, X + dx, Y, 48, 48, colours);

        for (var n = 0; g !== null && n < g.cast; n += 3) {
          var v = [0, 1, 2].map((k) =>
            Array.from(
              g.positions.slice(g.indices[n + k] * 3, g.indices[n + k] * 3 + 3),
            ),
          );

          if (v.some((p) => Math.abs(p[0] + dx - 48) > 1e-3)) continue;
          area +=
            Math.abs(
              (v[1][1] - v[0][1]) * (v[2][2] - v[0][2]) -
                (v[1][2] - v[0][2]) * (v[2][1] - v[0][1]),
            ) / 2;
        }
      });
      // a tile wide, six steps high
      expect(area).toBeCloseTo(1.5, 2);
    });
  });

  it("at every slope a flat tile by the walls is flat to its lines, built on or not", function () {
    var high = (x, y) =>
        60 + Math.round(9 * Math.sin((x - X) / 4) + 8 * Math.cos((y - Y) / 3)),
      t = real(high, (x, y) => (x + 2 * y) % 5 === 0),
      was = Terrain.MAX_SLOPE;

    for (var slope of [1, 2]) {
      Terrain.MAX_SLOPE = slope;

      var g = drawn(t, X, Y, 48, 48, colours),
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
    carved = false;

    var high = (x, y) =>
        60 +
        Math.round(2 * Math.sin((x - X) / 5)) +
        (x - X + Math.round(3 * Math.sin((y - Y) / 6)) > 24 ? 17 : 0),
      t = real(high, () => false),
      was = Terrain.MAX_SLOPE;

    for (var slope of [1, 2, 3, 4]) {
      Terrain.MAX_SLOPE = slope;

      var g = drawn(t, X, Y, 48, 48, colours),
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
      g = drawn(t, X, Y, 48, 48, colours),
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
      g = drawn(t, X, Y, 48, 48, colours),
      out = 0;

    for (var v of new Set(g.indices.slice(0, g.cast)))
      if (Math.abs(g.positions[v * 3] - 25) < 0.9) {
        if (g.positions[v * 3 + 1] < 0.5)
          expect(g.positions[v * 3] % 1).toBeCloseTo(0, 4);
        else if (g.positions[v * 3] % 1) out++;
      }
    expect(out).toBeGreaterThan(5);
  });

  it("a carved cliff: whole steps into the rock, its corners cut to the brow", function () {
    var high = (x, y) => (x - X + ((y - Y) >> 3) > 26 ? 100 : 60),
      wall = (t) => {
        var g = drawn(t, X, Y, 48, 48, colours),
          p = g.positions,
          out = new Set();

        for (var n = 0; n < g.cast; n += 3) {
          var q = [0, 1, 2].map((k) => g.indices[n + k] * 3);

          q.forEach((k) => out.add([p[k], p[k + 1], p[k + 2]].join()));
        }

        return out;
      },
      t = real(high, () => false),
      deep = 0,
      corners = 0;

    carved = false;

    var flat = drawn(t, X, Y, 48, 48, colours);

    carved = true;

    wall(t).forEach((at) => {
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
  });

  it("carved walls do not go through each other, however thin the rock", function () {
    var t = real(
        (x, y) => 60 + ((((x >> 2) * 7 + (y >> 2) * 13) * 37) % 24),
        () => false,
      ),
      g = drawn(t, X, Y, 48, 48, colours),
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

  it("two chunks a cliff goes through meet with no gap", function () {
    var t = world((x, y) => (x - X + ((y - Y) >> 3) > 46 ? 100 : 60)),
      a = drawn(t, X, Y, 48, 48, colours),
      b = drawn(t, X + 48, Y, 48, 48, colours),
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
    // the ground's row, and the wall's down it
    expect(shared).toBeGreaterThan(55);
  });
});
