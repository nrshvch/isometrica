/**
 * The ground round tiles on corners of their own (Terrain#ownCorners: pulled by
 * hand, a step's difference or a wall between any two), in a chunk whose rest is the
 * cliffs' skin (solidmesh): their tops exact, their walls carved as the
 * cliffs' (carve).
 *
 * All walls that end on the line over a grid point take their vertices from
 * the one list of that line, so they meet with no gap. Theirs are the lines
 * at the corners of such tiles: a top with a corner on one, a wall with an end
 * on one, is drawn here and left out of the skin; at its other lines it takes
 * the skin's own vertices. A wall is drawn by the chunk of the first of its
 * two tiles.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import Terrain from "../core/terrain";
import { STEP } from "../terragen/solid";
import { carve } from "./carve";

// steps in a storey, a tile's height; a wall's vertices are a storey apart
var STOREY = 4,
  WIDE = 65537,
  NEAR = 1e-4;

/**
 * @param {Object} o
 *   terrain, seed (its rock's), x0, y0, w, h: the chunk;
 *   straight(x, z): whether the cliffs go straight at a grid point;
 *   built(x, z): whether something stands on a tile
 */
export function Ledges(o) {
  this.o = o;
  // the grid points at the corners of tiles on corners of their own, in the
  // chunk and on its edges, by z * WIDE + x
  this.points = new Set();
  this.tiles = new Map();
  this.lines = new Map();
  // the skin's vertices on the lines round them: [height, x, z]
  this.met = new Map();
  if (!o.terrain.hasOwn()) return;
  for (var j = -1; j <= o.h; j++)
    for (var i = -1; i <= o.w; i++)
      if (this.own(i, j))
        for (var q = 0; q < 4; q++)
          this.points.add((j + (q >> 1)) * WIDE + i + (q & 1));
}

// whether the chunk's tile i, j is on corners of its own
Ledges.prototype.own = function (i, j) {
  var x = this.o.x0 + i,
    y = this.o.y0 + j;

  return (
    this.o.terrain.hasOwn() &&
    x >= 0 &&
    y >= 0 &&
    x <= 0xffff &&
    y <= 0xffff &&
    this.o.terrain.ownCorners(Terrain.convertToIndex(x, y)) !== null
  );
};

/** Whether what the skin has over i0..i1, k0..k1 of its lines is not its. */
Ledges.prototype.has = function (i0, i1, k0, k1) {
  var p = this.points;

  return (
    p.has(k0 * WIDE + i0) ||
    p.has(k0 * WIDE + i1) ||
    p.has(k1 * WIDE + i0) ||
    p.has(k1 * WIDE + i1)
  );
};

/** A vertex of the skin on line i, k, at height y, stood at x, z. */
Ledges.prototype.meet = function (i, k, y, x, z) {
  var key = k * WIDE + i,
    list = this.met.get(key);

  if (list === undefined) this.met.set(key, (list = []));
  list.push([y, x, z]);
};

// the corners of tile i, j, steps, kept
Ledges.prototype.corners = function (i, j) {
  var key = j * WIDE + i,
    c = this.tiles.get(key);

  if (c === undefined) {
    var x = Math.max(0, Math.min(0xffff, this.o.x0 + i)),
      y = Math.max(0, Math.min(0xffff, this.o.y0 + j));

    c = this.o.terrain.tileCorners(Terrain.convertToIndex(x, y), [0, 0, 0, 0]);
    this.tiles.set(key, c);
  }

  return c;
};

// how high the middle of tile i, j is, steps
Ledges.prototype.middle = function (i, j) {
  var c = this.corners(i, j);

  return splitBC(c) ? (c[1] + c[2]) / 2 : (c[0] + c[3]) / 2;
};

// the vertices on line i, k, from below: [height, x, z], tiles
Ledges.prototype.line = function (i, k) {
  var key = k * WIDE + i,
    out = this.lines.get(key),
    self = this;

  if (out !== undefined) return out;
  if (!this.points.has(key)) {
    out = (this.met.get(key) || []).sort((a, b) => a[0] - b[0]);
    this.lines.set(key, out);

    return out;
  }

  var hs = [0, 1, 2, 3]
      .map((q) => self.corners(i - 1 + (q & 1), k - 1 + (q >> 1))[3 - q])
      .sort((a, b) => a - b),
    straight = this.stands(i, k, hs);

  out = [];
  hs.forEach(function (h, n) {
    if (n > 0 && h === hs[n - 1]) return;
    // the storeys between, half of one clear of both ends
    if (n > 0)
      for (
        var m = Math.ceil((hs[n - 1] + STOREY / 2) / STOREY) * STOREY;
        m <= h - STOREY / 2;
        m += STOREY
      )
        put(m, Math.min(m - hs[n - 1], h - m));
    put(h, 0);
  });
  this.lines.set(key, out);

  return out;

  function put(h, clear) {
    var by = straight ? null : self.carved(i, k, h, clear);

    out.push([h * STEP, i + (by ? by[0] : 0), k + (by ? by[1] : 0)]);
  }
};

// whether line i, k is as it is, all the way up: a way into the rock ends
// there, or two tiles' edges cross on a side from it
Ledges.prototype.stands = function (i, k) {
  if (this.o.straight(i, k)) return true;
  for (var s = 0; s < 4; s++) {
    // from the line along -x, -z, +x, +z: the side of the tile before it
    var along = s % 2 === 0,
      x = i - (s === 0 ? 1 : 0),
      z = k - (s === 1 ? 1 : 0),
      a = this.corners(along ? x : i - 1, along ? k - 1 : z),
      b = this.corners(x, z),
      d = along ? a[2] - b[0] : a[1] - b[0],
      e = along ? a[3] - b[1] : a[3] - b[2];

    if (d * e < 0) return true;
  }

  return false;
};

// how far in line i, k goes at h steps, clear of its wall's ends by so many
Ledges.prototype.carved = function (i, k, h, clear) {
  var self = this,
    o = this.o,
    rock = [],
    tops = [],
    brow = -1,
    q;

  for (q = 0; q < 4; q++) {
    tops[q] = this.corners(i - 1 + (q & 1), k - 1 + (q >> 1))[3 - q];
    rock[q] = tops[q] > h;
  }
  for (q = 0; q < 4; q++)
    if (tops[q] === h && tops.every((t, n) => n === q || t <= h - STOREY))
      brow = q;
  if (brow >= 0) rock[brow] = true;
  // (the sea comes up to the tiles' line; whole under and by what is built)
  if (h < 2 && Math.min.apply(null, tops) <= 0) return null;
  for (q = 0; q < 4; q++)
    if (o.built(o.x0 + i - 1 + (q & 1), o.y0 + k - 1 + (q >> 1))) {
      var m = this.middle(i - 1 + (q & 1), k - 1 + (q >> 1));

      if (rock[q] || (h > m - STOREY && h < m + 1.5 * STOREY)) return null;
    }

  // where to look how thick it is: under the brow
  var at = brow < 0 ? h + 1 : h;

  return carve(
    o.seed,
    o.x0 + i,
    o.y0 + k,
    h * STEP,
    rock,
    brow,
    clear * STEP,
    function (a, b) {
      return self.middle(i - 1 + a, k - 1 + b) >= at;
    },
    function () {
      return rock.every(function (is, q) {
        return is
          ? tops[q] > h + STOREY
          : self
              .corners(i - 1 + (q & 1), k - 1 + (q >> 1))
              .every((c) => c === h);
      });
    },
  );
};

// where on line i, k the ground at h steps is, by its place in it
Ledges.prototype.nearest = function (i, k, h) {
  var list = this.line(i, k),
    best = 0;

  for (var n = 1; n < list.length; n++)
    if (Math.abs(list[n][0] - h * STEP) < Math.abs(list[best][0] - h * STEP))
      best = n;

  return best;
};

/**
 * All of it that is this chunk's, a triangle at a time:
 *
 * @param {function(number[][], ?number[])} top a tile's: three vertices
 *        [height, x, z], anticlockwise from above; the ground's slope at each,
 *        along x and z by turns, or null: it breaks there
 * @param {function(number[][])} wall a wall's, anticlockwise from the air
 */
Ledges.prototype.draw = function (top, wall) {
  if (this.points.size === 0) return;
  for (var j = 0; j < this.o.h; j++)
    for (var i = 0; i < this.o.w; i++) {
      if (this.has(i, i + 1, j, j + 1)) this.top(i, j, top);
      if (this.has(i + 1, i + 1, j, j + 1))
        this.wall([i + 1, j + 1], [i + 1, j], i, j, i + 1, j, wall);
      if (this.has(i, i + 1, j + 1, j + 1))
        this.wall([i, j + 1], [i + 1, j + 1], i, j, i, j + 1, wall);
    }
};

Ledges.prototype.top = function (i, j, put) {
  var self = this,
    c = this.corners(i, j),
    at = [0, 1, 2, 3].map(function (q) {
      var x = i + (q & 1),
        z = j + (q >> 1);

      return self.line(x, z)[self.nearest(x, z, c[q])];
    }),
    slopes = [0, 1, 2, 3].map(function (q) {
      return self.slopeAt(i + (q & 1), j + (q >> 1), c[q]);
    });

  (splitBC(c)
    ? [
        [0, 2, 1],
        [3, 1, 2],
      ]
    : [
        [0, 2, 3],
        [0, 3, 1],
      ]
  ).forEach(function (t) {
    if (!t.every((q) => at[q])) return;
    put(
      t.map((q) => at[q]),
      t.every((q) => slopes[q] !== null) ? t.flatMap((q) => slopes[q]) : null,
    );
  });
};

// the slope of the four tiles where they meet at h, the mean of it, steps a
// tile; null: they do not
Ledges.prototype.slopeAt = function (i, k, h) {
  var sx = 0,
    sz = 0;

  for (var q = 0; q < 4; q++) {
    var c = this.corners(i - 1 + (q & 1), k - 1 + (q >> 1)),
      o = 3 - q;

    if (c[o] !== h) return null;
    sx += (c[o | 1] - c[o & 2]) / 4;
    sz += (c[o | 2] - c[o & 1]) / 4;
  }

  return [sx, sz];
};

// the wall between tile i, j and the one over a side of it, ni, nj, the
// side's ends from the left as seen from over it
Ledges.prototype.wall = function (from, to, i, j, ni, nj, put) {
  var a = this.corners(i, j),
    b = this.corners(ni, nj),
    // the ends as corners of the two
    k = from[0] - i + 2 * (from[1] - j),
    l = to[0] - i + 2 * (to[1] - j),
    kn = from[0] - ni + 2 * (from[1] - nj),
    ln = to[0] - ni + 2 * (to[1] - nj),
    da = a[k] - b[kn],
    db = a[l] - b[ln];

  if (da === 0 && db === 0) return;

  var left = this.part(from, b[kn], a[k]),
    right = this.part(to, b[ln], a[l]);

  if (left.length === 0 || right.length === 0) return;
  if (da * db >= 0) return strip(left, right, da + db > 0, put);

  // the edges cross: a wall this way and one that way
  var t = da / (da - db),
    u = a[k] + (a[l] - a[k]) * t,
    m = [
      [
        u * STEP,
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
      ],
    ];

  strip(left, m, da > 0, put);
  strip(m, right, db > 0, put);
};

// the vertices of a line between two heights, steps
Ledges.prototype.part = function (at, h0, h1) {
  var a = this.nearest(at[0], at[1], h0),
    b = this.nearest(at[0], at[1], h1);

  return this.line(at[0], at[1]).slice(Math.min(a, b), Math.max(a, b) + 1);
};

// a wall between two lines' vertices, each from below: the lower of the two
// next goes on. out: it looks out of its tile, over the side
function strip(left, right, out, put) {
  for (var i = 0, j = 0; i < left.length - 1 || j < right.length - 1;) {
    var up =
        j === right.length - 1 ||
        (i < left.length - 1 && left[i + 1][0] <= right[j + 1][0]),
      t = [left[i], right[j], up ? left[++i] : right[++j]];

    if (far(t[0], t[1]) && far(t[1], t[2]) && far(t[2], t[0]))
      put(out ? t : [t[0], t[2], t[1]]);
  }
}

function far(a, b) {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > NEAR
  );
}

// a tile's two triangles, split as the ground's mesh splits it (shared/mesh)
function splitBC(c) {
  return (
    c[0] + c[3] === c[1] + c[2] || Math.abs(c[0] - c[3]) > Math.abs(c[1] - c[2])
  );
}
