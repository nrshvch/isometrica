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

// every cell round X, Y but tiles drawn after as before
function others(before, after, tiles) {
  for (var y = Y - 14; y < Y + 14; y++)
    for (var x = X - 14; x < X + 14; x++)
      if (tiles.indexOf(at(x, y)) === -1)
        expect(after.tileCorners(at(x, y))).toEqual(
          before.tileCorners(at(x, y)),
        );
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

  it("sharp: the cell alone, by one step as by nine, the ground round it as it was", () => {
    [1, M, M + 1, 9, -1, -M - 1, -9].forEach((by) => {
      var t = land(),
        plan = t.planLevel([at(X, Y)], Math.sign(by), {
          steps: Math.abs(by),
          sharp: true,
        }),
        after = t.after(plan);

      expect(plan.tiles).toEqual([at(X, Y)]);
      expect(Object.keys(plan.points)).toEqual([]);
      expect(after.tileCorners(at(X, Y))).toEqual(Array(4).fill(20 + by));
      others(t, after, plan.tiles);
    });
  });

  it("sharp: cells side by side go as one, only they", () => {
    var t = land(),
      tiles = [0, 1, 65536, 65537].map((d) => at(X, Y) + d),
      after = t.after(t.planLevel(tiles, 1, { steps: 2, sharp: true }));

    tiles.forEach((tile) =>
      expect(after.tileCorners(tile)).toEqual([22, 22, 22, 22]),
    );
    // (the point between them is theirs)
    expect(after.getGridPointHeight(X + 1, Y + 1)).toBe(22);
    others(t, after, tiles);
  });

  it("sharp: a corner takes the rest of its own cell alone", () => {
    var t = land(),
      after = shaped(t, 1, { steps: M + 1, corner: 3, sharp: true });

    expect(after.tileCorners(at(X, Y))).toEqual([20, 21, 21, 25]);
    others(t, after, [at(X, Y)]);
  });

  it("pulled back to where it was, nothing is left of it", () => {
    var t = land(),
      tile = at(X, Y),
      up = t.planLevel([tile], 1, { steps: 3, sharp: true });

    t.world = null;
    t.modify(up);
    expect(t.owned).toBe(1);
    expect(t.save().own).toEqual([[tile, 23, 23, 23, 23]]);

    var copy = land();

    copy.load(JSON.parse(JSON.stringify(t.save())));
    expect(copy.tileCorners(tile)).toEqual([23, 23, 23, 23]);
    t.modify(t.planLevel([tile], -1, { steps: 3, sharp: true }));
    expect(t.owned).toBe(0);
    expect(t.save().own).toBe(undefined);
  });

  it("with the ground after it a cell on level ground needs no corners of its own", () => {
    expect(
      Object.keys(land().planLevel([at(X, Y)], 1, { steps: 9 }).own),
    ).toEqual([]);
  });

  it("the ground beside a cell standing alone is not pulled by it nor pulls it", () => {
    var t = shaped(land(), 1, { steps: 9, sharp: true }),
      after = shaped(t, 1, { steps: 6 }, at(X + 1, Y));

    expect(after.tileCorners(at(X, Y))).toEqual([29, 29, 29, 29]);
    expect(after.tileCorners(at(X + 1, Y))).toEqual([26, 26, 26, 26]);
    expect(after.tileCorners(at(X + 2, Y))).toEqual([26, 22, 26, 22]);
  });

  it("cells pulled over one another's slopes come to an end", () => {
    var seed = 3,
      rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;

    for (var w = 0; w < 30; w++) {
      var t = land((x, y) => (x > X + 6 ? 40 : 20) + ((x * 7 + y * 3) % 5));

      t.world = null;
      for (var i = 0; i < 40; i++) {
        var tile = at(X + rnd(9), Y + rnd(6)),
          plan = t.planMoves(rnd(2) ? [tile, tile + 1] : [tile], [
            { by: rnd(41) - 20 || 1, corner: rnd(6), sharp: rnd(2) === 1 },
          ]);

        expect(plan).not.toBe(null);
        t.modify(plan);
      }
    }
  });

  it("whatever is pulled, what the plan does not name is as it was", () => {
    var t = land((x) => (x > X + 2 ? 40 : 20 + (x & 1))),
      seed = 7,
      rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;

    for (var i = 0; i < 60; i++) {
      var tiles = [at(X + rnd(5) - 1, Y + rnd(4))],
        plan;

      if (rnd(2)) tiles.push(tiles[0] + 1);
      plan = t.planMoves(tiles, [
        { by: rnd(41) - 20 || 1, corner: rnd(6), sharp: rnd(2) === 1 },
      ]);

      var after = t.after(plan);

      others(t, after, plan.tiles);
      t = after;
    }
  });

  it("tiles on both sides of a cliff come to one level, up and down", () => {
    var t = land((x) => (x > X + 1 ? 40 : 20)),
      tiles = [0, 1, 2].map((i) => at(X + i, Y));

    [
      [1, 40],
      [-1, 20],
    ].forEach(([way, h]) => {
      var after = t.after(t.planLevel(tiles, way));

      tiles.forEach((tile) =>
        expect(after.tileCorners(tile)).toEqual([h, h, h, h]),
      );
    });
  });

  it("the foot raised over the cliff's top takes it up, the top sunk under the foot takes that down", () => {
    var high = (x) => (x > X ? 40 : 20),
      up = shaped(land(high), 1, { steps: 26 }),
      down = shaped(land(high), -1, { steps: 25 }, at(X + 1, Y));

    expect(up.tileCorners(at(X, Y))).toEqual([46, 46, 46, 46]);
    expect(up.tileCorners(at(X + 1, Y))).toEqual([46, 42, 46, 42]);
    expect(down.tileCorners(at(X + 1, Y))).toEqual([15, 15, 15, 15]);
    expect(down.tileCorners(at(X, Y))).toEqual([19, 15, 19, 15]);
  });

  it("the rope goes on over the row the indexes turn negative at", () => {
    var t = land(),
      after = t.after(t.planLevel([at(X, 32767)], 1, { steps: 6 }));

    expect(after.getGridPointHeight(X, 32766)).toBe(22);
    expect(after.getGridPointHeight(X, 32769)).toBe(22);
    expect(
      t.planLevel([at(X, 32767)], 1).tiles.every((tile) => tile === (tile | 0)),
    ).toBe(true);
  });

  it("moves that are none are turned down", () => {
    [
      null,
      [null],
      [{ by: 1.5 }],
      [{ by: 1e9 }],
      Array(65).fill({ by: 1 }),
    ].forEach((moves) =>
      expect(land().planMoves([at(X, Y)], moves)).toBe(null),
    );
  });

  it("a hill is torn round what stays, and goes on past it", () => {
    var t = land(),
      house = at(X + 1, Y),
      plan = t.planMoves([at(X, Y)], [{ by: 12 }], new Set([house])),
      after = t.after(plan);

    expect(after.tileCorners(house)).toEqual(t.tileCorners(house));
    expect(after.tileCorners(at(X, Y))).toEqual([32, 32, 32, 32]);
    // behind it the hill is as it would be, round it
    expect(Math.max(...after.tileCorners(at(X + 2, Y)))).toBeGreaterThan(20);
    others(t, after, plan.tiles);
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
