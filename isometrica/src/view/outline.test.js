import { describe, expect, it } from "vitest";
import Terrain from "../core/terrain";
import { rings, cornersOf, slopeOf, SEA } from "./outline";

var T = Terrain.convertToIndex;

// ground by a height a grid point: tiles own their corners (no cliffs
// unless step says so for a tile)
function ground(height, lift) {
  return {
    // nothing dug
    standing: () => null,
    tileCorners: function (tile, out) {
      var x = Terrain.extractX(tile),
        y = Terrain.extractY(tile),
        up = lift ? lift(x, y) : 0;

      out[0] = height(x, y) + up;
      out[1] = height(x + 1, y) + up;
      out[2] = height(x, y + 1) + up;
      out[3] = height(x + 1, y + 1) + up;

      return out;
    },
  };
}

function pts(ring) {
  var out = [];

  for (var i = 0; i < ring.n; i++)
    out.push(Array.from(ring.points.subarray(i * 3, i * 3 + 3)));

  return out;
}

describe("an outline on the relief (2D client/tileoutline)", () => {
  it("one flat tile: a ring of four points, pulled in at its corners", () => {
    var r = rings(
      ground(() => 2),
      [T(5, 7)],
      0.1,
      false,
    );

    expect(r.length).toBe(1);
    expect(r[0].n).toBe(4);
    pts(r[0]).forEach((p, i) => {
      expect(p[0]).toBeCloseTo([5.1, 5.9, 5.9, 5.1][i], 5);
      expect(p[1]).toBeCloseTo(2, 5);
      expect(p[2]).toBeCloseTo([7.1, 7.1, 7.9, 7.9][i], 5);
    });
  });

  it("a point at every grid point of a run, at the ground's height there", () => {
    // a slope a step a tile along x
    var r = rings(
        ground((x) => x + 1),
        [T(0, 0), T(1, 0), T(2, 0)],
        0,
        false,
      ),
      p = pts(r[0]);

    expect(r[0].n).toBe(8);
    p.forEach((q) => expect(q[1]).toBeCloseTo(q[0] + 1, 5));
    expect(Array.from(r[0].slopes.subarray(0, 2))).toEqual([1, 0]);
  });

  it("pulled in on a slope it stays on the tile's top", () => {
    var r = rings(
      ground((x, y) => x + 2 * y),
      [T(3, 3)],
      0.25,
      false,
    );

    pts(r[0]).forEach((q) => expect(q[1]).toBeCloseTo(q[0] + 2 * q[2], 5));
  });

  it("down a cliff: both heights where two tiles' edges stand apart", () => {
    // tile (1, 0) stands 4 over tile (0, 0)
    var r = rings(
        ground(
          () => 1,
          (x) => (x >= 1 ? 4 : 0),
        ),
        [T(0, 0), T(1, 0)],
        0,
        false,
      ),
      p = pts(r[0]),
      at1 = p.filter((q) => q[0] === 1);

    // at x = 1 the line is at the foot and at the top, on both sides
    expect(at1.map((q) => q[1]).sort()).toEqual([1, 1, 5, 5]);
    expect(r[0].n).toBe(8);
  });

  it("flat on the water, on the bed when asked under it", () => {
    var sea = ground(() => -3);

    expect(pts(rings(sea, [T(0, 0)], 0, false)[0])[0][1]).toBeCloseTo(SEA, 6);
    expect(pts(rings(sea, [T(0, 0)], 0, true)[0])[0][1]).toBe(-3);
    // on the water as the view draws it: a shore's low corners too
    expect(cornersOf(sea, T(0, 0), false, [9, 9, 9, 9])).toEqual([
      SEA,
      SEA,
      SEA,
      SEA,
    ]);
    expect(
      cornersOf(
        ground((x) => x),
        T(0, 0),
        false,
        [9, 9, 9, 9],
      ),
    ).toEqual([SEA, 1, SEA, 1]);
  });

  it("round a lot levelled up: level, at the lot's own height", () => {
    // a slope along x under a lot two tiles long that stands at 5
    var g = ground((x) => x),
      lots = (tile) => (Terrain.extractX(tile) < 5 ? 5 : null),
      r = rings(g, [T(3, 7), T(4, 7)], 0, false, lots),
      c = [0, 0, 0, 0];

    expect(r.length).toBe(1);
    pts(r[0]).forEach((p) => expect(p[1]).toBeCloseTo(5, 5));
    expect(Array.from(cornersOf(g, T(4, 7), false, c, lots))).toEqual([
      5, 5, 5, 5,
    ]);
    // a tile nothing stands on is the ground's
    expect(Array.from(cornersOf(g, T(5, 7), false, c, lots))).toEqual([
      5, 6, 5, 6,
    ]);
  });

  it("a hole is a ring of its own, pulled away from the hole", () => {
    var tiles = [];

    for (var y = 0; y < 3; y++)
      for (var x = 0; x < 3; x++) if (x !== 1 || y !== 1) tiles.push(T(x, y));

    var r = rings(
        ground(() => 0),
        tiles,
        0.1,
        false,
      ),
      hole = r.filter((g) => pts(g).every((q) => q[0] > 0.5 && q[0] < 2.5))[0];

    expect(r.length).toBe(2);
    pts(hole).forEach((q) => {
      expect(Math.min(Math.abs(q[0] - 0.9), Math.abs(q[0] - 2.1))).toBeCloseTo(
        0,
        5,
      );
    });
  });

  it("a slope from a tile's corners", () => {
    expect(slopeOf([0, 1, 2, 3], [0, 0])).toEqual([1, 2]);
  });
});
