import { describe, expect, it } from "vitest";
import Terrain from "./terrain";
import { weather } from "./scree";

var at = Terrain.convertToIndex,
  Y = 40000,
  none = () => false;

// ground at 20, a cliff of the world's own at x 5000: 30 steps up
function land() {
  var t = new Terrain({});

  t.rock = () => 1;
  t.getGridPointHeight = function (i, y) {
    var p = y === undefined ? i : at(i, y);

    return this.gridPoints[p | 0] !== undefined
      ? this.gridPoints[p | 0]
      : (p & 0xffff) >= 5000
        ? 50
        : 20;
  };

  return t;
}

function pull(t, tiles, moves, taken) {
  var plan = t.planMoves(tiles, moves);

  return t.after(weather(t, plan, taken || none));
}

// w by w tiles from x, y
function block(x, y, w) {
  var out = [];

  for (var j = 0; j < w; j++)
    for (var i = 0; i < w; i++) out.push(at(x + i, y + j));

  return out;
}

function eachRound(x, w, look) {
  for (var j = -3; j < w + 3; j++)
    for (var i = -3; i < w + 3; i++) look(at(x + i, Y + j), i, j);
}

function same(a, b, x, w) {
  eachRound(x, w, (tile) =>
    expect(a.tileCorners(tile)).toEqual(b.tileCorners(tile)),
  );
}

describe("a wall made by hand, weathered", () => {
  it("has scree at its foot and its brow come down, two steps at most, in places", () => {
    var t = land(),
      feet = [0, 0, 0],
      brows = [0, 0, 0];

    for (var n = 0; n < 60; n++) {
      var x = 100 + n * 13,
        tiles = block(x, Y, 3),
        after = pull(t, tiles, [{ by: 12, corner: -1, sharp: true }]);

      eachRound(x, 3, (tile, i, j) => {
        var on = i >= 0 && j >= 0 && i < 3 && j < 3,
          c = after.tileCorners(tile);

        c.forEach((h, k) => {
          if (on) {
            var inside = i + (k & 1) > 0 && i + (k & 1) < 3;

            inside = inside && j + (k >> 1) > 0 && j + (k >> 1) < 3;
            expect(h).toBeLessThanOrEqual(32);
            expect(h).toBeGreaterThanOrEqual(inside ? 32 : 30);
            brows[32 - h]++;
          } else {
            expect(h).toBeGreaterThanOrEqual(20);
            expect(h).toBeLessThanOrEqual(22);
            if (Math.max(Math.abs(i - 1), Math.abs(j - 1)) > 2)
              expect(h).toBe(20);
            else feet[h - 20]++;
          }
        });
        // a tile's edges stay a slope
        [
          [0, 1],
          [0, 2],
          [1, 3],
          [2, 3],
        ].forEach(([a, b]) =>
          expect(Math.abs(c[a] - c[b])).toBeLessThanOrEqual(2),
        );
      });
    }
    [1, 2].forEach((by) => {
      expect(feet[by]).toBeGreaterThan(50);
      expect(brows[by]).toBeGreaterThan(50);
    });
  });

  it("none by a step or four, up or down, nor by the hill smoothing makes", () => {
    var t = land();

    [1, 4, -1, -4].forEach((by) =>
      block(100, Y, 2).forEach((tile) => {
        var plan = t.planMoves([tile], [{ by: by, corner: -1, sharp: true }]);

        expect(weather(t, plan, none).leaned).toEqual([]);
      }),
    );
    var hill = t.planMoves([at(100, Y)], [{ by: 20, corner: -1 }]);

    expect(weather(t, hill, none).leaned).toEqual([]);
  });

  it("the ground is as it was once the wall is back down, by one way or another", () => {
    var t = land();

    for (var n = 0; n < 40; n++) {
      var x = 100 + n * 7,
        w = 1 + (n % 3),
        by = n & 1 ? 11 : -11,
        tiles = block(x, Y, w),
        move = (d) => [{ by: d, corner: -1, sharp: true }],
        up = pull(t, tiles, move(by));

      same(pull(up, tiles, move(-by)), t, x, w);
      // more of it at once or by parts
      same(pull(up, tiles, move(by)), pull(t, tiles, move(2 * by)), x, w);
      // no word of it is left
      expect(Object.values(pull(up, tiles, move(-by)).lean).some(Boolean)).toBe(
        false,
      );
    }
  });

  it("a pillar's top and a pit's floor are where they were pulled, on a side at least", () => {
    var t = land(),
      leaned = 0;

    for (var n = 0; n < 80; n++) {
      var tile = at(100 + n * 5, Y),
        by = n & 1 ? 14 : -14,
        c = pull(t, [tile], [{ by: by, corner: -1, sharp: true }]).tileCorners(
          tile,
        ),
        off = c.map((h) => Math.abs(h - 20 - by));

      expect(off.filter((d) => d === 0).length).toBeGreaterThanOrEqual(2);
      if (off.some(Boolean)) leaned++;
      // a side of it, not two corners across from each other
      expect((off[0] && off[3]) || (off[1] && off[2])).toBeFalsy();
    }
    expect(leaned).toBeGreaterThan(20);
  });

  it("nothing by the world's own cliff, or on what is taken", () => {
    var t = land(),
      foot = at(4998, Y),
      top = t.tileCorners(at(4999, Y)),
      after = pull(t, [foot], [{ by: -2, corner: -1, sharp: true }]);

    same(
      after,
      t.after(t.planMoves([foot], [{ by: -2, corner: -1, sharp: true }])),
      4997,
      2,
    );
    expect(after.tileCorners(at(4999, Y))).toEqual(top);

    for (var n = 0; n < 30; n++) {
      var x = 100 + n * 7,
        house = at(x + 1, Y);

      after = pull(
        t,
        [at(x, Y)],
        [{ by: 12, corner: -1, sharp: true }],
        (tile) => tile === house,
      );
      expect(after.tileCorners(house)).toEqual([20, 20, 20, 20]);
      // the ones joined to it there with it
      expect(after.tileCorners(at(x + 1, Y - 1))[2]).toBe(20);
    }
  });

  it("the world's own brow a step up is no lower at the edge for it", () => {
    var t = land();

    for (var n = 0; n < 40; n++)
      [1, 2, 6].forEach((by) =>
        pull(t, [at(5000, Y + n)], [{ by: by, corner: -1, sharp: true }])
          .tileCorners(at(5000, Y + n))
          .forEach((h) => expect(h).toBeGreaterThanOrEqual(50)),
      );
  });

  it("built at a wall's foot the wall's brow stays, whichever came first", () => {
    for (var n = 0; n < 60; n++) {
      var tile = at(100 + n * 7, Y),
        foot = at(101 + n * 7, Y),
        move = [{ by: 12, corner: -1, sharp: true }],
        first = land(),
        then = land();

      first.modify(
        weather(first, first.planMoves([tile], move), (t) => t === foot),
      );
      then.modify(weather(then, then.planMoves([tile], move), none));
      then.straighten([foot]);
      same(first, then, 100 + n * 7, 2);

      var was = first.save();

      // (a save opened: all that is built is put up again)
      first.straighten([foot]);
      expect(first.save()).toEqual(was);
    }
  });

  it("what is built takes it away", () => {
    var t = land(),
      tile = at(100, Y),
      n = 0;

    while (n++ < 40) {
      tile = at(100 + n * 7, Y);
      t.modify(
        weather(
          t,
          t.planMoves([tile], [{ by: 12, corner: -1, sharp: true }]),
          none,
        ),
      );
    }
    var leaning = Object.keys(t.lean).map(Number);

    expect(leaning.length).toBeGreaterThan(50);
    leaning.forEach((l) => {
      t.straighten([l]);
      expect(t.tileCorners(l)).toEqual(t.plainCorners(l));
    });
    expect(t.lean).toEqual({});
    expect(t.owned).toBe(Object.keys(t.own).length);
  });
});
