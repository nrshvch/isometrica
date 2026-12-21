/**
 * Flat rectangles laid over each other on a square grid of cells - paint on
 * asphalt, a pavement beside it - as the fewest rectangles that show and
 * the walls between cells of different heights: what a mesh of it is made
 * of. A cell holds the last thing laid on it (an id) and its height.
 *
 *   var g = grid(32);
 *   lay(g, 6, 6, 26, 26, 0, 1);        // x0, y0, x1, y1, height, id
 *   var n = rects(g, out);              // out: x0, y0, x1, y1, id - 5 each
 *   rects(g, out, true);                // edges split by their own cells
 *   var m = walls(g, 0, out2);          // x0, y0, x1, y1, low, high, id, side
 */

/** An empty grid of n by n cells: nothing laid (id -1), height 0. */
export function grid(n) {
  return {
    n: n,
    ids: new Int16Array(n * n).fill(-1),
    heights: new Float32Array(n * n),
    // rects()'s own: the cells taken
    taken: new Uint8Array(n * n),
  };
}

/** The grid emptied. */
export function clear(g) {
  g.ids.fill(-1);
  g.heights.fill(0);
}

/** Cells x0..x1, y0..y1 (whole, clipped to the grid) now id at height. */
export function lay(g, x0, y0, x1, y1, height, id) {
  var n = g.n;

  x0 = Math.max(0, x0 | 0);
  y0 = Math.max(0, y0 | 0);
  x1 = Math.min(n, x1 | 0);
  y1 = Math.min(n, y1 | 0);
  for (var y = y0; y < y1; y++)
    for (var x = x0; x < x1; x++) {
      g.ids[y * n + x] = id;
      g.heights[y * n + x] = height;
    }
}

/**
 * What shows as rectangles, each of one id and height, as few as a greedy
 * merge finds (along x, then y): into out, x0, y0, x1, y1, id each; how
 * many. Cells with nothing laid are left out. With `ring`, the grid's
 * outermost cells merge only along their own edge and the four corner cells
 * stay alone: where rectangles end along an edge then depends on that edge's
 * cells alone, so two grids alike along an edge split it alike.
 */
export function rects(g, out, ring) {
  var n = g.n,
    ids = g.ids,
    hs = g.heights,
    taken = g.taken.fill(0),
    count = 0;

  for (var y = 0; y < n; y++)
    for (var x = 0; x < n; x++) {
      var k = y * n + x,
        id = ids[k];

      if (taken[k] || id < 0) continue;

      var h = hs[k],
        z = ring ? zone(n, x, y) : 0,
        x1 = x + 1,
        y1 = y + 1,
        i;

      while (
        x1 < n &&
        !taken[y * n + x1] &&
        same(ids, hs, y * n + x1, id, h) &&
        (!ring || zone(n, x1, y) === z)
      )
        x1++;
      grow: for (; y1 < n; y1++)
        for (i = x; i < x1; i++)
          if (
            taken[y1 * n + i] ||
            !same(ids, hs, y1 * n + i, id, h) ||
            (ring && zone(n, i, y1) !== z)
          )
            break grow;
      for (var j = y; j < y1; j++) taken.fill(1, j * n + x, j * n + x1);
      out[count * 5] = x;
      out[count * 5 + 1] = y;
      out[count * 5 + 2] = x1;
      out[count * 5 + 3] = y1;
      out[count * 5 + 4] = id;
      count++;
    }

  return count;
}

// 0 inside, else which edge or corner of the grid the cell lies on
function zone(n, x, y) {
  return (
    (x === 0 ? 1 : x === n - 1 ? 2 : 0) + (y === 0 ? 3 : y === n - 1 ? 6 : 0)
  );
}

function same(ids, hs, k, id, h) {
  return ids[k] === id && hs[k] === h;
}

// the height of cell x, y, or outside beyond the grid
function at(g, x, y, outside) {
  return x < 0 || y < 0 || x >= g.n || y >= g.n
    ? outside
    : g.heights[y * g.n + x];
}

/**
 * The walls: every run of cell edges with a higher cell on one side, the
 * grid's own edges against `outside` (a height; Infinity for none there).
 * Into out, 8 each: the run x0, y0 to x1, y1 (going from the first point to
 * the second by (dx, dy), the higher cells lie at (dy, -dx): on the left
 * with y down the page), the low and the high height,
 * the higher cells' id, and the side of the grid it lies on (0 -x, 1 -y,
 * 2 +x, 3 +y; -1 inside). How many.
 */
export function walls(g, outside, out) {
  var n = g.n,
    count = 0;

  function put(x0, y0, x1, y1, lo, hi, id, side) {
    var o = count * 8;

    out[o] = x0;
    out[o + 1] = y0;
    out[o + 2] = x1;
    out[o + 3] = y1;
    out[o + 4] = lo;
    out[o + 5] = hi;
    out[o + 6] = id;
    out[o + 7] = side;
    count++;
  }

  // edges along x between rows y - 1 and y, then along y between columns
  for (var axis = 0; axis < 2; axis++)
    for (var e = 0; e <= n; e++) {
      var start = 0,
        lo = 0,
        hi = 0,
        id = -1,
        up = 0;

      for (var i = 0; i <= n; i++) {
        var a = 0,
          b = 0,
          ia = -1,
          ib = -1;

        if (i < n) {
          // a: the cell before the edge (lower x or y), b: the one after
          var ax = axis === 0 ? i : e - 1,
            ay = axis === 0 ? e - 1 : i,
            bx = axis === 0 ? i : e,
            by = axis === 0 ? e : i;

          a = at(g, ax, ay, outside);
          b = at(g, bx, by, outside);
          ia = idAt(g, ax, ay);
          ib = idAt(g, bx, by);
        }
        var l = Math.min(a, b),
          h = Math.max(a, b),
          u = a === b || i === n ? 0 : a > b ? 1 : 2,
          hid = u === 1 ? ia : ib;

        if (u !== up || l !== lo || h !== hi || hid !== id) {
          if (up !== 0 && id >= 0) {
            var side =
              e === 0
                ? axis === 0
                  ? 1
                  : 0
                : e === n
                  ? axis === 0
                    ? 3
                    : 2
                  : -1;

            // the higher cells at (dy, -dx) of the way the run goes
            if (axis === 0) {
              if (up === 1) put(start, e, i, e, lo, hi, id, side);
              else put(i, e, start, e, lo, hi, id, side);
            } else if (up === 1) put(e, i, e, start, lo, hi, id, side);
            else put(e, start, e, i, lo, hi, id, side);
          }
          start = i;
          up = u;
          lo = l;
          hi = h;
          id = hid;
        }
      }
    }

  return count;
}

function idAt(g, x, y) {
  return x < 0 || y < 0 || x >= g.n || y >= g.n ? -1 : g.ids[y * g.n + x];
}
