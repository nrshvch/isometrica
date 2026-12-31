/**
 * What the lie of the land makes of a tile, where test:earth's towns do not
 * happen to show it: each of these broken passed every test there was.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as RoadRules from "./roadrules";
import { plan, shareOfTile } from "./share";
import Surface from "./surface";
import Terrain from "./terrain";
import TerrainType from "./terraintype";

var X = 5000,
  Y = 6000,
  TILE = Terrain.convertToIndex(X, Y),
  UP = [0, 1, 2, 3];

// a world whose tile X, Y has these corners: x, y; x + 1, y; x, y + 1; both + 1
function land(corners) {
  Terrain.useGround({
    seed: 1,
    pointHeight: (x, y) => corners[(y > Y ? 2 : 0) + (x > X ? 1 : 0)],
    roughHeight: () => 1,
  });

  return new Terrain({});
}

afterEach(function () {
  Terrain.useGround(null);
});

describe("a tile's ground", function () {
  it("is shore with any one corner in the water, sea with all four", function () {
    UP.forEach(function (k) {
      var corners = UP.map((i) => (i === k ? 0 : 1));

      expect(land(corners).getTerrainType(TILE)).toBe(TerrainType.shore);
    });
    expect(land([0, 0, -1, 0]).getTerrainType(TILE)).toBe(TerrainType.water);
    expect(land([1, 1, 1, 1]).getTerrainType(TILE)).toBe(TerrainType.grass);
  });

  it("is never steeper than a slope can be: past it, it breaks", function () {
    // (one edge alone past it, each in turn; and a corner far up)
    [
      [10, 15, 12, 14],
      [10, 12, 15, 14],
      [12, 10, 14, 15],
      [12, 14, 10, 15],
      [40, 20, 20, 20],
      [20, 20, 20, 40],
    ].forEach(function (corners) {
      var t = land(corners).tileCorners(TILE);

      [
        [0, 1],
        [0, 2],
        [1, 3],
        [2, 3],
      ].forEach((edge) =>
        expect(
          Math.abs(t[edge[0]] - t[edge[1]]),
          corners.join(),
        ).toBeLessThanOrEqual(Terrain.MAX_SLOPE),
      );
    });
    // (as steep as one can be, it is left as it is)
    expect(land([10, 14, 10, 14]).tileCorners(TILE)).toEqual([10, 14, 10, 14]);
  });
});

describe("a road's surface on its own", function () {
  it("is the ground's up a slope inland, and flat at its top by the sea", function () {
    [1, 2, 3, 4].forEach(function (ramp) {
      var up = Surface.RAMP_TOPS[ramp];

      expect(Surface.natural(land(up.map((v) => v + 1)), TILE)).toEqual(
        up.map((v) => v + 1),
      );
      expect(Surface.natural(land(up), TILE)).toEqual([1, 1, 1, 1]);
    });
  });

  it("is driven along the way it slopes, and not across", function () {
    [1, 2, 3, 4].forEach(function (ramp) {
      var road = { typeCode: ramp };

      expect(RoadRules.roadAxes({ getRoad: () => road }, TILE)).toBe(
        ramp % 2 ? 2 : 1,
      );
    });
  });
});

it("ground cleared over a share's edge is crewed by one share alone", function () {
  var edge = Terrain.convertToIndex(384 * 80, Y),
    parts = plan({ type: "clear", tiles: [edge, edge - 1] });

  expect(parts.map((p) => p.share)).toEqual([
    shareOfTile(edge - 1),
    shareOfTile(edge),
  ]);
  expect(parts.map((p) => [p.command.crew, p.beyond])).toEqual([
    [false, false],
    [undefined, true],
  ]);
});
