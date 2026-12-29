/**
 * A chunk's ground out of the store in three axes (field.js), with no three
 * and no core about - the page and the chunks' worker both make it: the skin
 * between rock and air (shared/voxel surface), each vertex put on the tiles'
 * corners at the heights of the surface it is of, and the tops round tiles on
 * corners of their own by a second pass (ledge.js).
 *
 * A vertex's colour, as the ground's shader reads it: snow, a wood's floor,
 * dry land.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { surface } from "shared/voxel";
import { BED, DUG, LAYERS, UP, broken, fill } from "./field.js";
import { STEP } from "./spans.js";
import { carve } from "./carve.js";
import { Ledges } from "./ledge.js";
import { Writer } from "./writer.js";

// tiles of ground round a chunk; a skirt: how far inside the edge and how
// long, tiles
var PAD = 3,
  BACK = 0.25,
  HUNG = 4,
  // how near a dug surface is to a wall's point that stands as it was dug,
  // tiles
  BY = 1.6,
  // a line's number: its z times so much and its x
  WIDE = 65537,
  // what a quad is (pick): dug or heaped, a floor
  CUT = 1,
  FLOOR = 2,
  OUT = -1,
  out = new Writer(),
  aside = [0, 0];

/**
 * @param {Object} ground the store (store.js)
 * @param {number} x0 @param {number} y0 the chunk's corner, tiles
 * @param {number} w @param {number} h its size
 * @param {Object} by what it takes of the world:
 *   seed: the rock's, for the carving;
 *   colours: what each tile shares out (chunkmesh tileOf), three a tile, a
 *     tile's margin round the chunk;
 *   stands(x, y, ?corners): whether something stands on that tile's ground
 *     (null) or on that floor under it - none without;
 *   day(x, y, n): how much daylight, 0..1, is in the nth stretch of air of a
 *     tile from below (light.js) - all of it without;
 *   always: also where nothing needs it (broken)
 * @returns {Object|null} its ground - positions, normals, colors, indices,
 *          cast: how many indices are not its skirt's, hem: how many vertices,
 *          marks (writer.js) where anything is dug - or null: the tiles' mesh
 *          is it
 */
export function meshOf(ground, x0, y0, w, h, by) {
  if (!by.always && !broken(ground, x0, y0, w, h)) return null;

  var seed = by.seed,
    colours = by.colours,
    s = fill(ground, x0 - PAD, y0 - PAD, w + 2 * PAD, h + 2 * PAD, by.stands),
    f = s.f,
    nx = s.nx,
    ny = s.ny,
    nz = s.nz,
    z0 = s.z0,
    first = s.first,
    J = s.j,
    MID = s.mid,
    OWN = s.own,
    KIND = s.kind,
    // the chunk's first tile's sample
    m = PAD + 1,
    ledges = new Ledges({
      ground: ground,
      seed: seed,
      x0: x0,
      y0: y0,
      w: w,
      h: h,
      built: function (x, y) {
        return by.stands !== undefined && by.stands(x, y, null);
      },
    }),
    owned = ledges.points.size > 0,
    // the vertices where the ground breaks (place), a wall's between its brow
    // and its foot, and the ground's slope at each (none: by the field)
    breaks = [],
    walls = [],
    sx = [],
    sz = [],
    // the line over a grid point each is of, before it went off it
    line = [],
    // how far each wall's vertex went, by its corner and height (into)
    moved = new Map(),
    // the four columns round a vertex and its two heights to choose of
    col = [0, 0, 0, 0],
    hs = [],
    worth = [],
    rock = [false, false, false, false],
    g,
    v;

  out.reset();
  g = surface(
    f,
    nx,
    ny,
    nz,
    [m, m + w, m, m + h],
    place,
    owned || s.dug ? pick : undefined,
  );

  for (v = 0; v < g.vertices; v++) {
    var X = g.at[v * 3],
      Y = g.at[v * 3 + 1],
      Z = g.at[v * 3 + 2],
      // the ground's slope over a tile either side: it lies as smooth as
      // the tiles' mesh, its steps not seen
      gy = at(X, Y - LAYERS, Z) - at(X, Y + LAYERS, Z),
      gx,
      gz;

    // (by a cliff the field is the air past it: level ground is level)
    if (sx[v] === null) {
      gx = at(X - 1, Y, Z) - at(X + 1, Y, Z);
      gz = at(X, Y, Z - 1) - at(X, Y, Z + 1);
    } else {
      gy = gy < 0 ? -1 : 1;
      gx = -sx[v] * gy;
      gz = -sz[v] * gy;
    }

    var l = 32767 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1),
      // what the tiles share out, between their middles
      tx = Math.min(w + 0.99, Math.max(0, X - m + 1)),
      ty = Math.min(h + 0.99, Math.max(0, Z - m + 1));

    out.vertex(
      X - m + 0.5,
      z0 + Y / LAYERS,
      Z - m + 0.5,
      gx * l,
      gy * l,
      gz * l,
      share(tx, ty, 0),
      share(tx, ty, 1),
      share(tx, ty, 2),
    );
  }

  for (var t = 0; t < g.indices.length; t += 3) {
    var a = g.indices[t],
      b = g.indices[t + 1],
      c = g.indices[t + 2],
      tag = g.tags === null ? 0 : g.tags[t / 3];

    if (tag & CUT)
      marked(out.facet(a, b, c, false), (tag & FLOOR) !== 0, [
        line[a],
        line[b],
        line[c],
      ]);
    else if (breaks[a] || breaks[b] || breaks[c])
      out.facet(a, b, c, walls[a] || walls[b] || walls[c]);
    else out.triangle(a, b, c);
  }

  ledges.draw(
    function (at, slopes, dug) {
      var ids = at.map(function (p, n) {
        var gx = slopes === null ? 0 : slopes[n * 2],
          gz = slopes === null ? 0 : slopes[n * 2 + 1],
          l =
            32767 /
            Math.sqrt(gx * gx * STEP * STEP + 1 + gz * gz * STEP * STEP);

        return laid(p, -gx * STEP * l, l, -gz * STEP * l);
      });

      if (dug)
        marked(
          out.facet(ids[0], ids[1], ids[2], false),
          true,
          at.map((p) => p[3]),
        );
      else if (slopes === null) out.facet(ids[0], ids[1], ids[2], false);
      else out.triangle(ids[0], ids[1], ids[2]);
    },
    function (at, tiles) {
      var ids = at.map((p) => laid(p, 0, 32767, 0)),
        cut = tiles !== null && isCut(at, tiles),
        one = out.facet(ids[0], ids[1], ids[2], !cut);

      if (cut)
        marked(
          one,
          false,
          at.map((p) => p[3]),
        );
    },
  );

  var hem = out.v;

  skirt();
  g = out.finish();
  g.hem = hem;

  return g;

  // the column of the chunk's tile i, j
  function columnOf(i, j) {
    return (j + m) * nx + i + m;
  }

  // whether a wall of the ledges' is of dug rock: where there was rock before
  // there was its air, or its rock was heaped there
  function isCut(at, tiles) {
    var z = (at[0][0] + at[1][0] + at[2][0]) / 3;

    return (
      z > s.natural[columnOf(tiles[0][0], tiles[0][1])] ||
      z < s.natural[columnOf(tiles[1][0], tiles[1][1])]
    );
  }

  // a facet of dug rock, its first vertex v, the lines its three are of: what
  // the shader is to know of it
  function marked(v, floor, lines) {
    var p = out.positions,
      x = (p[v * 3] + p[v * 3 + 3] + p[v * 3 + 6]) / 3,
      z = (p[v * 3 + 2] + p[v * 3 + 5] + p[v * 3 + 8]) / 3,
      dry = share(Math.floor(x) + 1, Math.floor(z) + 1, 2) > 127;

    for (var n = 0; n < 3; n++)
      out.mark(v + n, dayAt(lines[n], p[(v + n) * 3 + 1]), floor, dry);
  }

  // the daylight on a line (z * WIDE + x) at height y: the mean of the air's
  // round it
  function dayAt(at, y) {
    if (by.day === undefined) return 1;

    var sum = 0,
      n = 0,
      // (one more over its edge: the chunk's own begin at 0)
      k = Math.floor((at + 1) / WIDE),
      i = at - k * WIDE;

    for (var q = 0; q < 4; q++) {
      var ti = i - 1 + (q & 1),
        tk = k - 1 + (q >> 1),
        c = columnOf(ti, tk);

      for (var e = first[c]; e < first[c + 1]; e += 2)
        if (
          y > OWN[e * 4 + 3 - q] - 0.01 &&
          (e === first[c + 1] - 1 || y < OWN[e * 4 + 7 - q] + 0.01)
        ) {
          sum += by.day(x0 + ti, y0 + tk, (e - first[c]) / 2);
          n++;
        }
    }

    return n === 0 ? 1 : sum / n;
  }

  // a vertex of the ledges' [height, x, z], tiles
  function laid(p, nx, ny, nz) {
    return out.vertex(
      p[1],
      p[0],
      p[2],
      nx,
      ny,
      nz,
      share(p[1] + 0.5, p[2] + 0.5, 0),
      share(p[1] + 0.5, p[2] + 0.5, 1),
      share(p[1] + 0.5, p[2] + 0.5, 2),
    );
  }

  // what the quad round an edge of the field is: OUT where it is the ledges'
  function pick(o, way) {
    var j = o % ny,
      a = (o - j) / ny,
      i = (a % nx) - m,
      k = ((a / nx) | 0) - m,
      e = first[a],
      last = first[a + 1] - 1;

    if (way === 0) {
      while (J[e] < j) e++;
      if (owned && e === last && ledges.has(i, i + 1, k, k + 1)) return OUT;

      return (KIND[e] & DUG ? CUT : 0) | (KIND[e] & UP ? FLOOR : 0);
    }

    var ni = way === 1 ? i + 1 : i,
      nk = way === 1 ? k : k + 1,
      b = columnOf(ni, nk),
      // the one of rock there, and the one of air
      r = f[o] > 0 ? a : b,
      s0 = f[o] > 0 ? b : a,
      z = z0 + j / LAYERS;

    if (owned && ledges.has(ni, i + 1, nk, k + 1)) {
      var over = first[r],
        under = first[s0];

      while (J[over] < j) over++;
      while (under + 1 < first[s0 + 1] && J[under + 1] < j) under++;
      if (
        ledges.takes(
          r === a ? [i, k] : [ni, nk],
          over - first[r],
          r === a ? [ni, nk] : [i, k],
          under - first[s0],
          [ni, nk],
          [i + 1, k + 1],
        )
      )
        return OUT;
    }

    return z < s.natural[s0] || z >= s.natural[r] ? CUT : 0;
  }

  // a vertex where tiles meet stands on their corner, at the height they
  // have there: the surface's, under what is built too. A wall between two
  // has its brow and foot on their line and a corner a storey (a tile's
  // height) between, which goes sideways only, into the rock (into)
  function place(i, j, k, P) {
    var y = z0 + P[1] / LAYERS,
      z = z0 + j / LAYERS,
      li = i - PAD,
      lk = k - PAD,
      beside = false,
      bed = false,
      mid = false,
      best = 0,
      lo = -Infinity,
      hi = Infinity,
      // the cells of the two, and of the vertex
      loJ = j,
      hiJ = j,
      cell = j,
      // a line the ledges draw to that a tunnel comes to; one of theirs: what
      // is under the ground has it, the tops are drawn by themselves
      noted = owned && ledges.deep(li, lk),
      deep = false,
      q,
      e,
      n,
      c;

    hs.length = worth.length = 0;
    for (q = 0; q < 4; q++) col[q] = (k + (q >> 1)) * nx + i + (q & 1);
    if (noted && ledges.points.has(lk * WIDE + li))
      for (q = 0; q < 4; q++)
        for (e = first[col[q]]; e < first[col[q] + 1] - 1; e++)
          if (J[e] === j) deep = true;

    for (q = 0; q < 4; q++) {
      c = col[q];

      var end = first[c + 1];

      for (e = first[c]; e < end; e++) {
        var own = OWN[e * 4 + 3 - q],
          isBed = (KIND[e] & BED) !== 0;

        // (what stands holds its own walls: from a storey under it to a
        // storey and a half over it, in its rock and up to its ceiling)
        if (
          isBed &&
          z > MID[e] - 1 &&
          z < MID[e] + 1.5 &&
          (e === first[c] || j > J[e - 1]) &&
          (e + 1 === end || j <= J[e + 1])
        )
          beside = true;
        if (J[e] < j) {
          if (own > lo) {
            loJ = J[e];
            lo = own;
          }
        } else if (J[e] > j) {
          if (own < hi) {
            hiJ = J[e];
            hi = own;
          }
        } else {
          if (deep && e === end - 1) continue;

          // one vertex for them all: two heights so near are not both had.
          // What is built on goes first, a flat tile next, then the most
          var more =
            (isBed ? 101 : 1) +
            (OWN[e * 4] === OWN[e * 4 + 1] &&
            OWN[e * 4 + 1] === OWN[e * 4 + 2] &&
            OWN[e * 4 + 2] === OWN[e * 4 + 3]
              ? 10
              : 0);

          if (isBed) bed = true;
          n = hs.indexOf(own);
          if (n < 0) {
            hs.push(own);
            worth.push(more);
          } else worth[n] += more;
        }
      }
    }

    for (n = 0; n < hs.length; n++)
      if (worth[n] > best) {
        best = worth[n];
        y = hs[n];
      }

    if (best === 0) {
      y = lo < hi ? nearest(y, lo, hi) : lo;
      mid = y > lo && y < hi;
      if (!mid) cell = y === hi ? hiJ : loJ;
    }
    walls.push(mid);
    line.push(lk * WIDE + li);
    P[1] = (y - z0) * LAYERS;
    P[0] = i + 0.5;
    P[2] = k + 0.5;
    if (!beside && !bed) {
      // (two of a corner's at one height are one point: they go together)
      var key = (k * nx + i) * 4096 + Math.round((y - z0) * LAYERS),
        same = moved.get(key);

      if (same === undefined) {
        into(i, cell, k, y, mid ? Math.min(y - lo, hi - y) : 0, P);
        if (P[0] !== i + 0.5 || P[2] !== k + 0.5) moved.set(key, [P[0], P[2]]);
        else moved.set(key, null);
      } else if (same !== null) {
        P[0] = same[0];
        P[2] = same[1];
      }
    }
    if (owned) {
      ledges.meet(lk * WIDE + li, y, P[0] - m + 0.5, P[2] - m + 0.5);
      if (noted)
        for (q = 0; q < 4; q++)
          for (e = first[col[q]]; e < first[col[q] + 1]; e++)
            if (J[e] === j)
              ledges.note(lk * WIDE + li, q, e - first[col[q]], y);
    }

    // where all four have a surface there the ground goes on over it, as
    // steep as the mean of them; not where one is dug
    var flat = true,
      cut = false,
      gx = 0,
      gz = 0;

    for (q = 0; q < 4; q++) {
      var one = -1;

      for (e = first[col[q]]; e < first[col[q] + 1]; e++)
        if (Math.abs(OWN[e * 4 + 3 - q] - y) < 0.01) {
          if (KIND[e] & DUG) cut = true;
          if (one < 0 && KIND[e] & UP) one = e;
        }
      if (one < 0) flat = false;
      else if (flat) {
        n = 3 - q;
        gx += (OWN[one * 4 + (n | 1)] - OWN[one * 4 + (n & 2)]) / 4;
        gz += (OWN[one * 4 + (n | 2)] - OWN[one * 4 + (n & 1)]) / 4;
      }
    }
    breaks.push(cut || (!bed && !flat));
    sx.push(flat ? gx : null);
    sz.push(flat ? gz : null);
  }

  // A wall's vertex at the tiles' corner i, k moved sideways, whole steps:
  // clear is how far it is from the wall's brow and foot (0: it is one).
  function into(i, j, k, y, clear, P) {
    var x = x0 - PAD + i,
      z = y0 - PAD + k,
      brow = browOf(j, y),
      q,
      e;

    for (q = 0; q < 4; q++) {
      var o = col[q] * ny + j;

      rock[q] = q === brow || (f[o] > 0 && f[o + 1] > 0);
    }
    // as a ball left it, by what is dug there
    if (s.dug && ground.sideAt(x, z, Math.round(y / STEP), aside) && near(y)) {
      P[0] += aside[0] * STEP;
      P[2] += aside[1] * STEP;

      return;
    }
    // (rock or air all round: no wall)
    if (rock[0] === rock[1] && rock[1] === rock[2] && rock[2] === rock[3])
      return;
    // (two tiles' edges cross on a side: ledge.js)
    if (
      owned &&
      ledges.points.has((k - PAD) * WIDE + i - PAD) &&
      ledges.deep(i - PAD, k - PAD) &&
      ledges.stands(i - PAD, k - PAD)
    )
      return;
    // (the sea comes up to the tiles' line)
    if (y < 0.5)
      for (q = 0; q < 4; q++) if (MID[first[col[q] + 1] - 1] <= 0) return;
    // (whole under what stands on it)
    if (s.beds)
      for (q = 0; q < 4; q++)
        if (rock[q]) {
          e = first[col[q]];
          while (J[e] < j) e++;
          if (KIND[e] & BED) return;
        }

    // where to look how thick it is: under the brow
    var at = brow < 0 ? j : j - 1,
      to = carve(
        seed,
        x,
        z,
        y,
        rock,
        brow,
        clear,
        function (dx, dz) {
          return stone((k + dz) * nx + i + dx, at);
        },
        function () {
          return undercut(j, y);
        },
      );

    P[0] += to[0];
    P[2] += to[1];
  }

  // whether anything dug or heaped is by height y on a tile round the vertex
  function near(y) {
    for (var q = 0; q < 4; q++)
      for (var e = first[col[q]]; e < first[col[q] + 1]; e++)
        if (KIND[e] & DUG && Math.abs(MID[e] - y) < BY) return true;

    return false;
  }

  // a wall's foot goes in where the ground under it is level: it goes on in
  // under the rock, its tiles whole. And its head where the ceiling is
  function undercut(j, y) {
    var up = -1;

    for (var q = 0; q < 4; q++) {
      if (rock[q]) continue;
      for (var e = first[col[q]]; e < first[col[q] + 1]; e++)
        if (J[e] === j) break;
      if (e === first[col[q] + 1]) return false;
      for (var n = 0; n < 4; n++)
        if (Math.abs(OWN[e * 4 + n] - y) >= 1e-3) return false;
      if (up !== -1 && up !== (KIND[e] & UP)) return false;
      up = KIND[e] & UP;
    }
    for (q = 0; q < 4; q++) {
      if (!rock[q]) continue;
      e = first[col[q]];
      while (e < first[col[q] + 1] && J[e] <= j) e++;
      // a storey of rock over it, and at a ceiling one under it too
      if (e === first[col[q] + 1] || !(OWN[e * 4 + 3 - q] > y + 1))
        return false;
      if (!up && e > first[col[q]] && !(OWN[e * 4 - 1 - q] < y - 1))
        return false;
    }

    return true;
  }

  // which of the four tiles round a vertex is a cliff's corner with its brow
  // here, the ground under the air of the other three a storey under it or
  // more; -1: none
  function browOf(j, y) {
    var one = -1,
      q;

    for (q = 0; q < 4; q++)
      if (f[col[q] * ny + j] > 0) {
        if (one >= 0) return -1;
        one = q;
      }
    if (one < 0) return -1;
    for (q = 0; q < 4; q++) {
      var e = first[col[q]];

      // the first it has over the cell, or in it; the last under it
      if (q === one) while (e < first[col[q] + 1] - 1 && J[e] < j) e++;
      else while (e + 1 < first[col[q] + 1] && J[e + 1] < j) e++;

      var own = OWN[e * 4 + 3 - q];

      if (q === one ? Math.abs(own - y) > 0.01 : own > y - 1) return -1;
    }

    return one;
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
          top = rim(Math.round(at[0]), Math.round(at[1])) - 0.06,
          tx = at[0] + 0.5,
          ty = at[1] + 0.5,
          v;

        for (var d = 0; d < 2; d++)
          v = out.vertex(
            at[0],
            // (not down through a hollow's ceiling)
            d === 0
              ? top
              : Math.min(
                  top,
                  Math.max(
                    top - HUNG,
                    s.dug ? crownAt(ground, x0 + at[0], y0 + at[1]) : -Infinity,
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
      var i = x - 1 + (q & 1),
        j = y - 1 + (q >> 1),
        e = first[columnOf(i, j) + 1] - 1;

      top = Math.min(top, OWN[e * 4 + 3 - q]);
      if (owned && ledges.own(i, j))
        top = Math.min(top, ledges.corners(i, j)[3 - q] * STEP);
    }

    return top;
  }

  // the field between its samples
  function at(x, y, z) {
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

/**
 * How high the highest ceiling under the ground at x, y or beside it is,
 * tiles, and a little: a chunk's skirt hangs no lower - the tiles' mesh's too.
 */
export function crownAt(ground, x, y) {
  var top = -Infinity,
    x1 = Number.isInteger(x) ? x : Math.floor(x),
    y1 = Number.isInteger(y) ? y : Math.floor(y);

  for (var j = Math.ceil(y) - 1; j <= y1; j++)
    for (var i = Math.ceil(x) - 1; i <= x1; i++) {
      if (!ground.isDug(i, j, i, j)) continue;

      var at = ground.columnAt(i, j).at;

      if (at.length > 1)
        top = Math.max(
          top,
          Math.max.apply(null, at[at.length - 2].slice(0, 4)) * STEP + 0.1,
        );
    }

  return top;
}
