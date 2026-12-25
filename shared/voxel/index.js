/**
 * Solid ground as a field of numbers in three axes - over 0 rock, under 0
 * air - so there may be a cave under a hill, an arch, a shaft: nothing of it
 * is a height over a place. noise3 - noise to make a field of; surface - the
 * field's skin as triangles (naive surface nets: a vertex a cell the skin
 * goes through, a quad an edge it crosses); flood - how far into the air's
 * hollows something reaches from where it starts (daylight, a glow).
 *
 * A field is a Float32Array of nx * ny * nz samples, y up, a column at a
 * time: sample i, j, k is at (k * nx + i) * ny + j.
 */

function hash(seed, x, y, z) {
  var h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);

  h = Math.imul(h ^ x, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h ^ y, 0x27d4eb2f);
  h ^= h >>> 13;
  h = Math.imul(h ^ z, 0x165667b1);

  return h ^ (h >>> 16);
}

// the way from a lattice point (dx, dy, dz off) along one of the twelve
// gradients to a cube's edges
function grad(h, x, y, z) {
  h &= 15;

  var u = h < 8 ? x : y,
    v = h < 4 ? y : h === 12 || h === 14 ? x : z;

  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Gradient noise in three axes, -1..1 (about); 0 at whole numbers. */
export function noise3(seed, x, y, z) {
  var ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z),
    fx = x - ix,
    fy = y - iy,
    fz = z - iz,
    u = fade(fx),
    v = fade(fy),
    w = fade(fz),
    out = 0;

  for (var c = 0; c < 2; c++) {
    var gz = fz - c,
      a = grad(hash(seed, ix, iy, iz + c), fx, fy, gz),
      b = grad(hash(seed, ix + 1, iy, iz + c), fx - 1, fy, gz),
      d = grad(hash(seed, ix, iy + 1, iz + c), fx, fy - 1, gz),
      e = grad(hash(seed, ix + 1, iy + 1, iz + c), fx - 1, fy - 1, gz);

    a += u * (b - a);
    d += u * (e - d);
    a += v * (d - a);
    out += c ? w * a : (1 - w) * a;
  }

  return out;
}

// the cell's vertex by its place in the box, a cell (surface); a crossing's
// corner of the four cells round an edge
var slots = new Int32Array(0),
  P = [0, 0, 0];

/**
 * The skin between a field's rock and its air:
 *
 * @param {Float32Array} f the field
 * @param {number} nx @param {number} ny @param {number} nz its samples
 * @param {number[]} box the edges whose quads are this piece's, by their
 *        first sample: x0, x1, z0, z1 (the last left out). Two pieces of
 *        one field side by side, each with a sample's margin, meet with no
 *        gap: their shared vertices come out the same
 * @param {function(number, number, number, number[])} [place] moves the
 *        vertex of the cell from sample i, j, k: called with them and where
 *        it is (x, y, z in samples), to change in place. Vertices put in
 *        one place leave no triangle between them
 * @returns {{at: Float32Array, indices: Uint32Array, vertices: number}}
 *          at: x, y, z a vertex in samples; three indices a triangle,
 *          anticlockwise seen from the air
 */
export function surface(f, nx, ny, nz, box, place) {
  var at = [],
    indices = [],
    count = 0,
    cells = nx * ny * nz,
    sx = ny,
    sz = nx * ny,
    i,
    j,
    k,
    o;

  if (slots.length < cells) slots = new Int32Array(cells);
  for (k = Math.max(0, box[2] - 1); k < Math.min(nz - 1, box[3]); k++)
    for (i = Math.max(0, box[0] - 1); i < Math.min(nx - 1, box[1]); i++) {
      o = (k * nx + i) * ny;
      for (j = 0; j < ny - 1; j++, o++) {
        var a = f[o],
          b = f[o + 1],
          c = f[o + sx],
          d = f[o + sx + 1],
          e = f[o + sz],
          g = f[o + sz + 1],
          h = f[o + sz + sx],
          m = f[o + sz + sx + 1],
          mask =
            (a > 0 ? 1 : 0) |
            (b > 0 ? 2 : 0) |
            (c > 0 ? 4 : 0) |
            (d > 0 ? 8 : 0) |
            (e > 0 ? 16 : 0) |
            (g > 0 ? 32 : 0) |
            (h > 0 ? 64 : 0) |
            (m > 0 ? 128 : 0);

        if (mask === 0 || mask === 255) continue;

        // the mean of where the cell's twelve edges are crossed
        var X = 0,
          Y = 0,
          Z = 0,
          n = 0;

        if (a > 0 !== b > 0) ((Y += a / (a - b)), n++);
        if (c > 0 !== d > 0) ((Y += c / (c - d)), X++, n++);
        if (e > 0 !== g > 0) ((Y += e / (e - g)), Z++, n++);
        if (h > 0 !== m > 0) ((Y += h / (h - m)), X++, Z++, n++);
        if (a > 0 !== c > 0) ((X += a / (a - c)), n++);
        if (b > 0 !== d > 0) ((X += b / (b - d)), Y++, n++);
        if (e > 0 !== h > 0) ((X += e / (e - h)), Z++, n++);
        if (g > 0 !== m > 0) ((X += g / (g - m)), Y++, Z++, n++);
        if (a > 0 !== e > 0) ((Z += a / (a - e)), n++);
        if (b > 0 !== g > 0) ((Z += b / (b - g)), Y++, n++);
        if (c > 0 !== h > 0) ((Z += c / (c - h)), X++, n++);
        if (d > 0 !== m > 0) ((Z += d / (d - m)), X++, Y++, n++);
        slots[o] = count++;
        P[0] = i + X / n;
        P[1] = j + Y / n;
        P[2] = k + Z / n;
        if (place) place(i, j, k, P);
        at.push(P[0], P[1], P[2]);
      }
    }

  // a quad round every edge crossed, its four cells' vertices: a, b, c, d
  // go round it, the other way where the rock is on the other side; split
  // along the shorter way across, a to c where neither is
  function quad(a, b, c, d, turn) {
    if (far(b, d) < far(a, c) - 1e-6) {
      triangle(a, b, d, turn);
      triangle(b, c, d, turn);
    } else {
      triangle(a, b, c, turn);
      triangle(a, c, d, turn);
    }
  }

  function triangle(a, b, c, turn) {
    if (place && (far(a, b) === 0 || far(b, c) === 0 || far(a, c) === 0))
      return;
    if (turn) indices.push(a, c, b);
    else indices.push(a, b, c);
  }

  function far(a, b) {
    var x = at[a * 3] - at[b * 3],
      y = at[a * 3 + 1] - at[b * 3 + 1],
      z = at[a * 3 + 2] - at[b * 3 + 2];

    return x * x + y * y + z * z;
  }

  for (k = Math.max(1, box[2]); k < Math.min(nz - 1, box[3]); k++)
    for (i = Math.max(1, box[0]); i < Math.min(nx - 1, box[1]); i++) {
      o = (k * nx + i) * ny + 1;
      for (j = 1; j < ny - 1; j++, o++) {
        var solid = f[o] > 0;

        if (solid !== f[o + 1] > 0)
          quad(
            slots[o - sx - sz],
            slots[o - sz],
            slots[o],
            slots[o - sx],
            solid,
          );
        if (solid !== f[o + sx] > 0)
          quad(
            slots[o - 1 - sz],
            slots[o - sz],
            slots[o],
            slots[o - 1],
            !solid,
          );
        if (solid !== f[o + sz] > 0)
          quad(slots[o - 1 - sx], slots[o - sx], slots[o], slots[o - 1], solid);
      }
    }

  return {
    at: Float32Array.from(at),
    indices: Uint32Array.from(indices),
    vertices: count,
  };
}

/**
 * How far into the air's hollows something reaches: from every cell of
 * `level` that starts over 0, out through the open cells beside it, `fall`
 * less a cell (a cell keeps the most that comes to it). In place.
 *
 * @param {Uint8Array} level a cell's, laid out as a field is
 * @param {Uint8Array} open 1 where it goes through
 */
export function flood(level, open, nx, ny, nz, fall) {
  var ring = [],
    sx = ny,
    sz = nx * ny,
    o;

  // by level, the highest first: each cell is come to once at its most
  for (o = 0; o < 256; o++) ring.push([]);
  for (o = 0; o < level.length; o++)
    if (level[o] > fall && edge(o)) ring[level[o]].push(o);
  for (var l = 255; l > fall; l--) {
    var now = ring[l],
      next = l - fall;

    for (var q = 0; q < now.length; q++) {
      o = now[q];
      if (level[o] !== l) continue;

      var j = o % ny,
        r = (o - j) / ny,
        i = r % nx,
        k = (r - i) / nx;

      if (j > 0) step(o - 1);
      if (j < ny - 1) step(o + 1);
      if (i > 0) step(o - sx);
      if (i < nx - 1) step(o + sx);
      if (k > 0) step(o - sz);
      if (k < nz - 1) step(o + sz);
    }
  }

  // whether o starts with less beside it, to go on into (a sky's worth of
  // cells all alike does not)
  function edge(o) {
    var least = level[o] - fall,
      j = o % ny;

    return (
      (j > 0 && open[o - 1] === 1 && level[o - 1] < least) ||
      (j < ny - 1 && open[o + 1] === 1 && level[o + 1] < least) ||
      (o >= sx && open[o - sx] === 1 && level[o - sx] < least) ||
      (o + sx < open.length && open[o + sx] === 1 && level[o + sx] < least) ||
      (o >= sz && open[o - sz] === 1 && level[o - sz] < least) ||
      (o + sz < open.length && open[o + sz] === 1 && level[o + sz] < least)
    );
  }

  function step(p) {
    if (open[p] === 0 || level[p] >= next) return;
    level[p] = next;
    if (next > fall) ring[next].push(p);
  }

  return level;
}
