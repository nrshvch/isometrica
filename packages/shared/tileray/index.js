/**
 * A ray cast over ground made of tiles that each own four corner heights -
 * shared/mesh ground()'s model: tile (x, y) spans x..x+1, y..y+1, its top a
 * plane or two triangles split on the diagonal of nearer heights, a wall
 * where a neighbour's corners on the shared edge differ, owned by the tile
 * standing higher there. cast(ray, corners, maxCells, out) finds the first
 * tile the ray meets; corners(x, y, out4) is asked for each tile crossed, in
 * the order (x, y), (x+1, y), (x, y+1), (x+1, y+1). Allocates nothing.
 */

// what cast() leaves in out
export var X = 0,
  Y = 1,
  T = 2,
  FACE = 3;

// what was hit: the tile's top, or a wall of it
export var TOP = 0,
  WALL = 1,
  // castFloors' alone: a ceiling, seen from under it
  CEILING = 2;

// and what castFloors() leaves after those: the side of the tile a wall was
// met over (0 -x, 1 -y, 2 +x, 3 +y; -1 none), the height there, and which
// air the ray was in (Columns id)
export var SIDE = 4,
  HEIGHT = 5,
  AIR = 6;

var P = new Float64Array(4),
  Q = new Float64Array(4);

/**
 * @param {Float64Array|number[]} ray ox, oy, oh, dx, dy, dh - x, y along
 *   the tiles, h in the corners' unit; any length of direction
 * @param {function(number, number, Float64Array): void} corners
 * @param {number} maxCells how many tiles to cross at most
 * @param {Float64Array} out x, y, t (origin + t * direction), face
 * @returns {boolean} whether anything was hit
 */
export function cast(ray, corners, maxCells, out) {
  var ox = ray[0],
    oy = ray[1],
    oh = ray[2],
    dx = ray[3],
    dy = ray[4],
    dh = ray[5],
    x = Math.floor(ox),
    y = Math.floor(oy),
    sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    // t at the next x and y edge, and t a whole tile takes along each
    nextX = dx === 0 ? Infinity : (x + (dx > 0 ? 1 : 0) - ox) / dx,
    nextY = dy === 0 ? Infinity : (y + (dy > 0 ? 1 : 0) - oy) / dy,
    stepX = dx === 0 ? Infinity : Math.abs(1 / dx),
    stepY = dy === 0 ? Infinity : Math.abs(1 / dy),
    t0 = 0,
    t1,
    cur = P,
    next = Q,
    swap;

  corners(x, y, cur);

  for (var n = 0; n < maxCells; n++) {
    t1 = Math.min(nextX, nextY);
    if (top(ray, x, y, cur, t0, t1, out)) return true;
    // straight up or down: no edge ahead
    if (t1 === Infinity) return false;

    // across the nearer edge into the next tile: its wall, if the ray
    // passes under the tile's edge there
    var alongX = nextX <= nextY,
      nx = alongX ? x + sx : x,
      ny = alongX ? y : y + sy;

    corners(nx, ny, next);

    var h = oh + dh * t1,
      // where along the shared edge it crosses, 0..1, and the edge's two
      // heights there: the tile's own and the one ahead
      s = alongX ? oy + dy * t1 - y : ox + dx * t1 - x,
      own = edge(cur, alongX, alongX ? sx > 0 : sy > 0, s),
      ahead = edge(next, alongX, alongX ? sx < 0 : sy < 0, s);

    if (h < ahead && ahead > own) {
      out[X] = nx;
      out[Y] = ny;
      out[T] = t1;
      out[FACE] = WALL;
      return true;
    }

    x = nx;
    y = ny;
    if (alongX) nextX += stepX;
    else nextY += stepY;
    t0 = t1;
    swap = cur;
    cur = next;
    next = swap;
  }

  return false;
}

// a tile's height along one of its edges at s (0..1): the edge at x + 1
// (or y + 1) when far, else at x (or y); c in corner order a, b, c, d
function edge(c, alongX, far, s) {
  if (alongX) return far ? c[1] + (c[3] - c[1]) * s : c[0] + (c[2] - c[0]) * s;

  return far ? c[2] + (c[3] - c[2]) * s : c[0] + (c[1] - c[0]) * s;
}

// whether the ray meets tile (x, y)'s top between t0 and t1: a stretch at a
// time, cut where it crosses the tile's diagonal, each under one plane
function top(ray, x, y, c, t0, t1, out) {
  var a = c[0],
    b = c[1],
    cc = c[2],
    d = c[3],
    u0 = ray[0] - x,
    v0 = ray[1] - y,
    du = ray[3],
    dv = ray[4];

  if (a + d === b + cc)
    return plane(ray, x, y, a, b - a, cc - a, 0, 0, t0, t1, out);

  // split a-d (the line v = u) or b-c (u + v = 1): t where it is crossed
  var ad = Math.abs(a - d) <= Math.abs(b - cc),
    k = ad ? dv - du : du + dv,
    tm = k === 0 ? Infinity : (ad ? u0 - v0 : 1 - u0 - v0) / k,
    split = tm > t0 && tm < t1,
    // the first stretch's middle (a straight drop has no end)
    tc = split ? (t0 + tm) / 2 : t1 === Infinity ? t0 + 1 : (t0 + t1) / 2,
    first = side(ad, u0 + du * tc, v0 + dv * tc);

  if (split)
    return (
      half(ray, x, y, c, ad, first, t0, tm, out) ||
      half(ray, x, y, c, ad, !first, tm, t1, out)
    );

  return half(ray, x, y, c, ad, first, t0, t1, out);
}

// which triangle a point is in: split a-d, the one with v >= u (a, c, d);
// split b-c, the one with u + v <= 1 (a, c, b)
function side(ad, u, v) {
  return ad ? v >= u : u + v <= 1;
}

function half(ray, x, y, c, ad, first, t0, t1, out) {
  var a = c[0],
    b = c[1],
    cc = c[2],
    d = c[3];

  if (ad)
    return first
      ? plane(ray, x, y, a, d - cc, cc - a, 0, 0, t0, t1, out)
      : plane(ray, x, y, a, b - a, d - b, 0, 0, t0, t1, out);

  return first
    ? plane(ray, x, y, a, b - a, cc - a, 0, 0, t0, t1, out)
    : plane(ray, x, y, d, d - cc, d - b, 1, 1, t0, t1, out);
}

// the plane h = p + pu (u - u1) + pv (v - v1) over the tile, met going down
// through it between t0 and t1
function plane(ray, x, y, p, pu, pv, u1, v1, t0, t1, out) {
  var f0 = ray[2] - p - pu * (ray[0] - x - u1) - pv * (ray[1] - y - v1),
    k = ray[5] - pu * ray[3] - pv * ray[4],
    above0 = f0 + k * t0,
    above1 = f0 + k * t1;

  if (above0 < 0 || above1 > 0) return false;

  out[X] = x;
  out[Y] = y;
  out[T] = k === 0 ? t0 : -f0 / k;
  out[FACE] = TOP;
  return true;
}

/**
 * What castFloors asks of a tile: the air over it, one stretch or more, each
 * between a floor and a ceiling (Infinity: the sky) of four corners - filled
 * by the caller's function through clear() and add().
 */
export function Columns() {
  this.n = 0;
  this.floors = [];
  this.ceilings = [];
  this.ids = [];
}

Columns.prototype.clear = function () {
  this.n = 0;
};

/** A stretch of air: its floor's and ceiling's corners (null: the sky). */
Columns.prototype.add = function (id, floor, ceiling) {
  var i = this.n++;

  if (this.floors.length <= i) {
    this.floors.push(new Float64Array(4));
    this.ceilings.push(new Float64Array(4));
  }
  this.ids[i] = id;
  for (var k = 0; k < 4; k++) {
    this.floors[i][k] = floor[k];
    this.ceilings[i][k] = ceiling === null ? Infinity : ceiling[k];
  }
};

var A = new Columns(),
  B = new Columns(),
  UPSIDE = new Float64Array(6),
  OVER = new Float64Array(4);

/**
 * cast() over tiles with more floors than one: caves, tunnels, bridges. The
 * ray goes from air to air over the tiles' edges and stops at the first
 * floor, wall or ceiling. It starts in the highest air there is.
 *
 * @param {function(number, number, Columns): void} columns the air over a tile
 * @param {Float64Array|number[]} out as cast's, and SIDE, HEIGHT, AIR: of a
 *   wall, X and Y are the tile it stands on, AIR what is before it
 */
export function castFloors(ray, columns, maxCells, out) {
  var ox = ray[0],
    oy = ray[1],
    oh = ray[2],
    dx = ray[3],
    dy = ray[4],
    dh = ray[5],
    x = Math.floor(ox),
    y = Math.floor(oy),
    sx = dx > 0 ? 1 : -1,
    sy = dy > 0 ? 1 : -1,
    nextX = dx === 0 ? Infinity : (x + (dx > 0 ? 1 : 0) - ox) / dx,
    nextY = dy === 0 ? Infinity : (y + (dy > 0 ? 1 : 0) - oy) / dy,
    stepX = dx === 0 ? Infinity : Math.abs(1 / dx),
    stepY = dy === 0 ? Infinity : Math.abs(1 / dy),
    t0 = 0,
    cur = A,
    next = B,
    at = 0,
    i,
    k;

  // the same ray upside down: a ceiling is a floor to it
  for (k = 0; k < 6; k++) UPSIDE[k] = k % 3 === 2 ? -ray[k] : ray[k];

  cur.clear();
  columns(x, y, cur);
  if (cur.n === 0) return false;
  for (i = 1; i < cur.n; i++) if (cur.floors[i][0] > cur.floors[at][0]) at = i;

  for (var n = 0; n < maxCells; n++) {
    var t1 = Math.min(nextX, nextY),
      low = cur.floors[at],
      high = cur.ceilings[at];

    out[SIDE] = -1;
    out[AIR] = cur.ids[at];
    if (top(ray, x, y, low, t0, t1, out)) {
      out[HEIGHT] = oh + dh * out[T];
      return true;
    }
    if (high[0] !== Infinity) {
      for (k = 0; k < 4; k++) OVER[k] = -high[k];
      if (top(UPSIDE, x, y, OVER, t0, t1, out)) {
        out[FACE] = CEILING;
        out[HEIGHT] = oh + dh * out[T];
        return true;
      }
    }
    if (t1 === Infinity) return false;

    var alongX = nextX <= nextY,
      far = alongX ? sx > 0 : sy > 0,
      h = oh + dh * t1,
      s = alongX ? oy + dy * t1 - y : ox + dx * t1 - x,
      to = -1;

    x += alongX ? sx : 0;
    y += alongX ? 0 : sy;
    next.clear();
    columns(x, y, next);
    for (i = 0; i < next.n; i++)
      if (
        h >= edge(next.floors[i], alongX, !far, s) - 1e-9 &&
        (next.ceilings[i][0] === Infinity ||
          h <= edge(next.ceilings[i], alongX, !far, s) + 1e-9)
      )
        to = i;

    if (to === -1) {
      out[X] = x;
      out[Y] = y;
      out[T] = t1;
      out[FACE] = WALL;
      out[SIDE] = alongX ? (far ? 0 : 2) : far ? 1 : 3;
      out[HEIGHT] = h;
      return true;
    }
    if (alongX) nextX += stepX;
    else nextY += stepY;
    t0 = t1;
    at = to;

    var swap = cur;

    cur = next;
    next = swap;
  }

  return false;
}
