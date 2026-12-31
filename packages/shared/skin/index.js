/**
 * A low-poly skin over anything given by its distance (a crown of leaves
 * run together out of lobes): the shape felt once by rays from a point
 * inside it, then as many meshes of it as asked, coarser and finer, each
 * as big and exactly as tall as the shape itself. For shapes a ray from
 * the middle leaves once, or nearly: a hollow deeper than that is closed.
 *
 *   var s = new Skin(distance, { x, y, z, reach });   // y up
 *   var m = s.mesh(7, 4, turn);   // 7 sides, 4 rings between two poles
 *
 * distance(x, y, z): how far from the surface, less than 0 inside; reach:
 * how far from the middle the shape can come. A mesh: {points (x, y, z
 * each), faces (three points each, counter-clockwise from outside in
 * right-handed axes), count, triangles: 2 * sides * rings}. Every other
 * ring is turned half a side.
 */
import { mod } from "../scalar/index.js";

// the rays: round, and from one pole to the other
var ROUND = 28,
  DOWN = 15;

function around(j) {
  return mod(j, ROUND);
}

/**
 * @param distance {function(number, number, number): number}
 * @param o {{x: number, y: number, z: number, reach: number, step?: number}}
 *   step: the share of the distance a ray goes at a time (0.7), less for a
 *   distance that says more than it is
 */
export default function Skin(distance, o) {
  var step = o.step || 0.7,
    sum = 0,
    all = 0;

  this.x = o.x;
  this.y = o.y;
  this.z = o.z;
  this.far = new Float32Array(ROUND * DOWN);
  this.low = Infinity;
  this.high = -Infinity;
  for (var i = 0; i < DOWN; i++) {
    var a = (Math.PI * (i + 0.5)) / DOWN,
      s = Math.sin(a),
      c = Math.cos(a);

    for (var j = 0; j < ROUND; j++) {
      var b = (2 * Math.PI * j) / ROUND,
        dx = s * Math.cos(b),
        dz = s * Math.sin(b),
        t = o.reach;

      for (var n = 0; n < 400 && t > 0; n++) {
        var d = distance(o.x + dx * t, o.y + c * t, o.z + dz * t);

        if (d < 0.01) break;
        t -= Math.max(0.01, d * step);
      }
      t = Math.max(0, t);
      this.far[i * ROUND + j] = t;
      this.low = Math.min(this.low, o.y + c * t);
      this.high = Math.max(this.high, o.y + c * t);
      sum += t * t * t * s;
      all += s;
    }
  }
  // its volume, over 4/3 pi
  this.size = sum / all;
}

// how far the shape comes about angle a down from the top and b round: the
// mean over a window as wide as a mesh's points are apart
function farAt(self, a, b, wa, wb) {
  var i0 = Math.max(0, Math.round((a - wa) * (DOWN / Math.PI) - 0.5)),
    i1 = Math.min(DOWN - 1, Math.round((a + wa) * (DOWN / Math.PI) - 0.5)),
    k = ROUND / (2 * Math.PI),
    j0 = Math.round((b - wb) * k),
    j1 = Math.round((b + wb) * k),
    sum = 0,
    n = 0;

  for (var i = i0; i <= i1; i++)
    for (var j = j0; j <= j1; j++) {
      sum += self.far[i * ROUND + around(j)];
      n++;
    }
  return sum / n;
}

/**
 * The shape by `sides` round and `rings` between its two poles, turned
 * `turn` (radians).
 */
Skin.prototype.mesh = function (sides, rings, turn) {
  var count = sides * rings + 2,
    p = new Float32Array(count * 3),
    f = new Uint16Array(sides * rings * 6),
    apart = Math.PI / (rings + 1),
    k = 3,
    t = 0,
    i,
    j;

  function put(at, a, b, far) {
    p[at] = Math.sin(a) * Math.cos(b) * far;
    p[at + 1] = Math.cos(a) * far;
    p[at + 2] = Math.sin(a) * Math.sin(b) * far;
  }

  put(0, 0, 0, farAt(this, 0, 0, apart / 3, Math.PI));
  for (i = 0; i < rings; i++)
    for (j = 0; j < sides; j++, k += 3) {
      var a = apart * (i + 1),
        b = (turn || 0) + ((j + (i & 1) / 2) * 2 * Math.PI) / sides;

      put(k, a, b, farAt(this, a, b, apart / 3, Math.PI / sides / 1.6));
    }
  put(k, Math.PI, 0, farAt(this, Math.PI, 0, apart / 3, Math.PI));

  function face(a, b, c) {
    f[t++] = a;
    f[t++] = b;
    f[t++] = c;
  }

  for (j = 0; j < sides; j++) {
    var n = (j + 1) % sides,
      last = (rings - 1) * sides + 1;

    face(0, 1 + n, 1 + j);
    for (i = 0; i + 1 < rings; i++) {
      var up = 1 + i * sides,
        lo = up + sides;

      // the ring under a turned one starts half a side back
      if (i & 1) {
        face(up + j, up + n, lo + n);
        face(up + j, lo + n, lo + j);
      } else {
        face(up + j, up + n, lo + j);
        face(up + n, lo + n, lo + j);
      }
    }
    face(count - 1, last + j, last + n);
  }

  // as big as the shape: flat faces cut inside it
  var vol = 0,
    low = Infinity,
    high = -Infinity;

  for (i = 0; i < t; i += 3) {
    var u = f[i] * 3,
      v = f[i + 1] * 3,
      w = f[i + 2] * 3;

    vol +=
      p[u] * (p[v + 1] * p[w + 2] - p[v + 2] * p[w + 1]) +
      p[u + 1] * (p[v + 2] * p[w] - p[v] * p[w + 2]) +
      p[u + 2] * (p[v] * p[w + 1] - p[v + 1] * p[w]);
  }

  var grow = Math.cbrt((this.size * 8 * Math.PI) / (Math.abs(vol) || 1));

  for (i = 1; i < p.length; i += 3) {
    low = Math.min(low, p[i]);
    high = Math.max(high, p[i]);
  }

  // and as tall: from the shape's lowest to its highest
  var tall = (this.high - this.low) / (high - low || 1),
    wide = Math.sqrt((grow * grow * grow) / tall);

  for (i = 0; i < p.length; i += 3) {
    p[i] = this.x + p[i] * wide;
    p[i + 1] = this.low + (p[i + 1] - low) * tall;
    p[i + 2] = this.z + p[i + 2] * wide;
  }
  return { points: p, faces: f, count: count, triangles: t / 3 };
};
