/**
 * Geometry as typed arrays, y up, for any GL layer to upload: ground(o) - a
 * stretch of tiles that each own four corner heights, flat-shaded tops and
 * walls where neighbours' corners disagree, a colour per tile; boxes(n, bounds, colours) - axis-aligned boxes merged into
 * one, a fixed 20 vertices each so one can be rewritten in place (setBox).
 * Out: {positions, normals (Float32Array), colors (Uint8Array RGB), indices,
 * vertices, triangles; details (Int16 u, v, cell, period a vertex) where a
 * textured geometry was copied in}. edges(g, degrees) - the lines an ink
 * outline follows. addTurned - a geometry copied in by quarter turns.
 */

// the most vertices a Uint16Array of indices can reach
var SHORT = 65536;

function indexArray(vertices, n) {
  return vertices <= SHORT ? new Uint16Array(n) : new Uint32Array(n);
}

// one vertex: position, normal and colour at slot v
function put(g, v, x, y, z, nx, ny, nz, r, gr, b) {
  var p = v * 3;

  g.positions[p] = x;
  g.positions[p + 1] = y;
  g.positions[p + 2] = z;
  g.normals[p] = nx;
  g.normals[p + 1] = ny;
  g.normals[p + 2] = nz;
  g.colors[p] = r;
  g.colors[p + 1] = gr;
  g.colors[p + 2] = b;
}

// the unit normal of a triangle (p, q, s), counter-clockwise from its front
var N = new Float32Array(3);

function normal(px, py, pz, qx, qy, qz, sx, sy, sz) {
  var ux = sx - px,
    uy = sy - py,
    uz = sz - pz,
    vx = qx - px,
    vy = qy - py,
    vz = qz - pz,
    nx = uy * vz - uz * vy,
    ny = uz * vx - ux * vz,
    nz = ux * vy - uy * vx,
    l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;

  N[0] = nx / l;
  N[1] = ny / l;
  N[2] = nz / l;
}

/**
 * A stretch of ground: tiles x..x+w-1 by y..y+h-1 of a grid of `cols` by
 * `rows` tiles, each owning its four corner heights - `corners`, 4 a tile,
 * row-major, in the order (x, y), (x+1, y), (x, y+1), (x+1, y+1) - and a
 * colour, `colours` (RGB, 3 a tile). A tile's top is one quad where its
 * corners lie in a plane (4 vertices), else two triangles split on the
 * diagonal of nearer heights (6). Where a neighbour's corners on the shared
 * edge differ, a wall: each tile puts up the part of the edge where it
 * stands higher, facing out of it (a quad, or a triangle where the edges
 * cross). Neighbours are read from the grid, so a stretch's edge gets its
 * walls when the grid reaches a tile past it; none at the grid's own edge.
 * Positions are relative to the stretch's corner: tile (i, j) spans x
 * i..i+1, z j..j+1, y its height times `scale` (1 unless said).
 *
 * With `smooth`: the same shape, lit as one surface. The tops of the tiles
 * round a grid point that stand at one height there share a vertex: its
 * normal the mean of their triangles at that corner (Int16, x32767), its
 * colour the mean of theirs. Tiles at another height there are no part of
 * it, so a step stays a crease; walls keep their flat normals and their
 * tile's colour. Tiles past the stretch are read from the grid as for the
 * walls, so two stretches of one grid agree along their shared edge.
 * `tops`: how many of the vertices are the tops' (the walls' follow);
 * `walls`: how many of the indices are the tops' (the walls' follow too,
 * to the end: a range of their own to draw).
 */
export function ground(o) {
  var corners = o.corners,
    colours = o.colours,
    cols = o.cols,
    rows = o.rows,
    x0 = o.x,
    y0 = o.y,
    w = o.w,
    h = o.h,
    scale = o.scale === undefined ? 1 : o.scale,
    vertices = 0,
    triangles = 0,
    i,
    j;

  if (o.smooth) return smoothGround(o);

  // first the vertices and triangles, to size the arrays exactly
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      var k = ((y0 + j) * cols + x0 + i) * 4;

      if (corners[k] + corners[k + 3] === corners[k + 1] + corners[k + 2])
        vertices += 4;
      else vertices += 6;
      triangles += 2;
      for (var e = 0; e < 4; e++) {
        var n = wallOf(corners, cols, rows, x0 + i, y0 + j, e);

        vertices += n === 2 ? 4 : n;
        triangles += n === 2 ? 2 : n === 3 ? 1 : 0;
      }
    }

  var g = {
    positions: new Float32Array(vertices * 3),
    normals: new Float32Array(vertices * 3),
    colors: new Uint8Array(vertices * 3),
    indices: indexArray(vertices, triangles * 3),
    vertices: vertices,
    triangles: triangles,
  };

  CURSOR[0] = 0;
  CURSOR[1] = 0;
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      var ci = ((y0 + j) * cols + x0 + i) * 3;

      top(
        g,
        corners,
        ((y0 + j) * cols + x0 + i) * 4,
        i,
        j,
        scale,
        colours[ci],
        colours[ci + 1],
        colours[ci + 2],
      );
      for (var f = 0; f < 4; f++)
        if (wallOf(corners, cols, rows, x0 + i, y0 + j, f) !== 0)
          wall(
            g,
            i,
            j,
            f,
            scale,
            colours[ci],
            colours[ci + 1],
            colours[ci + 2],
          );
    }

  return g;
}

// where the next vertex and index go, while ground() fills its arrays
var CURSOR = new Int32Array(2);

// smoothGround's own, kept between calls and grown: each tile's share of
// its four corners' normals (12 a tile), the vertices made at a grid point
// (4 slots: which, and at what height), and the geometry before trimming
var SMOOTH = {
  shares: new Float32Array(0),
  slot: new Int32Array(0),
  high: new Float32Array(0),
  g: null,
  room: 0,
};

var AT = new Int32Array(4);

// the four tiles round a grid point, as offsets from it, and the corner
// of each that is the point
var ROUND = [
  [-1, -1, 3],
  [0, -1, 2],
  [-1, 0, 1],
  [0, 0, 0],
];

// a tile's two triangles' normals shared out to its corners (not unit:
// as long as they are steep - an area's weight - and a corner on the
// split's diagonal takes half of each, so every corner counts once)
function shares(corners, k, scale, out, o) {
  var a = corners[k] * scale,
    b = corners[k + 1] * scale,
    c = corners[k + 2] * scale,
    d = corners[k + 3] * scale,
    x1,
    z1,
    x2,
    z2,
    mx,
    mz;

  if (
    corners[k] + corners[k + 3] === corners[k + 1] + corners[k + 2] ||
    Math.abs(a - d) > Math.abs(b - c)
  ) {
    // one plane, or split b-c: (a, c, b) and (b, c, d)
    x1 = a - b;
    z1 = a - c;
    x2 = c - d;
    z2 = b - d;
    mx = (x1 + x2) / 2;
    mz = (z1 + z2) / 2;
    out[o] = x1;
    out[o + 2] = z1;
    out[o + 3] = mx;
    out[o + 5] = mz;
    out[o + 6] = mx;
    out[o + 8] = mz;
    out[o + 9] = x2;
    out[o + 11] = z2;
  } else {
    // split a-d: (a, c, d) and (a, d, b)
    x1 = c - d;
    z1 = a - c;
    x2 = a - b;
    z2 = b - d;
    mx = (x1 + x2) / 2;
    mz = (z1 + z2) / 2;
    out[o] = mx;
    out[o + 2] = mz;
    out[o + 3] = x2;
    out[o + 5] = z2;
    out[o + 6] = x1;
    out[o + 8] = z1;
    out[o + 9] = mx;
    out[o + 11] = mz;
  }
  out[o + 1] = out[o + 4] = out[o + 7] = out[o + 10] = 1;
}

function smoothGround(o) {
  var corners = o.corners,
    colours = o.colours,
    cols = o.cols,
    rows = o.rows,
    x0 = o.x,
    y0 = o.y,
    w = o.w,
    h = o.h,
    scale = o.scale === undefined ? 1 : o.scale,
    // the tiles whose corners are read: the stretch and one round it
    sw = w + 2,
    sh = h + 2,
    gw = w + 1,
    S = SMOOTH,
    most = w * h * 20,
    i,
    j,
    c,
    r;

  if (S.shares.length < sw * sh * 12) S.shares = new Float32Array(sw * sh * 12);
  if (S.slot.length < gw * (h + 1) * 4) {
    S.slot = new Int32Array(gw * (h + 1) * 4);
    S.high = new Float32Array(gw * (h + 1) * 4);
  }
  if (S.room < most) {
    S.room = most;
    S.g = {
      positions: new Float32Array(most * 3),
      normals: new Float32Array(most * 3),
      colors: new Uint8Array(most * 3),
      indices: new Uint32Array(w * h * 30),
    };
  }

  var share = S.shares,
    slot = S.slot,
    high = S.high,
    g = S.g;

  for (j = 0; j < sh; j++)
    for (i = 0; i < sw; i++) {
      var tx = x0 + i - 1,
        ty = y0 + j - 1;

      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) continue;
      shares(corners, (ty * cols + tx) * 4, scale, share, (j * sw + i) * 12);
    }
  slot.fill(-1, 0, gw * (h + 1) * 4);

  var v = 0,
    t = 0;

  // the tops: a vertex a grid point and height, made when first met
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      var k = ((y0 + j) * cols + x0 + i) * 4,
        at = AT;

      for (c = 0; c < 4; c++) {
        var gi = i + (c & 1),
          gj = j + (c >> 1),
          hc = corners[k + c],
          s = (gj * gw + gi) * 4,
          found = -1;

        for (r = 0; r < 4 && slot[s + r] >= 0; r++)
          if (high[s + r] === hc) {
            found = slot[s + r];
            break;
          }
        if (found < 0) {
          var nx = 0,
            ny = 0,
            nz = 0,
            cr = 0,
            cg = 0,
            cb = 0,
            n = 0;

          for (var q = 0; q < 4; q++) {
            var R = ROUND[q],
              ox = x0 + gi + R[0],
              oy = y0 + gj + R[1];

            if (ox < 0 || oy < 0 || ox >= cols || oy >= rows) continue;
            if (corners[(oy * cols + ox) * 4 + R[2]] !== hc) continue;

            var sp = ((gj + R[1] + 1) * sw + gi + R[0] + 1) * 12 + R[2] * 3,
              ci = (oy * cols + ox) * 3;

            nx += share[sp];
            ny += share[sp + 1];
            nz += share[sp + 2];
            cr += colours[ci];
            cg += colours[ci + 1];
            cb += colours[ci + 2];
            n++;
          }

          var l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;

          found = v++;
          put(
            g,
            found,
            gi,
            hc * scale,
            gj,
            nx / l,
            ny / l,
            nz / l,
            Math.round(cr / n),
            Math.round(cg / n),
            Math.round(cb / n),
          );
          slot[s + r] = found;
          high[s + r] = hc;
        }
        at[c] = found;
      }

      var idx = g.indices,
        a = corners[k] * scale,
        b = corners[k + 1] * scale,
        cc = corners[k + 2] * scale,
        d = corners[k + 3] * scale;

      if (
        corners[k] + corners[k + 3] === corners[k + 1] + corners[k + 2] ||
        Math.abs(a - d) > Math.abs(b - cc)
      ) {
        // (a, c, b) and (b, c, d)
        idx[t] = at[0];
        idx[t + 1] = at[2];
        idx[t + 2] = at[1];
        idx[t + 3] = at[1];
        idx[t + 4] = at[2];
        idx[t + 5] = at[3];
      } else {
        // (a, c, d) and (a, d, b)
        idx[t] = at[0];
        idx[t + 1] = at[2];
        idx[t + 2] = at[3];
        idx[t + 3] = at[0];
        idx[t + 4] = at[3];
        idx[t + 5] = at[1];
      }
      t += 6;
    }

  var tops = v,
    walls = t;

  // the walls, as ground() puts them up
  CURSOR[0] = v;
  CURSOR[1] = t;
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      var wi = ((y0 + j) * cols + x0 + i) * 3;

      for (var f = 0; f < 4; f++)
        if (wallOf(corners, cols, rows, x0 + i, y0 + j, f) !== 0)
          wall(
            g,
            i,
            j,
            f,
            scale,
            colours[wi],
            colours[wi + 1],
            colours[wi + 2],
          );
    }
  v = CURSOR[0];
  t = CURSOR[1];

  var out = {
    positions: g.positions.slice(0, v * 3),
    normals: new Int16Array(v * 3),
    colors: g.colors.slice(0, v * 3),
    indices: indexArray(v, t),
    vertices: v,
    triangles: t / 3,
    tops: tops,
    walls: walls,
  };

  for (i = 0; i < v * 3; i++) out.normals[i] = Math.round(g.normals[i] * 32767);
  out.indices.set(g.indices.subarray(0, t));
  return out;
}

function triangle(g, v) {
  g.indices[CURSOR[1]++] = v;
  g.indices[CURSOR[1]++] = v + 1;
  g.indices[CURSOR[1]++] = v + 2;
}

// a tile's top: corners a (i, j), b (i+1, j), c (i, j+1), d (i+1, j+1)
function top(g, corners, k, i, j, scale, r, gr, bl) {
  var a = corners[k] * scale,
    b = corners[k + 1] * scale,
    c = corners[k + 2] * scale,
    d = corners[k + 3] * scale,
    v = CURSOR[0];

  if (corners[k] + corners[k + 3] === corners[k + 1] + corners[k + 2]) {
    normal(i, a, j, i + 1, b, j, i, c, j + 1);
    put(g, v, i, a, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 1, i + 1, b, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 2, i, c, j + 1, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 3, i + 1, d, j + 1, N[0], N[1], N[2], r, gr, bl);
    var idx = g.indices,
      t = CURSOR[1];

    idx[t] = v;
    idx[t + 1] = v + 2;
    idx[t + 2] = v + 1;
    idx[t + 3] = v + 1;
    idx[t + 4] = v + 2;
    idx[t + 5] = v + 3;
    CURSOR[1] += 6;
    CURSOR[0] += 4;
    return;
  }
  if (Math.abs(a - d) <= Math.abs(b - c)) {
    // split a-d: (a, c, d) and (a, d, b)
    normal(i, a, j, i + 1, d, j + 1, i, c, j + 1);
    put(g, v, i, a, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 1, i, c, j + 1, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 2, i + 1, d, j + 1, N[0], N[1], N[2], r, gr, bl);
    normal(i, a, j, i + 1, b, j, i + 1, d, j + 1);
    put(g, v + 3, i, a, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 4, i + 1, d, j + 1, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 5, i + 1, b, j, N[0], N[1], N[2], r, gr, bl);
  } else {
    // split b-c: (a, c, b) and (b, c, d)
    normal(i, a, j, i + 1, b, j, i, c, j + 1);
    put(g, v, i, a, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 1, i, c, j + 1, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 2, i + 1, b, j, N[0], N[1], N[2], r, gr, bl);
    normal(i + 1, b, j, i + 1, d, j + 1, i, c, j + 1);
    put(g, v + 3, i + 1, b, j, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 4, i, c, j + 1, N[0], N[1], N[2], r, gr, bl);
    put(g, v + 5, i + 1, d, j + 1, N[0], N[1], N[2], r, gr, bl);
  }
  triangle(g, v);
  triangle(g, v + 3);
  CURSOR[0] += 6;
}

// the edges, +x, -x, +z, -z: the neighbour's step, the corners of the
// tile's own (p0, p1) and the neighbour's (q0, q1) at the edge's two ends
// e0, e1 - ordered so e0 to e1 is the outward normal crossed with up - and
// where e0 is, and which way e1 is from it, in the tile
var EDGES = [
  // dx, dy, p0, p1, q0, q1, e0x, e0z, ex, ez, nx, nz
  [1, 0, 1, 3, 0, 2, 1, 0, 0, 1, 1, 0],
  [-1, 0, 2, 0, 3, 1, 0, 1, 0, -1, -1, 0],
  [0, 1, 3, 2, 1, 0, 1, 1, -1, 0, 0, 1],
  [0, -1, 0, 1, 2, 3, 0, 0, 1, 0, 0, -1],
];

// the wall tile (x, y) puts up on edge e: 0 none, 2 a quad, 3 a triangle;
// its heights left in WALL (p0, p1, q0, q1)
var WALL = new Float64Array(4);

function wallOf(corners, cols, rows, x, y, e) {
  var E = EDGES[e],
    nx = x + E[0],
    ny = y + E[1];

  if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return 0;

  var k = (y * cols + x) * 4,
    m = (ny * cols + nx) * 4,
    p0 = corners[k + E[2]],
    p1 = corners[k + E[3]],
    q0 = corners[m + E[4]],
    q1 = corners[m + E[5]];

  WALL[0] = p0;
  WALL[1] = p1;
  WALL[2] = q0;
  WALL[3] = q1;
  if (p0 > q0 && p1 > q1) return 2;
  if ((p0 > q0 && p1 <= q1) || (p0 <= q0 && p1 > q1)) return 3;
  return 0;
}

// puts up the wall wallOf just measured: the part where the tile is higher
function wall(g, i, j, e, scale, r, gr, bl) {
  var E = EDGES[e],
    p0 = WALL[0] * scale,
    p1 = WALL[1] * scale,
    q0 = WALL[2] * scale,
    q1 = WALL[3] * scale,
    ax = i + E[6],
    az = j + E[7],
    bx = ax + E[8],
    bz = az + E[9],
    nx = E[10],
    nz = E[11],
    v = CURSOR[0];

  if (p0 > q0 && p1 > q1) {
    put(g, v, bx, q1, bz, nx, 0, nz, r, gr, bl);
    put(g, v + 1, ax, q0, az, nx, 0, nz, r, gr, bl);
    put(g, v + 2, ax, p0, az, nx, 0, nz, r, gr, bl);
    put(g, v + 3, bx, p1, bz, nx, 0, nz, r, gr, bl);
    var idx = g.indices,
      t = CURSOR[1];

    idx[t] = v;
    idx[t + 1] = v + 1;
    idx[t + 2] = v + 2;
    idx[t + 3] = v;
    idx[t + 4] = v + 2;
    idx[t + 5] = v + 3;
    CURSOR[1] += 6;
    CURSOR[0] += 4;
    return;
  }

  // the edges cross (or meet at an end) at s along e0 to e1
  var d0 = p0 - q0,
    d1 = p1 - q1,
    s = d0 === d1 ? 0 : d0 / (d0 - d1),
    sx = ax + s * E[8],
    sz = az + s * E[9],
    sy = q0 + s * (q1 - q0);

  if (d0 > 0) {
    // higher at e0: (cross, e0 bottom, e0 top)
    put(g, v, sx, sy, sz, nx, 0, nz, r, gr, bl);
    put(g, v + 1, ax, q0, az, nx, 0, nz, r, gr, bl);
    put(g, v + 2, ax, p0, az, nx, 0, nz, r, gr, bl);
  } else {
    // higher at e1: (e1 bottom, cross, e1 top)
    put(g, v, bx, q1, bz, nx, 0, nz, r, gr, bl);
    put(g, v + 1, sx, sy, sz, nx, 0, nz, r, gr, bl);
    put(g, v + 2, bx, p1, bz, nx, 0, nz, r, gr, bl);
  }
  triangle(g, v);
  CURSOR[0] += 3;
}

// a box's five faces (no bottom: a box stands on something), each its
// normal and four corners as picks of (x0|x1, y0|y1, z0|z1), counter-clockwise
// from outside
var FACES = [
  // +x, -x, +y, +z, -z
  [1, 0, 0, [1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1]],
  [-1, 0, 0, [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0]],
  [0, 1, 0, [0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0]],
  [0, 0, 1, [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1]],
  [0, 0, -1, [1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0]],
];

export var BOX_VERTICES = 20;
export var BOX_INDICES = 30;

/**
 * Rewrites box i of a geometry boxes() made: bounds[bi..bi+5] (x0, y0, z0,
 * x1, y1, z1), colour colours[ci..ci+2]. A box of zero size draws nothing:
 * that is how one is taken out without re-merging the rest.
 */
export function setBox(g, i, bounds, bi, colours, ci) {
  var v = i * BOX_VERTICES,
    r = colours[ci],
    gr = colours[ci + 1],
    b = colours[ci + 2];

  for (var f = 0; f < 5; f++) {
    var face = FACES[f],
      c = face[3];

    for (var k = 0; k < 4; k++)
      put(
        g,
        v + f * 4 + k,
        bounds[bi + c[k * 3] * 3],
        bounds[bi + 1 + c[k * 3 + 1] * 3],
        bounds[bi + 2 + c[k * 3 + 2] * 3],
        face[0],
        face[1],
        face[2],
        r,
        gr,
        b,
      );
  }
}

/**
 * n boxes merged into one geometry: bounds 6 numbers a box (x0, y0, z0, x1,
 * y1, z1, the least corner then the most), colours 3 bytes a box. Box i is
 * vertices i*20..i*20+19 and indices i*30..i*30+29.
 */
export function boxes(n, bounds, colours) {
  var vertices = n * BOX_VERTICES,
    g = {
      positions: new Float32Array(vertices * 3),
      normals: new Float32Array(vertices * 3),
      colors: new Uint8Array(vertices * 3),
      indices: indexArray(vertices, n * BOX_INDICES),
      vertices: vertices,
      triangles: n * 10,
    },
    idx = g.indices,
    t = 0;

  for (var i = 0; i < n; i++) {
    setBox(g, i, bounds, i * 6, colours, i * 3);

    for (var f = 0; f < 5; f++) {
      var v = i * BOX_VERTICES + f * 4;

      idx[t++] = v;
      idx[t++] = v + 1;
      idx[t++] = v + 2;
      idx[t++] = v;
      idx[t++] = v + 2;
      idx[t++] = v + 3;
    }
  }

  return g;
}

/** Bytes a geometry from here takes, all its arrays. */
export function bytesOf(g) {
  return (
    g.positions.byteLength +
    g.normals.byteLength +
    g.colors.byteLength +
    g.indices.byteLength +
    (g.details ? g.details.byteLength : 0) +
    (g.marks ? g.marks.byteLength : 0)
  );
}

/*
 * A writer: geometry built a part at a time - quads, triangles, boxes,
 * gable roofs, cones, a geometry placed turned and sized - into arrays that
 * grow, then finish() trims them. Normals are Int8 (x127, a GL layer reads
 * them normalized): 18 bytes a vertex, against 27 with Float32 normals.
 */

/** An empty writer with room for about `vertices` and `indices`. */
export function writer(vertices, indices) {
  var nv = Math.max(16, vertices | 0),
    ni = Math.max(48, indices | 0);

  return {
    positions: new Float32Array(nv * 3),
    normals: new Int8Array(nv * 3),
    colors: new Uint8Array(nv * 3),
    // a texture's detail a vertex (u, v, cell, period: see boxmodel), cell
    // -1 for none; kept only once a detailed geometry was copied in
    details: new Int16Array(nv * 4),
    detailed: false,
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

/** Room made in a writer for nv more vertices and ni more indices. */
export function room(w, nv, ni) {
  if ((w.v + nv) * 3 > w.positions.length) {
    w.positions = grown(w.positions, (w.v + nv) * 3);
    w.normals = grown(w.normals, (w.v + nv) * 3);
    w.colors = grown(w.colors, (w.v + nv) * 3);
    w.details = grown(w.details, (w.v + nv) * 4);
  }
  if (w.t + ni > w.indices.length) w.indices = grown(w.indices, w.t + ni);
}

function put8(w, v, x, y, z, nx, ny, nz, r, gr, b) {
  var p = v * 3;

  w.positions[p] = x;
  w.positions[p + 1] = y;
  w.positions[p + 2] = z;
  w.normals[p] = Math.round(nx * 127);
  w.normals[p + 1] = Math.round(ny * 127);
  w.normals[p + 2] = Math.round(nz * 127);
  w.colors[p] = r;
  w.colors[p + 1] = gr;
  w.colors[p + 2] = b;
  w.details[v * 4 + 2] = -1;
}

/** A flat quad a, b, c, d - counter-clockwise seen from its front. */
export function addQuad(
  w,
  ax,
  ay,
  az,
  bx,
  by,
  bz,
  cx,
  cy,
  cz,
  dx,
  dy,
  dz,
  r,
  gr,
  b,
) {
  var v = w.v,
    idx;

  room(w, 4, 6);
  normal(ax, ay, az, dx, dy, dz, bx, by, bz);
  put8(w, v, ax, ay, az, N[0], N[1], N[2], r, gr, b);
  put8(w, v + 1, bx, by, bz, N[0], N[1], N[2], r, gr, b);
  put8(w, v + 2, cx, cy, cz, N[0], N[1], N[2], r, gr, b);
  put8(w, v + 3, dx, dy, dz, N[0], N[1], N[2], r, gr, b);
  idx = w.indices;
  idx[w.t] = v;
  idx[w.t + 1] = v + 1;
  idx[w.t + 2] = v + 2;
  idx[w.t + 3] = v;
  idx[w.t + 4] = v + 2;
  idx[w.t + 5] = v + 3;
  w.v += 4;
  w.t += 6;
}

/** A triangle a, b, c - counter-clockwise seen from its front. */
export function addTriangle(w, ax, ay, az, bx, by, bz, cx, cy, cz, r, gr, b) {
  var v = w.v;

  room(w, 3, 3);
  normal(ax, ay, az, cx, cy, cz, bx, by, bz);
  put8(w, v, ax, ay, az, N[0], N[1], N[2], r, gr, b);
  put8(w, v + 1, bx, by, bz, N[0], N[1], N[2], r, gr, b);
  put8(w, v + 2, cx, cy, cz, N[0], N[1], N[2], r, gr, b);
  w.indices[w.t] = v;
  w.indices[w.t + 1] = v + 1;
  w.indices[w.t + 2] = v + 2;
  w.v += 3;
  w.t += 3;
}

/** A box from (x0, y0, z0) to (x1, y1, z1), its five faces (no bottom). */
export function addBox(w, x0, y0, z0, x1, y1, z1, r, gr, b) {
  var p = [x0, y0, z0, x1, y1, z1];

  room(w, 20, 30);
  for (var f = 0; f < 5; f++) {
    var c = FACES[f][3],
      i = c.map(function (pick, k) {
        return p[(k % 3) + pick * 3];
      });

    addQuad(
      w,
      i[0],
      i[1],
      i[2],
      i[3],
      i[4],
      i[5],
      i[6],
      i[7],
      i[8],
      i[9],
      i[10],
      i[11],
      r,
      gr,
      b,
    );
  }
}

/**
 * A gable roof over x0..x1 by z0..z1, eaves at y0, ridge at y1 along x
 * (alongX) or z: two slopes and two gable ends, 6 triangles.
 */
export function addGable(w, x0, z0, x1, z1, y0, y1, alongX, r, gr, b) {
  if (alongX) {
    var zm = (z0 + z1) / 2;

    addQuad(w, x0, y0, z1, x1, y0, z1, x1, y1, zm, x0, y1, zm, r, gr, b);
    addQuad(w, x1, y0, z0, x0, y0, z0, x0, y1, zm, x1, y1, zm, r, gr, b);
    addTriangle(w, x1, y0, z1, x1, y0, z0, x1, y1, zm, r, gr, b);
    addTriangle(w, x0, y0, z0, x0, y0, z1, x0, y1, zm, r, gr, b);
  } else {
    var xm = (x0 + x1) / 2;

    addQuad(w, x1, y0, z1, x1, y0, z0, xm, y1, z0, xm, y1, z1, r, gr, b);
    addQuad(w, x0, y0, z0, x0, y0, z1, xm, y1, z1, xm, y1, z0, r, gr, b);
    addTriangle(w, x0, y0, z1, x1, y0, z1, xm, y1, z1, r, gr, b);
    addTriangle(w, x1, y0, z0, x0, y0, z0, xm, y1, z0, r, gr, b);
  }
}

/** A cone (a pyramid of `sides` facets, no base) on (cx, y0, cz). */
export function addCone(w, cx, y0, cz, radius, height, sides, r, gr, b) {
  for (var s = 0; s < sides; s++) {
    var a0 = (s / sides) * Math.PI * 2,
      a1 = ((s + 1) / sides) * Math.PI * 2;

    addTriangle(
      w,
      cx + Math.cos(a0) * radius,
      y0,
      cz + Math.sin(a0) * radius,
      cx,
      y0 + height,
      cz,
      cx + Math.cos(a1) * radius,
      y0,
      cz + Math.sin(a1) * radius,
      r,
      gr,
      b,
    );
  }
}

/**
 * Geometry `src` (any from here) copied in, sized (sx, sy, sz), turned yaw
 * radians about y and moved to (x, y, z) - the matrix engine/three's
 * InstancePool.pose writes, so merged and instanced copies agree.
 */
export function addPlaced(w, src, x, y, z, yaw, sx, sy, sz) {
  var c = Math.cos(yaw),
    s = Math.sin(yaw),
    sp = src.positions,
    sn = src.normals,
    sc = src.colors,
    k = sn instanceof Int8Array ? 1 / 127 : 1,
    v0 = w.v,
    n = src.vertices,
    i;

  room(w, n, src.indices.length);
  for (i = 0; i < n; i++) {
    var p = i * 3,
      px = sp[p] * sx,
      py = sp[p + 1] * sy,
      pz = sp[p + 2] * sz,
      // the inverse transpose: normals divided by the size, then turned
      nx = (sn[p] * k) / sx,
      ny = (sn[p + 1] * k) / sy,
      nz = (sn[p + 2] * k) / sz,
      l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;

    put8(
      w,
      v0 + i,
      x + c * px + s * pz,
      y + py,
      z - s * px + c * pz,
      (c * nx + s * nz) / l,
      ny / l,
      (c * nz - s * nx) / l,
      sc[p],
      sc[p + 1],
      sc[p + 2],
    );
  }
  copyDetails(w, src, v0, n);
  for (i = 0; i < src.indices.length; i++)
    w.indices[w.t + i] = v0 + src.indices[i];
  w.v += n;
  w.t += src.indices.length;
}

// @hot a geometry copied into a writer: every plant of a chunk
function copyDetails(w, src, v0, n) {
  var from = src.details,
    to = w.details,
    o = v0 * 4;

  if (!from) return;
  // (no view of it made where it is as long as its vertices say)
  if (from.length === n * 4) to.set(from, o);
  else for (var i = 0; i < n * 4; i++) to[o + i] = from[i];
  w.detailed = true;
}

/**
 * Geometry `src` copied in turned `turns` quarter turns about y - (x, z)
 * to (z, X - x) a turn, X its extent along x before the turn (sx, sz the
 * extents) - its corner then at (x, y, z). Exact, details kept.
 */
export function addTurned(w, src, x, y, z, turns, sx, sz) {
  var sp = src.positions,
    sn = src.normals,
    sc = src.colors,
    v0 = w.v,
    n = src.vertices,
    t = turns & 3,
    i;

  room(w, n, src.indices.length);
  for (i = 0; i < n; i++) {
    var p = i * 3,
      q = (v0 + i) * 3,
      px = sp[p],
      pz = sp[p + 2],
      nx = sn[p],
      nz = sn[p + 2],
      ox,
      oz,
      mx,
      mz;

    if (t === 1) {
      ox = pz;
      oz = sx - px;
      mx = nz;
      mz = -nx;
    } else if (t === 2) {
      ox = sx - px;
      oz = sz - pz;
      mx = -nx;
      mz = -nz;
    } else if (t === 3) {
      ox = sz - pz;
      oz = px;
      mx = -nz;
      mz = nx;
    } else {
      ox = px;
      oz = pz;
      mx = nx;
      mz = nz;
    }
    w.positions[q] = x + ox;
    w.positions[q + 1] = y + sp[p + 1];
    w.positions[q + 2] = z + oz;
    w.normals[q] = mx;
    w.normals[q + 1] = sn[p + 1];
    w.normals[q + 2] = mz;
    w.colors[q] = sc[p];
    w.colors[q + 1] = sc[p + 1];
    w.colors[q + 2] = sc[p + 2];
    w.details[(v0 + i) * 4 + 2] = -1;
  }
  copyDetails(w, src, v0, n);
  for (i = 0; i < src.indices.length; i++)
    w.indices[w.t + i] = v0 + src.indices[i];
  w.v += n;
  w.t += src.indices.length;
}

/** The writer's geometry, trimmed: indices Uint16 when they fit. */
export function finish(w) {
  var g = {
    positions: w.positions.slice(0, w.v * 3),
    normals: w.normals.slice(0, w.v * 3),
    colors: w.colors.slice(0, w.v * 3),
    indices: indexArray(w.v, w.t),
    vertices: w.v,
    triangles: w.t / 3,
  };

  if (w.detailed) g.details = w.details.slice(0, w.v * 4);
  g.indices.set(w.indices.subarray(0, w.t));
  return g;
}

/** Empties a writer to be filled again, its arrays kept. */
export function reset(w) {
  w.v = 0;
  w.t = 0;
  w.detailed = false;
}

/**
 * The edges an ink line follows (feature edges) of any geometry from here:
 * where two faces meet at more than `degrees`, and where a face has no
 * neighbour (an open edge). Vertices closer than `weld` count as one, so
 * flat-shaded faces still find their neighbours. Out: a Float32Array of
 * segments, 6 numbers each (x0, y0, z0, x1, y1, z1).
 */
export function edges(g, degrees, weld) {
  var n = g.vertices,
    p = g.positions,
    idx = g.indices,
    t = idx.length / 3,
    q = 1 / (weld || 1e-3),
    order = new Uint32Array(n),
    qv = new Int32Array(n * 3),
    id = new Uint32Array(n),
    i,
    k;

  // weld: sort vertices by their quantized position, equal runs share an id
  for (i = 0; i < n; i++) {
    order[i] = i;
    qv[i * 3] = Math.round(p[i * 3] * q);
    qv[i * 3 + 1] = Math.round(p[i * 3 + 1] * q);
    qv[i * 3 + 2] = Math.round(p[i * 3 + 2] * q);
  }
  order.sort(function (a, b) {
    return (
      qv[a * 3] - qv[b * 3] ||
      qv[a * 3 + 1] - qv[b * 3 + 1] ||
      qv[a * 3 + 2] - qv[b * 3 + 2]
    );
  });
  for (i = 0, k = 0; i < n; i++) {
    var o = order[i] * 3,
      r = i > 0 ? order[i - 1] * 3 : 0;

    if (
      i > 0 &&
      (qv[o] !== qv[r] || qv[o + 1] !== qv[r + 1] || qv[o + 2] !== qv[r + 2])
    )
      k++;
    id[order[i]] = k;
  }

  // each face's normal, then its three edges keyed by their welded ends
  var fn = new Float32Array(t * 3),
    key = new Float64Array(t * 3),
    face = new Uint32Array(t * 3),
    side = new Uint8Array(t * 3),
    ids = k + 1;

  for (var f = 0; f < t; f++) {
    var a = idx[f * 3],
      b = idx[f * 3 + 1],
      c = idx[f * 3 + 2];

    normal(
      p[a * 3],
      p[a * 3 + 1],
      p[a * 3 + 2],
      p[c * 3],
      p[c * 3 + 1],
      p[c * 3 + 2],
      p[b * 3],
      p[b * 3 + 1],
      p[b * 3 + 2],
    );
    fn[f * 3] = N[0];
    fn[f * 3 + 1] = N[1];
    fn[f * 3 + 2] = N[2];
    for (var e = 0; e < 3; e++) {
      var u = id[idx[f * 3 + e]],
        v = id[idx[f * 3 + ((e + 1) % 3)]];

      key[f * 3 + e] = Math.min(u, v) * ids + Math.max(u, v);
      face[f * 3 + e] = f;
      side[f * 3 + e] = e;
    }
  }

  var all = new Uint32Array(t * 3);

  for (i = 0; i < t * 3; i++) all[i] = i;
  all.sort(function (a, b) {
    return key[a] - key[b];
  });

  // runs of one key: an edge and the faces on it
  var cos = Math.cos((degrees * Math.PI) / 180),
    out = new Float32Array(t * 3 * 6),
    m = 0;

  for (i = 0; i < t * 3;) {
    var j = i + 1;

    while (j < t * 3 && key[all[j]] === key[all[i]]) j++;
    var keep = j - i === 1,
      f0 = face[all[i]];

    for (k = i + 1; k < j && !keep; k++) {
      var f1 = face[all[k]],
        d =
          fn[f0 * 3] * fn[f1 * 3] +
          fn[f0 * 3 + 1] * fn[f1 * 3 + 1] +
          fn[f0 * 3 + 2] * fn[f1 * 3 + 2];

      if (d < cos) keep = true;
    }
    if (keep) {
      var s = side[all[i]],
        va = idx[f0 * 3 + s],
        vb = idx[f0 * 3 + ((s + 1) % 3)];

      out[m++] = p[va * 3];
      out[m++] = p[va * 3 + 1];
      out[m++] = p[va * 3 + 2];
      out[m++] = p[vb * 3];
      out[m++] = p[vb * 3 + 1];
      out[m++] = p[vb * 3 + 2];
    }
    i = j;
  }
  return out.slice(0, m);
}
