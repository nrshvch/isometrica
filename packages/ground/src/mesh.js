/**
 * A chunk's ground out of the store in three axes (field.js), with no three
 * and no core about - the page and the chunks' worker both make it: the skin
 * between rock and air (shared/voxel surface), each vertex put on the tiles'
 * corners at the heights of the surface it is of, and the tops round tiles on
 * corners of their own by a second pass (ledge.js).
 *
 * A vertex's colour, as the ground's shader reads it: snow, a wood's floor,
 * dry land.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import { grow } from "shared/typed";
import { ACROSS, ALONG, surface } from "shared/voxel";
import { BED, DUG, LAYERS, UP, broken, fill } from "./field.js";
import { STEP, splitBC } from "./spans.js";
import { carve } from "./carve.js";
import { Ledges, sideOf } from "./ledge.js";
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
  // and a triangle: of ground that goes on over its sides
  SMOOTH = 4,
  OUT = -1,
  // a cell's vertex, where anything is dug: read only where it was written
  VERTEX = new Int32Array(0),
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
 *          walled: whether a wall, a tile on corners of its own or anything
 *          dug is in it and not only near it,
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
    owned = ledges.past.size > 0,
    walled = ledges.points.size > 0,
    // the vertices where the ground breaks (place), a wall's between its brow
    // and its foot, and the ground's slope at each (none: by the field)
    breaks = [],
    walls = [],
    sx = [],
    sz = [],
    // the line over a grid point each is of, before it went off it
    line = [],
    // where each is, in samples (VERTEX)
    stood = [],
    // how far each wall's vertex went, by its corner and height (into)
    moved = new Map(),
    // the four columns round a vertex and its two heights to choose of
    col = [0, 0, 0, 0],
    hs = [],
    worth = [],
    rock = [false, false, false, false],
    // the first of its surfaces that is looked at (into)
    base = [0, 0, 0, 0],
    g,
    v;

  out.reset();
  if (s.dug) VERTEX = grow(VERTEX, nx * ny * nz);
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
      gy = 1,
      gx,
      gz;

    if (sx[v] !== null) {
      // (by a cliff the field is the air past it: level ground is level)
      gx = -sx[v];
      gz = -sz[v];
    } else if (s.dug && !breaks[v]) {
      // (nor is what is dug under it seen in it)
      gy = 2;
      gx = whole(X - 1, Z) - whole(X + 1, Z);
      gz = whole(X, Z - 1) - whole(X, Z + 1);
    } else {
      gy = at(X, Y - LAYERS, Z) - at(X, Y + LAYERS, Z);
      gx = at(X - 1, Y, Z) - at(X + 1, Y, Z);
      gz = at(X, Y, Z - 1) - at(X, Y, Z + 1);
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

  var crossed = owned && s.dug && ledges.cross();

  for (var t = 0; t < g.indices.length; t += 3) {
    var a = g.indices[t],
      b = g.indices[t + 1],
      c = g.indices[t + 2],
      tag = g.tags === null ? 0 : g.tags[t / 3];

    if (tag & CUT || breaks[a] || breaks[b] || breaks[c])
      put(
        [a, b, c],
        [line[a], line[b], line[c]],
        !(tag & CUT) && (walls[a] || walls[b] || walls[c]),
        tag,
      );
    else put([a, b, c], [line[a], line[b], line[c]], false, SMOOTH);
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

      put(
        ids,
        at.map(lineOf),
        false,
        dug ? CUT | FLOOR : slopes === null ? 0 : SMOOTH,
      );
    },
    function (at, tiles) {
      var cut = tiles !== null && isCut(at, tiles);

      put(
        at.map((p) => laid(p, 0, 32767, 0)),
        at.map(lineOf),
        !cut,
        cut ? CUT : 0,
      );
    },
  );

  var hem = out.v;

  skirt();
  g = out.finish();
  g.hem = hem;
  g.walled = walled;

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

  // the line a vertex of the ledges' is on; and a half: between it and another
  function lineOf(p) {
    return p[4] ? p[3] + 0.5 : p[3];
  }

  // one triangle, its vertices and the lines they are on - cut where surfaces
  // cross on a side it goes along, and where a line it goes up has a vertex
  function put(ids, lines, wall, tag) {
    var round = crossed ? cutUp(ids, lines) : null;

    if (round === null) return facet(ids, lines, wall, tag);

    // from the corner across from the one side that is cut, or round a point
    // in the middle where two are
    var n = round.ids.length,
      from = round.from;

    if (from < 0) {
      from = n;
      round.ids.push(between(ids, [1 / 3, 1 / 3, 1 / 3]));
      round.lines.push(lines[0]);
    }
    for (var i = 0; i < n; i++) {
      var o = (i + 1) % n;

      if (i !== from && o !== from)
        facet(
          [round.ids[from], round.ids[i], round.ids[o]],
          [round.lines[from], round.lines[i], round.lines[o]],
          wall,
          tag,
        );
    }
  }

  function facet(ids, lines, wall, tag) {
    if (tag & SMOOTH) return out.triangle(ids[0], ids[1], ids[2]);

    var one = out.facet(ids[0], ids[1], ids[2], wall);

    walled = true;

    if (tag & CUT) marked(one, (tag & FLOOR) !== 0, lines);
  }

  // a triangle's round with the points its sides are cut at, and the corner to
  // go from; null: none is
  function cutUp(ids, lines) {
    var all = [],
      on = [],
      sides = 0,
      from = -1;

    for (var n = 0; n < 3; n++) {
      var o = (n + 1) % 3,
        ts = ledges.cuts.get(sideOf(lines[n], lines[o]));

      all.push(ids[n]);
      on.push(lines[n]);
      if (lines[n] === lines[o] && upright(n, o)) {
        sides++;
        from = (n + 2) % 3;
      }
      if (ts === undefined) continue;
      sides++;
      from = (n + 2) % 3;
      (lines[n] < lines[o] ? ts : ts.map((t) => 1 - t).reverse()).forEach(
        function (t) {
          var by = [0, 0, 0];

          by[n] = 1 - t;
          by[o] = t;
          all.push(between(ids, by));
          on.push(lines[n]);
        },
      );
    }
    if (sides === 0) return null;

    return {
      ids: all,
      lines: on,
      from: sides > 1 ? -1 : all.indexOf(ids[from]),
    };

    // the line's own between two of them, if any
    function upright(n, o) {
      var more = ledges.between(
        lines[n],
        out.positions[ids[n] * 3 + 1],
        out.positions[ids[o] * 3 + 1],
      );

      more.forEach(function (v) {
        all.push(laid(v, 0, 32767, 0));
        on.push(lines[n]);
      });

      return more.length > 0;
    }
  }

  // a vertex so much of each of three
  function between(ids, by) {
    function mean(a, n) {
      return (
        a[ids[0] * 3 + n] * by[0] +
        a[ids[1] * 3 + n] * by[1] +
        a[ids[2] * 3 + n] * by[2]
      );
    }

    var p = out.positions,
      u = out.normals,
      c = out.colors;

    return out.vertex(
      mean(p, 0),
      mean(p, 1),
      mean(p, 2),
      mean(u, 0),
      mean(u, 1),
      mean(u, 2),
      mean(c, 0),
      mean(c, 1),
      mean(c, 2),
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
      out.mark(
        v + n,
        dayAt(Math.floor(lines[n]), p[(v + n) * 3 + 1]),
        floor,
        dry,
      );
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

      if (!(KIND[e] & UP)) return (KIND[e] & DUG ? CUT : 0) | wayUnder(a, e, o);

      return (KIND[e] & DUG ? CUT : 0) | FLOOR;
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

  // how ceiling e of column a, round the edge at o, is to be cut: the way what
  // is over it is, where cut the other it would come through it
  function wayUnder(a, e, o) {
    var i = (a % nx) - m,
      k = ((a / nx) | 0) - m,
      low = cornersOf(o),
      top = cornersOf(a * ny + J[e + 1]),
      lowWay = shorter(low),
      topWay =
        owned && e + 2 === first[a + 1] && ledges.has(i, i + 1, k, k + 1)
          ? splitBC(OWN.slice(e * 4 + 4, e * 4 + 8))
            ? ACROSS
            : ALONG
          : shorter(top);

    return lowWay !== topWay && middle(low, lowWay) > middle(top, topWay) + 1e-6
      ? topWay
      : 0;
  }

  // the vertices round a column's edge at o, as shared/voxel goes round it
  function cornersOf(o) {
    return [o - ny - nx * ny, o - nx * ny, o, o - ny].map(function (cell) {
      return stood[VERTEX[cell]];
    });
  }

  function shorter(q) {
    return far(q[1], q[3]) < far(q[0], q[2]) - 1e-6 ? ACROSS : ALONG;
  }

  function far(a, b) {
    return (
      (a[0] - b[0]) * (a[0] - b[0]) +
      (a[1] - b[1]) * (a[1] - b[1]) +
      (a[2] - b[2]) * (a[2] - b[2])
    );
  }

  function middle(q, way) {
    return way === ACROSS ? (q[1][1] + q[3][1]) / 2 : (q[0][1] + q[2][1]) / 2;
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
      ours = noted && ledges.points.has(lk * WIDE + li),
      deep = false,
      // the ground's top is in the cell, or a heap's: the vertex is as if
      // nothing were under it
      topped = false,
      q,
      e,
      n,
      c;

    hs.length = worth.length = 0;
    for (q = 0; q < 4; q++) col[q] = (k + (q >> 1)) * nx + i + (q & 1);
    if (ours)
      for (q = 0; q < 4; q++)
        for (e = first[col[q]]; e < first[col[q] + 1] - 1; e++)
          if (J[e] === j) deep = true;
    if (s.dug && !deep)
      for (q = 0; q < 4; q++) if (isTop(col[q], j)) topped = true;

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
          if (topped && (e < end - 1 || !isTop(c, j))) continue;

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

    if (best > 0 && s.dug && !topped) y = kept(y, j, lo, hi, deep, ours);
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

    if (s.dug) {
      VERTEX[(k * nx + i) * ny + j] = stood.length;
      stood.push([P[0], P[1], P[2]]);
    }

    // where all four have a surface there the ground goes on over it, as
    // steep as the mean of them; what is dug is lit by its facets (CUT)
    var flat = true,
      cut = false,
      gx = 0,
      gz = 0;

    for (q = 0; q < 4; q++) {
      var one = -1;

      for (e = first[col[q]]; e < first[col[q] + 1]; e++)
        if (Math.abs(OWN[e * 4 + 3 - q] - y) < 0.01) {
          if (KIND[e] & DUG) cut = true;
          if (one < 0 && (KIND[e] & (UP | DUG)) === UP) one = e;
        }
      if (one < 0) flat = false;
      else if (flat) {
        n = 3 - q;
        gx += (OWN[one * 4 + (n | 1)] - OWN[one * 4 + (n & 2)]) / 4;
        gz += (OWN[one * 4 + (n | 2)] - OWN[one * 4 + (n & 1)]) / 4;
      }
    }
    breaks.push(!flat && (cut || !bed));
    sx.push(flat ? gx : null);
    sz.push(flat ? gz : null);
  }

  // A wall's vertex at the tiles' corner i, k moved sideways, whole steps:
  // clear is how far it is from the wall's brow and foot (0: it is one).
  function into(i, j, k, y, clear, P) {
    var x = x0 - PAD + i,
      z = y0 - PAD + k,
      // of the ground nobody dug open: as if nothing were dug under it
      over = s.dug ? wholeAt(j, y) : -1,
      undug = over >= 0,
      brow,
      q,
      e;

    if (undug) j = over;
    for (q = 0; q < 4; q++)
      base[q] = undug ? first[col[q] + 1] - 1 : first[col[q]];
    brow = browOf(j, y, undug);
    for (q = 0; q < 4; q++) rock[q] = q === brow || stone(col[q], j, undug);
    // (two surfaces cross on a side from it, by a tile on corners of its own)
    if (s.dug && owned && ledges.straight(i - PAD, k - PAD)) return;
    // (a line of the ledges': as they have it for the tops)
    if (undug && owned && ledges.points.has((k - PAD) * WIDE + i - PAD)) {
      var own = ledges.above(i - PAD, k - PAD, y);

      if (own !== null) {
        P[0] = own[1] + m - 0.5;
        P[2] = own[2] + m - 0.5;

        return;
      }
    }
    // as a ball left it, by what is dug there; by a tile on corners of its own
    // straight, and past that by less than a tile: no two lines the ledges draw
    // to come to one place
    if (
      s.dug &&
      !undug &&
      ground.sideAt(x, z, Math.round(y / STEP), aside) &&
      near(y)
    ) {
      var most = owned ? ledges.room(i - PAD, k - PAD) : 4;

      P[0] += Math.max(-most, Math.min(most, aside[0])) * STEP;
      P[2] += Math.max(-most, Math.min(most, aside[1])) * STEP;

      return;
    }
    // (rock or air all round: no wall)
    if (rock[0] === rock[1] && rock[1] === rock[2] && rock[2] === rock[3])
      return;
    // (the sea comes up to the tiles' line)
    if (y < 0.5)
      for (q = 0; q < 4; q++) if (MID[first[col[q] + 1] - 1] <= 0) return;
    // (whole under what stands on it)
    if (s.beds)
      for (q = 0; q < 4; q++)
        if (rock[q]) {
          e = base[q];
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
          return stone((k + dz) * nx + i + dx, at, undug);
        },
        function () {
          return undercut(j, y);
        },
        s.dug && !undug
          ? function (dx, dz) {
              return (
                z0 + (at + 1) / LAYERS >= s.natural[(k + dz) * nx + i + dx]
              );
            }
          : undefined,
      );

    P[0] += to[0];
    P[2] += to[1];
  }

  // The cell of the ground's top a vertex in cell j at height y is of, or of
  // the wall under it, where nobody dug: its own, or one over it whose top
  // comes down to a ceiling's height here; -1: what is dug is by it
  function wholeAt(j, y) {
    var cell = -1,
      q,
      e;

    for (q = 0; q < 4; q++) {
      e = first[col[q] + 1] - 1;
      if (KIND[e] & DUG) return -1;
      if (Math.abs(OWN[e * 4 + 3 - q] - y) < 0.01 && (cell < 0 || J[e] < cell))
        cell = J[e];
    }
    if (cell >= 0) return cell;
    for (q = 0; q < 4; q++)
      for (var n = j; n < j + 2; n++)
        if (f[col[q] * ny + n] > 0 !== z0 + n / LAYERS < s.natural[col[q]])
          return -1;

    return j;
  }

  // whether column c's top is in cell j, and not the floor of what is dug open
  function isTop(c, j) {
    var e = first[c + 1] - 1;

    return J[e] === j && !(KIND[e] & DUG && MID[e] < s.natural[c]);
  }

  // the height y a vertex in cell j took of a surface there, where another by it
  // would have the wall between fold back on itself: lo and hi are the furthest
  // under the cell and over it. ours: its line is the ledges'; deep: and has
  // more than a top in the cell
  function kept(y, j, lo, hi, deep, ours) {
    if (!ours) {
      var over = roof(j);

      // (a ceiling no higher than what is over it, too)
      return y > over && allCeilings(j)
        ? over
        : y < lo
          ? Math.max(y, Math.min(lo, over))
          : y;
    }
    // a top alone, drawn by the ledges: no further than what is over it
    if (!deep) return Math.min(hi, Math.max(lo, y));
    // and what is under the ground no higher than what is over it: a ceiling
    // than its own rock, a floor than the top
    for (var q = 0; q < 4; q++)
      for (var e = first[col[q]]; e < first[col[q] + 1] - 1; e++)
        if (J[e] === j)
          y = Math.min(
            y,
            OWN[(KIND[e] & UP ? first[col[q] + 1] - 1 : e + 1) * 4 + 3 - q],
          );

    return y;
  }

  function allCeilings(j) {
    return col.every(function (c) {
      for (var e = first[c]; e < first[c + 1]; e++)
        if (J[e] === j && KIND[e] & UP) return false;

      return true;
    });
  }

  // how high what cell j has round the vertex may be put: a ceiling up to what
  // is over it, a top where it is
  function roof(j) {
    var top = Infinity;

    for (var q = 0; q < 4; q++)
      for (var e = first[col[q]]; e < first[col[q] + 1]; e++)
        if (J[e] === j)
          top = Math.min(top, OWN[e * 4 + (KIND[e] & UP ? 3 : 7) - q]);

    return top;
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
      for (var e = base[q]; e < first[col[q] + 1]; e++) if (J[e] === j) break;
      if (e === first[col[q] + 1]) return false;
      for (var n = 0; n < 4; n++)
        if (Math.abs(OWN[e * 4 + n] - y) >= 1e-3) return false;
      if (up !== -1 && up !== (KIND[e] & UP)) return false;
      up = KIND[e] & UP;
    }
    for (q = 0; q < 4; q++) {
      if (!rock[q]) continue;
      e = base[q];
      while (e < first[col[q] + 1] && J[e] <= j) e++;
      // a storey of rock over it, and at a ceiling one under it too
      if (e === first[col[q] + 1] || !(OWN[e * 4 + 3 - q] > y + 1))
        return false;
      if (!up && e > base[q] && !(OWN[e * 4 - 1 - q] < y - 1)) return false;
    }

    return true;
  }

  // which of the four tiles round a vertex is a cliff's corner with its brow
  // here, the ground under the air of the other three a storey under it or
  // more; -1: none
  function browOf(j, y, whole) {
    var one = -1,
      q;

    for (q = 0; q < 4; q++)
      if (rockAt(col[q], j, whole)) {
        if (one >= 0) return -1;
        one = q;
      }
    if (one < 0) return -1;
    for (q = 0; q < 4; q++) {
      var e = base[q];

      // the first it has over the cell, or in it; the last under it
      if (q === one) while (e < first[col[q] + 1] - 1 && J[e] < j) e++;
      else while (e + 1 < first[col[q] + 1] && J[e + 1] < j) e++;

      var own = OWN[e * 4 + 3 - q];

      if (q === one ? Math.abs(own - y) > 0.01 : own > y - 1) return -1;
    }

    return one;
  }

  // whether column c is rock at a vertex's cell j, all of it; whole: as if
  // nothing were dug or heaped
  function stone(c, j, whole) {
    return rockAt(c, j, whole) && rockAt(c, j + 1, whole);
  }

  function rockAt(c, j, whole) {
    return whole ? z0 + j / LAYERS < s.grid[c] : f[c * ny + j] > 0;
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

        for (var d = 0; d < 2; d++)
          v = out.vertex(
            at[0],
            // (not down through a hollow's ceiling; no lower than the skirt
            // of a chunk with nothing broken, chunkmesh.js: by a chunk's
            // lowest it is told whether the camera sees it)
            d === 0
              ? top - 0.06
              : Math.min(
                  top - 0.06,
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

  // how high the ground is by its grid points alone, between tiles' middles
  function whole(x, z) {
    x = Math.min(nx - 1.001, Math.max(0, x));
    z = Math.min(nz - 1.001, Math.max(0, z));

    var i = x | 0,
      k = z | 0,
      c = k * nx + i,
      u = x - i,
      n = z - k;

    return (
      (s.grid[c] * (1 - u) + s.grid[c + 1] * u) * (1 - n) +
      (s.grid[c + nx] * (1 - u) + s.grid[c + nx + 1] * u) * n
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
 * tiles, and a little: a chunk's skirt hangs no lower.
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
