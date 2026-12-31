import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import TileIterator from "isometrica/core/tileiterator";
import { area, areaOf, areaOfTiles, footprints, tilesOf } from "./cityarea";

var at = Terrain.convertToIndex,
  X = 48 * 600,
  Y = 48 * 700;

function sorted(tiles) {
  return tiles.slice().sort(function (a, b) {
    return a - b;
  });
}

// every tile within two of a lot, w by h, but for the four corners
function round(w, h) {
  var out = [];

  for (var j = -2; j < h + 2; j++)
    for (var i = -2; i < w + 2; i++)
      if ((i > -2 && i < w + 1) || (j > -2 && j < h + 1))
        out.push(at(X + i, Y + j));

  return sorted(out);
}

// the core's building, as far as its area goes
function building(x, y, w, h) {
  return {
    occupiedTiles: function () {
      return new TileIterator(
        at(X + x, Y + y),
        at(X + x + w - 1, Y + y + h - 1),
      );
    },
  };
}

describe("the city's area", function () {
  it("a footprint's tiles, row by row, on each anchor", function () {
    expect(footprints([at(X, Y), at(X + 9, Y)], 2, 2)).toEqual([
      at(X, Y),
      at(X + 1, Y),
      at(X, Y + 1),
      at(X + 1, Y + 1),
      at(X + 9, Y),
      at(X + 10, Y),
      at(X + 9, Y + 1),
      at(X + 10, Y + 1),
    ]);
  });

  it("a footprint longer one way than the other", function () {
    expect(footprints([at(X, Y)], 3, 1)).toEqual([
      at(X, Y),
      at(X + 1, Y),
      at(X + 2, Y),
    ]);
    expect(footprints([at(X, Y)], 1, 3)).toEqual([
      at(X, Y),
      at(X, Y + 1),
      at(X, Y + 2),
    ]);
  });

  it("two tiles round a road's tile", function () {
    expect(sorted(tilesOf(areaOfTiles([at(X, Y)])))).toEqual(round(1, 1));
  });

  it("on the ground, whatever floor it is on", function () {
    var tunnel = Terrain.cellOf(at(X, Y), 3);

    expect(Terrain.tileOf(tunnel)).toBe(at(X, Y));
    expect(sorted(tilesOf(areaOfTiles([tunnel])))).toEqual(round(1, 1));
  });

  it("two round a building, all together, added to what there was", function () {
    var on = areaOf([building(0, 0, 2, 3)]);

    expect(sorted(tilesOf(on))).toEqual(round(2, 3));
    expect(areaOf([building(20, 0, 1, 1)], on)).toBe(on);
    expect(tilesOf(on).length).toBe(6 * 7 - 4 + 21);
  });

  it("of what is part of the city", function () {
    var city = {
      roads: {
        members: function () {
          return [building(0, 0, 1, 1), building(1, 0, 1, 1)];
        },
      },
    };

    expect(sorted(area(city))).toEqual(round(2, 1));
  });
});
