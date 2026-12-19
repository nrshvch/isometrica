/**
 * Geometry as typed arrays, y up, for any GL layer to upload: ground(o) - a
 * stretch of tiles that each own four corner heights, flat-shaded tops and
 * walls where neighbours' corners disagree, a colour per tile; boxes(n, bounds, colours) - axis-aligned boxes merged into
 * one, a fixed 20 vertices each so one can be rewritten in place (setBox).
 * Out: {positions, normals (Float32Array), colors (Uint8Array RGB), indices,
 * vertices, triangles}.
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
    g.indices.byteLength
  );
}
