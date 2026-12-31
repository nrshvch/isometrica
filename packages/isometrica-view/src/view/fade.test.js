import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import BuildingClassCode from "isometrica/data/classcode";
import { ringsAround, fadeAround, RADIUS, OPACITY } from "./fade";

var T = Terrain.convertToIndex;

// a building over tiles, as the core's: its corner tile, a class, an iterator
function building(tiles, classCode) {
  return {
    tile: tiles[0],
    data: { classCode: classCode || BuildingClassCode.house },
    occupiedTiles: function () {
      var i = 0,
        it = {
          done: tiles.length === 0,
          next: function () {
            var t = tiles[i++];

            it.done = i >= tiles.length;

            return t;
          },
        };

      return it;
    },
  };
}

function service(list) {
  var by = new Map();

  list.forEach((b) => {
    var it = b.occupiedTiles();

    while (!it.done) by.set(it.next(), b);
  });

  return { get: (t) => by.get(t) || null };
}

describe("fading round a selection (2D buildman fadeAround)", () => {
  it("rings: 0 on the tiles, out to the radius, the nearest wins", () => {
    var r = ringsAround([T(10, 10), T(12, 10)]);

    expect(r.get(T(10, 10))).toBe(0);
    expect(r.get(T(11, 10))).toBe(1);
    expect(r.get(T(10 - RADIUS, 10 + RADIUS))).toBe(RADIUS);
    expect(r.has(T(10 - RADIUS - 1, 10))).toBe(false);
    expect(r.get(T(15, 13))).toBe(3);
  });

  it("a building by its nearest tile, all of its tiles alike", () => {
    var far = building([T(13, 10), T(14, 10)]),
      on = building([T(10, 10)]),
      f = fadeAround(service([far, on]), [T(10, 10)]);

    expect(f.get(T(10, 10))).toBe(OPACITY[0]);
    expect(f.get(T(13, 10))).toBe(OPACITY[3]);
    expect(f.get(T(14, 10))).toBe(OPACITY[3]);
    expect(f.size).toBe(3);
  });

  it("roads and trees stay; past the radius nothing fades; none for none", () => {
    var road = building([T(11, 10)], BuildingClassCode.road),
      tree = building([T(10, 11)], BuildingClassCode.tree),
      away = building([T(14, 10)]),
      s = service([road, tree, away]);

    expect(fadeAround(s, [T(10, 10)]).size).toBe(0);
    expect(fadeAround(s, []).size).toBe(0);
  });
});
