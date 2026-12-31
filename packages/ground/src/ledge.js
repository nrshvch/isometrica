/**
 * The ground's top round tiles on corners of their own (Ground#ownAt: pulled
 * by hand, a step's difference or a wall between any two), where the skin has
 * one vertex for heights that differ: their tops exact, their walls carved as
 * the skin's (carve.js).
 *
 * It takes a surface at a time: the tops and the walls that end on one, from
 * the open air. A floor, a ceiling and a wall under the ground stay the
 * skin's, and a way in stays open in a wall here.
 *
 * All walls that end on the line over a grid point take their vertices from
 * the one list of that line, so they meet with no gap. Theirs are the lines
 * at the corners of such tiles: a top with a corner on one, a wall with an end
 * on one, is drawn here and left out of the skin; at its other lines, and
 * where a tunnel comes to one of its own, it takes the skin's own vertices. A
 * wall is drawn by the chunk of the first of its two tiles.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import { STEP, splitBC } from "./spans.js";
import { carve } from "./carve.js";

// steps in a storey, a tile's height; a wall's vertices are a storey apart
var STOREY = 4,
  WIDE = 65537,
  NEAR = 1e-4,
  LAST = 0xffff;

/**
 * @param {Object} o
 *   ground (store.js), seed (its rock's), x0, y0, w, h: the chunk;
 *   built(x, y): whether something stands on a tile's top
 */
export function Ledges(o) {
  this.o = o;
  // the grid points at the corners of tiles on corners of their own, in the
  // chunk and on its edges, by z * WIDE + x
  this.points = new Set();
  // and those a tile off them at the most: what is drawn here ends on them
  this.ends = new Set();
  this.past = new Set();
  this.tiles = new Map();
  this.lines = new Map();
  // the skin's vertices on the lines round them: [height, x, z, the line's
  // number], as all here are
  this.met = new Map();
  // and how high it has a surface there, where there are more than the tops
  this.notes = new Map();
  // where along a side two surfaces cross, by the side (sideOf)
  this.cuts = new Map();
  // and a line of ours by the tops alone
  this.tops = new Map();
  if (o.ground.own.keys === 0 && o.ground.lean.keys === 0) return;
  // (a chunk beside it knows of them as well: a line is the same there)
  for (var j = -3; j <= o.h + 2; j++)
    for (var i = -3; i <= o.w + 2; i++)
      if (this.own(i, j))
        for (var n = 0; n < 36; n++) {
          var x = (n % 6) - 2,
            z = Math.floor(n / 6) - 2,
            key = (j + z) * WIDE + i + x,
            far = Math.max(-x, x - 1, -z, z - 1);

          this.past.add(key);
          if (far < 2) this.ends.add(key);
          if (far < 1 && i >= -1 && j >= -1 && i <= o.w && j <= o.h)
            this.points.add(key);
        }
}

/**
 * How far a ball may have line i, k stand off its place, quarters of a tile:
 * not at all where the ledges draw to it, and less than a tile beside that.
 */
Ledges.prototype.room = function (i, k) {
  var key = k * WIDE + i;

  return this.ends.has(key) ? 0 : this.past.has(key) ? 3 : 4;
};

var four = [0, 0, 0, 0];

// whether the chunk's tile i, j is on corners of its own, up to its top
Ledges.prototype.own = function (i, j) {
  if (!this.o.ground.ownAt(this.o.x0 + i, this.o.y0 + j, four)) return false;

  var c = this.column(i, j);

  return !c.dug[c.dug.length - 1];
};

/** Whether a top or a wall over i0..i1, k0..k1 of its lines is not the skin's. */
Ledges.prototype.has = function (i0, i1, k0, k1) {
  var p = this.points;

  return (
    p.has(k0 * WIDE + i0) ||
    p.has(k0 * WIDE + i1) ||
    p.has(k1 * WIDE + i0) ||
    p.has(k1 * WIDE + i1)
  );
};

/** A vertex of the skin on a line (k * WIDE + i), at height y, stood at x, z. */
Ledges.prototype.meet = function (line, y, x, z) {
  put(this.met, line, [y, x, z, line]);
};

/** Surface e of the tile q round a line is at height y in the skin. */
Ledges.prototype.note = function (line, q, e, y) {
  put(this.notes, line, [q, e, y]);
};

function put(map, key, what) {
  var list = map.get(key);

  if (list === undefined) map.set(key, [what]);
  else list.push(what);
}

/** Tile i, j's surfaces from below (Ground#columnAt), kept. */
Ledges.prototype.column = function (i, j) {
  var key = j * WIDE + i,
    c = this.tiles.get(key);

  if (c === undefined) {
    c = this.o.ground.columnAt(
      Math.max(0, Math.min(LAST, this.o.x0 + i)),
      Math.max(0, Math.min(LAST, this.o.y0 + j)),
    );
    this.tiles.set(key, c);
  }

  return c;
};

/** The corners, and the middle, of its top, steps. */
Ledges.prototype.corners = function (i, j) {
  var at = this.column(i, j).at;

  return at[at.length - 1];
};

// the four tiles round line i, k: -x -z, +x -z, -x +z, +x +z
Ledges.prototype.round = function (i, k, q) {
  return this.column(i - 1 + (q & 1), k - 1 + (q >> 1));
};

/** Whether a line that is drawn to here has more than the tops by it. */
Ledges.prototype.deep = function (i, k) {
  return this.ends.has(k * WIDE + i) && this.under(i, k);
};

Ledges.prototype.under = function (i, k) {
  for (var q = 0; q < 4; q++)
    if (this.round(i, k, q).dug.length > 1 || this.round(i, k, q).dug[0])
      return true;

  return false;
};

// how high surface e of tile q round line i, k is there, tiles: as the skin
// has it - of two so near that one vertex is both, that one's - but for a top
// at a line of ours
Ledges.prototype.height = function (i, k, q, e) {
  var at = this.round(i, k, q).at,
    said = this.notes.get(k * WIDE + i);

  if (said && (e < at.length - 1 || !this.points.has(k * WIDE + i)))
    for (var n = 0; n < said.length; n++)
      if (said[n][0] === q && said[n][1] === e) return said[n][2];

  return at[e][3 - q] * STEP;
};

// the vertices on line i, k, from below: [height, x, z], tiles
Ledges.prototype.line = function (i, k) {
  var key = k * WIDE + i,
    out = this.lines.get(key);

  if (out !== undefined) return out;
  if (!this.points.has(key))
    out = this.notes.has(key)
      ? this.chain(key)
      : (this.met.get(key) || []).sort((a, b) => a[0] - b[0]);
  else if (this.deep(i, k)) out = this.shared(i, k);
  else out = this.alone(i, k);
  this.lines.set(key, out);

  return out;
};

Ledges.prototype.alone = function (i, k) {
  var key = k * WIDE + i,
    kept = this.tops.get(key);

  if (kept !== undefined) return kept;

  var self = this,
    out = [],
    hs = [0, 1, 2, 3]
      .map((q) => self.corners(i - 1 + (q & 1), k - 1 + (q >> 1))[3 - q])
      .sort((a, b) => a - b),
    straight = this.stands(i, k);

  hs.forEach(function (h, n) {
    if (n > 0 && h === hs[n - 1]) return;
    if (n > 0)
      storeys(hs[n - 1], h, function (m) {
        out.push(self.point(i, k, m, Math.min(m - hs[n - 1], h - m), straight));
      });
    out.push(self.point(i, k, h, 0, straight));
  });
  this.tops.set(key, out);

  return out;
};

/**
 * Where a line of ours is at height y by the tops alone: [height, x, z]; null:
 * they have no vertex there.
 */
Ledges.prototype.above = function (i, k, y) {
  return this.alone(i, k).find((v) => Math.abs(v[0] - y) <= NEAR) || null;
};

// the storeys between two heights, half of one clear of both ends, steps
function storeys(from, to, each) {
  for (
    var m = Math.ceil((from + STOREY / 2) / STOREY) * STOREY;
    m <= to - STOREY / 2;
    m += STOREY
  )
    each(m);
}

Ledges.prototype.point = function (i, k, h, clear, straight) {
  var by = straight ? null : this.carved(i, k, h, clear);

  return [h * STEP, i + (by ? by[0] : 0), k + (by ? by[1] : 0), k * WIDE + i];
};

// a line a tunnel comes to: the skin's vertices, for its floor, its ceiling and
// its walls end on them, and the tops' own
Ledges.prototype.shared = function (i, k) {
  var self = this,
    chain = this.chain(k * WIDE + i),
    out = chain.slice();

  for (var q = 0; q < 4; q++)
    for (var e = 0, at = this.round(i, k, q).at; e < at.length; e++)
      add(this.height(i, k, q, e));
  // (and what they have between them, but in a tunnel's air)
  this.alone(i, k).forEach(function (v) {
    for (q = 0; q < 4; q++)
      for (e = 0; e < self.round(i, k, q).at.length - 1; e += 2)
        if (
          v[0] > self.height(i, k, q, e) - NEAR &&
          v[0] < self.height(i, k, q, e + 1) + NEAR
        )
          return;
    if (!out.some((o) => Math.abs(o[0] - v[0]) <= NEAR)) out.push(v);
  });

  return out.sort((a, b) => a[0] - b[0]);

  function add(h) {
    if (out.some((v) => Math.abs(v[0] - h) <= NEAR)) return;
    // where the skin's own line is at that height
    for (var n = 1; n < chain.length; n++) {
      var a = chain[n - 1],
        b = chain[n];

      if (a[0] > h || b[0] < h) continue;

      var top = self.above(i, k, h);

      if (top !== null) return out.push(top);

      var t = (h - a[0]) / (b[0] - a[0]);

      out.push([h, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2]), a[3]]);

      return;
    }
    out.push(self.point(i, k, h / STEP, 0, self.stands(i, k)));
  }
};

// the skin's vertices on a line from below, one a height
Ledges.prototype.chain = function (line) {
  return (this.met.get(line) || [])
    .sort((a, b) => a[0] - b[0])
    .filter((v, n, all) => n === 0 || v[0] - all[n - 1][0] > NEAR);
};

/**
 * What a line that is drawn to here has between two heights, from the first to
 * the second, where a tunnel comes to it: whoever goes along it goes by all of
 * them.
 */
Ledges.prototype.between = function (line, from, to) {
  if (!this.notes.has(line)) return [];

  var k = Math.floor((line + 1) / WIDE),
    lo = Math.min(from, to) + NEAR,
    hi = Math.max(from, to) - NEAR,
    out = this.line(line - k * WIDE, k).filter((v) => v[0] > lo && v[0] < hi);

  return from < to ? out : out.reverse();
};

/**
 * Whether line i, k is as it is, all the way up: two tiles' edges cross on a
 * side from it. The two meet in a point then, if nothing moves their ends.
 */
Ledges.prototype.stands = function (i, k) {
  for (var s = 0; s < 4; s++) if (this.crosses(i, k, s)) return true;

  return false;
};

/** And for a line of the skin's: whether they do where a tunnel comes to. */
Ledges.prototype.straight = function (i, k) {
  if (!this.ends.has(k * WIDE + i)) return false;

  var here = this.under(i, k);

  for (var s = 0; s < 4; s++)
    if (
      this.crosses(i, k, s) &&
      (here || this.under(i + [-1, 0, 1, 0][s], k + [0, -1, 0, 1][s]))
    )
      return true;

  return false;
};

// whether two tiles' edges cross on the side from line i, k along -x, -z, +x or
// +z
Ledges.prototype.crosses = function (i, k, s) {
  var along = s % 2 === 0,
    x = i - (s === 0 ? 1 : 0),
    z = k - (s === 1 ? 1 : 0),
    a = this.column(along ? x : i - 1, along ? k - 1 : z).at,
    b = this.column(x, z).at;

  for (var n = 0; n < a.length; n++)
    for (var m = 0; m < b.length; m++) {
      var d = along ? a[n][2] - b[m][0] : a[n][1] - b[m][0],
        e = along ? a[n][3] - b[m][1] : a[n][3] - b[m][2];

      if (d * e < 0) return true;
    }

  return false;
};

/** The side between two lines side by side, by their numbers; -1: they are not. */
export function sideOf(a, b) {
  var by = Math.abs(a - b);

  return by === 1 || by === WIDE ? Math.min(a, b) * 2 + (by === 1 ? 0 : 1) : -1;
}

/**
 * Where along the sides that are drawn to here two surfaces cross, by a tunnel:
 * every triangle on such a side is cut there (mesh), so all meet in a point.
 * Once the skin's vertices are known. Whether there is a tunnel by any.
 */
Ledges.prototype.cross = function () {
  if (this.notes.size === 0) return false;
  for (var j = -1; j < this.o.h; j++)
    for (var i = -1; i < this.o.w; i++) {
      if (j >= 0) this.crossing([i + 1, j], [i + 1, j + 1], i, j, i + 1, j);
      if (i >= 0) this.crossing([i, j + 1], [i + 1, j + 1], i, j, i, j + 1);
    }

  return true;
};

Ledges.prototype.crossing = function (from, to, i, j, ni, nj) {
  if (!this.has(from[0], to[0], from[1], to[1])) return;
  if (!this.deep(from[0], from[1]) && !this.deep(to[0], to[1])) return;

  var self = this,
    at = [];

  function all(x, y) {
    return self.column(x, y).at.map((_, e) => self.atEnds(from, to, x, y, e));
  }

  all(i, j).forEach(function (a) {
    all(ni, nj).forEach(function (b) {
      var d = a[0] - b[0],
        e = a[1] - b[1];

      if (d * e < 0) at.push(d / (d - e));
    });
  });
  at = at
    .sort((a, b) => a - b)
    .filter((t, n) => n === 0 || t - at[n - 1] > 1e-6);
  if (at.length > 0)
    this.cuts.set(sideOf(from[1] * WIDE + from[0], to[1] * WIDE + to[0]), at);
};

// how far in line i, k goes at h steps, clear of its wall's ends by so many: by
// the tops round it, as if nothing were dug under them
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
      var m = this.corners(i - 1 + (q & 1), k - 1 + (q >> 1))[4];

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
      return self.corners(i - 1 + a, k - 1 + b)[4] >= at;
    },
    function () {
      return rock.every(function (is, q) {
        return is
          ? tops[q] > h + STOREY
          : self
              .corners(i - 1 + (q & 1), k - 1 + (q >> 1))
              .slice(0, 4)
              .every((c) => c === h);
      });
    },
  );
};

// where on line i, k the ground at height y is, by its place in it
Ledges.prototype.nearest = function (i, k, y) {
  var list = this.line(i, k),
    best = 0;

  for (var n = 1; n < list.length; n++)
    if (Math.abs(list[n][0] - y) < Math.abs(list[best][0] - y)) best = n;

  return best;
};

/**
 * All of it that is this chunk's, a triangle at a time:
 *
 * @param {function(number[][], ?number[], boolean)} top a tile's: three
 *        vertices [height, x, z], anticlockwise from above; the ground's slope
 *        at each, along x and z by turns, or null: it breaks there; whether it
 *        is dug or heaped
 * @param {function(number[][], ?number[])} wall a wall's, anticlockwise from
 *        the air; where one of the two is dug or heaped there, the tile whose
 *        rock it is and the one whose air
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
    column = this.column(i, j),
    c = this.corners(i, j),
    at = [0, 1, 2, 3].map(function (q) {
      var x = i + (q & 1),
        z = j + (q >> 1);

      return self.line(x, z)[
        self.nearest(x, z, self.height(x, z, 3 - q, column.at.length - 1))
      ];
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
      column.dug[column.dug.length - 1],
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
  if (
    this.column(i, j).at.length + this.column(ni, nj).at.length > 2 ||
    this.cuts.has(sideOf(from[1] * WIDE + from[0], to[1] * WIDE + to[0]))
  )
    return this.pieces(from, to, [i, j], [ni, nj], put);

  // how high each is at the ends, and by how much the first is the higher
  var a = this.atEnds(from, to, i, j, 0),
    b = this.atEnds(from, to, ni, nj, 0),
    da = a[0] - b[0],
    db = a[1] - b[1];

  if (da === 0 && db === 0) return;

  var left = this.part(from, b[0], a[0]),
    right = this.part(to, b[1], a[1]);

  if (left.length === 0 || right.length === 0) return;
  if (da * db >= 0) return strip(left, right, da + db > 0, put, null);

  // the edges cross: a wall this way and one that way
  var t = da / (da - db),
    m = [
      [
        a[0] + (a[1] - a[0]) * t,
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        from[1] * WIDE + from[0],
      ],
    ];

  strip(left, m, da > 0, put, null);
  strip(m, right, db > 0, put, null);
};

// how high surface e of tile i, j is at a side's two ends, tiles
Ledges.prototype.atEnds = function (from, to, i, j, e) {
  return [
    this.height(from[0], from[1], i - from[0] + 1 + 2 * (j - from[1] + 1), e),
    this.height(to[0], to[1], i - to[0] + 1 + 2 * (j - to[1] + 1), e),
  ];
};

/**
 * Whether the wall where tile a's rock under its surface e meets tile b's air
 * over its surface f ends on a top - the open air's do, and one on whose edge a
 * way in ends - and so is this's: the skin's it is under the ground.
 * from, to: the side's ends, grid points of the chunk.
 */
Ledges.prototype.takes = function (a, e, b, f, from, to, turned) {
  var rock = this.column(a[0], a[1]).at,
    air = this.column(b[0], b[1]).at;

  if (f === air.length - 1) return true;
  // (its bounds the other way round at both ends, though not in the middles
  // the field goes by: it is what is between the same two, seen from the other
  // side, and goes where that goes)
  if (!turned) {
    if (
      e > 0 &&
      past(
        this.atEnds(from, to, a[0], a[1], e - 1),
        this.atEnds(from, to, b[0], b[1], f + 1),
      )
    )
      return this.takes(b, f + 2, a, e - 2, from, to, true);
    if (
      past(
        this.atEnds(from, to, b[0], b[1], f),
        this.atEnds(from, to, a[0], a[1], e),
      )
    )
      return this.takes(b, f, a, e, from, to, true);
  }
  if (e < rock.length - 1) return false;
  // (in its middle, or at an end: it may slant past the ceiling)
  if (rock[e][4] < air[f + 1][4]) return true;

  return [from, to].some(function (p) {
    return (
      rock[e][p[0] - a[0] + 2 * (p[1] - a[1])] <
      air[f + 1][p[0] - b[0] + 2 * (p[1] - b[1])]
    );
  });
};

// whether an edge is over another at one end at least, and under it at none
function past(a, b) {
  return a[0] >= b[0] && a[1] >= b[1] && a[0] + a[1] > b[0] + b[1];
}

// the walls between two tiles of which one has more than a top: each layer of
// rock of one by each stretch of air of the other
Ledges.prototype.pieces = function (from, to, a, b, put) {
  var self = this,
    // (a side's first line is the lower one: ours may be the other)
    ends0 = from[1] * WIDE + from[0],
    ends1 = to[1] * WIDE + to[0],
    at = [0].concat(
      (this.cuts.get(sideOf(ends0, ends1)) || [])
        .map((t) => (ends0 < ends1 ? t : 1 - t))
        .sort((t, u) => t - u),
      1,
    );

  [
    [a, b, true],
    [b, a, false],
  ].forEach(function (s) {
    var rock = self.column(s[0][0], s[0][1]).at,
      air = self.column(s[1][0], s[1][1]).at;

    for (var e = 0; e < rock.length; e += 2)
      for (var f = 0; f < air.length; f += 2)
        if (self.takes(s[0], e, s[1], f, from, to)) piece(s, e, f, rock, air);
  });

  function ends(t, e) {
    return self.atEnds(from, to, t[0], t[1], e);
  }

  function piece(s, e, f, rock, air) {
    var lows = [ends(s[1], f)],
      highs = [ends(s[0], e)],
      // (between two tops nobody dug or heaped it is as any wall)
      tiles =
        self.column(s[0][0], s[0][1]).dug[e] ||
        self.column(s[1][0], s[1][1]).dug[f]
          ? [s[0], s[1]]
          : null;

    if (e > 0) lows.push(ends(s[0], e - 1));
    if (f < air.length - 1) highs.push(ends(s[1], f + 1));
    for (var n = 1; n < at.length; n++) {
      if (span((at[n - 1] + at[n]) / 2) === null) continue;
      strip(side(at[n - 1]), side(at[n]), s[2], put, tiles);
    }

    function span(t) {
      var lo = Math.max.apply(
          null,
          lows.map((p) => p[0] + (p[1] - p[0]) * t),
        ),
        hi = Math.min.apply(
          null,
          highs.map((p) => p[0] + (p[1] - p[0]) * t),
        );

      return hi - lo > NEAR ? [lo, hi] : null;
    }

    function side(t) {
      var lo = Math.max.apply(
          null,
          lows.map((p) => p[0] + (p[1] - p[0]) * t),
        ),
        hi = Math.max(
          lo,
          Math.min.apply(
            null,
            highs.map((p) => p[0] + (p[1] - p[0]) * t),
          ),
        );

      if (t === 0) return self.part(from, lo, hi);
      if (t === 1) return self.part(to, lo, hi);

      return [lo, hi].map((y) => [
        y,
        from[0] + (to[0] - from[0]) * t,
        from[1] + (to[1] - from[1]) * t,
        ends0,
        // (between the two lines, on neither)
        true,
      ]);
    }
  }
};

// the vertices of a line between two heights
Ledges.prototype.part = function (at, y0, y1) {
  var a = this.nearest(at[0], at[1], y0),
    b = this.nearest(at[0], at[1], y1);

  return this.line(at[0], at[1]).slice(Math.min(a, b), Math.max(a, b) + 1);
};

// a wall between two lines' vertices, each from below: the lower of the two
// next goes on. out: it looks out of its tile, over the side
function strip(left, right, out, put, tiles) {
  if (left.length === 0 || right.length === 0) return;
  for (var i = 0, j = 0; i < left.length - 1 || j < right.length - 1;) {
    var up =
        j === right.length - 1 ||
        (i < left.length - 1 && left[i + 1][0] <= right[j + 1][0]),
      t = [left[i], right[j], up ? left[++i] : right[++j]];

    if (far(t[0], t[1]) && far(t[1], t[2]) && far(t[2], t[0]))
      put(out ? t : [t[0], t[2], t[1]], tiles);
  }
}

function far(a, b) {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > NEAR
  );
}
