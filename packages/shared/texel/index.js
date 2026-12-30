/**
 * Pixel textures at one texel density, made by code: a small palette, tiles
 * of `size` x `size` palette indices painted by a few calls (fill, rect,
 * speckle, courses), packed into one RGBA atlas whose alpha says which texels
 * glow; planarUV maps geometry onto it at so many texels a world unit.
 *   var p = palette([[r, g, b], ...], [glowing indices]);
 *   var t = tile(16); courses(t, 16, {...}); var a = atlas([t, ...], 16, p);
 *   planarUV(positions, normals, first, count, density / 16, uvs, ox, oy, oz);
 * shelves(sizes, n, width, at) - rectangles of any size packed into an
 * atlas of one width, for charts painted to measure (a model's sides).
 */
function hash(seed, i) {
  var h = Math.imul((seed ^ 0x9e3779b9) + Math.imul(i, 0x85ebca6b), 0xc2b2ae35);

  h ^= h >>> 15;
  h = Math.imul(h, 0x27d4eb2f);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/**
 * A palette: colours [[r, g, b], ...] (at most 256) and those that glow
 * (lit windows, lamps): an index (fully) or [index, 0-255]. {rgb, glow
 * (Uint8Array, how much each glows), n}.
 */
export function palette(colours, glowing) {
  var n = colours.length,
    rgb = new Uint8Array(n * 3),
    glow = new Uint8Array(n);

  if (n > 256) throw new Error("palette: at most 256 colours");
  for (var i = 0; i < n; i++) rgb.set(colours[i], i * 3);
  (glowing || []).forEach(function (k) {
    if (Array.isArray(k)) glow[k[0]] = k[1];
    else glow[k] = 255;
  });
  return { rgb: rgb, glow: glow, n: n };
}

/** An empty tile: size x size palette indices, row-major, row 0 at the top. */
export function tile(size) {
  return new Uint8Array(size * size);
}

/** Texels x0..x1-1 by y0..y1-1 set to colour c (clipped to the tile). */
export function rect(t, size, x0, y0, x1, y1, c) {
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(size, x1);
  y1 = Math.min(size, y1);
  for (var y = y0; y < y1; y++) t.fill(c, y * size + x0, y * size + x1);
}

/** The whole tile one colour. */
export function fill(t, size, c) {
  t.fill(c, 0, size * size);
}

/**
 * Each texel a pick from `ramp` (palette indices, dark to light), the middle
 * most likely: spread 0 keeps the middle, 1 picks evenly. Texels already
 * set to `keep` (when given) stay.
 */
export function speckle(t, size, ramp, seed, spread, keep) {
  var n = ramp.length,
    mid = (n - 1) / 2;

  for (var i = 0; i < size * size; i++) {
    if (keep !== undefined && t[i] === keep) continue;

    var r = hash(seed, i) * 2 - 1,
      k = Math.round(
        mid + Math.sign(r) * Math.pow(Math.abs(r), 1.6) * spread * (mid + 0.5),
      );

    t[i] = ramp[Math.min(n - 1, Math.max(0, k))];
  }
}

/**
 * Courses of units - bricks, blocks, boards, shingles, slabs: rows `h`
 * texels high of units `w` wide, each row shifted `offset` texels more than
 * the last, a `joint` colour on each unit's bottom row and left column (or
 * none: -1); each unit one colour of `ramp`, picked by the seed. Rows and
 * units wrap round the tile so it repeats without a seam when size divides
 * by h and w.
 */
export function courses(t, size, o) {
  var h = o.h,
    w = o.w,
    off = o.offset || 0,
    joint = o.joint === undefined ? -1 : o.joint,
    ramp = o.ramp,
    seed = o.seed || 0;

  for (var y = 0; y < size; y++) {
    var row = Math.floor(y / h),
      inRow = y % h,
      shift = (row * off) % w;

    for (var x = 0; x < size; x++) {
      var xs = x - shift + size,
        unit = Math.floor(xs / w) % Math.ceil(size / w),
        inUnit = xs % w,
        c =
          ramp[
            Math.floor(
              hash(seed, (row % Math.ceil(size / h)) * 64 + unit) * ramp.length,
            )
          ];

      if (joint >= 0 && (inRow === h - 1 || inUnit === 0)) c = joint;
      t[y * size + x] = c;
    }
  }
}

/**
 * Tiles packed into one atlas, as many across as make it square, a power of
 * two wide: {width, height, data (RGBA, alpha how much the texel glows: the
 * palette's glow), cols, size, cells}. Cell i is at column i % cols, row
 * (i / cols) | 0, from the top.
 */
export function atlas(tiles, size, pal) {
  var cells = tiles.length,
    cols = 1;

  while (cols * cols < cells) cols *= 2;

  var width = cols * size,
    rows = Math.ceil(cells / cols),
    height = 1;

  while (height < rows * size) height *= 2;

  var data = new Uint8Array(width * height * 4);

  for (var i = 0; i < cells; i++) {
    var t = tiles[i],
      ox = (i % cols) * size,
      oy = ((i / cols) | 0) * size;

    for (var y = 0; y < size; y++)
      for (var x = 0; x < size; x++) {
        var c = t[y * size + x],
          p = ((oy + y) * width + ox + x) * 4;

        data[p] = pal.rgb[c * 3];
        data[p + 1] = pal.rgb[c * 3 + 1];
        data[p + 2] = pal.rgb[c * 3 + 2];
        data[p + 3] = pal.glow[c];
      }
  }

  return {
    width: width,
    height: height,
    data: data,
    cols: cols,
    size: size,
    cells: cells,
  };
}

/**
 * n rectangles (sizes: width, height each, texels) laid on shelves across
 * an atlas `width` texels wide, the tallest first: each one's corner into
 * `at` (x, y each), none over another. Returns the height used; throws
 * when one is wider than the atlas.
 */
export function shelves(sizes, n, width, at) {
  var order = new Uint32Array(n),
    x = 0,
    y = 0,
    shelf = 0,
    i;

  for (i = 0; i < n; i++) order[i] = i;
  // tallest first, the first given first among equals: the same every run
  order.sort(function (a, b) {
    return sizes[b * 2 + 1] - sizes[a * 2 + 1] || a - b;
  });
  for (i = 0; i < n; i++) {
    var k = order[i],
      w = sizes[k * 2],
      h = sizes[k * 2 + 1];

    if (w > width) throw new Error("shelves: a rectangle wider than the atlas");
    if (x + w > width) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    at[k * 2] = x;
    at[k * 2 + 1] = y;
    x += w;
    if (h > shelf) shelf = h;
  }
  return y + shelf;
}

/** Cell i's mean colour [r, g, b] - what a far level draws instead of it. */
export function average(a, i) {
  var ox = (i % a.cols) * a.size,
    oy = ((i / a.cols) | 0) * a.size,
    s = [0, 0, 0];

  for (var y = 0; y < a.size; y++)
    for (var x = 0; x < a.size; x++) {
      var p = ((oy + y) * a.width + ox + x) * 4;

      s[0] += a.data[p];
      s[1] += a.data[p + 1];
      s[2] += a.data[p + 2];
    }
  return s.map(function (v) {
    return Math.round(v / (a.size * a.size));
  });
}

/**
 * UVs for vertices first..first+count-1 (positions and normals 3 a vertex;
 * Int8 normals are fine): each projected on its own face's plane - u along
 * the face's level edge, v up its slope (or -z on a floor) - from the origin
 * (ox, oy, oz), times `scale` (tiles of the atlas a world unit, e.g. 1 for 16
 * texels a unit with 16-texel tiles). A sloped roof gets the same density
 * as a wall. Into uvs (2 a vertex).
 */
export function planarUV(
  positions,
  normals,
  first,
  count,
  scale,
  uvs,
  ox,
  oy,
  oz,
) {
  for (var v = first; v < first + count; v++) {
    var p = v * 3,
      nx = normals[p],
      ny = normals[p + 1],
      nz = normals[p + 2],
      l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1,
      x = positions[p] - ox,
      y = positions[p + 1] - oy,
      z = positions[p + 2] - oz,
      flat = Math.sqrt(nx * nx + nz * nz),
      tx,
      tz,
      u,
      w;

    nx /= l;
    ny /= l;
    nz /= l;
    flat /= l;
    if (flat < 1e-3) {
      // a floor or a ceiling: x across, -z up
      u = x;
      w = ny > 0 ? -z : z;
    } else {
      // the level tangent (right, looking at the face), then up the face
      tx = nz / flat;
      tz = -nx / flat;
      u = x * tx + z * tz;
      // b = n x t: its y is flat, its level part -ny times the face's way out
      w = y * flat - ny * ((x * nx + z * nz) / flat);
    }
    uvs[v * 2] = u * scale;
    uvs[v * 2 + 1] = w * scale;
  }
}
