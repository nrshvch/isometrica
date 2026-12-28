import { describe, expect, it } from "vitest";
import Terrain from "./terrain";

var at = Terrain.convertToIndex,
  X = 200,
  // where a tile's index is under 0
  Y = 40000,
  M = Terrain.MAX_SLOPE;

// level ground at 20, but where high says
function land(high) {
  var t = new Terrain({}),
    shaped = Terrain.prototype.getGridPointHeight;

  t.getGridPointHeight = function (i, y) {
    var p = y === undefined ? i : at(i, y);

    return this.gridPoints[p] !== undefined
      ? shaped.call(this, p)
      : high
        ? high(Terrain.extractX(p), Terrain.extractY(p))
        : 20;
  };

  return t;
}

function shaped(t, direction, how, tile) {
  return t.after(
    t.planLevel([tile === undefined ? at(X, Y) : tile], direction, how),
  );
}

// the steepest edge of the ground round X, Y
function steepest(t) {
  var most = 0;

  for (var y = Y - 9; y < Y + 9; y++)
    for (var x = X - 9; x < X + 9; x++) {
      var h = t.getGridPointHeight(x, y);

      most = Math.max(
        most,
        Math.abs(h - t.getGridPointHeight(x + 1, y)),
        Math.abs(h - t.getGridPointHeight(x, y + 1)),
      );
    }

  return most;
}

describe("the ground shaped by hand", () => {
  it("a corner goes alone as far as a slope may, up and down", () => {
    [1, -1].forEach((way) => {
      var plan = land().planLevel([at(X, Y)], way, { steps: M, corner: 3 });

      expect(Object.keys(plan.points).map(Number)).toEqual([at(X + 1, Y + 1)]);
      expect(plan.points[at(X + 1, Y + 1)]).toBe(20 + way * M);
      expect(plan.tiles.length).toBe(4);
    });
  });

  it("past that the ground comes after it, no edge steeper", () => {
    var t = shaped(land(), 1, { steps: M + 2, corner: 0 });

    expect(t.getGridPointHeight(X, Y)).toBe(26);
    expect(t.getGridPointHeight(X + 1, Y)).toBe(22);
    expect(t.getGridPointHeight(X + 1, Y + 1)).toBe(20);
    expect(steepest(t)).toBe(M);

    t = shaped(land(), 1, { steps: 3 * M, corner: 0 });
    expect(steepest(t)).toBe(M);
  });

  it("many steps at once are as many one after another", () => {
    var once = shaped(land(), 1, { steps: 7 }),
      t = land();

    for (var i = 0; i < 7; i++) t = shaped(t, 1);
    for (var y = Y - 5; y < Y + 6; y++)
      for (var x = X - 5; x < X + 6; x++)
        expect(once.getGridPointHeight(x, y)).toBe(t.getGridPointHeight(x, y));
  });

  it("a cell that is not level is levelled first: up to its highest corner, down to its lowest", () => {
    var t = land((x) => 20 + (x > X ? 3 : 0));

    expect(shaped(t, 1).tileCorners(at(X, Y))).toEqual([23, 23, 23, 23]);
    expect(shaped(t, -1).tileCorners(at(X, Y))).toEqual([20, 20, 20, 20]);
    expect(shaped(t, 1, { steps: 3 }).tileCorners(at(X, Y))).toEqual([
      25, 25, 25, 25,
    ]);
  });

  it("a cliff moves the cell's points alone: slopes round it to MAX_SLOPE, past it walls", () => {
    var plan = land().planLevel([at(X, Y)], 1, { steps: 9, cliff: true }),
      t = land().after(plan);

    expect(Object.keys(plan.points).length).toBe(4);
    expect(t.tileCorners(at(X, Y))).toEqual([29, 29, 29, 29]);
    expect(t.tileCorners(at(X - 1, Y))).toEqual([20, 20, 20, 20]);

    t = shaped(land(), 1, { steps: M, cliff: true });
    expect(t.tileCorners(at(X - 1, Y))).toEqual([20, 24, 20, 24]);
  });

  it("one sunk past a slope takes the cells beside it down: a broken cell keeps to its lower side", () => {
    var t = shaped(land(), -1, { steps: 9, cliff: true });

    expect(t.tileCorners(at(X, Y))).toEqual([11, 11, 11, 11]);
    expect(t.tileCorners(at(X - 1, Y))).toEqual([11, 11, 11, 11]);
    expect(t.tileCorners(at(X - 1, Y - 1))).toEqual([20, 20, 20, 20]);
  });

  it("the foot raised over the cliff's top takes it up", () => {
    var t = shaped(
      land((x) => (x > X ? 40 : 20)),
      1,
      { steps: 26 },
    );

    expect(t.tileCorners(at(X, Y))).toEqual([46, 46, 46, 46]);
    expect(t.getGridPointHeight(X + 2, Y)).toBe(42);
  });

  it("moves one after another come to one plan, and back to none", () => {
    var t = land(),
      tile = at(X, Y),
      plan = t.planMoves([tile], [{ by: 3 }, { by: 2, corner: 0 }]);

    expect(t.after(plan).tileCorners(tile)).toEqual([25, 23, 23, 23]);
    plan = t.planMoves(
      [tile],
      [
        { by: 3, corner: 1 },
        { by: -3, corner: 1 },
      ],
    );
    expect(plan.tiles).toEqual([]);
  });

  it("at a cliff's foot the cell goes, the cliff stays", () => {
    // a wall of 20 steps on the line x = X + 1
    var t = land((x) => (x > X ? 40 : 20));

    expect(t.tileCorners(at(X, Y))).toEqual([20, 20, 20, 20]);
    [1, -1].forEach((way) => {
      var after = shaped(t, way, { steps: 2 }),
        h = 20 + 2 * way;

      expect(after.getGridPointHeight(X + 1, Y)).toBe(40);

      expect(after.tileCorners(at(X, Y))).toEqual([h, h, h, h]);
      expect(after.tileCorners(at(X + 1, Y))).toEqual([40, 40, 40, 40]);
    });
  });
});
