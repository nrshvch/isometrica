/**
 * The height model's shaping pass, as CONCEPT.md track B has it (a
 * prototype; a pick goes to `shared/`): raw heights at grid points in, a
 * tile's own four corners out. Each tile owns its corners; two tiles that
 * disagree on an edge have a wall between them.
 *
 * - A tile whose edges rise at most MAX steps keeps its corners: a slope,
 *   stretched up to MAX steps a tile.
 * - Steeper, the ground breaks. The tile keeps to one side of the break -
 *   the side most of its corners are on, the lower on a tie - and stretches
 *   up to `reach` toward the other: the transitional slope at a cliff's foot
 *   (or its brow); the game's comes level with the side it keeps to and up
 *   from there by cliffs.js footOf. What is left over is wall.
 *
 * corners: a, b, c, d = (i, j), (i+1, j), (i, j+1), (i+1, j+1).
 */
import D from "shared/detmath";
export var MAX = 2;

//four raw corner heights -> the tile's own (a new array); reach: how far a
//broken tile stretches toward the other side - or, an array, each corner of
//it: level with the corner beside it, and so far up from there (levelled)
export function shapeTile(h, max = MAX, reach = max) {
  if (typeof reach !== "number")
    return levelled(h, shapeTile(h, max, 0), max, reach);

  var a = h[0],
    b = h[1],
    c = h[2],
    d = h[3];

  if (!broken([a, b, c, d], max)) return [a, b, c, d];

  //the corners in groups split where they are more than max apart
  var s = [a, b, c, d].sort((p, q) => p - q),
    groups = [[s[0]]];

  for (var i = 1; i < 4; i++)
    if (s[i] - s[i - 1] > max) groups.push([s[i]]);
    else groups[groups.length - 1].push(s[i]);

  var g = 0;

  for (i = 1; i < groups.length; i++)
    if (groups[i].length > groups[g].length) g = i;

  var lo, hi;

  if (g === groups.length - 1 && g > 0) {
    //the upper side: down at most max toward the brow
    hi = groups[g][groups[g].length - 1];
    lo = Math.min(groups[g][0], hi - reach);
  } else {
    lo = groups[g][0];
    hi = Math.max(groups[g][groups[g].length - 1], lo + reach);
  }

  var own = [a, b, c, d].map((v) => Math.min(hi, Math.max(lo, v)));

  if (!broken(own, max)) return own;

  //a corner to a corner no more than max apart, and still an edge is: the
  //tile keeps to the most of them within max, the lowest on a tie
  s = own.slice().sort((p, q) => p - q);

  var most = 0;

  for (i = 0; i < 4; i++) {
    var n = s.filter((v) => v >= s[i] && v <= s[i] + max).length;

    if (n > most) {
      most = n;
      lo = s[i];
      hi = s[i + n - 1];
    }
  }

  return own.map((v) => Math.min(hi, Math.max(lo, v)));
}

//the corners across the break, each level with the one beside it on the
//tile's own side - the tile along the break has the same there, so the two
//meet - and at a cliff's foot reach steps up from it
var BESIDE = [
  [1, 2],
  [0, 3],
  [0, 3],
  [1, 2],
];

function levelled(h, own, max, reach) {
  function out(up) {
    return own.map(function (v, i) {
      if (h[i] === v) return v;

      var near = BESIDE[i].filter((n) => h[n] === own[n]).map((n) => own[n]);

      if (near.length === 0) return v;

      var lo = Math.min.apply(null, near),
        hi = Math.max.apply(null, near);

      return Math.min(
        Math.max(lo, hi - max) + (up && h[i] > v ? reach[i] : 0),
        lo + max,
      );
    });
  }

  var c = out(true);

  return broken(c, max) ? out(false) : c;
}

function broken(h, max) {
  return (
    Math.abs(h[0] - h[1]) > max ||
    Math.abs(h[0] - h[2]) > max ||
    Math.abs(h[1] - h[3]) > max ||
    Math.abs(h[2] - h[3]) > max
  );
}

//a whole grid: (n+1)^2 raw heights -> n*n*4 corners (Int16Array)
export function shapeGrid(g, n, max = MAX) {
  var out = new Int16Array(n * n * 4),
    w = n + 1;

  for (var j = 0; j < n; j++)
    for (var i = 0; i < n; i++) {
      var t = shapeTile(
        [
          g[j * w + i],
          g[j * w + i + 1],
          g[(j + 1) * w + i],
          g[(j + 1) * w + i + 1],
        ],
        max,
      );

      out.set(t, (j * n + i) * 4);
    }

  return out;
}

/**
 * Gathers a steep slope's excess into a few tall walls instead of a wall
 * at every tile (round 03): where the ground rises more than `keep` steps
 * a tile, height is laid in bands `band` steps apart - each band a bench
 * rising `keep` a tile, the rest of its rise one wall at the band's top.
 * `phase(i, j)` (steps) shifts the bands so they need not follow the
 * contours exactly. g: (n+1)^2 raw heights, changed in place.
 */
export function breakSlopes(g, n, band, keep, phase, useMax) {
  var w = n + 1,
    G = new Float32Array(w * w),
    S = new Float32Array(w * w);

  for (var j = 0; j < w; j++)
    for (var i = 0; i < w; i++) {
      var l = g[j * w + Math.max(0, i - 1)],
        r = g[j * w + Math.min(n, i + 1)],
        u = g[Math.max(0, j - 1) * w + i],
        d = g[Math.min(n, j + 1) * w + i];

      G[j * w + i] = D.hypot((r - l) / 2, (d - u) / 2);
    }

  //the steepness smoothed over a few tiles, so a band's wall is one height
  for (j = 0; j < w; j++)
    for (i = 0; i < w; i++) {
      var s = 0,
        c = 0;

      for (var dj = -3; dj <= 3; dj++)
        for (var di = -3; di <= 3; di++) {
          var x = i + di,
            y = j + dj;

          if (x < 0 || y < 0 || x > n || y > n) continue;
          if (useMax) s = Math.max(s, G[y * w + x]);
          else s += G[y * w + x];
          c++;
        }

      S[j * w + i] = useMax ? s : s / c;
    }

  for (j = 0; j < w; j++)
    for (i = 0; i < w; i++) {
      var k = j * w + i,
        rr = Math.min(1, keep / Math.max(1e-6, S[k]));

      if (rr >= 1) continue;

      var off = phase ? phase(i, j) : 0,
        h = g[k] + off,
        b = Math.floor(h / band) * band;

      g[k] = b + (h - b) * rr - off;
    }

  return g;
}

/**
 * No small walls (round 03, the owner: 1-2 step walls look like
 * Minecraft): an edge that rises more than `max` but less than `max +
 * minWall` would be a short wall - its two ends are pulled together until
 * it is a slope; taller breaks are left as cliffs. g changed in place.
 */
export function relaxSmall(g, n, max, minWall, iters = 12) {
  var w = n + 1;

  for (var it = 0; it < iters; it++) {
    var moved = 0;

    for (var j = 0; j <= n; j++)
      for (var i = 0; i <= n; i++) {
        var k = j * w + i;

        for (var e = 0; e < 2; e++) {
          if (e === 0 ? i === n : j === n) continue;

          var q = e === 0 ? k + 1 : k + w,
            d = g[q] - g[k],
            a = Math.abs(d);

          if (a <= max || a >= max + minWall) continue;

          var fix = ((a - max) / 2) * Math.sign(d) * 0.9;

          g[k] += fix;
          g[q] -= fix;
          moved++;
        }
      }

    if (!moved) break;
  }

  return g;
}

/**
 * The height model's rule (CONCEPT track B): no grid point more than
 * `max` steps above (a needle) or below (a pit) all four neighbours - such
 * a point is brought to `max` from the nearest of them. g in place.
 */
export function clampNeedles(g, n, max = 3) {
  var w = n + 1;

  for (var j = 1; j < n; j++)
    for (var i = 1; i < n; i++) {
      var k = j * w + i,
        a = g[k - 1],
        b = g[k + 1],
        c = g[k - w],
        d = g[k + w],
        lo = Math.min(a, b, c, d),
        hi = Math.max(a, b, c, d);

      if (g[k] > hi + max) g[k] = hi + max;
      else if (g[k] < lo - max) g[k] = lo - max;
    }

  return g;
}
