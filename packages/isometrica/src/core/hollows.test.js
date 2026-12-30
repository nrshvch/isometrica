import { describe, expect, it } from "vitest";
import ErrorCode from "./errorcode";
import Terrain from "./terrain";
import { ROOM, STOREY } from "./hollows";
import { slab } from "../ground/shapes.js";
import { DIG } from "../ground/store.js";

var at = Terrain.convertToIndex,
  // where a tile's index is under 0
  Y = 40000,
  UP = Infinity;

// a hill of 20 steps from x 100 to 109, walls either side, the plain at 4
function land() {
  return new Terrain({}, (x) => (x >= 100 && x <= 110 ? 20 : 4));
}

// a tunnel at the plain's height through all of the hill, along y = Y
function tunnel(t, from, to) {
  var blocks = [];

  for (var x = from; x <= to; x++) blocks.push([at(x, Y), 4]);

  return t.hollows.dig(blocks);
}

function why(t, plan) {
  var after = t.hollowedBy(plan);

  return after.hollows.check(after, after.hollows.tilesOf(plan)).error;
}

function dug(from, to) {
  var t = land();

  t.reshape(tunnel(t, from, to));

  return t;
}

describe("a cell, the address of a floor", () => {
  it("is its tile where it is the ground, and keeps x and y under it", () => {
    var cell = Terrain.cellOf(at(100, Y), 20);

    expect(Terrain.floorOf(at(100, Y))).toBe(0);
    expect(Terrain.floorOf(cell)).toBe(20);
    expect(Terrain.tileOf(cell)).toBe(at(100, Y));
    expect([Terrain.extractX(cell), Terrain.extractY(cell)]).toEqual([100, Y]);
  });

  it("steps over the row where a tile's index turns under 0", () => {
    var tile = at(5, 32767),
      cell = Terrain.cellOf(tile, 20);

    expect(Terrain.step(tile, 3)).toBe(at(5, 32768));
    expect(Terrain.step(cell, 3)).toBe(Terrain.cellOf(at(5, 32768), 20));
    expect(Terrain.step(Terrain.step(cell, 3), 1)).toBe(cell);
    // neither of these is a floor
    expect(Terrain.floorOf(tile + Terrain.dy)).toBe(0);
    expect(Terrain.floorOf(at(5, Y) >>> 0)).toBe(0);
  });
});

describe("hollows", () => {
  it("are walked into from the plain, through and out, both ways alike", () => {
    var t = dug(100, 109),
      cell = at(99, Y);

    for (var i = 0; i < 10; i++) {
      var next = t.beside(cell, 2, UP);

      expect(Terrain.isUnder(next)).toBe(true);
      expect(t.beside(next, 0, UP)).toBe(cell);
      cell = next;
    }
    expect(t.beside(cell, 2, UP)).toBe(at(110, Y));
    // rock on either side of it
    expect(t.beside(cell, 1)).toBe(-1);
    expect(t.beside(cell, 3)).toBe(-1);
  });

  it("leave the ground over them as it was", () => {
    var t = dug(100, 109);

    expect(t.tileCorners(at(104, Y))).toEqual([20, 20, 20, 20]);
    expect(t.beside(at(104, Y), 2)).toBe(at(105, Y));
    // down the cliff, not into the tunnel under it
    expect(t.beside(at(100, Y), 0)).toBe(at(99, Y));
  });

  it("have a cliff a rise too high to go up", () => {
    var t = land();

    expect(t.beside(at(99, Y), 2)).toBe(at(100, Y));
    expect(t.beside(at(99, Y), 2, 2)).toBe(-1);
    expect(t.beside(at(100, Y), 0, 2)).toBe(at(99, Y));
  });

  it("are not dug with no rock over them, or into the sea", () => {
    var t = land();

    expect(why(t, t.hollows.dig([[at(104, Y), 14]]))).toBe(ErrorCode.TOO_THIN);
    // a step of it holds
    expect(why(t, t.hollows.dig([[at(104, Y), 13]]))).toBe(ErrorCode.NONE);
    expect(why(t, t.hollows.dig([[at(104, Y), 0]]))).toBe(
      ErrorCode.CANT_BUILD_ON_WATER,
    );
  });

  it("are open to the air beside them whole or not at all", () => {
    var t = land();

    // the plain is at 4: of a floor at 1 the air's upper part alone is over it
    expect(why(t, t.hollows.dig([[at(100, Y), 1]]))).toBe(ErrorCode.TOO_THIN);
    expect(why(t, t.hollows.dig([[at(100, Y), 8]]))).toBe(ErrorCode.NONE);
  });

  it("have a roof that comes to nothing at an edge, not in the tile's middle", () => {
    // 11 of rock over the floor on one side, 6 on the other: ROOM high
    var slope = (low) => new Terrain({}, (x) => (x <= 104 ? 20 : low)),
      dig = (t) => why(t, t.hollows.dig([[at(104, Y), 10]]));

    expect(dig(slope(16))).toBe(ErrorCode.NONE);
    // (19 and 16 in the middle, the low side under the ceiling)
    expect(dig(slope(15))).toBe(ErrorCode.TOO_THIN);
  });

  it("are never one another's, nor is the ground lowered into one", () => {
    var t = dug(100, 109),
      lower = (by) =>
        t.after(
          t.planMoves([at(104, Y)], [{ by: by, corner: -1, sharp: true }]),
        ),
      check = (after) => t.hollows.check(after, [at(104, Y)]).error;

    // the room is 4 to 10
    [5, 9, 10].forEach((h) =>
      expect(why(t, t.hollows.dig([[at(104, Y), h]]))).toBe(ErrorCode.TOO_THIN),
    );
    expect(why(t, t.hollows.dig([[at(104, Y), 11]]))).toBe(ErrorCode.NONE);
    expect(check(lower(-9))).toBe(ErrorCode.NONE);
    [-10, -12, -16].forEach((by) =>
      expect(check(lower(by))).toBe(ErrorCode.TOO_THIN),
    );
  });

  it("keep their air in the ground and their names alone beside it", () => {
    var t = dug(100, 109),
      bare = t.digest();

    expect(t.store.spans.keys).toBe(10);
    expect(t.hollows.names.keys).toBe(10);
    t.reshape(t.hollows.dig([[at(104, Y), 12]]));
    t.reshape(t.hollows.fill([t.hollows.under(at(104, Y))[1].cell]));
    // put back, there is no word of it
    expect(t.digest()).toEqual(bare);
    t.reshape(t.hollows.fill(t.hollows.all().map((o) => o.cell)));
    expect(t.store.isBare()).toBe(true);
    expect(t.save()).toEqual(land().save());
    expect(t.digest()).toEqual(land().digest());
  });

  it("dug in any order are one ground, one save", () => {
    var one = land(),
      other = land(),
      runs = [100, 103, 106].map((x) => [x, x + 2]);

    runs.forEach(([from, to]) => one.reshape(tunnel(one, from, to)));
    runs
      .reverse()
      .forEach(([from, to]) => other.reshape(tunnel(other, from, to)));
    expect(other.save()).toEqual(one.save());
    expect(other.digest()).toEqual(one.digest());
  });

  it("are asked for in whole steps, no further than there is", () => {
    var t = land();

    [1.5, NaN, Infinity, 1e9, "4"].forEach((h) =>
      expect(t.hollows.dig([[at(104, Y), h]]).put).toEqual([]),
    );
  });

  it("stand a storey over one another", () => {
    var t = dug(100, 109),
      over = t.hollows.dig([[at(104, Y), 4 + STOREY]]);

    // (20 over it: 12 + ROOM + 2)
    expect(why(t, over)).toBe(ErrorCode.NONE);
    t.reshape(over);
    expect(t.hollows.under(at(104, Y)).length).toBe(2);
    expect(t.hollows.under(at(104, Y))[1].floor[0]).toBe(12);
    expect(why(t, t.hollows.dig([[at(104, Y), 7]]))).toBe(ErrorCode.TOO_THIN);
  });

  it("have their floors moved, the ones beside them sloping to them", () => {
    var t = dug(100, 109),
      mid = Terrain.cellOf(at(104, Y), 20);

    t.reshape(t.hollows.shift([mid], 1));
    expect(t.tileCorners(mid)).toEqual([5, 5, 5, 5]);
    expect(t.tileCorners(Terrain.step(mid, 0))).toEqual([4, 5, 4, 5]);
    expect(t.tileCorners(Terrain.step(mid, 2))).toEqual([5, 4, 5, 4]);
    expect(t.ceilingOf(mid)[0]).toBe(5 + ROOM);
    expect(t.beside(mid, 2)).toBe(Terrain.step(mid, 2));
  });

  it("are filled again", () => {
    var t = dug(100, 109),
      mid = Terrain.cellOf(at(104, Y), 20);

    t.reshape(t.hollows.fill([mid]));
    expect(t.hasCell(mid)).toBe(false);
    expect(t.beside(Terrain.step(mid, 0), 2)).toBe(-1);
  });

  it("come back from a save", () => {
    var t = dug(100, 109),
      other = land();

    other.load(JSON.parse(JSON.stringify(t.save())));
    expect(other.save()).toEqual(t.save());
    expect(land().save().names).toBe(undefined);
  });

  it("keep a step of rock over them where a lean turns the ground's split", () => {
    // corners 18 20 21 20, leaned to 19 20 21 20: the middle 20.5, then 19.5
    var H = { "200 0": 18, "201 0": 20, "200 1": 21, "201 1": 20 },
      t = new Terrain({}, (x, y) => H[x + " " + (y - Y)] || 30),
      tile = at(200, Y),
      next = at(199, Y + 1),
      name = 27;

    t.store.apply({ lean: { [tile]: [1, 0, 0, 0] } });
    t.store.apply(
      t.store.plan([
        [DIG, slab(200, Y, [11, 13, 13, 13], [17, 19, 19, 19])],
        [DIG, slab(199, Y + 1, [13, 13, 13, 13], [19, 19, 19, 19])],
      ]),
    );
    t.hollows.load([
      [tile, name],
      [next, name],
    ]);
    expect(t.tileCorners(tile, [])).toEqual([19, 20, 21, 20]);
    var plan = t.hollows.shift([Terrain.cellOf(next, name)], 1);

    expect(plan.put.map((o) => o.cell)).toContain(Terrain.cellOf(tile, name));
    expect(why(t, plan)).toBe(ErrorCode.TOO_THIN);
  });

  it("go up and down by whole steps alone", () => {
    var t = dug(100, 109),
      mid = Terrain.cellOf(at(104, Y), 20);

    [0.5, undefined, "1", NaN].forEach((by) => {
      var plan = t.hollows.shift([mid], by);

      expect(plan.put).toEqual([]);
      expect(why(t, plan)).toBe(ErrorCode.NONE);
    });
  });

  it("near each other are on a level", () => {
    var t = dug(100, 109),
      mid = Terrain.cellOf(at(104, Y), 20);

    expect(t.near(mid, 1, 0, [])).toEqual([Terrain.step(mid, 2)]);
    expect(t.near(at(104, Y), 1, 0, [])).toEqual([at(105, Y)]);
    expect(t.near(at(99, Y), 1, 0, []).length).toBe(2);
  });
});
