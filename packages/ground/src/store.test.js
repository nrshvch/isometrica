import { describe, expect, it, vi } from "vitest";
import Random from "shared/random";
import { DIG, FILL, Ground, HEAP, ball, box, slab } from "./index.js";

// (many worlds a test: longer where all the cores are busy)
vi.setConfig({ testTimeout: 30000 });

var X = 30000,
  Y = 40000;

function at(x, y) {
  return (y << 16) ^ x;
}

function hills(x, y) {
  return Math.round(60 + 9 * Math.sin(x / 5) + 7 * Math.cos(y / 4));
}

// a cliff of 24 steps along x
function cliff(x) {
  return x > X ? 84 : 60;
}

function done(ground) {
  for (var i = 1; i < arguments.length; i++)
    ground.apply(ground.plan([arguments[i]]));

  return ground;
}

function heights(ground, x, y) {
  return ground.surfacesOf(at(x, y)).map((s) => s.middle);
}

describe("the store", function () {
  it("has the generator's ground, nothing kept", function () {
    var g = new Ground(hills),
      c = g.surfacesOf(at(X, Y));

    expect(c.length).toBe(1);
    expect(c[0]).toMatchObject({ up: true, dug: false });
    expect(c[0].corners).toEqual([
      hills(X, Y),
      hills(X + 1, Y),
      hills(X, Y + 1),
      hills(X + 1, Y + 1),
    ]);
    expect(g.isBare()).toBe(true);
    expect(g.save()).toEqual({});
  });

  it("digs, heaps and fills: a tile's surfaces from below", function () {
    var g = done(new Ground(() => 60), [DIG, box(X, X + 2, Y, Y + 1, 40, 46)]);

    expect(g.surfacesOf(at(X, Y))).toEqual([
      { up: true, corners: [40, 40, 40, 40], middle: 40, dug: true },
      { up: false, corners: [46, 46, 46, 46], middle: 46, dug: true },
      { up: true, corners: [60, 60, 60, 60], middle: 60, dug: false },
    ]);
    // one on it, one a step of rock over it, one out through the top
    done(g, [DIG, box(X, X + 1, Y, Y + 1, 46, 50)]);
    expect(heights(g, X, Y)).toEqual([40, 50, 60]);
    done(g, [DIG, box(X, X + 1, Y, Y + 1, 51, 55)]);
    expect(heights(g, X, Y)).toEqual([40, 50, 51, 55, 60]);
    done(g, [DIG, box(X, X + 1, Y, Y + 1, 55, 99)]);
    expect(heights(g, X, Y)).toEqual([40, 50, 51]);
    // a roof heaped over it all, and one on the ground beside
    done(g, [HEAP, box(X, X + 1, Y, Y + 1, 70, 72)]);
    expect(heights(g, X, Y)).toEqual([40, 50, 51, 70, 72]);
    done(g, [HEAP, box(X + 1, X + 2, Y, Y + 1, 55, 72)]);
    expect(heights(g, X + 1, Y)).toEqual([40, 46, 72]);
    // filled up to where the ground was, no more
    done(g, [FILL, box(X, X + 1, Y, Y + 1, 0, 99)]);
    expect(heights(g, X, Y)).toEqual([60, 70, 72]);
  });

  it("keeps nothing of what is dug and filled again, or heaped and dug away", function () {
    [hills, cliff].forEach(function (base) {
      [
        box(X - 5, X + 5, Y, Y + 3, 40, 46),
        box(X - 5, X + 5, Y, Y + 3, 40, 99),
        ball(X, Y, 50, 3),
        ball(X, Y, 64, 5),
        ball(X, Y, 60, 8),
      ].forEach(function (shape) {
        var g = done(new Ground(base), [DIG, shape]);

        expect(g.isBare()).toBe(false);
        done(g, [FILL, shape]);
        expect(g.save()).toEqual({});
        expect(g.isBare()).toBe(true);
        expect(g.digest()).toBe(new Ground(base).digest());
      });
      // under the ground heaping fills too
      var under = box(X - 5, X + 5, Y, Y + 3, 30, 36),
        over = box(X - 5, X + 5, Y, Y + 3, 100, 109);

      expect(done(new Ground(base), [DIG, under], [HEAP, under]).isBare()).toBe(
        true,
      );
      expect(done(new Ground(base), [HEAP, over], [DIG, over]).isBare()).toBe(
        true,
      );
    });
  });

  it("raises no corner by digging, lets no ceiling's over the one above it", function () {
    var random = Random(4),
      before,
      after;

    for (var n = 0; n < 60; n++) {
      var g = new Ground(n & 1 ? hills : cliff);

      for (var e = 0; e < 5; e++) {
        var x = X + random.int(-6, 6),
          y = Y + random.int(-6, 6),
          h = random.int(36, 80),
          op = e === 0 && random.chance(0.4) ? HEAP : DIG,
          shape = random.chance(0.5)
            ? ball(x, y, h, random.int(1, 7))
            : box(
                x,
                x + random.int(1, 6),
                y,
                y + random.int(1, 6),
                h,
                h + random.int(1, 20),
              );

        before = g.after({});
        g.apply(g.plan([[op, shape]]));
        after = g;
        for (var j = -14; j < 14; j++)
          for (var i = -14; i < 14; i++) {
            var was = before.columnAt(X + i, Y + j).at.pop(),
              now = after.columnAt(X + i, Y + j).at;

            for (var k = 0; k < 4; k++) {
              if (op === DIG)
                expect(now[now.length - 1][k]).toBeLessThanOrEqual(was[k]);
              for (var s = 1; s < now.length; s++)
                expect(now[s - 1][k]).toBeLessThanOrEqual(now[s][k]);
            }
            for (s = 1; s < now.length; s++)
              expect(now[s - 1][4]).toBeLessThan(now[s][4]);
          }
      }
    }
  });

  it("is the same ground whatever was dug first: its rows, its digest", function () {
    var random = Random(8);

    for (var n = 0; n < 25; n++) {
      var edits = Array.from({ length: 6 }, function () {
          var x = X + random.int(-6, 6),
            y = Y + random.int(-6, 6),
            h = random.int(36, 70);

          return random.chance(0.5)
            ? [DIG, ball(x, y, h, random.int(1, 6))]
            : [DIG, box(x, x + 4, y, y + 3, h, h + random.int(1, 9))];
        }),
        a = new Ground(n & 1 ? hills : cliff),
        b = new Ground(n & 1 ? hills : cliff);

      done(a, ...edits);
      random.shuffle(edits);
      // (all at once, too)
      b.apply(b.plan(edits));
      expect(b.save()).toEqual(a.save());
      expect(b.digest()).toBe(a.digest());
    }
  });

  it("says what a plan would leave without doing it or copying", function () {
    var g = done(new Ground(hills), [DIG, box(X, X + 9, Y, Y + 9, 40, 46)]),
      was = JSON.stringify(g.save()),
      plan = g.plan([[DIG, ball(X, Y, 48, 4)]]),
      after = g.after(plan),
      twice = after.after(after.plan([[DIG, box(X, X + 1, Y, Y + 1, 9, 12)]]));

    expect(JSON.stringify(g.save())).toBe(was);
    expect(after.digest()).not.toBe(g.digest());
    expect(heights(twice, X, Y).slice(0, 2)).toEqual([9, 12]);
    expect(heights(after, X, Y)[0]).not.toBe(9);
    expect(plan.tiles.length).toBeGreaterThan(20);
    g.apply(plan);
    expect(g.save()).toEqual(after.save());
    expect(g.digest()).toBe(after.digest());
    // no such shapes: they come from a player's page
    [
      ball(X, Y, 48.4, 4),
      ball(X + 0.3, Y, 48, 4),
      ball(X, Y, 48, 2.5),
      ball(X, Y, 48, 0),
      box(X, X, Y, Y + 1, 1, 2),
      box(X, X + 1, Y, Y + 1, 2, NaN),
      slab(X, Y, [1, 1, 1, 1], [1, 1, 1, 1]),
    ].forEach((s) => {
      expect(s).toBe(null);
      expect(g.plan([[DIG, s]])).toBe(null);
    });
  });

  it("is loaded as it was saved, whole numbers all, by tile and from below", function () {
    var g = new Ground(cliff);

    g.apply({
      points: { [at(X + 3, Y)]: 81 },
      own: { [at(X, Y)]: [60, 62, 60, 60] },
      lean: { [at(X + 7, Y)]: [0, 0, 1, 2], [at(X + 8, Y)]: [0, 0, 0, 0] },
    });
    done(
      g,
      [DIG, ball(X, Y, 60, 5)],
      [DIG, box(X, X + 3, Y - 2, Y + 2, 20, 26)],
      [DIG, slab(X - 9, Y, [40, 41, 40, 41], [46, 47, 46, 47])],
    );

    var rows = JSON.parse(JSON.stringify(g.save())),
      b = new Ground(cliff);

    b.load(rows);
    expect(b.digest()).toBe(g.digest());
    expect(b.save()).toEqual(g.save());
    expect(b.surfacesOf(at(X, Y))).toEqual(g.surfacesOf(at(X, Y)));
    expect(g.save().lean).toEqual([[at(X + 7, Y), 0, 0, 1, 2]]);
    ["points", "own", "lean", "spans", "sides"].forEach(function (k) {
      expect(rows[k].length).toBeGreaterThan(0);
      rows[k].forEach(function (row, n) {
        expect(row.every((v) => Number.isInteger(v) && !Object.is(v, -0))).toBe(
          true,
        );
        if (n > 0)
          expect(row[0] >>> 0).toBeGreaterThanOrEqual(rows[k][n - 1][0] >>> 0);
      });
    });
  });

  // players' saves are these rows, and copies are told apart by this digest: a
  // change of either is a new version of the save (core/persistence/refusal.js)
  it("is saved in these very rows, its digest this very number", function () {
    var g = new Ground(() => 60);

    g.apply({
      points: { [at(X + 9, Y)]: 63 },
      own: { [at(X + 6, Y)]: [60, 62, 60, 60] },
      lean: { [at(X + 7, Y)]: [0, 0, -1, 2] },
    });
    done(
      g,
      [DIG, box(X, X + 1, Y, Y + 1, 40, 46)],
      [DIG, slab(X + 1, Y, [40, 41, 40, 42], [46, 47, 46, 49])],
      [DIG, box(X + 2, X + 3, Y, Y + 1, 50, 99)],
      [HEAP, box(X + 3, X + 4, Y, Y + 1, 70, 72)],
      [DIG, ball(X + 20, Y, 40, 1)],
    );

    var rows = g.save(),
      // a middle the tile's split gives, and a bound that is the top
      S = -32768,
      T = 32767;

    expect(rows.points).toEqual([[at(X + 9, Y), 63]]);
    expect(rows.own).toEqual([[at(X + 6, Y), 60, 62, 60, 60]]);
    expect(rows.lean).toEqual([[at(X + 7, Y), 0, 0, -1, 2]]);
    expect(rows.spans).toEqual([
      [at(X + 19, Y - 1), 0, 40, 40, 40, 36, 74, 40, 40, 40, 44, 86],
      [at(X + 20, Y - 1), 0, 40, 40, 36, 40, 74, 40, 40, 44, 40, 86],
      [at(X, Y), 0, 40, 40, 40, 40, S, 46, 46, 46, 46, S],
      [at(X + 1, Y), 0, 40, 41, 40, 42, S, 46, 47, 46, 49, S],
      [at(X + 2, Y), 0, 50, 50, 50, 50, S, T, T, T, T, T],
      [at(X + 3, Y), 1, 70, 70, 70, 70, S, 72, 72, 72, 72, S],
      [at(X + 19, Y), 0, 40, 36, 40, 40, 74, 40, 44, 40, 40, 86],
      [at(X + 20, Y), 0, 36, 40, 40, 40, 74, 44, 40, 40, 40, 86],
    ]);
    // the ball's round: each of eight lines, seven steps of it
    expect(rows.sides.length).toBe(8 * 7);
    expect(rows.sides.slice(0, 7)).toEqual(
      [
        [37, 2, 2, -12],
        [38, 2, 2, -9],
        [39, 1, 1, -7],
        [40, 1, 1, -7],
        [41, 1, 1, -7],
        [42, 2, 2, -9],
        [43, 2, 2, -12],
      ].map((row) => [at(X + 19, Y - 1), ...row]),
    );
    expect(g.digest()).toBe("9345a04d13b2a8e9");

    var b = new Ground(() => 60);

    b.load(rows);
    expect(b.digest()).toBe("9345a04d13b2a8e9");
  });

  it("is not changed by a fill that only touches what is dug", function () {
    var g = done(new Ground(() => 60), [DIG, box(X, X + 1, Y, Y + 1, 40, 46)]),
      was = g.save();

    // its floor lies at 46 in the middle, and lower at a corner
    done(g, [FILL, slab(X, Y, [45, 46, 46, 47], [50, 50, 50, 50])]);
    expect(g.save()).toEqual(was);
  });

  it("drops a height and corners that are the generator's again", function () {
    var g = new Ground(hills),
      c = g.cornersAt(X, Y, []).slice();

    g.apply({
      points: { [at(X, Y)]: 70 },
      own: { [at(X, Y)]: [1, 2, 3, 4] },
    });
    expect(g.isBare()).toBe(false);
    g.apply({ points: { [at(X, Y)]: hills(X, Y) }, own: { [at(X, Y)]: c } });
    expect(g.isBare()).toBe(true);
    // the lean apart: a plan goes by the ground without it
    g.apply({ lean: { [at(X, Y)]: [0, -1, 0, -2] } });
    expect(g.cornersAt(X, Y, [])).toEqual([c[0], c[1] - 1, c[2], c[3] - 2]);
    expect(g.plain().cornersAt(X, Y, [])).toEqual(c);
    g.apply({ lean: { [at(X, Y)]: null } });
    expect(g.isBare()).toBe(true);
  });

  it("a top lowered into a tunnel opens it, one raised leaves it", function () {
    var g = done(new Ground(() => 60), [DIG, box(X, X + 1, Y, Y + 1, 40, 46)]),
      to = (h) => ({ own: { [at(X, Y)]: [h, h, h, h] } });

    expect(heights(g.after(to(70)), X, Y)).toEqual([40, 46, 70]);
    expect(heights(g.after(to(47)), X, Y)).toEqual([40, 46, 47]);
    expect(heights(g.after(to(46)), X, Y)).toEqual([40]);
    expect(heights(g.after(to(43)), X, Y)).toEqual([40]);
    // under its floor there is nothing left of it
    expect(g.after(to(38)).spans.size).toBe(0);
    expect(heights(g.after(to(38)), X, Y)).toEqual([38]);
    expect(heights(g, X, Y)).toEqual([40, 46, 60]);
    g.apply(to(43));
    expect(heights(g, X, Y)).toEqual([40]);
  });

  it("digs over the world's edge what is in it", function () {
    var g = done(new Ground(() => 20), [DIG, ball(0, 65535, 20, 4)]);

    g.save().spans.forEach((r) => {
      expect(r[0] & 0xffff).toBeLessThan(5);
      expect(r[0] >>> 16).toBeGreaterThan(65530);
    });
    expect(g.save().spans.length).toBeGreaterThan(3);
  });
});
