import { afterEach, describe, expect, it, vi } from "vitest";
import Terrain from "isometrica/core/terrain";
import { meshOf } from "ground/mesh";
import { heightAt } from "../view/relief";

/* The ground as it is drawn against a tile's corners as the core has them,
 * and as the marks on it go by them. */

// a world's chunk drawn, at the slope the terrain allows now
function drawn(t, x, y, w, h, colours) {
  var own = t.world.buildingService;

  t.store.slope = Terrain.MAX_SLOPE;

  return meshOf(t.store, x, y, w, h, {
    seed: 1,
    colours: colours,
    stands: (i, j, floor) =>
      floor === null && own.get(Terrain.convertToIndex(i, j)) !== null,
  });
}

// the cliffs' carving, or flat walls to measure by
var carved = true;

vi.mock("terragen/cliffs", async function (load) {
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
});
