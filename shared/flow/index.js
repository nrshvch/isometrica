/**
 * Water that runs: columns a tile wide standing on a ground, each letting
 * its water into the lower ones beside it through four pipes (virtual
 * pipes: what flows goes on flowing). Only the wet ones are there: one is
 * made as water comes to it. Springs give, the sea both gives and takes
 * and stays as it is, a film dries. Typed arrays, a slot a column.
 */
export var WALL = -2,
  SEA = -3;

var UNKNOWN = -1,
  G = 8,
  // of a pipe's flow left after a second
  KEEPS = 0.35,
  // less than this is a film: it goes no further, and dries
  FILM = 0.02,
  DX = [-1, 1, 0, 0],
  DY = [0, 0, -1, 1],
  BACK = [1, 0, 3, 2];

/**
 * @param o {{ground: function(number, number, number): number|null, sea:
 *        number, dries: number, film: number, most: number}} ground: the
 *        bed's height at tile x, y for water standing at `from` beside it -
 *        null the sea, NaN a wall; sea its level; dries how much a second
 *        goes off a column, and film off a film; most: columns at most
 */
export default function Flow(o) {
  this.ground = o.ground;
  this.sea = o.sea || 0;
  this.dries = o.dries === undefined ? 0 : o.dries;
  this.film = o.film === undefined ? this.dries : o.film;
  this.most = o.most || 8192;
  this.count = 0;
  this.slots = new Map();
  this.x = new Int32Array(this.most);
  this.y = new Int32Array(this.most);
  this.bed = new Float32Array(this.most);
  this.depth = new Float32Array(this.most);
  // by column and side (-x, +x, -y, +y): what goes out there (from the
  // sea, less than none), and the column there
  this.out = new Float32Array(this.most * 4);
  this.next = new Int32Array(this.most * 4);
  // how high the bank there is, where no column is: asked again only for
  // water over it
  this.bank = new Float32Array(this.most * 4);
  this.springs = [];
  // steps nothing much moved for: still from STILL on
  this.quiet = 0;
}

var STILL = 40;

function keyOf(x, y) {
  return y * 0x1000000 + x;
}

/** The column at x, y or -1. */
Flow.prototype.at = function (x, y) {
  var s = this.slots.get(keyOf(x, y));

  return s === undefined ? -1 : s;
};

/** A column at x, y for water at `from` beside it: its slot, WALL or SEA. */
Flow.prototype.wake = function (x, y, from) {
  var s = this.at(x, y);

  if (s >= 0) return s;

  var bed = this.ground(x, y, from);

  if (bed === null) return SEA;
  if (isNaN(bed) || this.count === this.most) return WALL;
  s = this.count++;
  this.slots.set(keyOf(x, y), s);
  this.x[s] = x;
  this.y[s] = y;
  this.bed[s] = bed;
  this.depth[s] = 0;
  for (var k = 0; k < 4; k++) {
    var n = this.at(x + DX[k], y + DY[k]);

    this.out[s * 4 + k] = 0;
    this.bank[s * 4 + k] = -Infinity;
    this.next[s * 4 + k] = n >= 0 ? n : UNKNOWN;
    if (n >= 0) this.next[n * 4 + BACK[k]] = s;
    else if (this.ground(x + DX[k], y + DY[k], from) === null)
      this.next[s * 4 + k] = SEA;
  }
  this.quiet = 0;

  return s;
};

/** `rate` a second comes up at x, y, on the ground under `from`. */
Flow.prototype.spring = function (x, y, rate, from) {
  this.springs.push({ x: x, y: y, rate: rate, from: from });
  this.quiet = 0;
};

/** The ground changed in x0..x1, y0..y1: read again there. */
Flow.prototype.changed = function (x0, y0, x1, y1) {
  for (var s = 0; s < this.count; s++) {
    var x = this.x[s],
      y = this.y[s];

    if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue;

    var level = this.bed[s] + this.depth[s],
      bed = this.ground(x, y, level + 0.01);

    if (bed !== null && !isNaN(bed)) {
      // the water stays; where the ground came up, it is on it
      this.bed[s] = bed;
    }
    for (var k = 0; k < 4; k++) {
      this.bank[s * 4 + k] = -Infinity;
      if (this.next[s * 4 + k] === WALL) this.next[s * 4 + k] = UNKNOWN;
    }
  }
  this.quiet = 0;
};

/** On by dt seconds (0.1 at most). False: all of it still. */
Flow.prototype.step = function (dt) {
  if (this.quiet >= STILL) return false;

  var bed = this.bed,
    depth = this.depth,
    out = this.out,
    next = this.next,
    keeps = Math.pow(KEEPS, dt),
    moved = 0,
    i,
    k,
    s,
    q;

  for (i = 0; i < this.springs.length; i++) {
    var p = this.springs[i];

    s = this.wake(p.x, p.y, p.from);
    if (s >= 0) depth[s] += p.rate * dt;
  }

  var n = this.count;

  for (s = 0; s < n; s++) {
    var level = bed[s] + depth[s],
      sum = 0;

    for (k = 0; k < 4; k++) {
      q = s * 4 + k;

      var to = next[q],
        there;

      if (to === UNKNOWN && depth[s] > FILM && level - FILM > this.bank[q]) {
        var g = this.ground(this.x[s] + DX[k], this.y[s] + DY[k], level);

        if (g === null) to = next[q] = SEA;
        else if (g < level - FILM)
          to = this.wake(this.x[s] + DX[k], this.y[s] + DY[k], level);
        else this.bank[q] = g;
        if (to === WALL) next[q] = WALL;
      }
      if (to < 0 && to !== SEA) {
        out[q] = 0;
        continue;
      }
      there = to === SEA ? this.sea : bed[to] + depth[to];

      var f = out[q] * keeps + dt * G * (level - there);

      // the sea comes in where it is the higher; nothing else comes back
      // through the pipe out
      if (f < 0 && to !== SEA) f = 0;
      if (f > 0 && depth[s] <= FILM * 0.5) f = 0;
      out[q] = f;
      if (f > 0) sum += f;
    }
    // no more goes out than there is
    if (sum * dt > depth[s]) {
      var share = depth[s] / (sum * dt);

      for (k = 0; k < 4; k++) if (out[s * 4 + k] > 0) out[s * 4 + k] *= share;
    }
  }

  n = this.count;
  for (s = 0; s < n; s++) {
    var d = 0;

    for (k = 0; k < 4; k++) {
      q = s * 4 + k;
      d -= out[q];
      if (next[q] >= 0) d += out[next[q] * 4 + BACK[k]];
    }
    d = d * dt - dt * (depth[s] < FILM * 2 ? this.film : this.dries);
    if (depth[s] > 0) moved = Math.max(moved, Math.abs(d));
    depth[s] = Math.max(0, depth[s] + d);
  }
  this.quiet = moved < 0.0004 ? this.quiet + 1 : 0;
  this.tidy();

  return true;
};

// the dry columns gone, the last ones in their places
Flow.prototype.tidy = function () {
  for (var s = this.count - 1; s >= 0; s--) {
    if (this.depth[s] > 0) continue;

    var k,
      wet = false;

    for (k = 0; k < 4; k++) if (this.next[s * 4 + k] === SEA) wet = true;
    // beside the sea it may only have run out for a moment
    if (wet && this.bed[s] < this.sea) continue;
    this.drop(s);
  }
};

Flow.prototype.drop = function (s) {
  var last = --this.count,
    k,
    n;

  this.slots.delete(keyOf(this.x[s], this.y[s]));
  for (k = 0; k < 4; k++) {
    n = this.next[s * 4 + k];
    if (n >= 0) {
      this.next[n * 4 + BACK[k]] = UNKNOWN;
      this.out[n * 4 + BACK[k]] = 0;
      this.bank[n * 4 + BACK[k]] = -Infinity;
    }
  }
  if (last === s) return;
  this.x[s] = this.x[last];
  this.y[s] = this.y[last];
  this.bed[s] = this.bed[last];
  this.depth[s] = this.depth[last];
  this.slots.set(keyOf(this.x[s], this.y[s]), s);
  for (k = 0; k < 4; k++) {
    n = this.next[last * 4 + k];
    this.next[s * 4 + k] = n;
    this.out[s * 4 + k] = this.out[last * 4 + k];
    this.bank[s * 4 + k] = this.bank[last * 4 + k];
    if (n >= 0) this.next[n * 4 + BACK[k]] = s;
  }
};

/** How column s runs along x and y, tiles a second, into out. */
Flow.prototype.run = function (s, out) {
  var o = this.out,
    n = this.next,
    q = s * 4,
    d = Math.max(this.depth[s], 0.1),
    come = function (k) {
      return n[q + k] >= 0 ? o[n[q + k] * 4 + BACK[k]] : 0;
    };

  out[0] = (o[q + 1] - come(1) + come(0) - o[q]) / 2 / d;
  out[1] = (o[q + 3] - come(3) + come(2) - o[q + 2]) / 2 / d;

  return out;
};
