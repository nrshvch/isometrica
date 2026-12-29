/**
 * What the weather does to a wall of the ground made by hand, once it is made:
 * scree at its foot, its brow come down - a step or two in places, by the
 * generator's own patches (terragen/cliffs), for a cliff of ours to look as
 * one of its. A tile's lean, kept beside its corners (Terrain#lean), so it
 * goes when the wall does and is made anew when the wall grows.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import Terrain from "./terrain";
import ErrorCode from "./errorcode";
import { patchAt } from "../terragen/cliffs";

// a step between two tiles that is a wall: more than a slope may rise; so
// much of it is left between its brow and its foot
var WALL = Terrain.MAX_SLOPE + 1,
  LEFT = 3,
  // the most a corner leans, and how much steeper than so a tile gets by it
  MOST = 2,
  TRIES = 12,
  // the four tiles round a grid point, their edges between
  EDGES = [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
  ];

/**
 * A plan (Terrain#planMoves) with the lean its walls get once it is done.
 *
 * @param {Terrain} terrain the ground before it
 * @param {Object} plan
 * @param {function(number): boolean} taken whether a tile is to stay as it is:
 *        something stands on it, or is to
 * @returns {Object} the plan, its lean the walls'; leaned: the tiles that lean
 *        by it
 */
export function weather(terrain, plan, taken) {
  // (as the world made it: which of its cliffs are its own)
  var before = terrain.after({}),
    after = terrain.after(plan).plain(),
    kept = new Map(),
    // the grid points where the ground is not leaned: through to a cave
    bare = new Set(),
    points = new Map();

  if (terrain.rock() === null) return plan;
  before.gridPoints = {};
  before.owned = 0;
  plan.tiles.forEach(function (tile) {
    for (var k = 0; k < 4; k++) {
      var x = Terrain.extractX(tile) + (k & 1),
        y = Terrain.extractY(tile) + (k >> 1);

      if (x > 0 && y > 0 && x <= 0xffff && y <= 0xffff)
        points.set(Terrain.convertToIndex(x, y), [x, y]);
    }
  });

  // (over many caves: without any)
  for (var tries = 0; tries < TRIES; tries++) {
    var made = leaned(),
      check = terrain.hollows.check(terrain.after(made), made.leaned);

    if (check.error === ErrorCode.NONE) return made;
    // the ceiling of a cave under it, or a way into one beside it
    var had = bare.size;

    [-1, 0, 1, 2, 3].forEach(function (s) {
      var tile = s < 0 ? check.tile : Terrain.step(check.tile, s);

      for (var k = 0; k < 4; k++) {
        var p = tile + (k & 1) + (k >> 1) * Terrain.dy;

        if (points.has(p | 0)) bare.add(p | 0);
      }
    });
    if (bare.size === had) break;
  }

  return plan;

  function leaned() {
    var lean = Object.assign(Object.create(null), plan.lean),
      tiles = new Set();

    points.forEach(function (at, p) {
      if (bare.has(p)) return;
      leanAt(at[0], at[1]).forEach(function (by, q) {
        if (by === 0) return;

        var tile = around(at[0], at[1], q),
          had = lean[tile] === undefined ? terrain.lean[tile] : lean[tile];

        had = had ? had.slice() : [0, 0, 0, 0];
        had[3 - q] = by;
        lean[tile] = had;
        tiles.add(tile);
      });
    });

    return Object.assign({}, plan, {
      lean: lean,
      leaned: Array.from(tiles),
    });
  }

  function corners(ground, tile) {
    var key = ground === before ? tile + 0.5 : tile,
      c = kept.get(key);

    if (c === undefined)
      kept.set(key, (c = ground.tileCorners(tile, [0, 0, 0, 0])));

    return c;
  }

  // how much each of the four tiles' corners at x, y leans: those at one
  // height together
  function leanAt(x, y) {
    var is = walls(x, y),
      out = [0, 0, 0, 0];

    is.forEach(function (w, q) {
      if (w === null || w.way === 0) return;

      var by = Math.min(
        w.most,
        Math.floor((w.gap - LEFT) / 2),
        patchAt(w.way > 0, x, y),
      );

      is.forEach(function (o, n) {
        if (o === null || o.h !== w.h) return;

        var tile = around(x, y, n),
          c = corners(after, tile);

        by = taken(tile) || !stays(tile, n, x, y) ? 0 : by;
        // no steeper than two steps for it
        [c[(3 - n) ^ 1], c[(3 - n) ^ 2]].forEach(function (h) {
          by = Math.min(by, MOST - Math.max(0, (h - w.h) * w.way));
        });
      });
      out[q] = by > 0 ? -w.way * by : 0;
    });

    return out;
  }

  // the four tiles' corners at x, y: {h, way: 1 the brow of a wall made by
  // hand, -1 its foot, 0 neither or both, gap: how high the least of them}
  function walls(x, y) {
    var out = [0, 1, 2, 3].map(function (q) {
      return {
        h: corners(after, around(x, y, q))[3 - q],
        up: false,
        down: false,
        gap: Infinity,
        most: MOST,
      };
    });

    EDGES.forEach(function (e) {
      var a = out[e[0]].h > out[e[1]].h ? e[0] : e[1],
        b = a === e[0] ? e[1] : e[0],
        // (the sea is as high as its level)
        gap = out[a].h - Math.max(0, out[b].h);

      if (gap < WALL) return;

      // at a cliff of the world's own its foot and top stay: but for a top
      // pulled higher
      var ours = !wasThere(x, y, a, b),
        higher = out[a].h - corners(before, around(x, y, a))[3 - a];

      out.forEach(function (o) {
        if (o.h === out[a].h && (ours || higher > 0)) {
          o.up = true;
          // (no lower for it than it was)
          if (!ours) o.most = Math.min(o.most, higher);
        } else if (o.h === out[b].h && ours) o.down = true;
        else return;
        o.gap = Math.min(o.gap, gap);
      });
    });

    return out.map(function (o) {
      return {
        h: o.h,
        gap: o.gap,
        most: o.most,
        way: o.up === o.down || (o.down && o.h <= 0) ? 0 : o.up ? 1 : -1,
      };
    });
  }

  // whether the world has a wall of its own there, a's side over b's
  function wasThere(x, y, a, b) {
    return (
      corners(before, around(x, y, a))[3 - a] -
        corners(before, around(x, y, b))[3 - b] >=
      WALL
    );
  }

  // a tile all of whose corners would lean - a pillar's top, a pit's floor -
  // keeps the side the patches are weaker at: what was pulled
  // comes to where it was pulled, there
  function stays(tile, n, x, y) {
    var x0 = x - 1 + (n & 1),
      y0 = y - 1 + (n >> 1),
      way = 0,
      all = [0, 1, 2, 3].map(function (k) {
        var w = walls(x0 + (k & 1), y0 + (k >> 1))[3 - k];

        if (k === 3 - n) way = w.way;

        return {
          way: w.way,
          by: patchAt(w.way > 0, x0 + (k & 1), y0 + (k >> 1), true),
        };
      });

    if (
      all.some(function (o) {
        return o.way !== way;
      })
    )
      return true;
    // the side of it the patches are strongest at
    var side = EDGES.reduce(function (best, e) {
      return all[e[0]].by + all[e[1]].by > all[best[0]].by + all[best[1]].by
        ? e
        : best;
    });

    return side.indexOf(3 - n) !== -1;
  }
}

// the tiles round grid point x, y: -x -y, +x -y, -x +y, +x +y
function around(x, y, q) {
  return Terrain.convertToIndex(x - 1 + (q & 1), y - 1 + (q >> 1));
}
