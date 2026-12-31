/**
 * What is dug or heaped at once: a shape as every tile in it has it - its
 * lower and upper bound there (spans.js), whole steps - and how far a ball's
 * steep side stands off the lines over the grid points. Whole tiles and steps
 * in, whole numbers out: roots are rounded here, before anything is kept.
 * Null for a shape that is none (it may come from a player's page).
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import { STEP, boundOf, middleOf } from "./spans.js";

// steps in a storey, a tile's height
var STOREY = 4,
  // a ball's round further out than this share of its radius is steeper than
  // 45 degrees
  STEEP = Math.SQRT1_2,
  // how far a line's point may go sideways, tiles
  REACH = 0.75;

function whole() {
  return Array.prototype.every.call(arguments, Number.isInteger);
}

/** Tiles x0 to x1 and y0 to y1, the last ones left out, from step to step. */
export function box(x0, x1, y0, y1, from, to) {
  if (!whole(x0, x1, y0, y1, from, to) || x0 >= x1 || y0 >= y1 || from >= to)
    return null;

  var lo = [from, from, from, from, from],
    hi = [to, to, to, to, to];

  return {
    x0: x0,
    x1: x1,
    y0: y0,
    y1: y1,
    at: function () {
      return { lo: lo, hi: hi };
    },
    sides: null,
  };
}

/** Tile x, y between two surfaces of four corners each: a sloping room. */
export function slab(x, y, lo, hi) {
  if (!whole.apply(null, [x, y].concat(lo, hi))) return null;

  if (middleOf(lo) >= middleOf(hi)) return null;

  return {
    x0: x,
    x1: x + 1,
    y0: y,
    y1: y + 1,
    at: function () {
      return { lo: boundOf(lo), hi: boundOf(hi) };
    },
    sides: null,
  };
}

/**
 * A ball round grid point x, y at h steps, r tiles in radius. Its bounds on a
 * tile: its middle to a whole step, and at each corner by itself the ball's
 * own height there - out to where it is as steep as 45 degrees; past that the
 * corner is a storey's, and the ball's round there is kept sideways (sides).
 */
export function ball(x, y, h, r) {
  if (!whole(x, y, h, r) || r < 1) return null;

  var z = h * STEP;

  function steps(v) {
    return Math.round(v / STEP);
  }

  // half as high as the ball is e off its middle
  function rise(e) {
    return Math.sqrt(r * r - e * e);
  }

  function off(dx, dy) {
    return Math.sqrt(dx * dx + dy * dy);
  }

  // the storey nearest to height v where the ball's round is within reach of
  // a line e off its middle, tiles
  function storey(e, v) {
    var best = null,
      least = Infinity;

    for (var Y = Math.floor(v) - 2; Y <= Math.ceil(v) + 2; Y++) {
      var u = Y - z;

      if (Math.abs(u) >= r || (v - z) * u < 0) continue;

      var far = Math.abs(rise(u) - e),
        cost = Math.abs(Y - v) + (far > REACH ? 10 * far : 0);

      if (cost < least) {
        least = cost;
        best = Y;
      }
    }

    return (best === null ? Math.round(v) : best) * STOREY;
  }

  function at(tx, ty) {
    var d = off(tx + 0.5 - x, ty + 0.5 - y);

    if (d >= r) return null;

    var up = rise(d),
      lo = [],
      hi = [];

    if (steps(z - up) >= steps(z + up)) return null;
    for (var q = 0; q < 4; q++) {
      var e = off(tx + (q & 1) - x, ty + (q >> 1) - y);

      if (e <= r * STEEP + 1e-6) {
        lo.push(steps(z - rise(e)));
        hi.push(steps(z + rise(e)));
      } else {
        lo.push(storey(e, z - up));
        hi.push(storey(e, z + up));
      }
    }

    return {
      lo: lo.concat(steps(z - up)),
      hi: hi.concat(steps(z + up)),
    };
  }

  // the way from a line dx, dy off the middle to the ball's round, `round`
  // wide there, quarters of a tile: along the axis it is further out on - two
  // lines side by side come to one point, and the step between them closes
  function aside(dx, dy, d, round) {
    var ax = Math.abs(dx),
      ay = Math.abs(dy);

    if (Math.min(ax, ay) < round) {
      var to = Math.sqrt(round * round - (ax > ay ? dy * dy : dx * dx)),
        by = Math.round((to - Math.max(ax, ay)) / STEP);

      by = Math.max(-STOREY, Math.min(STOREY, by));

      return ax > ay ? [Math.sign(dx) * by, 0] : [0, Math.sign(dy) * by];
    }

    var most = Math.max(-REACH, Math.min(REACH, round - d)) / d / STEP;

    return [Math.round(dx * most), Math.round(dy * most)];
  }

  return {
    x0: x - r,
    x1: x + r,
    y0: y - r,
    y1: y + r,
    at: at,
    // put(x, y, step, along x, along y, how far out the round is, 1/16 tile):
    // every step a line past 45 degrees has by a tile of the ball's, half a
    // storey past what the ball has there
    sides: function (put) {
      for (var j = -r - 1; j <= r + 1; j++)
        for (var i = -r - 1; i <= r + 1; i++) {
          var d = off(i, j),
            most = 0;

          if (d <= r * STEEP + 1e-6) continue;
          for (var q = 0; q < 4; q++) {
            var tx = x + i - 1 + (q & 1),
              ty = y + j - 1 + (q >> 1);

            if (at(tx, ty) !== null)
              most = Math.max(most, rise(off(tx + 0.5 - x, ty + 0.5 - y)));
          }
          if (most === 0) continue;
          for (var s = h - r * STOREY + 1; s < h + r * STOREY; s++) {
            var up = Math.abs(s - h) * STEP;

            if (up >= most + 0.5) continue;

            var round = rise(up),
              by = aside(i, j, d, round);

            put(
              x + i,
              y + j,
              s,
              by[0] | 0,
              by[1] | 0,
              Math.max(-127, Math.min(127, Math.round((round - d) * 16))),
            );
          }
        }
    },
  };
}
