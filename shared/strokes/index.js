/**
 * Lines with a width as ribbons, in typed arrays for a GL layer: a
 * polyline through points in space becomes two vertices a point, each
 * with the way across the line there (lying in the surface the line is
 * on: square to the line and to the surface's normal, mitred at a bend),
 * how far along the line it is (for a dash) and the line's width, dash
 * and colour. A vertex shader moves each vertex along its `across` by
 * half the width it wants on the screen. Many lines, one batch.
 *
 *   var w = strokes(1024);
 *   stroke(w, points, n, closed, normals, style);  // style: STYLE's fields
 *   w.positions, w.across, w.normals, w.params, w.colors  // first w.v
 *   w.indices                             // vertices, w.i indices
 *   reset(w);
 *
 * params a vertex: along, width, dash on, dash period (0: solid) - in the
 * points' units. across: unit, times the mitre's length (1 on a straight
 * run, MITRE at most), one side plus and the other minus.
 */

/** The longest a mitre reaches, in half widths. */
export var MITRE = 3;

// under this much of a unit, a line runs along the normal (straight up a
// wall): no way across of its own
var THIN = 0.2;

/** A style's fields: width, r, g, b, a (0..255), on, period. */
export var STYLE = {
  width: 1,
  r: 255,
  g: 255,
  b: 255,
  a: 255,
  on: 0,
  period: 0,
};

/** A batch with room for `vertices` to start with; it grows. */
export function strokes(vertices) {
  var n = Math.max(8, vertices | 0);

  return {
    positions: new Float32Array(n * 3),
    across: new Float32Array(n * 3),
    // the surface's normal at each vertex, as given (up with none): for
    // whoever lights the line as that surface is lit
    normals: new Float32Array(n * 3),
    params: new Float32Array(n * 4),
    colors: new Uint8Array(n * 4),
    indices: new Uint32Array(n * 3),
    v: 0,
    i: 0,
    cap: n,
  };
}

/** Emptied, its arrays kept. */
export function reset(w) {
  w.v = 0;
  w.i = 0;

  return w;
}

function grown(a, n) {
  var b = new a.constructor(n);

  b.set(a);

  return b;
}

function room(w, vertices) {
  if (w.v + vertices <= w.cap) return;

  var n = w.cap;

  while (n < w.v + vertices) n *= 2;
  w.positions = grown(w.positions, n * 3);
  w.across = grown(w.across, n * 3);
  w.normals = grown(w.normals, n * 3);
  w.params = grown(w.params, n * 4);
  w.colors = grown(w.colors, n * 4);
  w.indices = grown(w.indices, n * 3);
  w.cap = n;
}

var A = [0, 0, 0],
  B = [0, 0, 0],
  D = [0, 0, 0];

// the way from point i to point j of pts, unit, into out; its length
function way(pts, i, j, out) {
  var x = pts[j * 3] - pts[i * 3],
    y = pts[j * 3 + 1] - pts[i * 3 + 1],
    z = pts[j * 3 + 2] - pts[i * 3 + 2],
    l = Math.sqrt(x * x + y * y + z * z);

  if (l > 0) {
    out[0] = x / l;
    out[1] = y / l;
    out[2] = z / l;
  } else out[0] = out[1] = out[2] = 0;

  return l;
}

// across a line going d on a surface whose normal is (nx, ny, nz): d x n,
// unit, into out; false where the line runs along the normal
function acrossOf(d, nx, ny, nz, out) {
  var x = d[1] * nz - d[2] * ny,
    y = d[2] * nx - d[0] * nz,
    z = d[0] * ny - d[1] * nx,
    l = Math.sqrt(x * x + y * y + z * z);

  if (l < THIN) return false;
  out[0] = x / l;
  out[1] = y / l;
  out[2] = z / l;

  return true;
}

/**
 * One line through pts (x, y, z a point, n of them; closed: back to the
 * first) added to w. normals: the surface's at each point (x, y, z a
 * point, unit), or null for straight up (y). style: STYLE's fields.
 * How many vertices it took.
 */
export function stroke(w, pts, n, closed, normals, style) {
  if (n < 2) return 0;

  var m = closed ? n + 1 : n,
    v0 = w.v,
    along = 0,
    // the last way across there was, for a stretch with none of its own
    lx = 1,
    ly = 0,
    lz = 0;

  room(w, m * 2);
  for (var j = 0; j < m; j++) {
    var i = j % n,
      prev = closed ? (i + n - 1) % n : Math.max(0, i - 1),
      next = closed ? (i + 1) % n : Math.min(n - 1, i + 1),
      nx = normals === null ? 0 : normals[i * 3],
      ny = normals === null ? 1 : normals[i * 3 + 1],
      nz = normals === null ? 0 : normals[i * 3 + 2],
      hasIn = false,
      hasOut = false,
      x,
      y,
      z,
      k = 1;

    if (prev !== i && way(pts, prev, i, D) > 0)
      hasIn = acrossOf(D, nx, ny, nz, A);
    if (next !== i && way(pts, i, next, D) > 0)
      hasOut = acrossOf(D, nx, ny, nz, B);
    if (hasIn && hasOut) {
      x = A[0] + B[0];
      y = A[1] + B[1];
      z = A[2] + B[2];

      var l = Math.sqrt(x * x + y * y + z * z);

      if (l < 1e-6) {
        // doubling back: square to the way out
        x = B[0];
        y = B[1];
        z = B[2];
      } else {
        x /= l;
        y /= l;
        z /= l;
        k = Math.min(MITRE, 1 / (x * B[0] + y * B[1] + z * B[2]));
      }
    } else if (hasIn || hasOut) {
      var one = hasIn ? A : B;

      x = one[0];
      y = one[1];
      z = one[2];
    } else {
      x = lx;
      y = ly;
      z = lz;
    }
    lx = x;
    ly = y;
    lz = z;
    if (j > 0) along += way(pts, (j - 1) % n, i, D);

    for (var s = 0; s < 2; s++) {
      var v = w.v++,
        sign = s === 0 ? 1 : -1;

      w.positions[v * 3] = pts[i * 3];
      w.positions[v * 3 + 1] = pts[i * 3 + 1];
      w.positions[v * 3 + 2] = pts[i * 3 + 2];
      w.across[v * 3] = x * k * sign;
      w.across[v * 3 + 1] = y * k * sign;
      w.across[v * 3 + 2] = z * k * sign;
      w.normals[v * 3] = nx;
      w.normals[v * 3 + 1] = ny;
      w.normals[v * 3 + 2] = nz;
      w.params[v * 4] = along;
      w.params[v * 4 + 1] = style.width;
      w.params[v * 4 + 2] = style.on;
      w.params[v * 4 + 3] = style.period;
      w.colors[v * 4] = style.r;
      w.colors[v * 4 + 1] = style.g;
      w.colors[v * 4 + 2] = style.b;
      w.colors[v * 4 + 3] = style.a;
    }
    if (j > 0) {
      var a = w.v - 4;

      w.indices[w.i++] = a;
      w.indices[w.i++] = a + 1;
      w.indices[w.i++] = a + 2;
      w.indices[w.i++] = a + 1;
      w.indices[w.i++] = a + 3;
      w.indices[w.i++] = a + 2;
    }
  }

  return w.v - v0;
}

/**
 * How much of a dash's period shows at `along` (1 on, 0 off): on for the
 * first `on` of every `period`; a period of 0 is a solid line. What the
 * fragment shader does, as numbers.
 */
export function dashed(along, on, period) {
  if (!(period > 0)) return 1;

  return along - Math.floor(along / period) * period < on ? 1 : 0;
}
