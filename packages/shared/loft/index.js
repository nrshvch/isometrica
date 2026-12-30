/**
 * One closed body out of cross-sections: loft(rings, n, k) joins n rings of
 * k points each (x, y, z; a ring's points in order round it, the same way
 * round in every ring) by flat faces, ring to ring, and caps both ends - a
 * car's body from its sections nose to tail, a wheel from two octagons, a
 * box from two squares. Flat shaded (a vertex a face corner), wound outward
 * whichever way round the rings run. Out: {positions (Float32Array),
 * normals (Int8Array, x127), indices, vertices, triangles, strips (a byte a
 * vertex: the ring edge j its face runs along, k on the first cap, k + 1 on
 * the last), spans (a byte a vertex: the ring its face starts at)}.
 * volume(g), openEdges(g): what a closed, outward surface has (> 0, 0).
 * merge(list): geometries as one, their per-vertex arrays kept.
 */

var EPS = 1e-6;

// faces gathered before they are wound: corners 3 a point, 3 or 4 a face
function Faces(most) {
  this.points = new Float32Array(most * 12);
  this.sizes = new Uint8Array(most);
  this.strips = new Uint8Array(most);
  this.spans = new Uint8Array(most);
  this.n = 0;
  this.vertices = 0;
}

function same(p, a, b) {
  return (
    Math.abs(p[a] - p[b]) < EPS &&
    Math.abs(p[a + 1] - p[b + 1]) < EPS &&
    Math.abs(p[a + 2] - p[b + 2]) < EPS
  );
}

var N = new Float64Array(3);

// the normal of (a, b, c) times twice its area, into N; returns its length
function cross(p, a, b, c) {
  var ux = p[b] - p[a],
    uy = p[b + 1] - p[a + 1],
    uz = p[b + 2] - p[a + 2],
    vx = p[c] - p[a],
    vy = p[c + 1] - p[a + 1],
    vz = p[c + 2] - p[a + 2];

  N[0] = uy * vz - uz * vy;
  N[1] = uz * vx - ux * vz;
  N[2] = ux * vy - uy * vx;
  return Math.sqrt(N[0] * N[0] + N[1] * N[1] + N[2] * N[2]);
}

function dist2(p, a, b) {
  var x = p[a] - p[b],
    y = p[a + 1] - p[b + 1],
    z = p[a + 2] - p[b + 2];

  return x * x + y * y + z * z;
}

// a face of the rings' points at offsets a, b, c (and d): kept unless flat
// to nothing
function face(f, p, strip, span, a, b, c, d) {
  if (cross(p, a, b, c) < EPS && (d < 0 || cross(p, a, c, d) < EPS)) return;

  var o = f.n * 12,
    q = f.points,
    list = d < 0 ? [a, b, c] : [a, b, c, d];

  for (var i = 0; i < list.length; i++) {
    q[o + i * 3] = p[list[i]];
    q[o + i * 3 + 1] = p[list[i] + 1];
    q[o + i * 3 + 2] = p[list[i] + 2];
  }
  f.sizes[f.n] = list.length;
  f.strips[f.n] = strip;
  f.spans[f.n] = span;
  f.vertices += list.length;
  f.n++;
}

// the quad a, b, c, d between two rings: one face where it lies in a
// plane, two triangles split on its shorter diagonal where it does not, a
// triangle or nothing where its corners meet
function quad(f, p, strip, span, a, b, c, d) {
  var ad = same(p, a, d),
    bc = same(p, b, c),
    ab = same(p, a, b),
    dc = same(p, d, c);

  if ((ad && bc) || (ab && dc)) return;
  if (ad) return face(f, p, strip, span, a, b, c, -1);
  if (bc) return face(f, p, strip, span, a, b, d, -1);
  if (ab) return face(f, p, strip, span, a, c, d, -1);
  if (dc) return face(f, p, strip, span, a, b, c, -1);

  var l = cross(p, a, b, c),
    off =
      l < EPS
        ? 1
        : Math.abs(
            (N[0] * (p[d] - p[a]) +
              N[1] * (p[d + 1] - p[a + 1]) +
              N[2] * (p[d + 2] - p[a + 2])) /
              l,
          );

  if (off < 1e-4) return face(f, p, strip, span, a, b, c, d);
  if (dist2(p, a, c) <= dist2(p, b, d) + EPS) {
    face(f, p, strip, span, a, b, c, -1);
    face(f, p, strip, span, a, c, d, -1);
  } else {
    face(f, p, strip, span, a, b, d, -1);
    face(f, p, strip, span, b, c, d, -1);
  }
}

/**
 * n rings of k points (rings: x, y, z a point, ring after ring) as one
 * closed surface. Rings are convex (a cap is a fan from its first point);
 * two rings may share points (a face there is a triangle, or none), or
 * stand in one plane (a step). o.caps: 1 the first end alone, 2 the last,
 * 0 neither, 3 (as unsaid) both.
 */
export function loft(rings, n, k, o) {
  var caps = o && o.caps !== undefined ? o.caps : 3,
    f = new Faces((n - 1) * k * 2 + 2 * k),
    i,
    j;

  for (i = 0; i + 1 < n; i++)
    for (j = 0; j < k; j++) {
      var a = (i * k + j) * 3,
        b = (i * k + ((j + 1) % k)) * 3;

      quad(f, rings, j, i, a, b, b + k * 3, a + k * 3);
    }
  for (j = 1; j + 1 < k; j++) {
    var last = (n - 1) * k * 3;

    if (caps & 1) face(f, rings, k, 0, 0, (j + 1) * 3, j * 3, -1);
    if (caps & 2)
      face(f, rings, k + 1, n - 1, last, last + j * 3, last + (j + 1) * 3, -1);
  }
  return wound(f);
}

// the faces as a geometry, turned to face out of what they enclose
function wound(f) {
  var q = f.points,
    vol = 0,
    i,
    s,
    c;

  // six times the volume, by the faces' fans
  for (i = 0; i < f.n; i++)
    for (c = 1; c + 1 < f.sizes[i]; c++) {
      var o0 = i * 12,
        o1 = o0 + c * 3,
        o2 = o1 + 3;

      vol +=
        q[o0] * (q[o1 + 1] * q[o2 + 2] - q[o1 + 2] * q[o2 + 1]) +
        q[o0 + 1] * (q[o1 + 2] * q[o2] - q[o1] * q[o2 + 2]) +
        q[o0 + 2] * (q[o1] * q[o2 + 1] - q[o1 + 1] * q[o2]);
    }

  var flip = vol < 0,
    nv = f.vertices,
    g = {
      positions: new Float32Array(nv * 3),
      normals: new Int8Array(nv * 3),
      indices: new Uint16Array((nv - 2 * f.n) * 3),
      strips: new Uint8Array(nv),
      spans: new Uint8Array(nv),
      vertices: nv,
      triangles: nv - 2 * f.n,
    },
    v = 0,
    t = 0;

  for (i = 0; i < f.n; i++) {
    var size = f.sizes[i],
      base = i * 12,
      l = cross(q, base, base + 3, base + 6) || 1,
      sign = flip ? -1 : 1,
      nx = Math.round((N[0] / l) * 127 * sign),
      ny = Math.round((N[1] / l) * 127 * sign),
      nz = Math.round((N[2] / l) * 127 * sign);

    for (c = 0; c < size; c++) {
      // turned round: the same corners the other way
      s = base + (flip ? (size - c) % size : c) * 3;
      g.positions[(v + c) * 3] = q[s];
      g.positions[(v + c) * 3 + 1] = q[s + 1];
      g.positions[(v + c) * 3 + 2] = q[s + 2];
      g.normals[(v + c) * 3] = nx;
      g.normals[(v + c) * 3 + 1] = ny;
      g.normals[(v + c) * 3 + 2] = nz;
      g.strips[v + c] = f.strips[i];
      g.spans[v + c] = f.spans[i];
    }
    for (c = 1; c + 1 < size; c++) {
      g.indices[t++] = v;
      g.indices[t++] = v + c;
      g.indices[t++] = v + c + 1;
    }
    v += size;
  }
  return g;
}

/** A geometry's volume: more than 0 when it is closed and wound outward. */
export function volume(g) {
  var p = g.positions,
    idx = g.indices,
    vol = 0;

  for (var t = 0; t < idx.length; t += 3) {
    var a = idx[t] * 3,
      b = idx[t + 1] * 3,
      c = idx[t + 2] * 3;

    vol +=
      p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
      p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
      p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return vol / 6;
}

/**
 * How many of a geometry's edges are not shared by exactly two triangles
 * running opposite ways (corners within `weld` are one point): 0 for a
 * closed surface. A face that meets two smaller ones along one edge (a
 * T) counts as open.
 */
export function openEdges(g, weld) {
  var p = g.positions,
    idx = g.indices,
    w = weld || 1e-4,
    ids = new Map(),
    point = new Uint32Array(g.vertices),
    edges = new Map(),
    open = 0,
    i;

  for (i = 0; i < g.vertices; i++) {
    var key =
        Math.round(p[i * 3] / w) +
        "," +
        Math.round(p[i * 3 + 1] / w) +
        "," +
        Math.round(p[i * 3 + 2] / w),
      id = ids.get(key);

    if (id === undefined) {
      id = ids.size;
      ids.set(key, id);
    }
    point[i] = id;
  }
  for (var t = 0; t < idx.length; t += 3)
    for (var e = 0; e < 3; e++) {
      var a = point[idx[t + e]],
        b = point[idx[t + ((e + 1) % 3)]],
        k = a < b ? a + ":" + b : b + ":" + a;

      // +1 one way along it, -1 the other: a closed surface sums to 0
      // with one of each
      var at = edges.get(k) || [0, 0];

      at[0] += a < b ? 1 : -1;
      at[1]++;
      edges.set(k, at);
    }
  edges.forEach(function (at) {
    if (at[0] !== 0 || at[1] !== 2) open++;
  });
  return open;
}

/**
 * Geometries as one: positions, normals and indices, and every other
 * per-vertex array named in `fields` ({name: numbers a vertex}; one
 * missing from a geometry is left zero there). Arrays take the type the
 * first geometry that has them gives.
 */
export function merge(list, fields) {
  var nv = 0,
    ni = 0,
    names = Object.keys(fields || {}),
    i;

  for (i = 0; i < list.length; i++) {
    nv += list[i].vertices;
    ni += list[i].indices.length;
  }

  var g = {
      positions: new Float32Array(nv * 3),
      normals: new Int8Array(nv * 3),
      indices: nv <= 65536 ? new Uint16Array(ni) : new Uint32Array(ni),
      vertices: nv,
      triangles: ni / 3,
    },
    v = 0,
    t = 0;

  names.forEach(function (name) {
    var first = list.find(function (x) {
      return x[name];
    });

    g[name] = new (first ? first[name].constructor : Float32Array)(
      nv * fields[name],
    );
  });
  for (i = 0; i < list.length; i++) {
    var x = list[i];

    g.positions.set(x.positions, v * 3);
    g.normals.set(x.normals, v * 3);
    for (var j = 0; j < names.length; j++)
      if (x[names[j]]) g[names[j]].set(x[names[j]], v * fields[names[j]]);
    for (j = 0; j < x.indices.length; j++) g.indices[t++] = x.indices[j] + v;
    v += x.vertices;
  }
  return g;
}
