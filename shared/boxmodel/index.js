/**
 * Box models to closed, faceted geometry: each box (y up) cut by planes is a
 * convex solid; every face of it is clipped against the other solids - a
 * face all inside one, or against one face to face, dropped; of two faces
 * on one plane looking one way the later box's part kept - so nothing
 * fights. A face partly hidden stays whole (the depth test hides the rest:
 * fewer pieces) unless exact, which cuts every hidden part out. Flat normals, a colour a box, and a texture's
 * detail a vertex (u, v, cell, period) for a GL layer to look up a cell of an
 * atlas by. Blobs (low-poly ellipsoids) for what is round. Out: the
 * shared/mesh geometry layout (plus details, bounds).
 *   var g = model({n, bounds, colors, planes, cutFirst, cells, bases,
 *     periods, keep, floor, scale, exact, sliver, least, fine, blobs,
 *     blobColors});
 * Boxes lying on a wall pressed flat into it, to be paint on it: pressed.
 * A heap of the boxes come down: fallen; a model's part in a box: inside.
 * Masks for levels of detail: seen (what shows at so many pixels a unit),
 * bySize, largest; clusters and hulls of many
 * small boxes (the round things a generator builds of columns).
 */

// how near two numbers must be to be one (model units); the least area a
// face piece keeps
var EPS = 1e-4,
  AREA = 1e-4;

// detail: u and v stored in eighths of a unit
export var DETAIL_SCALE = 8;

// a growing output: positions, normals, colours, details, indices
function out(nv, ni) {
  return {
    positions: new Float32Array(nv * 3),
    normals: new Int8Array(nv * 3),
    colors: new Uint8Array(nv * 3),
    details: new Int16Array(nv * 4),
    indices: new Uint32Array(ni),
    v: 0,
    t: 0,
  };
}

function grown(a, n) {
  var b = new a.constructor(Math.max(n, a.length * 2));

  b.set(a);
  return b;
}

function room(w, nv, ni) {
  if ((w.v + nv) * 3 > w.positions.length) {
    w.positions = grown(w.positions, (w.v + nv) * 3);
    w.normals = grown(w.normals, (w.v + nv) * 3);
    w.colors = grown(w.colors, (w.v + nv) * 3);
    w.details = grown(w.details, (w.v + nv) * 4);
  }
  if (w.t + ni > w.indices.length) w.indices = grown(w.indices, w.t + ni);
}

/** A box's solid as planes [nx, ny, nz, d] (keep n.p <= d) into out. */
function planesOf(o, i, list) {
  var b = o.bounds,
    k = i * 6,
    n = 0;

  list.length = 0;
  list.push(-1, 0, 0, -b[k], 1, 0, 0, b[k + 3]);
  list.push(0, -1, 0, -b[k + 1], 0, 1, 0, b[k + 4]);
  list.push(0, 0, -1, -b[k + 2], 0, 0, 1, b[k + 5]);
  n = 6;
  if (o.planes && o.cutFirst) {
    for (var c = o.cutFirst[i]; c < o.cutFirst[i + 1]; c++) {
      var p = o.planes,
        q = c * 4,
        l = Math.hypot(p[q], p[q + 1], p[q + 2]) || 1;

      list.push(p[q] / l, p[q + 1] / l, p[q + 2] / l, p[q + 3] / l);
      n++;
    }
  }
  return n;
}

// polygon (flat [x, y, z, ...]) kept where n.p <= d (Sutherland-Hodgman)
function clip(poly, nx, ny, nz, d) {
  var res = [],
    m = poly.length / 3;

  if (m === 0) return res;
  for (var i = 0; i < m; i++) {
    var a = i * 3,
      b = ((i + 1) % m) * 3,
      da = poly[a] * nx + poly[a + 1] * ny + poly[a + 2] * nz - d,
      db = poly[b] * nx + poly[b + 1] * ny + poly[b + 2] * nz - d;

    if (da <= 0) res.push(poly[a], poly[a + 1], poly[a + 2]);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      var t = da / (da - db);

      res.push(
        poly[a] + (poly[b] - poly[a]) * t,
        poly[a + 1] + (poly[b + 1] - poly[a + 1]) * t,
        poly[a + 2] + (poly[b + 2] - poly[a + 2]) * t,
      );
    }
  }
  return tidy(res);
}

// points closer than EPS to the one before merged
function tidy(poly) {
  var res = [],
    m = poly.length / 3;

  for (var i = 0; i < m; i++) {
    var a = i * 3,
      r = res.length;

    if (
      r >= 3 &&
      Math.abs(res[r - 3] - poly[a]) < EPS &&
      Math.abs(res[r - 2] - poly[a + 1]) < EPS &&
      Math.abs(res[r - 1] - poly[a + 2]) < EPS
    )
      continue;
    res.push(poly[a], poly[a + 1], poly[a + 2]);
  }
  var r2 = res.length;

  if (
    r2 >= 6 &&
    Math.abs(res[r2 - 3] - res[0]) < EPS &&
    Math.abs(res[r2 - 2] - res[1]) < EPS &&
    Math.abs(res[r2 - 1] - res[2]) < EPS
  )
    res.length = r2 - 3;
  return res.length >= 9 ? res : [];
}

/** A polygon's area, seen along normal n. */
export function area(poly, nx, ny, nz) {
  var m = poly.length / 3,
    sx = 0,
    sy = 0,
    sz = 0;

  for (var i = 0; i < m; i++) {
    var a = i * 3,
      b = ((i + 1) % m) * 3;

    sx += poly[a + 1] * poly[b + 2] - poly[a + 2] * poly[b + 1];
    sy += poly[a + 2] * poly[b] - poly[a] * poly[b + 2];
    sz += poly[a] * poly[b + 1] - poly[a + 1] * poly[b];
  }
  return 0.5 * (sx * nx + sy * ny + sz * nz);
}

// a large square on plane n.p = d, counter-clockwise seen from n's side
function square(nx, ny, nz, d, r) {
  // a tangent: the axis least along n, crossed
  var ax = Math.abs(nx),
    ay = Math.abs(ny),
    az = Math.abs(nz),
    tx,
    ty,
    tz;

  if (ax <= ay && ax <= az) {
    tx = 0;
    ty = nz;
    tz = -ny;
  } else if (ay <= az) {
    tx = -nz;
    ty = 0;
    tz = nx;
  } else {
    tx = ny;
    ty = -nx;
    tz = 0;
  }
  var l = Math.hypot(tx, ty, tz);

  tx /= l;
  ty /= l;
  tz /= l;

  // b = n x t
  var bx = ny * tz - nz * ty,
    by = nz * tx - nx * tz,
    bz = nx * ty - ny * tx,
    cx = nx * d,
    cy = ny * d,
    cz = nz * d;

  return [
    cx - tx * r - bx * r,
    cy - ty * r - by * r,
    cz - tz * r - bz * r,
    cx + tx * r - bx * r,
    cy + ty * r - by * r,
    cz + tz * r - bz * r,
    cx + tx * r + bx * r,
    cy + ty * r + by * r,
    cz + tz * r + bz * r,
    cx - tx * r + bx * r,
    cy - ty * r + by * r,
    cz - tz * r + bz * r,
  ];
}

// the faces of solid `list` (n planes): [plane index, polygon] pairs
function facesOf(list, n, r) {
  var faces = [];

  for (var k = 0; k < n; k++) {
    var q = k * 4,
      nx = list[q],
      ny = list[q + 1],
      nz = list[q + 2],
      d = list[q + 3],
      poly = square(nx, ny, nz, d, r),
      dup = false;

    // a cut on a box's own plane: one face
    for (var j = 0; j < k && !dup; j++) {
      var p = j * 4;

      dup =
        Math.abs(list[p] - nx) < 1e-9 &&
        Math.abs(list[p + 1] - ny) < 1e-9 &&
        Math.abs(list[p + 2] - nz) < 1e-9 &&
        Math.abs(list[p + 3] - d) < EPS;
    }
    if (dup) continue;
    for (var m = 0; m < n && poly.length; m++) {
      if (m === k) continue;
      var s = m * 4;

      poly = clip(poly, list[s], list[s + 1], list[s + 2], list[s + 3]);
    }
    if (poly.length && area(poly, nx, ny, nz) > AREA) faces.push(k, poly);
  }
  return faces;
}

// what of polygon f (on plane nf) lies in solid `list` (n planes): the part,
// and whether f lies on one of its faces looking f's way - or null
var CUT = { part: null, same: false };

function within(f, nx, ny, nz, list, n) {
  var part = f,
    same = false;

  for (var k = 0; k < n && part.length; k++) {
    var q = k * 4,
      dot = list[q] * nx + list[q + 1] * ny + list[q + 2] * nz;

    if (Math.abs(dot) > 1 - 1e-6) {
      var off = list[q] * f[0] + list[q + 1] * f[1] + list[q + 2] * f[2];

      if (Math.abs(off - list[q + 3]) < EPS) {
        // f is on this plane: inside it, and looking out of it or into it
        if (dot > 0) same = true;
        continue;
      }
    }
    part = clip(part, list[q], list[q + 1], list[q + 2], list[q + 3]);
  }
  if (!part.length || area(part, nx, ny, nz) <= AREA) return null;
  CUT.part = part;
  CUT.same = same;
  return CUT;
}

// pieces (polygons on plane n) less convex polygon h
function subtract(pieces, h, nx, ny, nz) {
  var res = [],
    m = h.length / 3;

  for (var p = 0; p < pieces.length; p++) {
    var rest = pieces[p];

    for (var i = 0; i < m && rest.length; i++) {
      var a = i * 3,
        b = ((i + 1) % m) * 3,
        ex = h[b] - h[a],
        ey = h[b + 1] - h[a + 1],
        ez = h[b + 2] - h[a + 2],
        // outward: edge x n
        ox = ey * nz - ez * ny,
        oy = ez * nx - ex * nz,
        oz = ex * ny - ey * nx,
        l = Math.hypot(ox, oy, oz);

      if (l < 1e-12) continue;
      ox /= l;
      oy /= l;
      oz /= l;

      var d = ox * h[a] + oy * h[a + 1] + oz * h[a + 2],
        outside = clip(rest, -ox, -oy, -oz, -d);

      if (outside.length && area(outside, nx, ny, nz) > AREA) res.push(outside);
      rest = clip(rest, ox, oy, oz, d);
    }
  }
  return res;
}

// whether polygon's box meets box k of bounds b
function overlaps(poly, b, k) {
  var x0 = Infinity,
    y0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    z1 = -Infinity;

  for (var j = 0; j < poly.length; j += 3) {
    x0 = Math.min(x0, poly[j]);
    x1 = Math.max(x1, poly[j]);
    y0 = Math.min(y0, poly[j + 1]);
    y1 = Math.max(y1, poly[j + 1]);
    z0 = Math.min(z0, poly[j + 2]);
    z1 = Math.max(z1, poly[j + 2]);
  }
  return (
    x0 <= b[k + 3] + EPS &&
    x1 >= b[k] - EPS &&
    y0 <= b[k + 4] + EPS &&
    y1 >= b[k + 1] - EPS &&
    z0 <= b[k + 5] + EPS &&
    z1 >= b[k + 2] - EPS
  );
}

var SIDE_TOP = 0,
  SIDE_WALL = 1,
  SIDE_SLOPE = 2;

// a face's polygon out as a fan: normal, colour, detail
function emit(w, o, i, poly, nx, ny, nz) {
  var m = poly.length / 3,
    s = o.scale || 1,
    c = o.colors,
    kind =
      Math.abs(ny) > 0.999
        ? SIDE_TOP
        : Math.abs(ny) < 0.001
          ? SIDE_WALL
          : SIDE_SLOPE,
    cell = o.cells ? o.cells[i * 3 + kind] : -1,
    base = o.bases ? o.bases[i] : 0,
    period =
      kind === SIDE_WALL && o.periods
        ? o.periods[i]
        : kind === SIDE_TOP && o.tops
          ? o.tops[i]
          : 32,
    v0 = w.v,
    D = DETAIL_SCALE;

  room(w, m, (m - 2) * 3);
  for (var k = 0; k < m; k++) {
    var a = k * 3,
      x = poly[a],
      y = poly[a + 1],
      z = poly[a + 2],
      p = (v0 + k) * 3,
      q = (v0 + k) * 4,
      u,
      v;

    if (kind === SIDE_TOP) {
      u = x;
      v = z;
    } else if (kind === SIDE_WALL) {
      u = Math.abs(nz) > Math.abs(nx) ? x : z;
      v = y - base;
    } else if (Math.abs(nx) > Math.abs(nz)) {
      u = z;
      v = x;
    } else {
      u = x;
      v = z;
    }
    w.positions[p] = x * s;
    w.positions[p + 1] = y * s;
    w.positions[p + 2] = z * s;
    w.normals[p] = Math.round(nx * 127);
    w.normals[p + 1] = Math.round(ny * 127);
    w.normals[p + 2] = Math.round(nz * 127);
    w.colors[p] = c[i * 3];
    w.colors[p + 1] = c[i * 3 + 1];
    w.colors[p + 2] = c[i * 3 + 2];
    w.details[q] = Math.round(u * D);
    w.details[q + 1] = Math.round(v * D);
    w.details[q + 2] = cell;
    w.details[q + 3] = period;
  }
  for (k = 1; k < m - 1; k++) {
    w.indices[w.t++] = v0;
    w.indices[w.t++] = v0 + k;
    w.indices[w.t++] = v0 + k + 1;
  }
  w.v += m;
}

// a blob: a faceted ellipsoid filling bounds b[k..k+5] - SEGMENTS round,
// three bands (a cap, a belt, a cap); on the floor its lower cap meets it
var SEGMENTS = 5;

function blob(w, b, k, r, g, bl, s, floor) {
  var cx = (b[k] + b[k + 3]) / 2,
    cy = (b[k + 1] + b[k + 4]) / 2,
    cz = (b[k + 2] + b[k + 5]) / 2,
    rx = (b[k + 3] - b[k]) / 2,
    ry = (b[k + 4] - b[k + 1]) / 2,
    rz = (b[k + 5] - b[k + 2]) / 2,
    ring = [],
    lo = b[k + 1] <= floor + EPS,
    j;

  // two rings at a third and two thirds up; the poles over and under
  for (var band = 0; band < 2; band++) {
    var y = cy + (band ? 0.5 : -0.5) * ry,
      f = Math.sqrt(0.75),
      turn = band ? Math.PI / SEGMENTS : 0;

    for (j = 0; j < SEGMENTS; j++) {
      var a = (j / SEGMENTS) * Math.PI * 2 + turn;

      ring.push(cx + Math.cos(a) * rx * f, y, cz + Math.sin(a) * rz * f);
    }
  }
  var top = [cx, cy + ry, cz],
    bottom = [cx, lo ? b[k + 1] : cy - ry, cz];

  function at(n) {
    return [ring[n * 3], ring[n * 3 + 1], ring[n * 3 + 2]];
  }
  function tri(p, q, t) {
    var ux = q[0] - p[0],
      uy = q[1] - p[1],
      uz = q[2] - p[2],
      vx = t[0] - p[0],
      vy = t[1] - p[1],
      vz = t[2] - p[2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx,
      l = Math.hypot(nx, ny, nz) || 1,
      // outward: away from the middle
      out =
        nx * (p[0] + q[0] + t[0] - 3 * cx) +
          ny * (p[1] + q[1] + t[1] - 3 * cy) +
          nz * (p[2] + q[2] + t[2] - 3 * cz) >=
        0,
      pts = out ? [p, q, t] : [p, t, q];

    if (!out) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    room(w, 3, 3);
    for (var e = 0; e < 3; e++) {
      var pt = pts[e],
        o3 = (w.v + e) * 3;

      w.positions[o3] = pt[0] * s;
      w.positions[o3 + 1] = pt[1] * s;
      w.positions[o3 + 2] = pt[2] * s;
      w.normals[o3] = Math.round((nx / l) * 127);
      w.normals[o3 + 1] = Math.round((ny / l) * 127);
      w.normals[o3 + 2] = Math.round((nz / l) * 127);
      w.colors[o3] = r;
      w.colors[o3 + 1] = g;
      w.colors[o3 + 2] = bl;
      w.details[(w.v + e) * 4 + 2] = -1;
      w.indices[w.t + e] = w.v + e;
    }
    w.v += 3;
    w.t += 3;
  }

  for (j = 0; j < SEGMENTS; j++) {
    var n1 = (j + 1) % SEGMENTS,
      lo0 = at(j),
      lo1 = at(n1),
      hi0 = at(SEGMENTS + j),
      hi1 = at(SEGMENTS + n1);

    tri(top, hi0, hi1);
    tri(lo0, lo1, hi0);
    tri(hi0, lo1, hi1);
    tri(bottom, lo0, lo1);
  }
}

/**
 * The model: boxes 0..n-1 (bounds 6 each: x0 y0 z0 x1 y1 z1; colors 3 bytes)
 * where keep (a byte each, optional) says, each cut by planes (4 each: n,
 * d, keeping n.p <= d) cutFirst[i]..cutFirst[i+1]-1; cells (3 each, the
 * atlas cell of its top, walls and slopes, -1 none), bases and periods (a
 * wall's v counted from bases[i], repeating every periods[i]; tops and
 * slopes every 32, or a top every tops[i] where tops is given); floor: faces looking down at or under it dropped;
 * scale: positions times it (details stay in model units, DETAIL_SCALE a
 * unit); sliver: faces square to an axis and narrower than it dropped (the
 * edges of a board laid on a wall: its face is all that shows); least,
 * fine: what is left of a face once the hidden is cut away is dropped
 * where its area is under least or it is thinner than fine (its area over
 * its length) - a further level's, what cannot be seen from there; blobs (6
 * each) and blobColors (3 each).
 */
export function model(o) {
  var n = o.n,
    b = o.bounds,
    keep = o.keep || null,
    floor = o.floor === undefined ? -Infinity : o.floor,
    exact = !!o.exact,
    sliver = o.sliver || 0,
    least = o.least || 0,
    fine = o.fine || 0,
    w = out(n * 24, n * 36),
    solids = new Array(n),
    counts = new Int32Array(n),
    r = 1,
    i,
    j;

  for (i = 0; i < n; i++) {
    if (keep && !keep[i]) continue;
    var list = [];

    counts[i] = planesOf(o, i, list);
    solids[i] = list;
    r = Math.max(
      r,
      Math.abs(b[i * 6]),
      Math.abs(b[i * 6 + 1]),
      Math.abs(b[i * 6 + 2]),
      Math.abs(b[i * 6 + 3]),
      Math.abs(b[i * 6 + 4]),
      Math.abs(b[i * 6 + 5]),
    );
  }
  r *= 4;

  for (i = 0; i < n; i++) {
    if (!solids[i]) continue;
    var faces = facesOf(solids[i], counts[i], r);

    for (var f = 0; f < faces.length; f += 2) {
      var q = faces[f] * 4,
        s = solids[i],
        nx = s[q],
        ny = s[q + 1],
        nz = s[q + 2],
        pieces = [faces[f + 1]];

      if (ny < -0.999 && below(faces[f + 1], floor)) continue;
      if (sliver > 0 && narrow(faces[f + 1], nx, ny, nz) < sliver) continue;
      for (j = 0; j < n && pieces.length; j++) {
        if (j === i || !solids[j]) continue;
        var any = false;

        for (var p = 0; p < pieces.length && !any; p++)
          any = overlaps(pieces[p], b, j * 6);
        if (!any) continue;

        var next = [];

        for (p = 0; p < pieces.length; p++) {
          var cut = within(pieces[p], nx, ny, nz, solids[j], counts[j]);

          if (cut === null || (cut.same && j < i)) next.push(pieces[p]);
          else if (
            exact ||
            cut.same ||
            area(cut.part, nx, ny, nz) < area(pieces[p], nx, ny, nz) - AREA
          ) {
            // a part hidden behind or in j: cut out where exact, or where
            // two faces would fight; else the depth test hides it
            if (exact || cut.same)
              next.push.apply(
                next,
                subtract([pieces[p]], cut.part, nx, ny, nz),
              );
            else next.push(pieces[p]);
          }
          // else all of it is hidden: dropped
        }
        pieces = next;
      }
      for (var k = 0; k < pieces.length; k++) {
        // what of a face is left too small or too thin to be seen (a kept
        // box's edge): not drawn
        if (least > 0 || fine > 0) {
          var ar = area(pieces[k], nx, ny, nz);

          if (ar < least || ar < fine * span(pieces[k])) continue;
        }
        emit(w, o, i, pieces[k], nx, ny, nz);
      }
    }
  }

  if (o.blobs) {
    var bc = o.blobColors;

    for (i = 0; i < o.blobs.length / 6; i++)
      blob(
        w,
        o.blobs,
        i * 6,
        bc[i * 3],
        bc[i * 3 + 1],
        bc[i * 3 + 2],
        o.scale || 1,
        floor,
      );
  }

  return finish(w);
}

// how narrow a face square to an axis is: the lesser of its two extents
// (Infinity for a face on a slope)
function narrow(poly, nx, ny, nz) {
  var a = Math.abs(nx) > 0.999 ? 0 : Math.abs(ny) > 0.999 ? 1 : 2,
    least = Infinity;

  if (a === 2 && Math.abs(nz) <= 0.999) return Infinity;
  for (var c = 0; c < 3; c++) {
    if (c === a) continue;
    var lo = Infinity,
      hi = -Infinity;

    for (var i = c; i < poly.length; i += 3) {
      if (poly[i] < lo) lo = poly[i];
      if (poly[i] > hi) hi = poly[i];
    }
    least = Math.min(least, hi - lo);
  }
  return least;
}

// how long a piece of a face is: its bounds' diagonal
function span(poly) {
  var d = 0;

  for (var c = 0; c < 3; c++) {
    var lo = Infinity,
      hi = -Infinity;

    for (var i = c; i < poly.length; i += 3) {
      if (poly[i] < lo) lo = poly[i];
      if (poly[i] > hi) hi = poly[i];
    }
    d += (hi - lo) * (hi - lo);
  }
  return Math.sqrt(d);
}

function below(poly, floor) {
  for (var i = 1; i < poly.length; i += 3)
    if (poly[i] > floor + EPS) return false;
  return true;
}

function finish(w) {
  var big = w.v > 65535,
    g = {
      positions: w.positions.slice(0, w.v * 3),
      normals: w.normals.slice(0, w.v * 3),
      colors: w.colors.slice(0, w.v * 3),
      details: w.details.slice(0, w.v * 4),
      indices: big
        ? w.indices.slice(0, w.t)
        : Uint16Array.from(w.indices.subarray(0, w.t)),
      vertices: w.v,
      triangles: w.t / 3,
      bounds: new Float32Array(6),
    },
    p = g.positions,
    bb = g.bounds;

  bb[0] = bb[1] = bb[2] = Infinity;
  bb[3] = bb[4] = bb[5] = -Infinity;
  for (var i = 0; i < p.length; i += 3)
    for (var a = 0; a < 3; a++) {
      if (p[i + a] < bb[a]) bb[a] = p[i + a];
      if (p[i + a] > bb[a + 3]) bb[a + 3] = p[i + a];
    }
  if (w.v === 0) bb.fill(0);
  return g;
}

/**
 * Into out (a byte a box): whether box i is at least `thin` across its
 * least side and `size` across its most - what a simplified level keeps.
 */
export function bySize(bounds, n, thin, size, mask, res) {
  for (var i = 0; i < n; i++) {
    var k = i * 6,
      dx = bounds[k + 3] - bounds[k],
      dy = bounds[k + 4] - bounds[k + 1],
      dz = bounds[k + 5] - bounds[k + 2];

    res[i] =
      (!mask || mask[i]) &&
      Math.min(dx, dy, dz) >= thin &&
      Math.max(dx, dy, dz) >= size
        ? 1
        : 0;
  }
  return res;
}

/** Into res: the k boxes of the most volume (of those mask keeps). */
export function largest(bounds, n, k, mask, res) {
  var order = [];

  for (var i = 0; i < n; i++) {
    res[i] = 0;
    if (mask && !mask[i]) continue;
    var q = i * 6;

    order.push([
      (bounds[q + 3] - bounds[q]) *
        (bounds[q + 4] - bounds[q + 1]) *
        (bounds[q + 5] - bounds[q + 2]),
      i,
    ]);
  }
  order.sort(function (a, b) {
    return b[0] - a[0] || a[1] - b[1];
  });
  for (i = 0; i < Math.min(k, order.length); i++) res[order[i][1]] = 1;
  return res;
}

/**
 * Into res (a byte a box): whether box i shows from afar, at `scale`
 * pixels a unit - what a level of detail drawn from that distance keeps.
 * A box shows by what its biggest face covers on screen, pixels squared,
 * weighed by how far its colour is from the colour behind it (0.3 for the
 * same colour to 1 for black on white): `least` or more. What is behind it
 * is the box of the most volume that it touches (within `reach`) and that
 * is bigger than it; a box that touches none stands against anything (1).
 * A face narrower than `thin` pixels is a line too fine to show. colors: 3
 * bytes a box, as the eye sees them (sRGB); mask: the boxes asked about
 * (all may be behind one); hosts (Int32 a box, optional): what each of
 * them is on, -1 none.
 */
export function seen(
  bounds,
  colors,
  n,
  mask,
  scale,
  least,
  reach,
  thin,
  res,
  hosts,
) {
  var volume = new Float64Array(n),
    i,
    j;

  for (i = 0; i < n; i++) {
    var q = i * 6;

    volume[i] =
      (bounds[q + 3] - bounds[q]) *
      (bounds[q + 4] - bounds[q + 1]) *
      (bounds[q + 5] - bounds[q + 2]);
  }
  for (i = 0; i < n; i++) {
    res[i] = 0;
    if (hosts) hosts[i] = -1;
    if (mask && !mask[i]) continue;

    var k = i * 6,
      d = [
        bounds[k + 3] - bounds[k],
        bounds[k + 4] - bounds[k + 1],
        bounds[k + 5] - bounds[k + 2],
      ].sort(function (a, b) {
        return a - b;
      });

    var host = -1;

    for (j = 0; j < n; j++) {
      var h = j * 6;

      if (
        j === i ||
        volume[j] <= volume[i] ||
        (host >= 0 && volume[j] <= volume[host]) ||
        bounds[h] > bounds[k + 3] + reach ||
        bounds[h + 3] < bounds[k] - reach ||
        bounds[h + 1] > bounds[k + 4] + reach ||
        bounds[h + 4] < bounds[k + 1] - reach ||
        bounds[h + 2] > bounds[k + 5] + reach ||
        bounds[h + 5] < bounds[k + 2] - reach
      )
        continue;
      host = j;
    }

    if (hosts) hosts[i] = host;
    // its biggest face: the two longer sides
    if (d[1] * scale < thin) continue;

    var off = 1;

    if (host >= 0)
      off =
        Math.max(
          Math.abs(colors[i * 3] - colors[host * 3]),
          Math.abs(colors[i * 3 + 1] - colors[host * 3 + 1]),
          Math.abs(colors[i * 3 + 2] - colors[host * 3 + 2]),
        ) / 255;
    if (d[1] * d[2] * scale * scale * (0.3 + 0.7 * off) >= least) res[i] = 1;
  }
  return res;
}

/**
 * The colours (3 a box, into out) of the boxes `shows` keeps with those of
 * the boxes it drops mixed in: a dropped box's colour into the kept box it
 * is on (hosts, as seen gives them; on a dropped one, that one's host and
 * so on), by the share its biggest face covers of the kept box's sides
 * and top - a wall without its windows the colour wall and windows make
 * from afar. mask: the boxes that count. colors as light adds (linear).
 */
export function tinted(bounds, colors, n, mask, shows, hosts, out) {
  var sum = new Float64Array(n * 3),
    cover = new Float64Array(n),
    i,
    c,
    k,
    dx,
    dy,
    dz;

  for (i = 0; i < n; i++) {
    if ((mask && !mask[i]) || shows[i]) continue;

    var h = hosts[i],
      steps = 0;

    while (h >= 0 && !shows[h] && steps++ < 8) h = hosts[h];
    if (h < 0 || !shows[h]) continue;
    k = i * 6;
    dx = bounds[k + 3] - bounds[k];
    dy = bounds[k + 4] - bounds[k + 1];
    dz = bounds[k + 5] - bounds[k + 2];

    var face = Math.max(dx * dy, dy * dz, dx * dz);

    cover[h] += face;
    for (c = 0; c < 3; c++) sum[h * 3 + c] += face * colors[i * 3 + c];
  }
  for (i = 0; i < n; i++) {
    k = i * 6;
    dx = bounds[k + 3] - bounds[k];
    dy = bounds[k + 4] - bounds[k + 1];
    dz = bounds[k + 5] - bounds[k + 2];

    // its sides and its top; what is on it covers no more than most of it
    var all = 2 * (dx + dz) * dy + dx * dz,
      share = all > 0 ? Math.min(0.8, cover[i] / all) : 0;

    for (c = 0; c < 3; c++)
      out[i * 3 + c] =
        cover[i] > 0
          ? Math.round(
              colors[i * 3 + c] * (1 - share) +
                (sum[i * 3 + c] / cover[i]) * share,
            )
          : colors[i * 3 + c];
  }
  return out;
}

/**
 * Boxes mask keeps grouped where they touch (within gap) and their colours
 * are within `near` (each channel): a group a box into ids (Int32, -1 for
 * none). Returns how many groups.
 */
export function clusters(bounds, colors, n, mask, gap, near, ids) {
  var parent = new Int32Array(n),
    i,
    j;

  function root(a) {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  }

  for (i = 0; i < n; i++) parent[i] = i;
  for (i = 0; i < n; i++) {
    if (!mask[i]) continue;
    var a = i * 6;

    for (j = i + 1; j < n; j++) {
      if (!mask[j]) continue;
      var c = j * 6;

      if (
        bounds[a] > bounds[c + 3] + gap ||
        bounds[c] > bounds[a + 3] + gap ||
        bounds[a + 1] > bounds[c + 4] + gap ||
        bounds[c + 1] > bounds[a + 4] + gap ||
        bounds[a + 2] > bounds[c + 5] + gap ||
        bounds[c + 2] > bounds[a + 5] + gap
      )
        continue;
      if (
        Math.abs(colors[i * 3] - colors[j * 3]) > near ||
        Math.abs(colors[i * 3 + 1] - colors[j * 3 + 1]) > near ||
        Math.abs(colors[i * 3 + 2] - colors[j * 3 + 2]) > near
      )
        continue;
      parent[root(j)] = root(i);
    }
  }
  var count = 0,
    named = new Int32Array(n).fill(-1);

  for (i = 0; i < n; i++) {
    if (!mask[i]) {
      ids[i] = -1;
      continue;
    }
    var r = root(i);

    if (named[r] < 0) named[r] = count++;
    ids[i] = named[r];
  }
  return count;
}

/**
 * Each group's box round its boxes and its colour (by volume): {bounds
 * (6 a group), colors (3), volume (the boxes', a group)}.
 */
export function hulls(bounds, colors, n, ids, count) {
  var hb = new Float32Array(count * 6),
    sum = new Float64Array(count * 3),
    vol = new Float64Array(count);

  for (var g = 0; g < count; g++) {
    hb[g * 6] = hb[g * 6 + 1] = hb[g * 6 + 2] = Infinity;
    hb[g * 6 + 3] = hb[g * 6 + 4] = hb[g * 6 + 5] = -Infinity;
  }
  for (var i = 0; i < n; i++) {
    var id = ids[i];

    if (id < 0) continue;
    var k = i * 6,
      h = id * 6,
      v =
        Math.max(1e-6, bounds[k + 3] - bounds[k]) *
        Math.max(1e-6, bounds[k + 4] - bounds[k + 1]) *
        Math.max(1e-6, bounds[k + 5] - bounds[k + 2]);

    for (var a = 0; a < 3; a++) {
      hb[h + a] = Math.min(hb[h + a], bounds[k + a]);
      hb[h + a + 3] = Math.max(hb[h + a + 3], bounds[k + a + 3]);
      sum[id * 3 + a] += colors[i * 3 + a] * v;
    }
    vol[id] += v;
  }
  var hc = new Uint8Array(count * 3);

  for (g = 0; g < count; g++)
    for (a = 0; a < 3; a++)
      hc[g * 3 + a] = Math.round(sum[g * 3 + a] / (vol[g] || 1));
  return { bounds: hb, colors: hc, volume: vol };
}

// a number 0..1 from two integers, the same every time
function chance(a, b) {
  var h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35);

  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * Boxes come down in a heap: each of those mask keeps that stands (higher
 * than opt.flat, or lying higher up; the rest stay as they lie) laid on its biggest face,
 * opt.squash of its least side high (what was hollow comes down to less;
 * opt.least at least),
 * thrown from where it stood by up to opt.thrown of how high it stood, by
 * opt.seed, kept inside opt.lot (x0, z0, x1, z1) and piled on what came
 * down under it, the lowest first. Cuts are lost. {n, bounds, colors}.
 */
export function fallen(bounds, colors, n, mask, opt) {
  var lot = opt.lot,
    flat = opt.flat === undefined ? 1 : opt.flat,
    squash = opt.squash === undefined ? 0.25 : opt.squash,
    thrown = opt.thrown === undefined ? 0.5 : opt.thrown,
    seed = opt.seed | 0,
    G = 8,
    heights = new Float32Array(G * G),
    order = [],
    outB = [],
    outC = [],
    i;

  for (i = 0; i < n; i++) if (!mask || mask[i]) order.push(i);
  order.sort(function (p, q) {
    return bounds[p * 6 + 1] - bounds[q * 6 + 1] || p - q;
  });

  var lx = lot[2] - lot[0],
    lz = lot[3] - lot[1];

  for (var a = 0; a < order.length; a++) {
    i = order[a];

    var k = i * 6,
      dx = bounds[k + 3] - bounds[k],
      dy = bounds[k + 4] - bounds[k + 1],
      dz = bounds[k + 5] - bounds[k + 2];

    outC.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
    if (dy <= flat && bounds[k + 1] <= flat) {
      for (var c = 0; c < 6; c++) outB.push(bounds[k + c]);
      continue;
    }

    // laid on its biggest face: its least side up
    var w = dx,
      h = dy,
      d = dz;

    if (dx <= dy && dx <= dz) {
      w = dy;
      h = dx;
    } else if (dz <= dy && dz < dx) {
      d = dy;
      h = dz;
    }
    h = Math.max(opt.least || flat * 0.5, h * squash);
    w = Math.min(w, lx);
    d = Math.min(d, lz);

    var far = (bounds[k + 1] + dy / 2) * thrown,
      cx = (bounds[k] + bounds[k + 3]) / 2 + (chance(seed, i * 2) - 0.5) * far,
      cz =
        (bounds[k + 2] + bounds[k + 5]) / 2 +
        (chance(seed, i * 2 + 1) - 0.5) * far,
      x0 = Math.min(Math.max(cx - w / 2, lot[0]), lot[2] - w),
      z0 = Math.min(Math.max(cz - d / 2, lot[1]), lot[3] - d),
      i0 = Math.max(0, Math.floor(((x0 - lot[0]) / lx) * G)),
      i1 = Math.min(G - 1, Math.ceil(((x0 + w - lot[0]) / lx) * G) - 1),
      j0 = Math.max(0, Math.floor(((z0 - lot[1]) / lz) * G)),
      j1 = Math.min(G - 1, Math.ceil(((z0 + d - lot[1]) / lz) * G) - 1),
      base = 0,
      gi,
      gj;

    for (gj = j0; gj <= j1; gj++)
      for (gi = i0; gi <= i1; gi++) base = Math.max(base, heights[gj * G + gi]);
    base = Math.max(base, opt.floor || 0);
    for (gj = j0; gj <= j1; gj++)
      for (gi = i0; gi <= i1; gi++) heights[gj * G + gi] = base + h;
    outB.push(x0, base, z0, x0 + w, base + h, z0 + d);
  }

  return {
    n: order.length,
    bounds: Float32Array.from(outB),
    colors: Uint8Array.from(outC),
  };
}

/**
 * The parts of boxes inside box (x0, y0, z0, x1, y1, z1): {n, bounds,
 * colors} - a model cut into the tiles it stands on.
 */
export function inside(bounds, colors, n, box) {
  var outB = [],
    outC = [];

  for (var i = 0; i < n; i++) {
    var k = i * 6,
      x0 = Math.max(bounds[k], box[0]),
      y0 = Math.max(bounds[k + 1], box[1]),
      z0 = Math.max(bounds[k + 2], box[2]),
      x1 = Math.min(bounds[k + 3], box[3]),
      y1 = Math.min(bounds[k + 4], box[4]),
      z1 = Math.min(bounds[k + 5], box[5]);

    if (x1 - x0 <= EPS || y1 - y0 <= EPS || z1 - z0 <= EPS) continue;
    outB.push(x0, y0, z0, x1, y1, z1);
    outC.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
  }

  return {
    n: outC.length / 3,
    bounds: Float32Array.from(outB),
    colors: Uint8Array.from(outC),
  };
}

/**
 * What lies on a wall pressed flat into it: a box (bounds 6 each, y up)
 * standing out of an upright face of a thicker box by no more than `depth`
 * - a window's frame, its pane, a shutter, a beam, a sign - and lying on
 * that face (seven tenths of it or more), has its outer face moved back into the face's plane (and, all
 * of it outside, becomes a plate `skin` thick just under the face). model()
 * then keeps, of faces on one plane, the later box's: the board is paint
 * in the wall's plane, in the order the boxes were laid. A box with cuts
 * (mask[i] 0, where a mask is given) is neither pressed nor pressed on;
 * nor is a host one thinner than twice the depth. Returns the new bounds;
 * count (an Int32Array of one, optional) gets how many were pressed.
 */
// how much of a board must lie on a wall's face to be pressed into it (a
// door's frame reaches down past the wall onto its plinth)
var ON = 0.7;

// the share of box k's extent along axis a that box q's covers
function over(bounds, k, q, a) {
  var lo = Math.max(bounds[k + a], bounds[q + a]),
    hi = Math.min(bounds[k + a + 3], bounds[q + a + 3]),
    d = bounds[k + a + 3] - bounds[k + a];

  return d > 0 && hi > lo ? (hi - lo) / d : 0;
}

export function pressed(bounds, n, depth, mask, skin, count) {
  var out = Float32Array.from(bounds.subarray(0, n * 6)),
    t = skin || 0.05,
    done = 0;

  for (var i = 0; i < n; i++) {
    if (mask && !mask[i]) continue;

    var k = i * 6,
      hit = false;

    // along x, then along z; out of the face looking down the axis, then up
    for (var a = 0; a < 3; a += 2) {
      var u = a === 0 ? 2 : 0;

      for (var dir = -1; dir <= 1; dir += 2) {
        var outer = dir > 0 ? bounds[k + a + 3] : bounds[k + a],
          inner = dir > 0 ? bounds[k + a] : bounds[k + a + 3],
          best = -1,
          least = Infinity;

        for (var j = 0; j < n; j++) {
          if (j === i || (mask && !mask[j])) continue;

          var q = j * 6,
            face = dir > 0 ? bounds[q + a + 3] : bounds[q + a],
            p = dir * (outer - face);

          if (
            p > EPS &&
            p <= depth + EPS &&
            p < least &&
            // not a thing of its own going through the wall: it starts at
            // the face, or a little inside it
            dir * (inner - face) >= -depth - EPS &&
            bounds[q + a + 3] - bounds[q + a] > 2 * depth &&
            over(bounds, k, q, 1) * over(bounds, k, q, u) >= ON
          ) {
            best = j;
            least = p;
          }
        }
        if (best < 0) continue;

        var at = dir > 0 ? bounds[best * 6 + a + 3] : bounds[best * 6 + a];

        if (dir > 0) {
          out[k + a + 3] = at;
          out[k + a] = Math.min(out[k + a], at - t);
        } else {
          out[k + a] = at;
          out[k + a + 3] = Math.max(out[k + a + 3], at + t);
        }
        hit = true;
      }
    }
    if (hit) done++;
  }
  if (count) count[0] = done;
  return out;
}
