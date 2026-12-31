import { describe, it, expect } from "vitest";
import Terrain from "isometrica/core/terrain";
import Hollows from "isometrica/core/hollows";
import { Ground } from "ground";
import Level from "./level";
import { castRay } from "./pick";

function at(x, y) {
  return Terrain.convertToIndex(x, y);
}

// a hill 24 steps over a plain at 4 from x 10 on, a tunnel into it on row 5
function world() {
  var t = {
    hollows: new Hollows(Terrain, new Ground((x) => (x >= 10 ? 24 : 4))),
    plainCorners: function (cell, out) {
      return this.tileCorners(cell, out);
    },
    tileCorners: function (cell, out) {
      out = out || [];
      var o = Terrain.isUnder(cell) ? this.hollows.get(cell) : undefined,
        h = Terrain.extractX(cell) >= 10 ? 24 : 4;

      for (var k = 0; k < 4; k++) out[k] = o ? o.floor[k] : h;

      return out;
    },
  };

  t.hollows.apply(
    t.hollows.dig([
      [at(10, 5), 4],
      [at(11, 5), 4],
    ]),
  );

  return t;
}

var HIT = new Float64Array(7);

function tap(t, level, ray, open) {
  return level.tap(castRay(ray, t, HIT, open || null), HIT);
}

describe("a tool's level", function () {
  var t = world(),
    block = function (x, y) {
      return Terrain.cellOf(at(x, y), 20);
    };

  function level(open) {
    return new Level(
      t,
      function () {
        return open || null;
      },
      true,
    );
  }

  it("a wall tapped is the rock behind it, at the foot's height or a storey up", function () {
    // along +x at the hill's face, a step over the ground
    var p = tap(t, level(), [5.5, 8.5, 7, 1, 0, -0.1]);

    expect(p.tile).toBe(at(10, 8));
    expect(p.h).toBe(4);
    expect(p.into).toBe(2);
    expect(p.cell).toBe(block(10, 8));
    expect(tap(t, level(), [5.5, 8.5, 15, 1, 0, -0.1]).h).toBe(12);
  });

  it("a wall in a tunnel is the rock at the side of it, on its floor's level", function () {
    var p = tap(t, level(), [9.5, 5.5, 8, 1, 0.45, -0.5]);

    expect(p.tile).toBe(at(10, 6));
    expect(p.h).toBe(4);
    expect(p.into).toBe(3);
  });

  it("a tunnel's floor is that floor, the top of the hill the ground", function () {
    var l = level(),
      p = tap(t, l, [8.5, 5.5, 8, 1, 0, -2]);

    expect(p.h).toBe(4);
    expect(p.cell).toBe(block(10, 5));
    expect(p.into).toBe(-1);
    p = tap(t, l, [12.5, 5.5, 40, 0, 0, -1]);
    expect(p).toEqual({ tile: at(12, 5), h: null, into: -1, cell: at(12, 5) });
  });

  it("rock where the world is cut open is a block at the floor's height", function () {
    var open = { x: 11.5, y: 5.5, r: 60, h: 6.2, floor: 4 },
      p = tap(t, level(open), [14.5, 8.5, 40, 0, 0, -1], open);

    expect(p.cell).toBe(block(14, 8));
  });

  it("its cells: floors there, the ground at the mouth, rock to be dug", function () {
    var l = level();

    l.h = 4;
    expect(l.cells([at(9, 5), at(10, 5), at(12, 5)])).toEqual([
      at(9, 5),
      block(10, 5),
      block(12, 5),
    ]);
    l.h = null;
    expect(l.cell(at(10, 5))).toBe(at(10, 5));
  });

  it("the pointer over it goes through the rock before it", function () {
    var l = level();

    l.h = 4;
    expect(l.through([5.5, 5.5, 24, 1, 0, -2], HIT)).toBe(at(15, 5));
    expect(l.through([5.5, 5.5, 24, 1, 0, 0], HIT)).toBe(-1);
    // or at the height a block's face was taken hold of
    expect(l.through([5.5, 5.5, 24, 1, 0, -2], HIT, 14)).toBe(at(10, 5));
  });
});
