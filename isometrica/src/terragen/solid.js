/**
 * The world's rock in three axes: how solid a place x, y (tiles), z (tiles
 * up from the sea) is - over 0 rock, under 0 air, about how many tiles from
 * the skin between. The map is Terragen's own, never changed here: the
 * ground stands where its heights put it, a cliff a wall between two tiles
 * (fill). And what was dug out of it or heaped up
 * (Dug): pits, ditches, tunnels, at any height, off the tiles.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { shapeTile } from "./shape.js";
import { footOf } from "./cliffs.js";

//a step of the map's heights in tiles
export var STEP = 0.25;

// a voxel is a tile across, sampled at the tiles' middles; so many there are
// to a tile up, one a step: a layer comes between the tops either side of the
// lowest wall there may be
var LAYERS = 4;

//a bed's air over it, its rock under it, tiles
var HEAD = 1.5,
  UNDER = 1.5;

//the least of rock over a hollow, tiles; less is open to the sky; and the
//least a hollow is high, steps
export var CRUST = 0.5;
var ROOM = 6;

/** How steep the ground may be, steps a tile: core/terrain MAX_SLOPE. */
export var rule = {
  slope: function () {
    return 4;
  },
};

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
 * A hollow in the rock along a stroke, or, heap true, rock put into one, by
 * the ground's own rules (bandAt): a floor and a ceiling of whole steps at
 * the tiles' corners, walls between tiles. What is dug on the open ground is
 * not in here: it is the map's (Terrain#dig). (`add`'s, free of the tiles,
 * are of saves from before.)
 */
Dug.prototype.hollow = function (from, to, r, heap) {
  var s = this.add(from, to, r, heap);

  s.band = new Map();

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
        : [
            i,
            (s.heap ? 1 : 0) + (s.band ? 4 : 0),
            s.ax,
            s.ay,
            s.az,
            s.bx,
            s.by,
            s.bz,
            s.r,
            0,
          ];
  });
};

Dug.prototype.put = function (r) {
  if (r[1] === 3) return this.spring([r[2], r[3], r[4]], r[5]);
  if (r[1] >= 4)
    return this.hollow(
      [r[2], r[3], r[4]],
      [r[5], r[6], r[7]],
      r[8],
      r[1] === 5,
    );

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

  for (var i = 0; i < strokes.length; i++) f = cut(strokes[i], f, x, y, z, top);

  return f;
}

/**
 * A hollow's floor and ceiling on tile x, y: {lo, hi}, each its four corners
 * and its middle, tiles, shaped as the map's own (shape.js); null: not in it.
 */
export function bandAt(s, x, y) {
  var slope = rule.slope(),
    key = (y * 65536 + x) * 8 + slope,
    b = s.band.get(key);

  if (b !== undefined) return b;
  b = null;
  if (along(s, x + 0.5, y + 0.5).d < Math.max(s.r, 0.75)) {
    var lo = [],
      hi = [];

    for (var q = 0; q < 4; q++) {
      var a = along(s, x + (q & 1), y + (q >> 1));

      // up from the middle, its ceiling as much down
      var low = Math.round((a.lo - s.r) / STEP),
        high = Math.round((a.hi + s.r) / STEP),
        up = Math.round(
          Math.min(
            roundUp(a.d, s.r, slope),
            Math.max(0, Math.floor((high - low - ROOM) / 2)),
          ),
        );

      lo.push(low + up);
      hi.push(Math.max(low + up + ROOM, high - up));
    }
    b = { lo: own(lo, slope), hi: own(hi, slope) };
  }
  s.band.set(key, b);

  return b;
}

function tiles(steps) {
  return steps * STEP;
}

//how much higher a hollow's floor is d tiles from its middle, steps: as a
//ball's of radius r, but no steeper than the slope
function roundUp(d, r, slope) {
  if (d <= 0.5) return 0;

  return Math.min(
    (r - Math.sqrt(Math.max(0, r * r - d * d))) / STEP,
    roundUp(d - 1, r, slope) + slope,
  );
}

function own(steps, slope) {
  var c = shapeTile(steps, slope, 0).map(function (v) {
    return v * STEP;
  });

  return c.concat(between(c[0], c[1], c[2], c[3], 0.5, 0.5));
}

/** How far x, y is from a stroke's line over the map, where on it it is
 * nearest, and that line's lowest and highest there, tiles. */
export function along(s, x, y) {
  var dx = s.bx - s.ax,
    dy = s.by - s.ay,
    l = dx * dx + dy * dy,
    t =
      l === 0
        ? 0
        : Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy) / l)),
    z = s.az + (s.bz - s.az) * t;

  return {
    x: s.ax + t * dx,
    y: s.ay + t * dy,
    d: Math.hypot(x - s.ax - t * dx, y - s.ay - t * dy),
    lo: l === 0 ? Math.min(s.az, s.bz) : z,
    hi: l === 0 ? Math.max(s.az, s.bz) : z,
  };
}

//a field's value f at x, y, z with stroke s gone over it; top: the map's
//ground there
function cut(s, f, x, y, z, top) {
  if (s.band) {
    var i = Math.floor(x),
      k = Math.floor(y),
      b = bandAt(s, i, k);

    if (b === null) return f;

    var lo = between(b.lo[0], b.lo[1], b.lo[2], b.lo[3], x - i, y - k),
      hi = between(b.hi[0], b.hi[1], b.hi[2], b.hi[3], x - i, y - k);

    if (s.heap) return Math.max(f, Math.min(z - lo, hi - z));
    if (top - hi < CRUST) hi = Infinity;

    return Math.min(f, Math.max(lo - z, z - hi));
  }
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
  if (s.band) {
    // (its tiles go a little past its line)
    var a = along(s, x, y);

    return Math.max(a.d - s.r - 0.7, a.lo - s.r - z, z - a.hi - s.r);
  }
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

/**
 * The corners tile x, y has on top, steps - c, the map's own, or a hollow's
 * or bed's open to the sky - or, where a free stroke went over it, null.
 */
export function topOf(dug, x, y, c) {
  var top = between(c[0], c[1], c[2], c[3], 0.5, 0.5),
    floors = dug.floors(x + 0.5, y + 0.5, top * STEP);

  if (floors === null) return c;

  var z = floors[floors.length - 1],
    bed = dug.bedAt(x, y),
    list = [c.concat(top)];

  if (bed !== undefined)
    list.push(bed.concat((bed[0] + bed[1] + bed[2] + bed[3]) / 4));
  dug.near(x + 0.5, y + 0.5, x + 0.5, y + 0.5).forEach(function (s) {
    var b = s.band ? bandAt(s, x, y) : null;

    if (b !== null)
      list.push(
        (s.heap ? b.hi : b.lo).map(function (v) {
          return v / STEP;
        }),
      );
  });
  for (var i = 0; i < list.length; i++)
    if (Math.abs(list[i][4] - z) < 0.05) return list[i].slice(0, 4);

  return null;
}

/** Whether a free stroke comes within a tile of x, y, z. */
Dug.prototype.freeAt = function (p) {
  return this.near(p[0] - 1, p[1] - 1, p[0] + 1, p[1] + 1).some(function (s) {
    return isFree(s) && off(s, p[0], p[1], p[2]) < 1;
  });
};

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
 * @param {function(number, number): number} heightAt the map's height at a
 *        grid point, steps
 * @param {{x: number, y: number, w: number, h: number}} box tiles
 * @param {Object[]} strokes what was dug near it (Dug near)
 * @param {number} slope how many steps an edge may rise before the ground
 *        breaks there (Terrain.MAX_SLOPE)
 * @param {function(number, number): boolean} [held] whether something stands
 *        on tile x, y: the ground there is the tile's own, whatever is by it
 * @returns {{f: Float32Array, nx, ny, nz, z0, layers: number,
 *        tops: Float32Array, beds: Map<number, number[]>, free,
 *        skin: function(number): Object[]}} f as shared/voxel's field (its y
 *        up from z0 tiles), a column a tile; tops the map's height in each
 *        one's middle, beds the four corners of the bed in it or of what
 *        stands there, and its middle, by column; free: whether a sample is
 *        a free stroke's, or null; skin: where a column goes from rock to
 *        air or back, from below - {j, z, own}: under which sample, how
 *        high in its middle, and the corners it has there (none: a free
 *        stroke's), all tiles
 */
export function fill(heightAt, box, strokes, slope, held) {
  // the map's grid points, PAD round the box: a tile more
  var PAD = 1,
    gw = box.w + 1 + 2 * PAD,
    gh = box.h + 1 + 2 * PAD,
    G = new Float32Array(gw * gh),
    // each tile's own corners
    S = new Float32Array(gw * gh * 4),
    lo = Infinity,
    hi = -Infinity,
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
  for (k = 0; k < gh - 1; k++)
    for (i = 0; i < gw - 1; i++) {
      q = k * gw + i;

      var own = [G[q], G[q + 1], G[q + gw], G[q + gw + 1]];

      // (four steps a tile: exact)
      S.set(
        steep(own, slope * STEP)
          ? shapeTile(
              own,
              slope * STEP,
              footOf(
                box.x + i - PAD,
                box.y + k - PAD,
                Math.min.apply(null, own),
              ).map(tiles),
            )
          : own,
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
        top = level(S, gw, u, v);

      tops[c] = top;
      q = (Math.floor(v) * gw + Math.floor(u)) * 4;
      for (j = 0; j < 4; j++) corners[c * 4 + j] = S[q + j];
      o = c * ny;
      for (j = 0; j < ny; j++) f[o + j] = top - (z0 + j / LAYERS);
    }

  var free = strokes.some(isFree) ? new Uint8Array(f.length) : null,
    skins = new Array(nx * nz);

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
          var z = tops[c] - (z0 + j / LAYERS);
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

          var was = f[p];

          f[p] = cut(
            s,
            was,
            box.x + i - 0.5,
            box.y + k - 0.5,
            z0 + j / LAYERS,
            tops[k * nx + i],
          );
          if (free !== null && isFree(s) && f[p] !== was) free[p] = 1;
        }
  }

  // a column's surfaces known to the corner
  function known(c) {
    var x = box.x - 1 + (c % nx),
      y = box.y - 1 + Math.floor(c / nx),
      list = [Array.from(corners.subarray(c * 4, c * 4 + 4)).concat(tops[c])];

    strokes.forEach(function (s) {
      var b = s.band ? bandAt(s, x, y) : null;

      if (b !== null) list.push(b.lo, b.hi);
    });

    return list;
  }

  function skin(c) {
    if (skins[c] !== undefined) return skins[c];

    var out = [],
      list = known(c),
      bed = beds.get(c);

    for (var j = 0; j < ny - 1; j++) {
      var a = f[c * ny + j],
        b = f[c * ny + j + 1];

      if (a > 0 === b > 0) continue;

      var z = z0 + (j + a / (a - b)) / LAYERS,
        mine = null;

      if (bed !== undefined && a > 0 && Math.abs(z - bed[4]) < 0.15) mine = bed;
      for (var n = 0; mine === null && n < list.length; n++)
        if (Math.abs(z - list[n][4]) < 1e-3) mine = list[n];
      out.push({ j: j, z: z, own: mine, bed: mine !== null && mine === bed });
    }

    return (skins[c] = out);
  }

  return {
    f: f,
    free: free,
    skin: skin,
    nx: nx,
    ny: ny,
    nz: nz,
    z0: z0,
    layers: LAYERS,
    tops: tops,
    beds: beds,
  };
}

//whether a tile of corners c breaks: an edge of it rises more than most
function steep(c, most) {
  return (
    Math.abs(c[0] - c[1]) > most ||
    Math.abs(c[0] - c[2]) > most ||
    Math.abs(c[1] - c[3]) > most ||
    Math.abs(c[2] - c[3]) > most
  );
}

//whether a stroke is free of the tiles
function isFree(s) {
  return !s.band && !s.bed && !s.spring;
}

function clamp(v) {
  return v < 0 ? 0 : v > 0xffff ? 0xffff : v;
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
