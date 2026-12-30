/**
 * A chunk's geometry as it grows, in typed arrays used again and again: its
 * ground's triangles, and its skirt's after them. No three about.
 */
import { grow } from "shared/typed";

// what is dug has more to say than a colour: a mark, how much daylight is
// there, whether it is a floor, whether the land is dry
var MARKS = 4;

export function Writer() {
  this.positions = new Float64Array(0);
  this.normals = new Int16Array(0);
  this.colors = new Uint8Array(0);
  this.marks = new Uint8Array(0);
  this.lit = new Uint32Array(0);
  this.hem = new Uint32Array(0);
  this.reset();
}

Writer.prototype.reset = function () {
  this.v = 0;
  this.lits = 0;
  this.hems = 0;
  this.marked = false;
};

Writer.prototype.vertex = function (x, y, z, nx, ny, nz, r, g, b) {
  var o = this.v * 3;

  if (o + 3 > this.positions.length) {
    this.positions = grow(this.positions, o + 4096);
    this.normals = grow(this.normals, o + 4096);
    this.colors = grow(this.colors, o + 4096);
    // (as many vertices as the others, which grow by doubling: what is written
    // past an array's end is lost without a word)
    this.marks = grow(this.marks, Math.ceil(this.positions.length / 3) * MARKS);
  }

  var p = this.positions,
    n = this.normals,
    c = this.colors,
    m = this.v * MARKS;

  p[o] = x;
  p[o + 1] = y;
  p[o + 2] = z;
  n[o] = nx;
  n[o + 1] = ny;
  n[o + 2] = nz;
  c[o] = r;
  c[o + 1] = g;
  c[o + 2] = b;
  this.marks[m] = this.marks[m + 1] = this.marks[m + 2] = this.marks[m + 3] = 0;

  return this.v++;
};

Writer.prototype.triangle = function (a, b, c) {
  if (this.lits + 3 > this.lit.length)
    this.lit = grow(this.lit, this.lits + 8192);
  this.lit[this.lits] = a;
  this.lit[this.lits + 1] = b;
  this.lit[this.lits + 2] = c;
  this.lits += 3;
};

/**
 * One with its own vertices, lit flat: at a break, a crease; a wall's (wall) no
 * more level than bare rock is (view3d/ground.js: no grass on a ledge in it).
 * Its first vertex.
 */
Writer.prototype.facet = function (a, b, c, wall) {
  var p = this.positions,
    q = this.colors;

  a *= 3;
  b *= 3;
  c *= 3;

  var ux = p[b] - p[a],
    uy = p[b + 1] - p[a + 1],
    uz = p[b + 2] - p[a + 2],
    wx = p[c] - p[a],
    wy = p[c + 1] - p[a + 1],
    wz = p[c + 2] - p[a + 2],
    x = uy * wz - uz * wy,
    y = uz * wx - ux * wz,
    z = ux * wy - uy * wx;

  if (wall) y = Math.min(y, 0.4 * Math.hypot(x, z));

  var l = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1),
    first = this.v;

  x *= l;
  y *= l;
  z *= l;
  // (growing leaves the arrays read here as they were)
  this.vertex(p[a], p[a + 1], p[a + 2], x, y, z, q[a], q[a + 1], q[a + 2]);
  this.vertex(p[b], p[b + 1], p[b + 2], x, y, z, q[b], q[b + 1], q[b + 2]);
  this.vertex(p[c], p[c + 1], p[c + 2], x, y, z, q[c], q[c + 1], q[c + 2]);
  this.triangle(first, first + 1, first + 2);

  return first;
};

/** Vertex v is of dug rock: the daylight there, 0..1, a floor's or not, dry. */
Writer.prototype.mark = function (v, day, floor, dry) {
  v *= MARKS;
  this.marks[v] = 255;
  this.marks[v + 1] = Math.round(255 * day);
  this.marks[v + 2] = floor ? 255 : 0;
  this.marks[v + 3] = dry ? 255 : 0;
  this.marked = true;
};

// a skirt's: drawn, but it casts nothing
Writer.prototype.hang = function (a, b, c) {
  if (this.hems + 3 > this.hem.length)
    this.hem = grow(this.hem, this.hems + 1024);
  this.hem[this.hems] = a;
  this.hem[this.hems + 1] = b;
  this.hem[this.hems + 2] = c;
  this.hems += 3;
};

Writer.prototype.finish = function () {
  var n = this.lits + this.hems,
    indices = this.v <= 65535 ? new Uint16Array(n) : new Uint32Array(n),
    out;

  indices.set(this.lit.subarray(0, this.lits));
  indices.set(this.hem.subarray(0, this.hems), this.lits);
  out = {
    positions: new Float32Array(this.positions.subarray(0, this.v * 3)),
    normals: this.normals.slice(0, this.v * 3),
    colors: this.colors.slice(0, this.v * 3),
    indices: indices,
    vertices: this.v,
    triangles: n / 3,
    // how many indices cast: all but its skirt's
    cast: this.lits,
  };
  // four a vertex, only where anything is dug: marked, daylight, floor, dry
  if (this.marked) out.marks = this.marks.slice(0, this.v * MARKS);

  return out;
};
