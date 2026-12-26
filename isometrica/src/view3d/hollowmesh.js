/**
 * The hollows (core/hollows) of a chunk as geometry of their own: a tunnel's
 * floor, its straight walls and its ceiling, seen from inside - and the ways
 * into them cut out of the cliffs' skin (solidmesh.js), which stands straight
 * there. No three about, as chunkmesh.js.
 *
 * A vertex's colour: how much daylight comes in there, whether it is a floor,
 * whether the rock is dry (sandstone).
 * See isometrica/docs/view.md (Floors).
 */
import Terrain from "../core/terrain";
import { SIDES } from "../core/hollows";

// a step of the heights, tiles
var STEP = 0.25,
  // the daylight a tile further in from the way in has, of the last one's,
  // and the least there is
  FADES = 0.8,
  LEAST = 0.35,
  // how many tiles in it is looked for
  DEEP = 6;

// which way a side's wall looks: into the hollow
var INTO = [
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
  ],
  UP = [0, 1, 0],
  DOWN = [0, -1, 0];

function each(terrain, x0, y0, w, h, fn) {
  if (terrain.hollows === undefined || terrain.hollows.size() === 0) return;
  for (var y = Math.max(0, y0); y < Math.min(0x10000, y0 + h); y++)
    for (var x = Math.max(0, x0); x < Math.min(0x10000, x0 + w); x++) {
      var list = terrain.hollows.under(Terrain.convertToIndex(x, y));

      for (var i = 0; i < list.length; i++) fn(list[i], x, y);
    }
}

/** Whether there is a hollow under the tiles x0..x1, y0..y1. */
export function hollowed(terrain, x0, y0, x1, y1) {
  var any = false;

  each(terrain, x0, y0, x1 - x0 + 1, y1 - y0 + 1, function () {
    any = true;
  });

  return any;
}

// the grid point of a tile's corner
function point(x, y, corner) {
  return [x + (corner & 1), y + (corner >> 1)];
}

/**
 * The ways out of the hollows of those tiles onto the ground: {side, ends:
 * the edge's two grid points, lo, hi: from and to what height at each, tiles}.
 */
export function mouthsOf(terrain, x0, y0, w, h) {
  var out = [];

  each(terrain, x0, y0, w, h, function (o, x, y) {
    for (var k = 0; k < 4; k++) {
      var a = SIDES[k][0],
        b = SIDES[k][1],
        // (the ground's is the last: nothing is higher)
        g = terrain.hollows.openings(terrain, o, k).pop();

      if (g === undefined || Terrain.isUnder(g.cell)) continue;
      out.push({
        side: k,
        ends: [point(x, y, a), point(x, y, b)],
        lo: [
          Math.max(o.floor[a], g.floor[0]) * STEP,
          Math.max(o.floor[b], g.floor[1]) * STEP,
        ],
        hi: [o.ceiling[a] * STEP, o.ceiling[b] * STEP],
      });
    }
  });

  return out;
}

// the parts of polygon p ([along, up] points) over and under the line from
// a at 0 to b at 1
function split(p, a, b) {
  var over = [],
    under = [];

  for (var i = 0; i < p.length; i++) {
    var q = p[(i + 1) % p.length],
      d = p[i][1] - a - (b - a) * p[i][0],
      e = q[1] - a - (b - a) * q[0];

    if (d >= -1e-6) over.push(p[i]);
    if (d <= 1e-6) under.push(p[i]);
    if ((d > 1e-6 && e < -1e-6) || (d < -1e-6 && e > 1e-6)) {
      var t = d / (d - e),
        m = [
          p[i][0] + t * (q[0] - p[i][0]),
          p[i][1] + t * (q[1] - p[i][1]),
          t < 0.5 ? p[i][2] : q[2],
        ];

      over.push(m);
      under.push(m);
    }
  }

  return [over, under];
}

/**
 * Triangle a, b, c of a cliff's skin (solidmesh Writer `out`, whose corner is
 * grid point `at`) with the ways in cut out of it: whether it was in one's
 * wall - what is left of it is then written, and it is not to be.
 */
export function cutOut(out, a, b, c, mouths, at) {
  var p = out.positions,
    v = [a, b, c],
    left = null,
    cut = null;

  for (var i = 0; i < mouths.length; i++) {
    var m = mouths[i],
      axis = m.side % 2 === 0 ? 0 : 2,
      line = m.ends[0][axis >> 1] - at[axis >> 1],
      from = m.ends[0][1 - (axis >> 1)] - at[1 - (axis >> 1)],
      inIt = v.every(function (n) {
        var u = p[n * 3 + 2 - axis] - from;

        return (
          Math.abs(p[n * 3 + axis] - line) < 1e-4 && u > -1e-4 && u < 1 + 1e-4
        );
      });

    if (!inIt) continue;
    if (left === null) {
      cut = [axis, line, from];
      left = [
        v.map(function (n) {
          return [p[n * 3 + 2 - axis] - from, p[n * 3 + 1], n];
        }),
      ];
    }

    var next = [];

    left.forEach(function (poly) {
      var top = split(poly, m.hi[0], m.hi[1]),
        low = split(top[1], m.lo[0], m.lo[1])[1];

      if (top[0].length > 2) next.push(top[0]);
      if (low.length > 2) next.push(low);
    });
    left = next;
  }
  if (left === null) return false;

  left.forEach(function (poly) {
    var made = poly.map(function (q) {
      var o = q[2] * 3,
        xyz = [0, q[1], 0];

      xyz[cut[0]] = cut[1];
      xyz[2 - cut[0]] = q[0] + cut[2];

      return out.vertex(
        xyz[0],
        xyz[1],
        xyz[2],
        0,
        32767,
        0,
        out.colors[o],
        out.colors[o + 1],
        out.colors[o + 2],
      );
    });

    for (var n = 2; n < made.length; n++)
      out.facet(made[0], made[n - 1], made[n], true);
  });

  return true;
}

/**
 * How high the highest ceiling under the ground at x, y or beside it is,
 * tiles, and a little: a chunk's skirt hangs no lower.
 */
export function crownOf(terrain, x, y) {
  var top = -Infinity;

  each(
    terrain,
    Math.ceil(x) - 1,
    Math.ceil(y) - 1,
    Number.isInteger(x) ? 2 : 1,
    Number.isInteger(y) ? 2 : 1,
    function (o) {
      top = Math.max(top, Math.max.apply(null, o.ceiling) * STEP + 0.1);
    },
  );

  return top;
}

/**
 * The hollows under w by h tiles from x0, y0.
 *
 * @param {function(number, number): boolean} dry whether tile x, y is of dry
 *        land
 * @returns {Object|null} their geometry (shared/mesh's arrays), its corner at
 *          x0, y0; null: there are none
 */
export function hollowsOf(terrain, x0, y0, w, h, dry) {
  var pos = [],
    nor = [],
    col = [],
    idx = [],
    light = new Map();

  // four corners [x, y, z, daylight], round, looking the way n does
  function quad(p, n, floor, isDry) {
    var v = pos.length / 3,
      u = [0, 1, 2].map((i) => p[1][i] - p[0][i]),
      s = [0, 1, 2].map((i) => p[2][i] - p[0][i]),
      q = [0, 1, 2].map((i) => p[3][i] - p[0][i]);

    // (one of the two may be flat to nothing)
    function cross(a, b) {
      return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ];
    }

    [cross(u, s), cross(s, q)].forEach(function (c, t) {
      var l = Math.hypot(c[0], c[1], c[2]),
        way = c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0 ? -1 : 1;

      if (l < 1e-6) return;
      (t === 0 ? [0, 1, 2] : [0, 2, 3]).forEach(function (i) {
        pos.push(p[i][0], p[i][1], p[i][2]);
        for (var a = 0; a < 3; a++) nor.push((way * c[a] * 32767) / l);
        col.push(Math.round(255 * p[i][3]), floor ? 255 : 0, isDry ? 255 : 0);
      });
      idx.push(v, v + (way > 0 ? 1 : 2), v + (way > 0 ? 2 : 1));
      v += 3;
    });
  }

  // the daylight in a hollow: by how many tiles it is from the way in
  function dayIn(cell) {
    var had = light.get(cell);

    if (had !== undefined) return had;

    var seen = new Set([cell]),
      now = [cell],
      n = 0,
      out = LEAST;

    while (now.length > 0 && n < DEEP && out === LEAST) {
      var next = [];

      for (var c of now) {
        var o = terrain.hollows.get(c);

        for (var k = 0; k < 4; k++)
          terrain.hollows.openings(terrain, o, k).forEach(function (g) {
            if (!Terrain.isUnder(g.cell)) out = Math.pow(FADES, n);
            else if (!seen.has(g.cell)) {
              seen.add(g.cell);
              next.push(g.cell);
            }
          });
      }
      now = next;
      n++;
    }
    out = Math.max(LEAST, out);
    light.set(cell, out);

    return out;
  }

  // and at its corner: the mean of all that meet there
  function dayAt(o, x, y, corner) {
    var sum = 0,
      n = 0,
      at = point(x, y, corner);

    for (var q = 0; q < 4; q++)
      terrain.hollows
        .under(
          Terrain.convertToIndex(at[0] - 1 + (q & 1), at[1] - 1 + (q >> 1)),
        )
        .forEach(function (p) {
          if (
            p.floor[3 - q] < o.ceiling[corner] &&
            p.ceiling[3 - q] > o.floor[corner]
          ) {
            sum += dayIn(p.cell);
            n++;
          }
        });

    return sum / n;
  }

  each(terrain, x0, y0, w, h, function (o, x, y) {
    var isDry = dry(x, y),
      day = [0, 1, 2, 3].map((c) => dayAt(o, x, y, c)),
      f = o.floor;

    function at(corner, high) {
      var p = point(x - x0, y - y0, corner);

      return [p[0], high * STEP, p[1], day[corner]];
    }

    // a face of four corners, in two the way the ground's tops are
    function level(c, n, floor) {
      var turn =
        f[0] + f[3] === f[1] + f[2] ||
        Math.abs(f[0] - f[3]) > Math.abs(f[1] - f[2])
          ? [1, 3, 2, 0]
          : [0, 1, 3, 2];

      quad(
        turn.map((k) => at(k, c[k])),
        n,
        floor,
        isDry,
      );
    }

    level(o.floor, UP, true);
    level(o.ceiling, DOWN, false);

    for (var k = 0; k < 4; k++) {
      var a = SIDES[k][0],
        b = SIDES[k][1],
        up = [o.floor[a], o.floor[b]],
        top = [o.ceiling[a], o.ceiling[b]],
        wall = function (to) {
          if (to[0] <= up[0] && to[1] <= up[1]) return;
          quad(
            [
              at(a, up[0]),
              at(b, up[1]),
              at(b, Math.max(up[1], to[1])),
              at(a, Math.max(up[0], to[0])),
            ],
            INTO[k],
            false,
            isDry,
          );
        };

      terrain.hollows.openings(terrain, o, k).forEach(function (g) {
        wall([Math.min(g.floor[0], top[0]), Math.min(g.floor[1], top[1])]);
        up = [
          Math.max(up[0], Math.min(g.ceiling[0], top[0])),
          Math.max(up[1], Math.min(g.ceiling[1], top[1])),
        ];
      });
      wall(top);
    }
  });

  if (idx.length === 0) return null;

  return {
    positions: Float32Array.from(pos),
    normals: Int16Array.from(nor),
    colors: Uint8Array.from(col),
    indices: Uint32Array.from(idx),
    vertices: pos.length / 3,
    triangles: idx.length / 3,
  };
}
