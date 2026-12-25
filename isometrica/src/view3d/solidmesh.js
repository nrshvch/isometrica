/**
 * A chunk's ground out of the world's rock in three axes (terragen/solid),
 * with no three about - the page and the chunks' worker both make it. A
 * chunk with a cliff in it or anything dug is the rock's skin (shared/voxel
 * surface); one with neither is the tiles' mesh as it was (chunkmesh.js):
 * the same ground, a quarter of the triangles.
 * What no daylight comes to goes last in the indices, past `seen`: drawn
 * only when the ground is cut open (ground.js setCut).
 *
 * A vertex's colour, as the ground's shader reads it: snow; a wood's floor
 * to WOOD, from BARE the rock and earth a stroke laid bare, from there to
 * 255 how dark it is (daylight gone, shared/voxel flood); dry land - or, in
 * the dark, how much a glowing mushroom lights it.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { flood, surface } from "shared/voxel";
import Terrain from "../core/terrain";
import { fill, off, STEP } from "../terragen/solid";
import { hash } from "../terragen/lib";

// how far round a stroke the ground goes over from bare rock, tiles
var NEAR = 0.8;

// a byte: what a wood's floor takes of it, and from where the ground is bare
export var WOOD = 115,
  BARE = 170;

// how far daylight goes in and a mushroom's glow round it, tiles; what one
// sample takes of them; one floor in how many has a mushroom
var LIGHT = 9,
  GLOW = 6,
  LESS = Math.ceil(255 / LIGHT),
  FAINTER = Math.ceil(255 / GLOW),
  GROWS = 26,
  // a skirt: how far inside the edge and how long, tiles
  BACK = 0.25,
  HUNG = 4;

/**
 * @param {Object} terrain the world's (core/terrain), with its rock
 * @param {number} x0 @param {number} y0 the chunk's corner, tiles
 * @param {number} w @param {number} h its size
 * @param {Uint8Array} colours what each tile shares out (chunkmesh tileOf),
 *        three a tile, a tile's margin round the chunk
 * @returns {Object|null} its ground, or null: the tiles' mesh is it
 */
export function solidOf(terrain, x0, y0, w, h, colours) {
  var seed = terrain.rock(),
    j,
    o;

  if (seed === null) return null;

  var built = terrain.world && terrain.world.buildingService;

  // as far round the chunk as light comes from
  var strokes = terrain.dug.near(
      x0 - LIGHT,
      y0 - LIGHT,
      x0 + w + LIGHT,
      y0 + h + LIGHT,
    ),
    deep = strokes.length > 0,
    pad = deep ? LIGHT : 3;

  if (!deep && !walled(terrain, x0, y0, w, h)) return null;

  var s = fill(
      function (x, y) {
        return terrain.getGridPointHeight(x, y);
      },
      { x: x0 - pad, y: y0 - pad, w: w + 2 * pad, h: h + 2 * pad },
      strokes,
      Terrain.MAX_SLOPE,
      Terrain.reach,
      function (x, y) {
        return built !== undefined && built.get((y << 16) ^ x) !== null;
      },
    ),
    LAYERS = s.layers,
    f = s.f,
    nx = s.nx,
    ny = s.ny,
    nz = s.nz,
    // the chunk's first tile's sample
    m = pad + 1,
    box = [m, m + w, m, m + h],
    day = null,
    glow = null;

  if (deep) {
    var air = new Uint8Array(f.length);

    day = new Uint8Array(f.length);
    glow = new Uint8Array(f.length);
    for (var c = 0; c < nx * nz; c++) {
      var sky = true;

      o = c * ny;
      for (j = ny - 1; j >= 0; j--) {
        if (f[o + j] > 0) {
          sky = false;
          continue;
        }
        air[o + j] = 1;
        if (sky) day[o + j] = 255;
      }
    }
    flood(day, air, nx, ny, nz, LESS);
  }

  var out = new Writer();

  if (deep) mushrooms(out, s, day, glow, x0, y0, w, h, pad);
  if (deep) flood(glow, air, nx, ny, nz, FAINTER);

  // a wall's corners (node), and how many parts a half voxel has
  var nodes = new Map(),
    parts = Math.max(1, Terrain.MAX_SLOPE);

  // the vertices where the ground breaks (place)
  var breaks = [],
    g = surface(f, nx, ny, nz, box, place),
    v0 = out.v;

  for (var v = 0; v < g.vertices; v++) {
    var X = g.at[v * 3],
      Y = g.at[v * 3 + 1],
      Z = g.at[v * 3 + 2],
      // the ground's slope over a tile either side: it lies as smooth as
      // the tiles' mesh, its steps not seen
      gx = at(f, X - 1, Y, Z) - at(f, X + 1, Y, Z),
      gy = at(f, X, Y - LAYERS, Z) - at(f, X, Y + LAYERS, Z),
      gz = at(f, X, Y, Z - 1) - at(f, X, Y, Z + 1),
      l = 32767 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1),
      dark = deep ? 255 - most(day, X, Y, Z) : 0;

    // what the tiles share out, between their middles
    var tx = Math.min(w + 0.99, Math.max(0, X - m + 1)),
      ty = Math.min(h + 0.99, Math.max(0, Z - m + 1));

    out.vertex(
      X - m + 0.5,
      s.z0 + Y / LAYERS,
      Z - m + 0.5,
      gx * l,
      gy * l,
      gz * l,
      share(tx, ty, 0),
      ground(share(tx, ty, 1), bare(X, Y, Z), dark),
      dark > 100 ? most(glow, X, Y, Z) : share(tx, ty, 2),
    );
  }

  for (var t = 0; t < g.indices.length; t += 3)
    if (
      breaks[g.indices[t]] ||
      breaks[g.indices[t + 1]] ||
      breaks[g.indices[t + 2]]
    )
      out.facet(
        v0 + g.indices[t],
        v0 + g.indices[t + 1],
        v0 + g.indices[t + 2],
      );
    else
      out.triangle(
        v0 + g.indices[t],
        v0 + g.indices[t + 1],
        v0 + g.indices[t + 2],
      );

  var hem = out.v;

  skirt();
  g = out.finish();
  g.hem = hem;

  return g;

  // a vertex where tiles meet stands on their corner, at the height they
  // have there (solid.js skin): the map's ground, a bed, a hollow's floor
  // and ceiling, under what is built. A wall between two has its brow and
  // foot on their line and between them a corner a storey (node). Only what
  // a free stroke dug, in saves from before, lies as the net has it
  function place(i, j, k, P) {
    var y = s.z0 + P[1] / LAYERS,
      loose = false,
      beside = false,
      bed = false,
      flat = true,
      best = 0,
      tally = new Map(),
      lo = -Infinity,
      hi = Infinity,
      built = false,
      seen = [];

    for (var q = 0; q < 4; q++) {
      var c = (k + (q >> 1)) * nx + i + (q & 1),
        o = c * ny + j,
        list = s.skin(c),
        laid = s.beds.get(c),
        z = s.z0 + j / LAYERS;

      if (laid !== undefined && z > laid[4] - 1 && z < laid[4] + 1.5)
        beside = true;
      if (s.free !== null && (s.free[o] || s.free[o + 1])) loose = true;
      for (var e = 0; e < list.length; e++) {
        var at = list[e],
          h = at.own === null ? at.z : at.own[3 - q];

        if (at.bed) built = true;
        if (at.j < j) lo = Math.max(lo, h);
        else if (at.j > j) hi = Math.min(hi, h);
        else if (at.own !== null) {
          // one vertex for them all: two heights so near are not both had.
          // What is built on goes first, a flat tile next, then the most
          var own = at.own,
            worth =
              (at.bed ? 100 : 0) +
              (own[0] === own[1] && own[1] === own[2] && own[2] === own[3]
                ? 10
                : 0);

          if (at.bed) bed = true;
          tally.set(h, (tally.get(h) || 0) + 1 + worth);
        }
      }
      seen.push(list);
    }

    tally.forEach(function (most, h) {
      if (most > best) {
        best = most;
        y = h;
      }
    });

    var on = null;

    if (best === 0 && !loose) {
      on = lo < hi ? nearest(x0 - pad + i, y, y0 - pad + k, lo, hi) : null;
      y = on !== null ? on.y : lo < hi ? (y - lo < hi - y ? lo : hi) : lo;
    }
    P[1] = (y - s.z0) * LAYERS;
    if (loose && !beside && !bed) {
      breaks.push(false);
      return;
    }
    P[0] = i + 0.5;
    P[2] = k + 0.5;
    if (on !== null && !beside && !built) {
      P[0] += on.x;
      P[2] += on.z;
    }
    for (q = 0; q < 4; q++)
      flat =
        flat &&
        seen[q].some(function (at) {
          return at.own !== null && Math.abs(at.own[3 - q] - y) < 0.01;
        });
    breaks.push(!bed && !flat);
  }

  // A voxel is a cube a tile a side. The corner a wall has in it, one a
  // storey, is in its middle or up to `parts` parts of the half cube off it
  // along each axis: at slope 1 three places each way, 27 in the cube, at 2
  // five, at 3 seven
  function node(x, m, z) {
    var key = x + "," + m + "," + z,
      at = nodes.get(key);

    if (at === undefined) {
      at = {
        x: moved(0, x, m, z) / (2 * parts),
        y: m + moved(1, x, m, z) / (2 * parts),
        z: moved(2, x, m, z) / (2 * parts),
      };
      nodes.set(key, at);
    }

    return at;
  }

  // parts moved along an axis, -parts to parts. Blocks of one to five voxels
  // a side move as one, each axis with blocks of its own (block): two corners
  // side by side differ along one axis only, by half a voxel at most, or the
  // wall folds through itself
  function moved(axis, x, m, z) {
    var bx = block(axis, 0, x),
      bm = block(axis, 1, m),
      bz = block(axis, 2, z);

    // (never more than `parts` under a block beside it)
    return Math.max(
      raw(axis, bx, bm, bz),
      raw(axis, bx - 1, bm, bz) - parts,
      raw(axis, bx + 1, bm, bz) - parts,
      raw(axis, bx, bm - 1, bz) - parts,
      raw(axis, bx, bm + 1, bz) - parts,
      raw(axis, bx, bm, bz - 1) - parts,
      raw(axis, bx, bm, bz + 1) - parts,
    );
  }

  // which block of an axis's a voxel is in, along x, up or z: of every three
  // voxels each axis has a block begin at one, in an order of their own
  function block(axis, along, v) {
    var three = Math.floor(v / 3),
      order = hash(seed + 525 + along, three, 0) % 6,
      at = (order < 3 ? order + axis : order + 2 * axis) % 3;

    return v - three * 3 < at ? three - 1 : three;
  }

  // (a third of them in the middle)
  function raw(axis, x, m, z) {
    var v = (hash(seed + 521 + axis, x + m * 65536, z) / 0x100000000) * 2 - 1,
      n = Math.ceil((Math.abs(v) - 1 / 3) * 1.5 * parts);

    return n <= 0 ? 0 : v < 0 ? -n : n;
  }

  // the corner of a wall from lo to hi nearest to y, null: its brow or foot
  function nearest(x, y, z, lo, hi) {
    // under a voxel's height there is none; and a corner is half a voxel
    // clear of its brow and foot, or a tile sloped as steep as may be
    if (hi - lo < 1) return null;

    var best = null,
      off = Math.min(y - lo, hi - y),
      clear = Math.max(2, parts) * STEP - 1e-6;

    for (var m = Math.floor(y) - 1; m <= Math.floor(y) + 2; m++) {
      var at = node(x, m, z);

      if (at.y - lo < clear || hi - at.y < clear) continue;
      if (Math.abs(at.y - y) < off) {
        off = Math.abs(at.y - y);
        best = at;
      }
    }

    return best;
  }

  // a skirt under each edge, inside it, as the tiles' mesh has (chunkmesh
  // skirted): a chunk beside it still its stand-in stands a step off. None
  // where the rock under the edge is not whole: a tunnel goes through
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
          v = -1;

        if (top !== null) {
          var tx = at[0] + 0.5,
            ty = at[1] + 0.5;

          for (var d = 0; d < 2; d++) {
            v = out.vertex(
              at[0],
              top - 0.06 - d * HUNG,
              at[1],
              0,
              32767,
              0,
              share(tx, ty, 0),
              (share(tx, ty, 1) * WOOD) / 255,
              share(tx, ty, 2),
            );
          }
          if (last >= 0) {
            if (side[2]) {
              out.hang(last - 1, last, v);
              out.hang(last - 1, v, v - 1);
            } else {
              out.hang(last - 1, v, last);
              out.hang(last - 1, v - 1, v);
            }
          }
        }
        last = v;
      }
    });
  }

  // how high the ground is at least at a corner of the chunk's tiles, or
  // null: a tunnel goes through under it
  function rim(x, y) {
    var top = Infinity;

    for (var q = 0; q < 4; q++) {
      var i = m - 1 + x + (q & 1),
        k = m - 1 + y + (q >> 1),
        c = k * nx + i,
        t = whole(i, k);

      if (t === null) return null;
      // the map's own: its corner; another's middle, some way under it
      var list = s.skin(c),
        own = list[list.length - 1].own;

      // its corner; a free stroke's, some way under its middle
      top = Math.min(top, own !== null ? own[3 - q] : t - 0.3);
    }

    return top;
  }

  // the rock's top at a sample's column, tiles; null where there is air
  // within a skirt's length under it
  function whole(i, k) {
    var c = (k * nx + i) * ny,
      j = ny - 1;

    while (j > 0 && f[c + j] <= 0) j--;
    for (var n = 1; n <= HUNG * LAYERS && j - n >= 0; n++)
      if (f[c + j - n] <= 0) return null;

    return s.z0 + (j + f[c + j] / (f[c + j] - f[c + j + 1])) / LAYERS;
  }

  // what a vertex says of a wood's floor or bare rock (ground.js gIn): from
  // one to the other by how far it is, so the line between them is a curve
  function ground(wood, bared, dark) {
    var old = (wood * WOOD) / 255;

    return Math.max(
      old + (BARE - old) * bared,
      dark > 0 ? BARE + (dark * (255 - BARE)) / 255 : 0,
    );
  }

  // how near a vertex is to what a stroke cut or heaped: 1 on it, 0 on the
  // old ground NEAR tiles off it
  function bare(X, Y, Z) {
    if (!deep) return 0;

    var x = x0 - pad + X - 0.5,
      y = y0 - pad + Z - 0.5,
      z = s.z0 + Y / LAYERS;

    return strokes.reduce(function (most, t) {
      return Math.max(most, Math.min(1, 1 - off(t, x, y, z) / NEAR));
    }, 0);
  }

  // the field between its samples
  function at(f, x, y, z) {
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

  // the most of a level in the open cells round a vertex
  function most(level, x, y, z) {
    var p = ((z | 0) * nx + (x | 0)) * ny + (y | 0),
      q = p + nx * ny;

    return Math.max(
      level[p],
      level[p + 1],
      level[p + ny],
      level[p + ny + 1],
      level[q],
      level[q + 1],
      level[q + ny],
      level[q + ny + 1],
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

// whether an edge of a tile in the chunk or beside it is a cliff's
function walled(terrain, x0, y0, w, h) {
  var most = Terrain.MAX_SLOPE;

  for (var y = y0 - 2; y <= y0 + h + 2; y++)
    for (var x = x0 - 2; x <= x0 + w + 2; x++) {
      if (x < 0 || y < 0 || x > 0xfffe || y > 0xfffe) continue;

      var a = terrain.getGridPointHeight(x, y);

      if (
        Math.abs(a - terrain.getGridPointHeight(x + 1, y)) > most ||
        Math.abs(a - terrain.getGridPointHeight(x, y + 1)) > most
      )
        return true;
    }

  return false;
}

/**
 * What grows in the dark: mushrooms on the caves' floors where no day
 * comes, in troops, into out; and where each glows, into glow.
 */
function mushrooms(out, s, day, glow, x0, y0, w, h, pad) {
  var ny = s.ny,
    LAYERS = s.layers;

  for (var y = -pad + 1; y < h + pad; y++)
    for (var x = -pad + 1; x < w + pad; x++) {
      var r = hash(911, x0 + x, y0 + y),
        // one in GROWS over all, but most where others are
        troop = hash(912, (x0 + x) >> 3, (y0 + y) >> 3) % 3 === 0 ? 3 : 0.3;

      if ((r % 1000) / 1000 > troop / GROWS) continue;

      var o = ((y + pad + 1) * s.nx + x + pad + 1) * ny;

      for (var j = 1; j < ny - 2 * LAYERS; j++) {
        var a = s.f[o + j - 1],
          b = s.f[o + j];

        if (!(a > 0 && b <= 0)) continue;
        if (s.z0 + j / LAYERS > s.tops[o / ny] - 1 || day[o + j] > 90) continue;
        if (s.f[o + j + 1.5 * LAYERS] > 0) continue;
        glow[o + j + 1] = 255;
        if (x < 0 || y < 0 || x >= w || y >= h) continue;

        var foot = s.z0 + (j - 1 + a / (a - b)) / LAYERS;

        for (var n = 0; n < 1 + ((r >>> 10) % 3); n++) {
          var q = hash(913 + n, x0 + x, y0 + y),
            size = 0.35 + ((q % 100) / 100) * (n ? 0.4 : 0.9);

          mushroom(
            out,
            x + 0.5 + (n ? (((q >>> 7) % 100) / 100 - 0.5) * 1.6 : 0),
            foot - 0.12,
            y + 0.5 + (n ? (((q >>> 14) % 100) / 100 - 0.5) * 1.6 : 0),
            size,
          );
        }
      }
    }
}

// one, low poly: a stalk and a hat, its colour past what the ground's are
function mushroom(out, x, y, z, size) {
  var N = 6,
    r = 0.09 * size,
    R = 0.45 * size,
    H = size,
    i,
    a = out.v;

  for (i = 0; i < N; i++) {
    var c = Math.cos((i / N) * Math.PI * 2),
      s = Math.sin((i / N) * Math.PI * 2);

    out.vertex(x + c * r, y, z + s * r, c * 32767, 0, s * 32767, 0, 255, 200);
    out.vertex(
      x + c * r,
      y + H,
      z + s * r,
      c * 32767,
      0,
      s * 32767,
      0,
      255,
      200,
    );
    out.vertex(
      x + c * R,
      y + H * 0.85,
      z + s * R,
      c * 22000,
      24000,
      s * 22000,
      0,
      255,
      255,
    );
  }

  var top = out.vertex(x, y + H * 1.3, z, 0, 32767, 0, 0, 255, 255),
    under = out.vertex(x, y + H * 0.95, z, 0, -32767, 0, 0, 255, 255);

  for (i = 0; i < N; i++) {
    var p = a + i * 3,
      q = a + ((i + 1) % N) * 3;

    out.triangle(p, p + 1, q + 1);
    out.triangle(p, q + 1, q);
    out.triangle(p + 2, top, q + 2);
    out.triangle(p + 2, q + 2, under);
  }
}

// a geometry growing; its triangles in two: seen by day, and not
function Writer() {
  this.positions = [];
  this.normals = [];
  this.colors = [];
  this.lit = [];
  this.hem = [];
  this.hidden = [];
  this.v = 0;
}

Writer.prototype.vertex = function (x, y, z, nx, ny, nz, r, g, b) {
  this.positions.push(x, y, z);
  this.normals.push(nx, ny, nz);
  this.colors.push(r, g, b);

  return this.v++;
};

Writer.prototype.triangle = function (a, b, c) {
  var g = this.colors,
    dark = g[a * 3 + 1] >= 255 && g[b * 3 + 1] >= 255 && g[c * 3 + 1] >= 255;

  (dark ? this.hidden : this.lit).push(a, b, c);
};

// one with its own vertices, lit flat: at a break, a crease
Writer.prototype.facet = function (a, b, c) {
  var p = this.positions,
    q = this.colors,
    u = [0, 1, 2].map((n) => p[b * 3 + n] - p[a * 3 + n]),
    w = [0, 1, 2].map((n) => p[c * 3 + n] - p[a * 3 + n]),
    x = u[1] * w[2] - u[2] * w[1],
    y = u[2] * w[0] - u[0] * w[2],
    z = u[0] * w[1] - u[1] * w[0],
    l = 32767 / (Math.sqrt(x * x + y * y + z * z) || 1),
    self = this,
    own = [a, b, c].map(function (v) {
      v *= 3;

      return self.vertex(
        p[v],
        p[v + 1],
        p[v + 2],
        x * l,
        y * l,
        z * l,
        q[v],
        q[v + 1],
        q[v + 2],
      );
    });

  this.triangle(own[0], own[1], own[2]);
};

// a skirt's: drawn, but it casts nothing
Writer.prototype.hang = function (a, b, c) {
  this.hem.push(a, b, c);
};

Writer.prototype.finish = function () {
  var seen = this.lit.length + this.hem.length,
    n = seen + this.hidden.length,
    indices = this.v <= 65535 ? new Uint16Array(n) : new Uint32Array(n);

  indices.set(this.lit);
  indices.set(this.hem, this.lit.length);
  indices.set(this.hidden, seen);

  return {
    positions: Float32Array.from(this.positions),
    normals: Int16Array.from(this.normals),
    colors: Uint8Array.from(this.colors),
    indices: indices,
    vertices: this.v,
    triangles: n / 3,
    // how many indices cast, and how many are seen with the ground whole
    cast: this.lit.length,
    seen: seen,
  };
};
