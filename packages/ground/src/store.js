/**
 * The ground, stored in three axes: a base - the generator's height at a grid
 * point - and every edit of it, sparse, in rows of whole numbers (shared/rows).
 * A tile's column is its top - by grid points where the four tiles round one
 * agree, by corners of its own where they do not, its lean over them - and
 * what is dug under that and heaped over it (spans.js); a steep wall's points
 * may stand off their line (sides). Nothing is kept for ground nobody touched,
 * nor for what came to be as the generator has it again.
 *
 * A tile and a grid point go by the core's number, (y << 16) ^ x. A change is
 * planned, looked at (after) and only then done (apply).
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import { Rows } from "shared/rows";
import { shapeLevelInto } from "./shape.js";
import {
  WIDE,
  boundOf,
  columnOf,
  cut,
  join,
  rowsOf,
  spansOf,
  tidy,
} from "./spans.js";

export var DIG = "dig",
  HEAP = "heap",
  // rock again where the top had it, nothing over that
  FILL = "fill";

var LAST = 0xffff,
  // a tile's edge may rise so many steps, more is a wall (Terrain.MAX_SLOPE)
  SLOPE = 4,
  // how near to what is heaped a line forgets how it stood, steps
  NEAR = 4,
  KINDS = ["points", "own", "lean", "spans", "sides"],
  WIDTHS = [1, 4, 4, WIDE, 4],
  // how high and deep anything of it may be: twice that, a middle in half
  // steps, is still a number of 16 bits
  MOST = 16000,
  // no lean anywhere: under what is made of `plain`, never written
  NONE = Rows(Int16Array, 4),
  one = [0],
  four = [0, 0, 0, 0],
  grid = [0, 0, 0, 0];

/**
 * @param {function(number, number): number} base how high a grid point is,
 *        steps
 * @param {{slope: number}} [options]
 */
export function Ground(base, options) {
  this.base = base;
  this.slope = (options && options.slope) || SLOPE;
  this.points = Rows(Int16Array, 1);
  this.own = Rows(Int16Array, 4);
  this.lean = Rows(Int16Array, 4);
  this.spans = Rows(Int16Array, WIDE);
  // a line's points: [step, along x, along y in quarters of a tile, how far
  // out what moved it is, 1/16 of a tile], by step
  this.sides = Rows(Int16Array, 4);
}

Ground.prototype.most = MOST;

function keyOf(x, y) {
  return y * 65536 + x;
}

/** How high grid point x, y is, steps. */
Ground.prototype.heightAt = function (x, y) {
  x = x < 0 ? 0 : x > LAST ? LAST : x;
  y = y < 0 ? 0 : y > LAST ? LAST : y;

  return this.points.keys > 0 && this.points.read(keyOf(x, y), one) > 0
    ? one[0]
    : this.base(x, y);
};

// a tile's corners by the grid points: broken where an edge rises too much
function gridCorners(self, x, y, out) {
  out[0] = self.heightAt(x, y);
  out[1] = self.heightAt(x + 1, y);
  out[2] = self.heightAt(x, y + 1);
  out[3] = self.heightAt(x + 1, y + 1);

  return broken(out, self.slope);
}

/** Corners as they are drawn: past `slope` a tile keeps to one side. */
// @hot a tile's corners by its grid points, every tile read
export function broken(c, slope) {
  if (
    Math.abs(c[0] - c[1]) > slope ||
    Math.abs(c[0] - c[2]) > slope ||
    Math.abs(c[1] - c[3]) > slope ||
    Math.abs(c[2] - c[3]) > slope
  )
    shapeLevelInto(c, slope, c);

  return c;
}

/** Whether tile x, y has corners of its own, or a lean: into out. */
Ground.prototype.ownAt = function (x, y, out) {
  if (this.own.keys === 0 && this.lean.keys === 0) return false;
  if (x < 0 || y < 0 || x > LAST || y > LAST) return false;

  var key = keyOf(x, y),
    has = this.own.read(key, out) > 0;

  if (this.lean.read(key, four) > 0) {
    if (!has) gridCorners(this, x, y, out);
    for (var k = 0; k < 4; k++) out[k] += four[k];
    has = true;
  }

  return has;
};

/** The corners of tile x, y's top as it was shaped, nothing dug or heaped. */
Ground.prototype.cornersAt = function (x, y, out) {
  return this.ownAt(x, y, out) ? out : gridCorners(this, x, y, out);
};

var rows = [];

function read(self, x, y) {
  var n = self.spans.read(keyOf(x, y), rows);

  return spansOf(rows, n);
}

/**
 * Tile x, y's surfaces from below, rock ending and beginning by turns: {at:
 * [four corners and the middle, steps] each, dug: whether each is dug or
 * heaped; else it is the top}.
 */
Ground.prototype.columnAt = function (x, y) {
  var top = boundOf(this.cornersAt(x, y, [0, 0, 0, 0]));

  return this.spans.count(keyOf(x, y)) === 0
    ? { at: [top], dug: [false] }
    : columnOf(read(this, x, y), top);
};

/**
 * What tile has from below, for whoever asks once: {up: whether it looks up (a
 * floor, the ground), corners, middle, dug}.
 */
Ground.prototype.surfacesOf = function (tile) {
  var c = this.columnAt(tile & LAST, tile >>> 16);

  return c.at.map(function (b, i) {
    return {
      up: i % 2 === 0,
      corners: b.slice(0, 4),
      middle: b[4],
      dug: c.dug[i],
    };
  });
};

/** The air dug under tile, shut in by rock over it, from below: {floor,
 * ceiling: four corners each}. */
Ground.prototype.airOf = function (tile) {
  return spansOf(rows, this.spans.read(tile >>> 0, rows))
    .dug.filter(function (o) {
      return o.hi !== null;
    })
    .map(function (o) {
      return { floor: o.lo.slice(0, 4), ceiling: o.hi.slice(0, 4) };
    });
};

/** Whether anything is dug or heaped on tiles x0..x1, y0..y1. */
Ground.prototype.isDug = function (x0, y0, x1, y1) {
  if (this.spans.keys === 0) return false;
  for (var y = Math.max(0, y0); y <= Math.min(LAST, y1); y++)
    for (var x = Math.max(0, x0); x <= Math.min(LAST, x1); x++)
      if (this.spans.count(keyOf(x, y)) > 0) return true;

  return false;
};

/** Where the line over grid point x, y stands at `step`: into out, or not. */
Ground.prototype.sideAt = function (x, y, step, out) {
  if (this.sides.keys === 0) return false;

  var n = this.sides.read(keyOf(x, y), rows);

  for (var i = 0; i < n; i++)
    if (rows[i * 4] === step) {
      out[0] = rows[i * 4 + 1];
      out[1] = rows[i * 4 + 2];

      return true;
    }

  return false;
};

/** The ground as a plan would leave it, itself untouched and not copied. */
Ground.prototype.after = function (plan) {
  var over = overlay(this);

  write(over, plan);

  return over;
};

function overlay(self) {
  var over = Object.create(self);

  KINDS.forEach(function (k, i) {
    over[k] = Rows(Int16Array, WIDTHS[i], self[k]);
  });

  return over;
}

/** The ground with no lean: what a plan goes by. */
Ground.prototype.plain = function () {
  if (this.lean.keys === 0) return this;

  var plain = Object.create(this);

  plain.lean = NONE;

  return plain;
};

/**
 * What digging, heaping and filling do, one after another:
 *
 * @param {Array[]} edits [DIG | HEAP | FILL, a shape (shapes.js)] each
 * @returns {?Object} a plan: {tiles, spans, sides}, the last two [tile or
 *        point, its numbers or null] each; null: one of the shapes is none
 */
Ground.prototype.plan = function (edits) {
  var over = overlay(this),
    tiles = new Set();

  if (
    !edits.every(function (e) {
      return e[1] && [DIG, HEAP, FILL].indexOf(e[0]) >= 0;
    })
  )
    return null;
  edits.forEach(function (e) {
    edit(over, e[0], e[1], tiles);
  });

  function changed(what) {
    return over[what].changed().map(function (key) {
      var n = over[what].read(key, rows);

      return [key | 0, n === 0 ? null : rows.slice(0, n * over[what].width)];
    });
  }

  return {
    tiles: Array.from(tiles),
    spans: changed("spans"),
    sides: changed("sides"),
  };
};

/**
 * Does a plan - of digging, or the core's of shaping: {points: grid point ->
 * height, own, lean: tile -> four corners, or null for none any more}.
 *
 * @returns {number[]} the tiles that are not as they were
 */
Ground.prototype.apply = function (plan) {
  return write(this, plan);
};

function edit(self, op, shape, tiles) {
  var x0 = Math.max(0, shape.x0),
    x1 = Math.min(LAST + 1, shape.x1),
    y0 = Math.max(0, shape.y0),
    y1 = Math.min(LAST + 1, shape.y1),
    points = new Set();

  for (var y = y0; y < y1; y++)
    for (var x = x0; x < x1; x++) {
      var by = shape.at(x, y);

      if (by === null) continue;

      var key = keyOf(x, y),
        n = self.spans.read(key, rows),
        had = rows.slice(0, n * WIDE),
        top = boundOf(self.cornersAt(x, y, [0, 0, 0, 0])),
        now = rowsOf(tidy(changedBy(op, spansOf(had, n), by, top), top));

      if (!same(had, now)) {
        self.spans.set(key, now);
        tiles.add(key | 0);
      }
      if (self.sides.keys > 0)
        for (var q = 0; q < 4; q++) {
          var p = keyOf(x + (q & 1), y + (q >> 1));

          if (self.sides.count(p) === 0) continue;
          if (op === DIG) points.add(p);
          // (a wall made anew stands as a wall does)
          else
            keep(self, p, function (h) {
              return (
                h < Math.min.apply(null, by.lo) - NEAR ||
                h > Math.max.apply(null, by.hi) + NEAR
              );
            });
        }
    }
  if (shape.sides && op !== FILL)
    shape.sides(function (x, y, h, dx, dy, out) {
      if (x < 0 || y < 0 || x > LAST || y > LAST) return;
      aside(self, keyOf(x, y), [h, dx, dy, out]);
      if (op === DIG) points.add(keyOf(x, y));
    });
  points.forEach(function (p) {
    clear(self, p);
  });
}

function changedBy(op, spans, by, top) {
  var lo = by.lo,
    hi = by.hi,
    m = top[4],
    under = lo[4] < m,
    over = hi[4] > m && op !== FILL,
    // each side of the top by itself, up to it
    loUp = lo[4] <= m ? null : lo,
    hiUnder = hi[4] >= m ? null : hi;

  return {
    dug: !under ? spans.dug : (op === DIG ? join : cut)(spans.dug, lo, hiUnder),
    heaped: !over
      ? spans.heaped
      : (op === DIG ? cut : join)(spans.heaped, loUp, hi),
  };
}

function same(a, b) {
  return (
    a.length === b.length &&
    a.every(function (v, i) {
      return v === b[i];
    })
  );
}

// a line's point put aside: of two for one the one further out
function aside(self, key, row) {
  var n = self.sides.read(key, rows),
    list = [];

  for (var i = 0; i < n; i++) list.push(rows.slice(i * 4, i * 4 + 4));

  var had = list.findIndex(function (r) {
    return r[0] === row[0];
  });

  if (had < 0) list.push(row);
  else {
    var o = list[had],
      by = row[3] - o[3] || row[1] - o[1] || row[2] - o[2];

    if (by <= 0) return;
    list[had] = row;
  }
  list.sort(function (a, b) {
    return a[0] - b[0];
  });
  self.sides.set(key, [].concat.apply([], list));
}

// only the points of a line that `stays` says do
function keep(self, key, stays) {
  var n = self.sides.read(key, rows),
    out = [];

  for (var i = 0; i < n; i++)
    if (stays(rows[i * 4])) out.push.apply(out, rows.slice(i * 4, i * 4 + 4));
  if (out.length < n * 4) self.sides.set(key, out);
}

// a line's points in the air all round are none
function clear(self, key) {
  var x = key % 65536,
    y = (key - x) / 65536,
    cols = [];

  for (var q = 0; q < 4; q++) {
    var tx = x - 1 + (q & 1),
      ty = y - 1 + (q >> 1);

    if (tx < 0 || ty < 0) continue;
    cols.push([self.columnAt(tx, ty).at, 3 - q]);
  }
  keep(self, key, function (h) {
    return cols.some(function (c) {
      for (var i = 0; i < c[0].length; i += 2)
        // rock from one below i to i
        if (h <= c[0][i][c[1]] && (i === 0 || h >= c[0][i - 1][c[1]]))
          return true;

      return false;
    });
  });
}

function around(key, each) {
  var x = key % 65536,
    y = (key - x) / 65536;

  for (var n = 0; n < 4; n++)
    if (x >= (n & 1) && y >= n >> 1) each(x - (n & 1), y - (n >> 1));
}

function write(self, plan) {
  var tiles = new Set(plan.tiles || []),
    // whose top may be another
    tops = new Set(),
    looks = new Set(),
    key;

  function moved(x, y) {
    tiles.add(keyOf(x, y) | 0);
    tops.add(keyOf(x, y));
    if (self.own.count(keyOf(x, y)) > 0) looks.add(keyOf(x, y));
  }

  for (key in plan.points || {}) {
    var p = +key >>> 0,
      h = plan.points[key];

    self.points.set(p, h === self.base(p & LAST, p >>> 16) ? null : [h]);
    around(p, moved);
  }
  [
    ["own", plan.own],
    ["lean", plan.lean],
  ].forEach(function (w) {
    for (var t in w[1] || {}) {
      var c = w[1][t];

      if (w[0] === "lean" && c && !c.some(Boolean)) c = null;
      self[w[0]].set(+t >>> 0, c);
      moved(+t & LAST, +t >>> 16);
    }
  });
  // corners the grid points have as well are none of its own
  looks.forEach(function (t) {
    self.own.read(t, four);
    if (same(four, gridCorners(self, t & LAST, t >>> 16, grid)))
      self.own.set(t, null);
  });
  (plan.spans || []).forEach(function (s) {
    self.spans.set(s[0] >>> 0, s[1]);
  });
  (plan.sides || []).forEach(function (s) {
    self.sides.set(s[0] >>> 0, s[1]);
  });
  if (self.spans.keys > 0)
    tops.forEach(function (t) {
      var n = self.spans.read(t, rows);

      if (n === 0) return;

      var had = rows.slice(0, n * WIDE),
        now = rowsOf(
          tidy(
            spansOf(had, n),
            boundOf(self.cornersAt(t & LAST, t >>> 16, [0, 0, 0, 0])),
          ),
        );

      if (!same(had, now)) self.spans.set(t, now);
    });

  return Array.from(tiles);
}

/**
 * The edits as they are saved: by what they are, a row [tile or point, its
 * numbers] each, by it as unsigned and then from below; undefined for none.
 */
Ground.prototype.save = function () {
  var self = this,
    out = {};

  KINDS.forEach(function (k) {
    var list = [];

    self[k].list().forEach(function (key) {
      put(self[k], key, list);
    });
    out[k] = list.length > 0 ? list : undefined;
  });

  return out;
};

/** What `save` has of one tile or point, added to out's lists of it. */
Ground.prototype.saveAt = function (tile, out) {
  var self = this;

  KINDS.forEach(function (k) {
    if (self[k].keys > 0) put(self[k], tile >>> 0, out[k]);
  });
};

// key's rows as they are saved
function put(from, key, list) {
  var n = from.read(key, rows),
    w = from.width;

  for (var i = 0; i < n; i++)
    list.push([key | 0].concat(rows.slice(i * w, (i + 1) * w)));
}

/** Puts saved edits back - a point as the generator has it is none; the tiles
 * and points that have any. */
Ground.prototype.load = function (data) {
  var self = this,
    seen = new Set();

  KINDS.forEach(function (k) {
    var by = new Map();

    (data[k] || []).forEach(function (row) {
      var key = row[0] >>> 0;

      if (!by.has(key)) by.set(key, []);
      by.get(key).push.apply(by.get(key), row.slice(1));
      seen.add(row[0] | 0);
    });
    by.forEach(function (values, key) {
      if (k !== "points" || values[0] !== self.base(key & LAST, key >>> 16))
        self[k].set(key, values);
    });
  });

  return Array.from(seen);
};

/** Whether nothing is edited anywhere. */
Ground.prototype.isBare = function () {
  var self = this;

  return KINDS.every(function (k) {
    return self[k].keys === 0;
  });
};

/** All edits as 16 hex digits: the same edits the same, whatever came first. */
Ground.prototype.digest = function () {
  var self = this,
    a = 0,
    b = 0;

  KINDS.forEach(function (k) {
    var l = self[k].lanes();

    a = Math.imul(a ^ l[0], 0x01000193) + 1;
    b = Math.imul(b ^ l[1], 0x5bd1e995) + 1;
  });

  return [a, b]
    .map(function (v) {
      return (v >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
};
