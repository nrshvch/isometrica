import { describe, expect, it } from "vitest";
import Terrain from "isometrica/core/terrain";
import { beyond, handlesOf, touched } from "./handles";
import Selection from "./selection";

var at = Terrain.convertToIndex;

// steps up along x, five a tile
function top(tile) {
  var h = Terrain.extractX(tile) * 5;

  return [h, h, h, h];
}

describe("a selection's handles", () => {
  it("each lie on the plane of the tile they are beside", () => {
    var sel = new Selection();

    sel.selectTiles([at(10, 40000), at(11, 40000), at(12, 40000)]);
    handlesOf(sel, top).forEach((h) => {
      expect(sel.contains(h.by & 0xffff, h.by >>> 16)).toBe(true);
      expect(h.top).toEqual(top(h.by));
    });
    // beside the middle one, and past both ends
    var heights = Object.fromEntries(
      handlesOf(sel, top).map((h) => [
        (h.tile & 0xffff) + "," + ((h.tile >>> 16) - 40000),
        h.top[0],
      ]),
    );

    expect(heights["11,1"]).toBe(55);
    expect(heights["9,0"]).toBe(50);
    expect(heights["13,0"]).toBe(60);
  });

  it("are none past the world's edge", () => {
    [at(0, 5), at(65535, 5), at(5, 0), at(5, 65535)].forEach((tile) => {
      var sel = new Selection();

      sel.selectTiles([tile]);
      handlesOf(sel, (t) => {
        expect(t).toBe(tile);

        return [1, 1, 1, 1];
      });
    });
  });

  it("go on with a tilted tile's tilt", () => {
    expect(beyond([0, 2, 0, 2], 1, 0)).toEqual([2, 4, 2, 4]);
    expect(beyond([0, 2, 0, 2], 0, 1)).toEqual([0, 2, 0, 2]);
  });

  it("are touched where they are drawn, the higher higher on the screen", () => {
    var view = { toScreen: (x, y, h) => [x * 50, y * 50 - h * 10, 0] },
      list = [
        { tile: at(1, 1), top: [0, 0, 0, 0] },
        { tile: at(1, 4), top: [20, 20, 20, 20] },
      ];

    expect(touched(view, list, 75, 75)).toEqual({ at: list[0], off: 0 });
    expect(touched(view, list, 75, 25)).toEqual({ at: list[1], off: 0 });
    expect(touched(view, list, 75, 225)).toBe(null);
  });
});
