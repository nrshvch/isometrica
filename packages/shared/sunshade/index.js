/**
 * The shadow relief casts, from its heights: over a grid of heights and a
 * light a long way off, how high the shadow stands over every grid point -
 * a point lower than that is in the shade of higher ground towards the
 * light. One pass over the grid, whatever the light's way: the grid is
 * read along lines that run towards the light (sheared by a share of a
 * cell a row), each line a running maximum that falls as the light's ray
 * does, so a shadow keeps its height however far it is thrown - no march a
 * point, nothing spread from row to row. Typed arrays in, typed arrays out.
 */

var NONE = -1e30,
  // (under this: off the grid or nothing thrown, not a height)
  EDGE = -1e29,
  lines = new Float32Array(0);

/**
 * @param {Float32Array} heights w * h of them, row by row (row j, column i
 *   at j * w + i), any unit
 * @param {number} w columns
 * @param {number} h rows
 * @param {number} dx the way to the light along the columns
 * @param {number} dy and along the rows (any length; both 0: straight up)
 * @param {number} drop how much the light's ray comes down a cell's width
 *   of the way along the ground, in the heights' unit (the tangent of how
 *   high the light stands, times a cell); 0 or less: level, never down
 * @param {Float32Array} out w * h: the shadow's height over each point,
 *   never under the point's own (equal: the point is lit)
 * @param {Float32Array} [thrown] w * h: the same before the point's own
 *   height counts - how high the shadow thrown at it from the rest stands,
 *   under the point where it is lit (far under, about -1e30, where
 *   nothing stands towards the light). For ground that has more
 *   than one height at a point (a cliff: its top casts, its foot and its
 *   wall are shaded by what is thrown at them)
 * @param {number} [step] two neighbours of a row further apart in height
 *   than this are a step between them, half a cell from each - a cliff -
 *   not a slope from one to the other: what passes between them takes
 *   the nearer's height, and a point between two lines' shadows that far
 *   apart the nearer's. None: every pair a slope
 * @returns {Float32Array} out
 */
export function sweep(heights, w, h, dx, dy, drop, out, thrown, step) {
  var ax = Math.abs(dx),
    ay = Math.abs(dy),
    i,
    j;

  if (ax === 0 && ay === 0) {
    out.set(heights.subarray(0, w * h));
    if (thrown) thrown.fill(NONE, 0, w * h);

    return out;
  }

  // the rows are the axis the light is more along: by rows of the grid,
  // or by its columns
  var byRows = ay >= ax,
    n = byRows ? h : w, // rows gone through
    m = byRows ? w : h, // points a row
    rowStep = byRows ? w : 1,
    colStep = byRows ? 1 : w,
    along = byRows ? dy : dx,
    // a row on from the light, a line is this much further across
    s = -(byRows ? dx : dy) / Math.abs(along),
    fall = Math.max(0, drop) * Math.sqrt(1 + s * s),
    // the first row is the one nearest the light
    from = along > 0 ? n - 1 : 0,
    dir = along > 0 ? -1 : 1,
    // line u crosses row k (counted from the light's side) at u + s * k:
    // lines enough to cross every row at every point
    reach = Math.ceil(Math.abs(s) * (n - 1)) + 2,
    u0 = s > 0 ? -reach : 0,
    count = m + reach + 2;

  if (lines.length < count) lines = new Float32Array(count);

  var line = lines;

  line.fill(NONE, 0, count);
  for (var k = 0; k < n; k++) {
    var row = (from + dir * k) * rowStep,
      o = s * k,
      whole = Math.floor(o),
      f = o - whole,
      // line u is at point u + o: between points u + whole and the next;
      // the lines that cross this row's points
      first = Math.max(0, -1 - whole - u0),
      last = Math.min(count - 1, m - 1 - whole - u0),
      p,
      a,
      b,
      v;

    // what the rows before throw this far: fallen a row's worth
    for (i = first; i <= last; i++) line[i] -= fall;
    // the points take it from the two lines they lie between (point q is
    // at line q - o) - before the row's own heights go into the lines, so
    // ground nothing stands over comes out its own height to the bit
    var back = Math.floor(-o),
      g = -o - back;

    for (j = 0; j < m; j++) {
      p = j + back - u0;
      a = line[p];
      if (g === 0) v = a;
      else {
        b = line[p + 1];
        v =
          step !== undefined &&
          a > EDGE &&
          b > EDGE &&
          (b - a > step || a - b > step)
            ? g < 0.5
              ? a
              : b
            : a + (b - a) * g;
      }

      var own = heights[row + j * colStep];

      out[row + j * colStep] = v > own ? v : own;
      if (thrown) thrown[row + j * colStep] = v;
    }
    for (i = first; i <= last; i++) {
      p = i + u0 + whole;
      a = p < 0 ? NONE : heights[row + p * colStep];
      b = p + 1 >= m ? NONE : f === 0 ? a : heights[row + (p + 1) * colStep];
      v =
        step !== undefined &&
        a > EDGE &&
        b > EDGE &&
        (b - a > step || a - b > step)
          ? f < 0.5
            ? a
            : b
          : a + (b - a) * f;
      if (v > line[i]) line[i] = v;
    }
  }

  return out;
}
