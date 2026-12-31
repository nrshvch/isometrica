// view/roadplan: a dragged run's surfaces as 2D planned them (client/road
// Road.plan) - level across a slope, ramped up one (go3d step 09c: "a
// straight road having a slope across the road").
import { describe, expect, it } from "vitest";
import { plan, surfaces } from "./roadplan";
import Surface from "isometrica/core/surface";
import Terrain from "isometrica/core/terrain";
import TerrainType from "isometrica/core/terraintype";

var T = Terrain.convertToIndex;

// ground by a height at each grid point: h(x, y)
function land(h) {
  return {
    plainCorners: function (tile) {
      return this.tileCorners(tile);
    },
    tileCorners: function (tile, out) {
      var x = Terrain.extractX(tile),
        y = Terrain.extractY(tile);

      out = out || [0, 0, 0, 0];
      out[0] = h(x, y);
      out[1] = h(x + 1, y);
      out[2] = h(x, y + 1);
      out[3] = h(x + 1, y + 1);
      return out;
    },
    getTerrainType: function () {
      return TerrainType.grass;
    },
    beside: Terrain.step,
  };
}

function none() {
  return null;
}

function run(x0, y0, n, dx, dy) {
  var tiles = [];

  for (var i = 0; i < n; i++) tiles.push(T(x0 + i * dx, y0 + i * dy));
  return tiles;
}

// whether the road's surface is level across a run going along x or y
function levelAcross(s, alongX) {
  return alongX
    ? s[0] === s[2] && s[1] === s[3]
    : s[0] === s[1] && s[2] === s[3];
}

describe("a run of road planned", function () {
  it("across a slope it is levelled: no tile tilted across the road", function () {
    // the ground falls a step towards +y; the run goes along x
    var terrain = land(function (x, y) {
        return 20 - y;
      }),
      tiles = run(100, 10, 8, 1, 0),
      s = plan(terrain, none, tiles, tiles);

    tiles.forEach(function (t, i) {
      // on its own a tile takes the ground's ramp, tilted across the run
      expect(Surface.natural(terrain, t)).toEqual([10, 10, 9, 9]);
      expect(s[t]).toEqual([10, 10, 10, 10]);
      expect(levelAcross(s[t], true)).toBe(true);
      if (i > 0) expect(Surface.meets(s[tiles[i - 1]], 2, s[t])).toBe(true);
    });
  });

  it("up a slope it ramps, every tile joined to the next", function () {
    var terrain = land(function (x) {
        return x - 90;
      }),
      tiles = run(100, 10, 6, 1, 0),
      s = plan(terrain, none, tiles, tiles);

    tiles.forEach(function (t, i) {
      expect(s[t]).toEqual([10 + i, 11 + i, 10 + i, 11 + i]);
      expect(levelAcross(s[t], true)).toBe(true);
      if (i > 0) expect(Surface.meets(s[tiles[i - 1]], 2, s[t])).toBe(true);
    });
  });

  it("over ground sloping both ways no tile is tilted across, and it joins", function () {
    // falling towards +y, and climbing along x every third tile
    var terrain = land(function (x, y) {
        return 30 - y + Math.floor(x / 3);
      }),
      alongX = run(99, 10, 9, 1, 0),
      alongY = run(100, 8, 6, 0, 1),
      sx = plan(terrain, none, alongX, alongX),
      sy = plan(terrain, none, alongY, alongY);

    alongX.forEach(function (t, i) {
      expect(Surface.fits(terrain, t, sx[t])).toBe(true);
      expect(levelAcross(sx[t], true)).toBe(true);
      if (i > 0) expect(Surface.meets(sx[alongX[i - 1]], 2, sx[t])).toBe(true);
    });
    alongY.forEach(function (t, i) {
      expect(levelAcross(sy[t], false)).toBe(true);
      if (i > 0) expect(Surface.meets(sy[alongY[i - 1]], 3, sy[t])).toBe(true);
    });
  });

  it("on flat ground it lies on the ground", function () {
    var terrain = land(function () {
        return 5;
      }),
      tiles = run(100, 10, 4, 1, 0),
      s = plan(terrain, none, tiles, tiles);

    tiles.forEach(function (t) {
      expect(s[t]).toEqual([5, 5, 5, 5]);
    });
  });

  it("joins the road there, which stays as it is", function () {
    // a road level at 10 at the run's end, over ground a step lower
    var terrain = land(function () {
        return 9;
      }),
      there = T(104, 10),
      tiles = run(100, 10, 4, 1, 0),
      s = plan(
        terrain,
        function (t) {
          return t === there ? [10, 10, 10, 10] : null;
        },
        tiles.concat([there]),
        tiles.concat([there]),
      );

    expect(s[there]).toBe(undefined);
    // the last climbs up to it
    expect(Surface.meets(s[tiles[3]], 2, [10, 10, 10, 10])).toBe(true);
  });

  it("the same every time; the cheapest surface first", function () {
    var terrain = land(function (x, y) {
        return 20 - y;
      }),
      tiles = run(100, 10, 5, 1, 0);

    expect(plan(terrain, none, tiles, tiles)).toEqual(
      plan(terrain, none, tiles, tiles),
    );
    expect(surfaces(terrain, tiles[0])[0]).toEqual([10, 10, 9, 9]);
  });
});
