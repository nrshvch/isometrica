/**
 * The world's rock in three axes: how solid a place x, y (tiles), z (tiles
 * up from the sea) is - over 0 rock, under 0 air, about how many tiles from
 * the skin between. The map is Terragen's own, never changed here: the
 * ground stands where its heights put it - but on its walls, where a cliff
 * was a wall between two tiles: a rock face with ledges and overhangs, off
 * its line by a tile or so (fill). And what was dug out of it or heaped up
 * (Dug): pits, ditches, tunnels, at any height, off the tiles.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { noise3 } from "shared/voxel";
import { smoothstep } from "./lib.js";
import { shapeTile } from "./shape.js";

//a step of the map's heights in tiles
export var STEP = 0.25;

/**
 * A voxel is a tile across, sampled at the tiles' middles; how many there
 * are to a tile up: enough for a layer to come between the tops either side
 * of the lowest wall there may be, with an edge's slope held to `slope`.
 */
export function layersOf(slope) {
  return slope < 3 ? 4 : 2;
}

//an edge rising more than WALL steps begins to be a rock face, off its line,
//whole from CLIFF steps up (lower walls stand on the tiles' lines); how far it
//stands off, tiles
var WALL = 4,
  CLIFF = 8,
  OFF = 1.2,
  //a bed's air over it, its rock under it, tiles
  HEAD = 1.5,
  UNDER = 1.5;

/**
 * What was dug and heaped up in a world, in its order: strokes, each the
 * way a ball went from one place to another - a pit where it stayed, a
 * ditch along the ground, a tunnel under it. Nine numbers a stroke: from x,
 * y, z to x, y, z (tiles), its radius, whether it heaped up.
 */
export function Dug() {
  this.strokes = [];
  //the beds in it (bed), by tile
  this.beds = new Map();
}

/** Takes the rock out along a stroke - or, heap true, puts it there. */
Dug.prototype.add = function (from, to, r, heap) {
  var s = {
    ax: from[0],
    ay: from[1],
    az: from[2],
    bx: to[0],
    by: to[1],
    bz: to[2],
    r: r,
    heap: heap === true,
  };

  this.strokes.push(s);

  return s;
};

/**
 * A level bed on what was dug, for something to stand on: w by h tiles from
 * x, y, its top at the heights of corners A, B, C, D (core/surface; steps) -
 * rock under it, HEAD tiles of air over it.
 */
Dug.prototype.bed = function (x, y, w, h, corners) {
  var s = {
    ax: x,
    ay: y,
    az: Math.min.apply(null, corners) * STEP - UNDER,
    bx: x + w,
    by: y + h,
    bz: Math.max.apply(null, corners) * STEP + HEAD,
    r: 0.5,
    heap: false,
    bed: corners.slice(),
  };

  this.strokes.push(s);
  for (var j = 0; j < h; j++)
    for (var i = 0; i < w; i++) this.beds.set((y + j) * 65536 + x + i, s.bed);

  return s;
};

/** A spring at x, y, z: `rate` tiles of water a second (view/water.js). */
Dug.prototype.spring = function (at, rate) {
  var s = this.add(at, at, 0, false);

  s.spring = rate;

  return s;
};

/** Tile x, y's last bed (its corners), or undefined. */
Dug.prototype.bedAt = function (x, y) {
  return this.beds.get(y * 65536 + x);
};

/** The strokes as rows of numbers, for a save, and back (Terrain#save). */
Dug.prototype.rows = function () {
  return this.strokes.map(function (s, i) {
    return s.bed
      ? [i, 2, s.ax, s.ay, s.bx - s.ax, s.by - s.ay].concat(s.bed)
      : s.spring
        ? [i, 3, s.ax, s.ay, s.az, s.spring, 0, 0, 0, 0]
        : [i, s.heap ? 1 : 0, s.ax, s.ay, s.az, s.bx, s.by, s.bz, s.r, 0];
  });
};

Dug.prototype.put = function (r) {
  if (r[1] === 3) return this.spring([r[2], r[3], r[4]], r[5]);

  return r[1] === 2
    ? this.bed(r[2], r[3], r[4], r[5], r.slice(6, 10))
    : this.add([r[2], r[3], r[4]], [r[5], r[6], r[7]], r[8], r[1] === 1);
};

/**
 * The grounds one may stand on over x, y, steps from the sea, lowest first:
 * the floors of what was dug, heaps' tops, the map's own top (tiles) where
 * it is left - each with a tile of air over it. Null: nothing dug there.
 */
Dug.prototype.floors = function (x, y, top) {
  var near = this.near(x, y, x, y),
    lo = top,
    hi = top,
    out = [],
    rock = true,
    floor = 0,
    z,
    i;

  if (near.length === 0) return null;
  for (i = 0; i < near.length; i++) {
    lo = Math.min(lo, Math.min(near[i].az, near[i].bz) - near[i].r);
    hi = Math.max(hi, Math.max(near[i].az, near[i].bz) + near[i].r);
  }
  lo -= 0.5;
  for (z = lo; z <= hi + 1.5; z += 0.0625) {
    var v = solidAt(near, top, x, y, z) > 0;

    if (rock && !v) {
      // where between the last two looks it ends
      var a = z - 0.0625,
        b = z;

      for (i = 0; i < 6; i++) {
        floor = (a + b) / 2;
        if (solidAt(near, top, x, y, floor) > 0) a = floor;
        else b = floor;
      }
    }
    if (!rock && v && z - floor >= 1) out.push(floor / STEP);
    rock = v;
  }
  out.push(floor / STEP);

  return out;
};

/** How solid x, y, z is with strokes in a ground whose top is there `top`. */
export function solidAt(strokes, top, x, y, z) {
  var f = top - z;

  for (var i = 0; i < strokes.length; i++) f = cut(strokes[i], f, x, y, z);

  return f;
}

//a field's value f at x, y, z with stroke s gone over it
function cut(s, f, x, y, z) {
  if (s.bed) {
    var out = beside(s, x, y),
      v = z - bedTop(s, x, y);

    f = Math.min(f, Math.max(out, -v, v - HEAD));

    return Math.max(f, Math.min(-out, -v, v + UNDER));
  }

  var d = off(s, x, y, z);

  return s.heap ? Math.max(f, -d) : Math.min(f, d);
}

//how far x, y is out of a bed's tiles: short of the middles beside them
function beside(s, x, y) {
  return Math.max(s.ax - x, x - s.bx, s.ay - y, y - s.by) - 0.45;
}

function bedTop(s, x, y) {
  var u = Math.min(1, Math.max(0, (x - s.ax) / (s.bx - s.ax))),
    v = Math.min(1, Math.max(0, (y - s.ay) / (s.by - s.ay))),
    c = s.bed;

  return (
    ((c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[2] * (1 - u) + c[3] * u) * v) *
    STEP
  );
}

/** The strokes reaching into x0..x1, y0..y1, tiles. */
Dug.prototype.near = function (x0, y0, x1, y1) {
  return this.strokes.filter(function (s) {
    return (
      Math.max(s.ax, s.bx) + s.r >= x0 &&
      Math.min(s.ax, s.bx) - s.r <= x1 &&
      Math.max(s.ay, s.by) + s.r >= y0 &&
      Math.min(s.ay, s.by) - s.r <= y1
    );
  });
};

/** How far x, y, z is from a stroke's skin, tiles: under 0 inside it. */
export function off(s, x, y, z) {
  if (s.spring) return Infinity;
  if (s.bed) {
    var t0 = z - bedTop(s, x, y);

    return Math.max(beside(s, x, y), -t0, t0 - HEAD);
  }

  var dx = s.bx - s.ax,
    dy = s.by - s.ay,
    dz = s.bz - s.az,
    px = x - s.ax,
    py = y - s.ay,
    pz = z - s.az,
    l = dx * dx + dy * dy + dz * dz,
    t =
      l === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / l));

  px -= t * dx;
  py -= t * dy;
  pz -= t * dz;

  return Math.sqrt(px * px + py * py + pz * pz) - s.r;
}

/** Whether the ground's top at the middle of tile x, y was dug or heaped over. */
export function broken(dug, x, y, top) {
  return dug.near(x, y, x + 1, y + 1).some(function (s) {
    return off(s, x + 0.5, y + 0.5, top) < 0.5;
  });
}

/**
 * How solid the world is over a box of it, sampled at its tiles' middles
 * from half a tile before it to half a tile past it.
 *
 * @param {number} seed the world's
 * @param {function(number, number): number} heightAt the map's height at a
 *        grid point, steps
 * @param {{x: number, y: number, w: number, h: number}} box tiles
 * @param {Object[]} strokes what was dug near it (Dug near)
 * @param {number} slope how many steps an edge may rise before the ground
 *        breaks there (Terrain.MAX_SLOPE)
 * @param {number} [reach] how far a tile at a break stretches (Terrain
 *        reach); as far as a slope
 * @param {function(number, number): boolean} [held] whether something stands
 *        on tile x, y: the ground there is the tile's own, whatever is by it
 * @returns {{f: Float32Array, nx, ny, nz, z0, layers: number,
 *        tops: Float32Array, corners: Float32Array,
 *        beds: Map<number, number[]>}} f as shared/voxel's field (its y up
 *        from z0 tiles), a column a tile; tops the map's height in each
 *        one's middle, corners its own four (shape.js shapeTile), beds the
 *        four of the bed in it or of what stands there, and its middle, by
 *        column, all tiles
 */
export function fill(seed, heightAt, box, strokes, slope, reach, held) {
  // the map's grid points, PAD round the box: what a face's wandering reads
  var PAD = 4,
    gw = box.w + 1 + 2 * PAD,
    gh = box.h + 1 + 2 * PAD,
    G = new Float32Array(gw * gh),
    raw = new Float32Array(gw * gh),
    C = new Float32Array(gw * gh),
    LAYERS = layersOf(slope),
    // each tile's own corners
    S = new Float32Array(gw * gh * 4),
    lo = Infinity,
    hi = -Infinity,
    cliffs = false,
    i,
    j,
    k,
    q;

  for (k = 0; k < gh; k++)
    for (i = 0; i < gw; i++) {
      q = k * gw + i;
      G[q] = heightAt(clamp(box.x - PAD + i), clamp(box.y - PAD + k)) * STEP;
      lo = Math.min(lo, G[q]);
      hi = Math.max(hi, G[q]);
    }
  // how much of a cliff each grid point is of, spread to those beside it
  for (k = 1; k < gh - 1; k++)
    for (i = 1; i < gw - 1; i++) {
      q = k * gw + i;
      raw[q] = smoothstep(
        WALL * STEP,
        CLIFF * STEP,
        Math.max(
          Math.abs(G[q] - G[q + 1]),
          Math.abs(G[q] - G[q - 1]),
          Math.abs(G[q] - G[q + gw]),
          Math.abs(G[q] - G[q - gw]),
        ),
      );
      if (raw[q] > 0) cliffs = true;
    }
  if (cliffs)
    for (k = 1; k < gh - 1; k++)
      for (i = 1; i < gw - 1; i++) {
        q = k * gw + i;
        C[q] = Math.max(
          raw[q],
          0.6 * Math.max(raw[q + 1], raw[q - 1], raw[q + gw], raw[q - gw]),
        );
      }

  for (k = 0; k < gh - 1; k++)
    for (i = 0; i < gw - 1; i++) {
      q = k * gw + i;

      var own = [G[q], G[q + 1], G[q + gw], G[q + gw + 1]];

      // (four steps a tile: exact)
      S.set(
        shapeTile(
          own,
          slope * STEP,
          (reach === undefined ? slope : reach) * STEP,
        ),
        q * 4,
      );
    }

  var nx = box.w + 2,
    nz = box.h + 2,
    z0 = Math.floor(lo) - 3;

  for (q = 0; q < strokes.length; q++) {
    var t = strokes[q];

    z0 = Math.min(z0, Math.floor(Math.min(t.az, t.bz) - t.r) - 2);
    if (t.heap) hi = Math.max(hi, Math.max(t.az, t.bz) + t.r);
  }

  var ny = (Math.ceil(hi) + 3 - z0) * LAYERS + 1,
    f = new Float32Array(nx * ny * nz),
    tops = new Float32Array(nx * nz),
    corners = new Float32Array(nx * nz * 4),
    beds = new Map(),
    o;

  for (k = 0; k < nz; k++)
    for (i = 0; i < nx; i++) {
      var u = PAD + i - 0.5,
        v = PAD + k - 0.5,
        c = k * nx + i,
        top = level(S, gw, u, v),
        gx = tent(G, gw, u + 1, v) - tent(G, gw, u - 1, v),
        gy = tent(G, gw, u, v + 1) - tent(G, gw, u, v - 1),
        steep = Math.sqrt(gx * gx + gy * gy) / 2,
        face = cliffs ? OFF * tent(C, gw, u, v) : 0,
        x = box.x + i - 0.5,
        y = box.y + k - 0.5;

      tops[c] = top;
      q = (Math.floor(v) * gw + Math.floor(u)) * 4;
      for (j = 0; j < 4; j++) corners[c * 4 + j] = S[q + j];
      o = c * ny;
      if (face < 0.02) {
        // the ground as the map has it: exact, whatever its slope
        for (j = 0; j < ny; j++) f[o + j] = top - (z0 + j / LAYERS);
        continue;
      }

      var near = 1 / Math.sqrt(1 + steep * steep);

      for (j = 0; j < ny; j++) {
        var z = z0 + j / LAYERS;

        // a rock face: the map read a little off, another way at another
        // height - ledges, ribs, overhangs
        f[o + j] =
          (level(
            S,
            gw,
            u + face * 1.3 * noise3(seed + 521, x / 5, z / 2.6, y / 5),
            v + face * 1.3 * noise3(seed + 522, x / 5, z / 2.6, y / 5),
          ) -
            z) *
          near;
      }
    }

  strokes.forEach(carve);
  strokes.forEach(function (s) {
    if (!s.bed) return;
    for (var y = s.ay; y < s.by; y++)
      for (var x = s.ax; x < s.bx; x++) {
        var i = x - box.x + 1,
          k = y - box.y + 1;

        if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
        beds.set(k * nx + i, [
          bedTop(s, x, y),
          bedTop(s, x + 1, y),
          bedTop(s, x, y + 1),
          bedTop(s, x + 1, y + 1),
          bedTop(s, x + 0.5, y + 0.5),
        ]);
      }
  });
  if (held)
    for (k = 0; k < nz; k++)
      for (i = 0; i < nx; i++) {
        c = k * nx + i;
        if (beds.has(c) || !held(box.x + i - 1, box.y + k - 1)) continue;
        beds.set(
          c,
          Array.from(corners.subarray(c * 4, c * 4 + 4)).concat(tops[c]),
        );
        // (nothing is dug nearer under it: Terrain#dig)
        for (j = 0; j < ny; j++) {
          z = tops[c] - (z0 + j / LAYERS);
          if (Math.abs(z) <= 0.75) f[c * ny + j] = z;
        }
      }

  // only the samples a stroke comes near: it is no nearer than it is to
  // its box
  function carve(s) {
    var R = s.r + 2,
      i0 = Math.max(0, Math.floor(Math.min(s.ax, s.bx) - R - box.x)),
      i1 = Math.min(nx, Math.ceil(Math.max(s.ax, s.bx) + R - box.x) + 1),
      k0 = Math.max(0, Math.floor(Math.min(s.ay, s.by) - R - box.y)),
      k1 = Math.min(nz, Math.ceil(Math.max(s.ay, s.by) + R - box.y) + 1),
      j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - R - z0) * LAYERS)),
      j1 = Math.min(ny, Math.ceil((Math.max(s.az, s.bz) + R - z0) * LAYERS));

    for (var k = k0; k < k1; k++)
      for (var i = i0; i < i1; i++)
        for (var j = j0; j < j1; j++) {
          var p = (k * nx + i) * ny + j;

          f[p] = cut(
            s,
            f[p],
            box.x + i - 0.5,
            box.y + k - 0.5,
            z0 + j / LAYERS,
          );
        }
  }

  return {
    f: f,
    nx: nx,
    ny: ny,
    nz: nz,
    z0: z0,
    layers: LAYERS,
    tops: tops,
    corners: corners,
    beds: beds,
  };
}

function clamp(v) {
  return v < 0 ? 0 : v > 0xffff ? 0xffff : v;
}

//a grid's value between its points
function tent(g, w, x, y) {
  var i = Math.floor(x),
    j = Math.floor(y),
    k = j * w + i;

  return between(g[k], g[k + 1], g[k + w], g[k + w + 1], x - i, y - j);
}

//the ground's, each tile with its own corners (s, four a tile): a step
//where two disagree
function level(s, w, x, y) {
  var i = Math.floor(x),
    j = Math.floor(y),
    k = (j * w + i) * 4;

  return between(s[k], s[k + 1], s[k + 2], s[k + 3], x - i, y - j);
}

//a tile's two triangles, split as the ground's mesh splits it (shared/mesh
//ground)
function between(a, b, c, d, u, v) {
  if (a + d === b + c || Math.abs(a - d) > Math.abs(b - c))
    return u + v <= 1
      ? a + u * (b - a) + v * (c - a)
      : d + (1 - u) * (c - d) + (1 - v) * (b - d);

  return v >= u ? a + v * (c - a) + u * (d - c) : a + u * (b - a) + v * (d - b);
}
