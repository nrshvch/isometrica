import { describe, expect, it } from "vitest";
import { DIG, Ground, ball, box, slab } from "./index.js";
import { triangles } from "../fixtures/check.js";
import { pieceOf } from "../fixtures/scenes.js";

/* What holds a wall straight, where it would be carved: the sea at its foot,
 * a building on it or before it. The skin's walls (mesh.js) and those of tiles
 * on corners of their own (ledge.js) each have the rule for themselves. */

var X = 48 * 600,
  Y = 48 * 700,
  // the wall looked at: along x = 21, its rock on x 21 and on
  X0 = 21,
  Y0 = 12,
  Y1 = 36;

// a cliff of the generator's
function skin(low, high) {
  return new Ground((x) => (x > X + 20 ? high : low));
}

// the same one of tiles pulled up by hand
function ledges(low, high) {
  var g = new Ground(() => low),
    own = {};

  for (var y = 4; y < 44; y++)
    for (var x = X0; x < 40; x++)
      own[((Y + y) << 16) ^ (X + x)] = [high, high, high, high];
  g.apply({ own: own });

  return g;
}

// the points of that wall, each once: [how far into the rock, height], tiles
function wall(g, stands) {
  var out = new Map();

  triangles([pieceOf(g, X, Y, 48, 48, { stands: stands })])
    .flat()
    .forEach(function (p) {
      var x = p[0] - X - X0,
        y = p[2] - Y;

      if (Math.abs(x) < 1 && x > -1 && y > Y0 && y < Y1)
        out.set(p.join(), [x, p[1]]);
    });

  return [...out.values()];
}

function off(points) {
  return points.filter((p) => p[0] !== 0 && p[0] < 0.9);
}

[
  ["the ground's skin", skin],
  ["tiles on corners of their own", ledges],
].forEach(function ([of, make]) {
  describe("a wall of " + of, function () {
    it("stands on the tiles' line where the sea comes to it, up to half a tile", function () {
      var land = off(wall(make(60, 88)));

      // (its bed under its level, and at it)
      [-4, 0].forEach(function (low) {
        var sea = off(wall(make(low, 24)));

        sea.forEach((p) => expect(p[1]).toBeGreaterThanOrEqual(0.5));
        expect(sea.length).toBeGreaterThan(30);
      });
      // on dry land its foot goes in as well
      expect(land.filter((p) => p[1] < 15.5).length).toBeGreaterThan(3);
      // and by a shore a step over the sea
      expect(
        off(wall(make(1, 24))).filter((p) => p[1] < 0.5).length,
      ).toBeGreaterThan(3);
    });

    it("is straight from foot to brow under what is built on it", function () {
      var g = make(60, 100);

      expect(off(wall(g)).length).toBeGreaterThan(60);
      expect(off(wall(g, (x) => x === X + X0))).toEqual([]);
      // a tile further in it holds nothing
      expect(off(wall(g, (x) => x === X + X0 + 1))).toEqual(off(wall(g)));
    });

    it("is straight behind what is built before it, a storey and a half up", function () {
      var g = make(60, 100),
        bare = off(wall(g)),
        held = off(wall(g, (x) => x === X + X0 - 1));

      expect(held).toEqual(bare.filter((p) => p[1] >= 16.5));
      expect(held.length).toBeGreaterThan(40);
      expect(bare.length - held.length).toBeGreaterThan(5);
    });
  });
});

describe("the skin by what is built", function () {
  it("holds a pit's round wall for a storey under what stands at its rim, no further", function () {
    var g = new Ground(() => 62);

    g.apply(g.plan([[DIG, ball(X + 24, Y + 24, 60, 6)]]));

    // the pit's points from one height to another: all, and those that stand
    // off the tiles' lines
    function round(from, to, stands) {
      var all = triangles([pieceOf(g, X, Y, 48, 48, { stands: stands })])
          .flat()
          .filter((p) => p[1] >= from && p[1] < to),
        name = (list) => [...new Set(list.map((p) => p.join()))].sort();

      return {
        all: name(all),
        off: name(all.filter((p) => p[0] % 1 || p[2] % 1)),
      };
    }

    function rim(x, y, floor) {
      return floor === null;
    }

    // the ground is at 15.5: the storey at 15 is held, the one at 14 not
    expect(round(14.5, 15.5).off.length).toBeGreaterThan(9);
    expect(round(14.5, 15.5, rim).off).toEqual([]);
    expect(round(0, 14.5).off.length).toBeGreaterThan(9);
    expect(round(0, 14.5, rim)).toEqual(round(0, 14.5));
  });

  it("has one vertex for a brow built on, the wall's: its top is no facet of its own", function () {
    var g = skin(60, 100);

    // how high the brow's vertices look, each once
    function brow(stands) {
      var m = pieceOf(g, X, Y, 48, 48, { stands: stands }).g,
        out = new Set();

      for (var v = 0; v < m.hem; v++)
        if (
          m.positions[v * 3] === X0 &&
          m.positions[v * 3 + 1] === 25 &&
          m.positions[v * 3 + 2] === 24
        )
          out.add(m.normals[v * 3 + 1]);

      return out;
    }

    expect(brow()).toContain(32767);
    expect(brow((x) => x === X + X0)).not.toContain(32767);
  });

  it("goes by what is built on where two floors in one vertex differ", function () {
    // a floor at 41, and past x 21 one that rises to it from 40
    var g = new Ground(() => 90);

    g.apply(
      g.plan([
        [DIG, box(X + 20, X + 21, Y + 20, Y + 21, 41, 50)],
        [DIG, slab(X + 21, Y + 20, [40, 41, 40, 41], [50, 50, 50, 50])],
      ]),
    );

    // the lowest the line between them has, steps
    function between(stands) {
      return Math.min(
        ...triangles([pieceOf(g, X, Y, 48, 48, { stands: stands })])
          .flat()
          .filter((p) => p[0] === X + 21 && p[1] > 9)
          .map((p) => p[1] * 4),
      );
    }

    function floorOf(tile) {
      return (x, y, corners) => corners !== null && x === X + tile;
    }

    expect(between()).toBe(41);
    expect(between(floorOf(20))).toBe(41);
    expect(between(floorOf(21))).toBe(40);
  });
});
