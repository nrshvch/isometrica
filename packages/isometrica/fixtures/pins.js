/**
 * How the tests hold what the generators and their models come to, so that it
 * is the same on every machine and in every engine, whose Math.sin differ in
 * their last bits: a hash of what is rounded, and one number of many.
 * (src/shared/gen/pins.test.js, isometrica-view's view3d/pins.test.js.)
 */
import { createHash } from "node:crypto";
import Random from "shared/random";

function rounded(k, v) {
  return typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v;
}

/**
 * @param things {Iterable} plain things, their numbers rounded to 1e-4
 * @returns {string} how many, and their hash
 */
export function print(things) {
  var h = createHash("sha256"),
    n = 0;

  for (var what of things) {
    n++;
    h.update(JSON.stringify(what, rounded) + "\n");
  }

  return n + " " + h.digest("hex").slice(0, 16);
}

/**
 * Every number of the lists weighed by a chance of its own and summed, over
 * the root of how many: any one of them changed changes it, by about as much;
 * a last bit does not.
 *
 * @param lists {Iterable<ArrayLike<number>>}
 * @returns {number}
 */
export function weighed(lists) {
  var chance = Random(1),
    sum = 0,
    n = 0;

  for (var list of lists) {
    for (var i = 0; i < list.length; i++)
      sum += list[i] * (chance.next() * 2 - 1);
    n += list.length;
  }

  return sum / Math.sqrt(n || 1);
}

/**
 * What a model is, however its faces are cut up - which goes by last bits
 * where they meet: its faces' area, and by area where they are, which way
 * they look and their colour, each the mean of all of it.
 *
 * @param g {Object} shared/mesh's arrays
 * @returns {number[]} area, x, y, z, normal x, y, z, r, g, b (0..1)
 */
export function measured(g) {
  var out = new Array(10).fill(0),
    p = g.positions,
    f = g.indices;

  for (var t = 0; t < f.length; t += 3) {
    var a = f[t] * 3,
      b = f[t + 1] * 3,
      c = f[t + 2] * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      nx = (uy * vz - uz * vy) / 2,
      ny = (uz * vx - ux * vz) / 2,
      nz = (ux * vy - uy * vx) / 2,
      area = Math.sqrt(nx * nx + ny * ny + nz * nz);

    out[0] += area;
    out[4] += nx;
    out[5] += ny;
    out[6] += nz;
    for (var i = 0; i < 3; i++) {
      out[1 + i] += (area * (p[a + i] + p[b + i] + p[c + i])) / 3;
      out[7 + i] +=
        (area * (g.colors[a + i] + g.colors[b + i] + g.colors[c + i])) / 765;
    }
  }

  return out.map((v, k) => (k === 0 ? v : v / (out[0] || 1)));
}

/**
 * is, with was's own number wherever they are no further than `by` apart
 * (1e-6, of was where that is over 1): the two compared show what differs,
 * and what to write in its place.
 */
export function near(is, was, by) {
  var out = {};

  Object.keys(is).forEach(function (k) {
    var a = [].concat(is[k]),
      b = [].concat(was[k]);

    a = a.map(function (v, i) {
      return Math.abs(v - b[i]) <= (by || 1e-6 * Math.max(1, Math.abs(b[i])))
        ? b[i]
        : +v.toFixed(7);
    });
    out[k] = Array.isArray(is[k]) ? a : a[0];
  });

  return out;
}
