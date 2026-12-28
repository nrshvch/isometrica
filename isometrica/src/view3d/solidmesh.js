/**
 * A chunk's ground out of the world's rock in three axes (terragen/solid),
 * with no three about - the page and the chunks' worker both make it. A
 * chunk with a cliff in it is the rock's skin (shared/voxel surface); one
 * with none is the tiles' mesh as it was (chunkmesh.js): the same ground, a
 * quarter of the triangles.
 *
 * A vertex's colour, as the ground's shader reads it: snow, a wood's floor,
 * dry land.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { surface } from "shared/voxel";
import Terrain from "../core/terrain";
import { SIDES } from "../core/hollows";
import { fill, STEP } from "../terragen/solid";
import { mouthsOf, cutOut, crownOf } from "./hollowmesh";
import { carvedAt, cornerAt } from "../terragen/cliffs";

// tiles of ground round a chunk; a skirt: how far inside the edge and how
// long, tiles
var PAD = 3,
  BACK = 0.25,
  HUNG = 4,
  NEAR = 1e-4;

// the way out over a tile's sides (core/hollows SIDES), and up
var OUT = [
    [-1, 0, 0],
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
  ],
  UP = [0, 1, 0];

/**
 * @param {Object} terrain the world's (core/terrain), with its rock
 * @param {number} x0 @param {number} y0 the chunk's corner, tiles
 * @param {number} w @param {number} h its size
 * @param {Uint8Array} colours what each tile shares out (chunkmesh tileOf),
 *        three a tile, a tile's margin round the chunk
 * @returns {Object|null} its ground, or null: the tiles' mesh is it
 */
export function solidOf(terrain, x0, y0, w, h, colours) {
  var seed = terrain.rock();

  if (seed === null || !walled(terrain, x0, y0, w, h)) return null;

  var built = terrain.world && terrain.world.buildingService,
    s = fill(
      function (x, y) {
        return terrain.getGridPointHeight(x, y);
      },
      { x: x0 - PAD, y: y0 - PAD, w: w + 2 * PAD, h: h + 2 * PAD },
      Terrain.MAX_SLOPE,
      function (x, y) {
        return built !== undefined && built.get((y << 16) ^ x) !== null;
      },
    ),
    LAYERS = s.layers,
    f = s.f,
    nx = s.nx,
    ny = s.ny,
    nz = s.nz,
    // the chunk's first tile's sample
    m = PAD + 1,
    box = [m, m + w, m, m + h],
    out = new Writer(),
    // the ways into the hollows, on the chunk's edges too, and the grid
    // points they stand between: the cliff is straight there
    mouths = mouthsOf(terrain, x0 - 1, y0 - 1, w + 2, h + 2),
    held = new Set(),
    // the tiles on corners of their own, those round the chunk too, by their
    // place in it: left out of the skin, which goes on as if they were not
    // there, and drawn by themselves (ledge)
    ledges = ledgesOf(terrain, x0, y0, w, h);

  ledges.forEach(function (o) {
    for (var q = 0; q < 4; q++)
      held.add((o.y + (q >> 1)) * 65537 + o.x + (q & 1));
  });

  mouths.forEach(function (m) {
    m.ends.forEach(function (p) {
      held.add(p[1] * 65537 + p[0]);
    });
  });

  // the vertices where the ground breaks (place)
  var breaks = [],
    // how far each wall's vertex went, by its corner and height (into)
    moved = new Map(),
    // the ground's slope at each, along x and along y (none: by the field),
    // and which are a wall's, between its brow and its foot
    slopes = [],
    walls = [],
    g = surface(f, nx, ny, nz, box, place);

  for (var v = 0; v < g.vertices; v++) {
    var X = g.at[v * 3],
      Y = g.at[v * 3 + 1],
      Z = g.at[v * 3 + 2],
      // the ground's slope over a tile either side: it lies as smooth as
      // the tiles' mesh, its steps not seen
      gx = at(f, X - 1, Y, Z) - at(f, X + 1, Y, Z),
      gy = at(f, X, Y - LAYERS, Z) - at(f, X, Y + LAYERS, Z),
      gz = at(f, X, Y, Z - 1) - at(f, X, Y, Z + 1),
      own = slopes[v];

    // (by a cliff the field is the air past it: level ground is level)
    if (own !== null) {
      gy = gy < 0 ? -1 : 1;
      gx = -own[0] * gy;
      gz = -own[1] * gy;
    }

    var l = 32767 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1),
      // what the tiles share out, between their middles
      tx = Math.min(w + 0.99, Math.max(0, X - m + 1)),
      ty = Math.min(h + 0.99, Math.max(0, Z - m + 1));

    out.vertex(
      X - m + 0.5,
      s.z0 + Y / LAYERS,
      Z - m + 0.5,
      gx * l,
      gy * l,
      gz * l,
      share(tx, ty, 0),
      share(tx, ty, 1),
      share(tx, ty, 2),
    );
  }

  for (var t = 0; t < g.indices.length; t += 3)
    if (
      ledges.size > 0 &&
      onLedge(g.indices[t], g.indices[t + 1], g.indices[t + 2])
    )
      continue;
    else if (
      mouths.length > 0 &&
      cutOut(out, g.indices[t], g.indices[t + 1], g.indices[t + 2], mouths, [
        x0,
        y0,
      ])
    )
      continue;
    else if (
      breaks[g.indices[t]] ||
      breaks[g.indices[t + 1]] ||
      breaks[g.indices[t + 2]]
    )
      out.facet(
        g.indices[t],
        g.indices[t + 1],
        g.indices[t + 2],
        walls[g.indices[t]] ||
          walls[g.indices[t + 1]] ||
          walls[g.indices[t + 2]],
      );
    else out.triangle(g.indices[t], g.indices[t + 1], g.indices[t + 2]);

  ledges.forEach(ledge);

  var hem = out.v;

  skirt();
  g = out.finish();
  g.hem = hem;

  return g;

  // whether a triangle of the skin is a ledge's top, or a wall at its edge
  function onLedge(a, b, c) {
    var p = out.positions,
      x = [p[a * 3], p[b * 3], p[c * 3]],
      z = [p[a * 3 + 2], p[b * 3 + 2], p[c * 3 + 2]],
      lx = Math.min.apply(null, x),
      hx = Math.max.apply(null, x),
      lz = Math.min.apply(null, z),
      hz = Math.max.apply(null, z);

    // (a wall on the line between two tiles is of both)
    for (var i = Math.ceil(hx - 1 - NEAR); i <= lx + NEAR; i++)
      for (var j = Math.ceil(hz - 1 - NEAR); j <= lz + NEAR; j++)
        if (ledges.has(j * 65537 + i)) return true;

    return false;
  }

  // a tile on corners of its own: its top, and a wall over each side down, or
  // up, to the tile there - one of two such side by side has the wall between
  function ledge(o) {
    var x = o.x - x0,
      y = o.y - y0,
      c = o.corners,
      n = [0, 0, 0, 0];

    if (x < 0 || y < 0 || x >= w || y >= h) return;

    var at = [0, 1, 2, 3].map(function (k) {
      return [x + (k & 1), c[k] * STEP, y + (k >> 1)];
    });

    if (
      c[0] + c[3] === c[1] + c[2] ||
      Math.abs(c[0] - c[3]) > Math.abs(c[1] - c[2])
    ) {
      face(at[0], at[1], at[2], UP);
      face(at[3], at[1], at[2], UP);
    } else {
      face(at[0], at[2], at[3], UP);
      face(at[0], at[1], at[3], UP);
    }

    for (var k = 0; k < 4; k++) {
      var nx = o.x + OUT[k][0],
        ny = o.y + OUT[k][2];

      if (nx < 0 || ny < 0 || nx > 0xffff || ny > 0xffff) continue;

      var next = Terrain.convertToIndex(nx, ny);

      if (k < 2 && terrain.ownCorners(next) !== null) continue;
      terrain.tileCorners(next, n);

      var a = at[SIDES[k][0]],
        b = at[SIDES[k][1]],
        d = [a[0], n[SIDES[(k + 2) & 3][0]] * STEP, a[2]],
        e = [b[0], n[SIDES[(k + 2) & 3][1]] * STEP, b[2]],
        da = a[1] - d[1],
        db = b[1] - e[1];

      // the edges cross: a wall this way and one that way, a corner each
      if (da * db < 0) {
        var t = da / (da - db),
          m = [0, 1, 2].map((v) => a[v] + (b[v] - a[v]) * t);

        wall(a, d, m, da, k);
        wall(b, e, m, db, k);
      } else {
        if (da !== 0) wall(a, d, b, da, k);
        if (db !== 0) wall(d, e, b, db, k);
      }
    }
  }

  // a wall's triangle, over side k, looking out of the tile where it stands
  // over the one there, into it where it lies under
  function wall(a, b, c, over, k) {
    face(
      a,
      b,
      c,
      over > 0
        ? OUT[k]
        : OUT[k].map(function (v) {
            return -v;
          }),
    );
  }

  // a triangle lit flat, seen from the side it looks to
  function face(a, b, c, to) {
    var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
      turned =
        (u[1] * v[2] - u[2] * v[1]) * to[0] +
          (u[2] * v[0] - u[0] * v[2]) * to[1] +
          (u[0] * v[1] - u[1] * v[0]) * to[2] <
        0,
      ids = [a, turned ? c : b, turned ? b : c].map(function (p) {
        return out.vertex(
          p[0],
          p[1],
          p[2],
          0,
          32767,
          0,
          share(p[0] + 0.5, p[2] + 0.5, 0),
          share(p[0] + 0.5, p[2] + 0.5, 1),
          share(p[0] + 0.5, p[2] + 0.5, 2),
        );
      });

    if (
      to === UP ||
      mouths.length === 0 ||
      !cutOut(out, ids[0], ids[1], ids[2], mouths, [x0, y0])
    )
      out.facet(ids[0], ids[1], ids[2], to !== UP);
  }

  // a vertex where tiles meet stands on their corner, at the height they
  // have there (solid.js skin): the map's ground, under what is built too. A
  // wall between two has its brow and foot on their line and a corner a
  // storey (a tile's height) between, which goes sideways only, into the
  // rock (into)
  function place(i, j, k, P) {
    var y = s.z0 + P[1] / LAYERS,
      beside = false,
      bed = false,
      flat = true,
      best = 0,
      tally = new Map(),
      lo = -Infinity,
      hi = Infinity,
      mid = false,
      // the cells of the two, and of the vertex
      loJ = j,
      hiJ = j,
      cell = j,
      seen = [];

    for (var q = 0; q < 4; q++) {
      var c = (k + (q >> 1)) * nx + i + (q & 1),
        list = s.skin(c),
        laid = s.beds.get(c),
        z = s.z0 + j / LAYERS;

      if (laid !== undefined && z > laid[4] - 1 && z < laid[4] + 1.5)
        beside = true;
      for (var e = 0; e < list.length; e++) {
        var at = list[e],
          h = at.own[3 - q];

        if (at.j < j) {
          if (h > lo) loJ = at.j;
          lo = Math.max(lo, h);
        } else if (at.j > j) {
          if (h < hi) hiJ = at.j;
          hi = Math.min(hi, h);
        } else {
          // one vertex for them all: two heights so near are not both had.
          // What is built on goes first, a flat tile next, then the most
          var own = at.own,
            worth =
              (at.bed ? 100 : 0) +
              (own[0] === own[1] && own[1] === own[2] && own[2] === own[3]
                ? 10
                : 0);

          if (at.bed) bed = true;
          tally.set(h, (tally.get(h) || 0) + 1 + worth);
        }
      }
      seen.push(list);
    }

    tally.forEach(function (most, h) {
      if (most > best) {
        best = most;
        y = h;
      }
    });

    if (best === 0) {
      y = lo < hi ? nearest(y, lo, hi) : lo;
      mid = y > lo && y < hi;
      if (!mid) cell = y === hi ? hiJ : loJ;
    }
    walls.push(mid);
    slopes.push(null);
    P[1] = (y - s.z0) * LAYERS;
    P[0] = i + 0.5;
    P[2] = k + 0.5;
    if (!beside && !bed) {
      // (two of a corner's at one height are one point: they go together)
      var key = (k * nx + i) * 4096 + Math.round((y - s.z0) * LAYERS),
        same = moved.get(key);

      if (same === undefined) {
        into(i, cell, k, y, mid ? Math.min(y - lo, hi - y) : 0, seen, P);
        moved.set(key, [P[0], P[2]]);
      } else {
        P[0] = same[0];
        P[2] = same[1];
      }
    }
    for (q = 0; q < 4; q++)
      flat =
        flat &&
        seen[q].some(function (at) {
          return Math.abs(at.own[3 - q] - y) < 0.01;
        });
    breaks.push(!bed && !flat);
    if (flat) slopes[slopes.length - 1] = slopeAt(seen, y);
  }

  // A wall's vertex at the tiles' corner i, k moved sideways, whole steps:
  // clear is how far it is from the wall's brow and foot (0: it is one).
  function into(i, j, k, y, clear, seen, P) {
    var rock = [],
      x = x0 - PAD + i,
      z = y0 - PAD + k,
      n = 0,
      sx = 0,
      sz = 0,
      brow = browOf(i, j, k, y, seen),
      q;

    for (q = 0; q < 4; q++) {
      var o = ((k + (q >> 1)) * nx + i + (q & 1)) * ny + j;

      rock[q] = q === brow || (f[o] > 0 && f[o + 1] > 0);
      if (rock[q]) {
        n++;
        sx += q & 1 ? 1 : -1;
        sz += q >> 1 ? 1 : -1;
      }
    }
    if (held.has(z * 65537 + x)) return;
    // (rock at two corners across from each other: as it is)
    if (n === 0 || n === 4 || (n === 2 && sx === 0 && sz === 0)) return;
    // (the sea comes up to the tiles' line)
    if (y < 0.5 && lowest(seen) <= 0) return;
    // (whole under what stands on it)
    for (q = 0; q < 4; q++) if (rock[q] && seen[q].some((at) => at.bed)) return;

    var by = brow < 0 ? carvedAt(seed, x, z, y) : 0,
      // where to look how thick it is: under the brow
      at = brow < 0 ? j : j - 1;

    // a corner of the cliff: cut the same from foot to brow
    if (n === 1) by = Math.max(by, cornerAt(seed, x, z));
    if (brow < 0)
      by = Math.min(
        by,
        clear > 0 ? Math.floor(clear / STEP + 1e-6) : undercut(rock),
      );
    if (by === 0) return;
    sx = Math.sign(sx);
    sz = Math.sign(sz);
    // (both ways, and a wall across the tile it goes into as well: the two
    // meet in its middle)
    if (
      sx !== 0 &&
      sz !== 0 &&
      !stone((k + (sz > 0 ? 2 : -1)) * nx + i + (sx > 0 ? 2 : -1), at)
    )
      by = 1;
    P[0] += sx * Math.min(by, thick(i, at, k, sx, 0, n === 1 ? sz : 0)) * STEP;
    P[2] += sz * Math.min(by, thick(i, at, k, 0, sz, n === 1 ? sx : 0)) * STEP;

    // a cliff's foot goes in where the ground under it is level: it goes on
    // in under the rock, its tiles whole
    function undercut(rock) {
      for (q = 0; q < 4; q++)
        if (
          rock[q]
            ? !seen[q].some((at) => at.j > j && at.own[3 - q] > y + 1)
            : !seen[q].some(
                (at) =>
                  at.j === j && at.own.every((h) => Math.abs(h - y) < 1e-3),
              )
        )
          return 0;

      return 2;
    }
  }

  // the four tiles' slope where they meet at y, all of them, the mean of it
  function slopeAt(seen, y) {
    var sx = 0,
      sz = 0;

    for (var q = 0; q < 4; q++) {
      var c = 3 - q,
        own = seen[q].find(function (at) {
          return Math.abs(at.own[c] - y) < 0.01;
        }).own;

      sx += (own[c | 1] - own[c & 2]) / 4;
      sz += (own[c | 2] - own[c & 1]) / 4;
    }

    return [sx, sz];
  }

  // which of the four tiles round i, k is a cliff's corner with its brow
  // here, the other three a storey under it or more; -1: none
  function browOf(i, j, k, y, seen) {
    var one = -1;

    for (var q = 0; q < 4; q++)
      if (f[((k + (q >> 1)) * nx + i + (q & 1)) * ny + j] > 0) {
        if (one >= 0) return -1;
        one = q;
      }
    if (one < 0) return -1;
    for (q = 0; q < 4; q++) {
      var top = seen[q][seen[q].length - 1];

      if (!top) return -1;
      if (
        q === one ? Math.abs(top.own[3 - q] - y) > 0.01 : top.own[3 - q] > y - 1
      )
        return -1;
    }

    return one;
  }

  // how far a wall may go in along sx, sz, steps, 3 at most: one where the
  // rock before it, or a tile to a side of that, is a tile wide - from both
  // sides so, a half of it is left; on that side alone the corner goes to
  // (one: 1 or -1 along the wall, 0: a wall both ways)
  function thick(i, j, k, sx, sz, one) {
    if (sx + sz === 0) return 0;

    var a = sx + sz > 0 ? 1 : 0;

    for (var q = one > 0 ? 1 : -1; q <= (one < 0 ? 0 : 2); q++) {
      var c = sx !== 0 ? (k + q) * nx + i + a : (k + a) * nx + i + q,
        behind = c + (sx !== 0 ? sx : sz * nx);

      if (stone(c, j) && !stone(behind, j)) return 1;
    }

    return 3;
  }

  // how high the lowest of the tiles round a vertex is
  function lowest(seen) {
    return Math.min.apply(
      null,
      seen.map((list) => list[list.length - 1].z),
    );
  }

  // whether column c is rock at a vertex's cell j, all of it
  function stone(c, j) {
    return f[c * ny + j] > 0 && f[c * ny + j + 1] > 0;
  }

  // the storey nearest to y in a wall from lo to hi, or its brow or foot:
  // half a storey clear of both
  function nearest(y, lo, hi) {
    var clear = 0.5 - 1e-6,
      m = Math.max(Math.ceil(lo + clear - 1e-6), Math.round(y));

    m = Math.min(Math.floor(hi - clear + 1e-6), m);
    if (m < lo + clear || Math.abs(m - y) > Math.min(y - lo, hi - y))
      return y - lo < hi - y ? lo : hi;

    return m;
  }

  // a skirt under each edge, inside it, as the tiles' mesh has (chunkmesh
  // skirted): a chunk beside it still its stand-in stands a step off
  function skirt() {
    var sides = [
      [w, (n) => [n, BACK], false],
      [w, (n) => [n, h - BACK], true],
      [h, (n) => [BACK, n], true],
      [h, (n) => [w - BACK, n], false],
    ];

    sides.forEach(function (side) {
      var last = -1;

      for (var n = 0; n <= side[0]; n++) {
        var at = side[1](n),
          top = rim(Math.round(at[0]), Math.round(at[1])),
          tx = at[0] + 0.5,
          ty = at[1] + 0.5,
          v;

        for (var d = 0; d < 2; d++) {
          v = out.vertex(
            at[0],
            // (not down through a hollow's ceiling)
            d === 0
              ? top - 0.06
              : Math.min(
                  top - 0.06,
                  Math.max(
                    top - 0.06 - HUNG,
                    crownOf(terrain, x0 + at[0], y0 + at[1]),
                  ),
                ),
            at[1],
            0,
            32767,
            0,
            share(tx, ty, 0),
            share(tx, ty, 1),
            share(tx, ty, 2),
          );
        }
        if (last >= 0) {
          if (side[2]) {
            out.hang(last - 1, last, v);
            out.hang(last - 1, v, v - 1);
          } else {
            out.hang(last - 1, v, last);
            out.hang(last - 1, v - 1, v);
          }
        }
        last = v;
      }
    });
  }

  // how high the ground is at least at a corner of the chunk's tiles
  function rim(x, y) {
    var top = Infinity;

    for (var q = 0; q < 4; q++) {
      var list = s.skin((m - 1 + y + (q >> 1)) * nx + m - 1 + x + (q & 1));

      top = Math.min(top, list[list.length - 1].own[3 - q]);

      var o = ledges.get((y - 1 + (q >> 1)) * 65537 + x - 1 + (q & 1));

      if (o !== undefined) top = Math.min(top, o.corners[3 - q] * STEP);
    }

    return top;
  }

  // the field between its samples
  function at(f, x, y, z) {
    x = Math.min(nx - 1.001, Math.max(0, x));
    y = Math.min(ny - 1.001, Math.max(0, y));
    z = Math.min(nz - 1.001, Math.max(0, z));

    var i = x | 0,
      j = y | 0,
      k = z | 0,
      p = (k * nx + i) * ny + j,
      q = p + ny,
      r = p + nx * ny,
      e = r + ny,
      u = x - i,
      v = y - j,
      n = z - k;

    return (
      ((f[p] * (1 - v) + f[p + 1] * v) * (1 - u) +
        (f[q] * (1 - v) + f[q + 1] * v) * u) *
        (1 - n) +
      ((f[r] * (1 - v) + f[r + 1] * v) * (1 - u) +
        (f[e] * (1 - v) + f[e + 1] * v) * u) *
        n
    );
  }

  // colours has a tile's margin: tile i's middle is at i + 1.5 of it
  function share(x, y, n) {
    var i = x | 0,
      j = y | 0,
      u = x - i,
      v = y - j,
      q = (j * (w + 2) + i) * 3 + n,
      r = q + (w + 2) * 3;

    return (
      (colours[q] * (1 - u) + colours[q + 3] * u) * (1 - v) +
      (colours[r] * (1 - u) + colours[r + 3] * u) * v
    );
  }
}

// the tiles on corners of their own in w by h of them from x0, y0 and one
// round: {x, y, corners}, by j * 65537 + i in there
function ledgesOf(terrain, x0, y0, w, h) {
  var out = new Map();

  if (!(terrain.owned > 0)) return out;
  for (var j = -1; j <= h; j++)
    for (var i = -1; i <= w; i++) {
      var x = x0 + i,
        y = y0 + j;

      if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) continue;

      var c = terrain.ownCorners(Terrain.convertToIndex(x, y));

      if (c !== null) out.set(j * 65537 + i, { x: x, y: y, corners: c });
    }

  return out;
}

// whether an edge of a tile in the chunk or beside it is a cliff's, or a
// tile there is on corners of its own
function walled(terrain, x0, y0, w, h) {
  var most = Terrain.MAX_SLOPE;

  for (var y = y0 - 2; y <= y0 + h + 2; y++)
    for (var x = x0 - 2; x <= x0 + w + 2; x++) {
      if (x < 0 || y < 0 || x > 0xfffe || y > 0xfffe) continue;

      var a = terrain.getGridPointHeight(x, y);

      if (
        (terrain.owned > 0 &&
          terrain.ownCorners(Terrain.convertToIndex(x, y)) !== null) ||
        Math.abs(a - terrain.getGridPointHeight(x + 1, y)) > most ||
        Math.abs(a - terrain.getGridPointHeight(x, y + 1)) > most
      )
        return true;
    }

  return false;
}

// a geometry growing: its ground's triangles, and its skirt's
function Writer() {
  this.positions = [];
  this.normals = [];
  this.colors = [];
  this.lit = [];
  this.hem = [];
  this.v = 0;
}

Writer.prototype.vertex = function (x, y, z, nx, ny, nz, r, g, b) {
  this.positions.push(x, y, z);
  this.normals.push(nx, ny, nz);
  this.colors.push(r, g, b);

  return this.v++;
};

Writer.prototype.triangle = function (a, b, c) {
  this.lit.push(a, b, c);
};

// one with its own vertices, lit flat: at a break, a crease; a wall's no
// more level than bare rock is (ground.js: no grass on a ledge in it)
Writer.prototype.facet = function (a, b, c, wall) {
  var p = this.positions,
    q = this.colors,
    u = [0, 1, 2].map((n) => p[b * 3 + n] - p[a * 3 + n]),
    w = [0, 1, 2].map((n) => p[c * 3 + n] - p[a * 3 + n]),
    x = u[1] * w[2] - u[2] * w[1],
    y = u[2] * w[0] - u[0] * w[2],
    z = u[0] * w[1] - u[1] * w[0];

  if (wall) y = Math.min(y, 0.4 * Math.hypot(x, z));

  var l = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1),
    self = this,
    own = [a, b, c].map(function (v) {
      v *= 3;

      return self.vertex(
        p[v],
        p[v + 1],
        p[v + 2],
        x * l,
        y * l,
        z * l,
        q[v],
        q[v + 1],
        q[v + 2],
      );
    });

  this.triangle(own[0], own[1], own[2]);
};

// a skirt's: drawn, but it casts nothing
Writer.prototype.hang = function (a, b, c) {
  this.hem.push(a, b, c);
};

Writer.prototype.finish = function () {
  var n = this.lit.length + this.hem.length,
    indices = this.v <= 65535 ? new Uint16Array(n) : new Uint32Array(n);

  indices.set(this.lit);
  indices.set(this.hem, this.lit.length);

  return {
    positions: Float32Array.from(this.positions),
    normals: Int16Array.from(this.normals),
    colors: Uint8Array.from(this.colors),
    indices: indices,
    vertices: this.v,
    triangles: n / 3,
    // how many indices cast: all but its skirt's
    cast: this.lit.length,
  };
};
