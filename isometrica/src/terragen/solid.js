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

//samples a tile, each way; a step of the map's heights in tiles
export var RES = 2,
  STEP = 0.25;

//an edge rising more than this many steps is a cliff's (Terrain.MAX_SLOPE),
//whole from CLIFF steps up; how far its face stands off its line, tiles
var WALL = 3,
  CLIFF = 8,
  OFF = 1.2;

/**
 * What was dug and heaped up in a world, in its order: strokes, each the
 * way a ball went from one place to another - a pit where it stayed, a
 * ditch along the ground, a tunnel under it. Nine numbers a stroke: from x,
 * y, z to x, y, z (tiles), its radius, whether it heaped up.
 */
export function Dug() {
  this.strokes = [];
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
 * How solid the world is over a box of it, sampled RES a tile.
 *
 * @param {number} seed the world's
 * @param {function(number, number): number} heightAt the map's height at a
 *        grid point, steps
 * @param {{x: number, y: number, w: number, h: number}} box tiles; its
 *        samples are both edges' too
 * @param {Object[]} strokes what was dug near it (Dug near)
 * @returns {{f: Float32Array, nx, ny, nz, z0: number,
 *        tops: Float32Array}} f as shared/voxel's field (its y up from z0
 *        tiles); tops the map's height over each column, tiles
 */
export function fill(seed, heightAt, box, strokes) {
  // the map's grid points, PAD round the box: what a face's wandering reads
  var PAD = 4,
    gw = box.w + 1 + 2 * PAD,
    gh = box.h + 1 + 2 * PAD,
    G = new Float32Array(gw * gh),
    raw = new Float32Array(gw * gh),
    C = new Float32Array(gw * gh),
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

  var nx = box.w * RES + 1,
    nz = box.h * RES + 1,
    z0 = Math.floor(lo) - 3;

  for (q = 0; q < strokes.length; q++) {
    var t = strokes[q];

    z0 = Math.min(z0, Math.floor(Math.min(t.az, t.bz) - t.r) - 2);
    if (t.heap) hi = Math.max(hi, Math.max(t.az, t.bz) + t.r);
  }

  var ny = (Math.ceil(hi) + 3 - z0) * RES + 1,
    f = new Float32Array(nx * ny * nz),
    tops = new Float32Array(nx * nz),
    o;

  for (k = 0; k < nz; k++)
    for (i = 0; i < nx; i++) {
      var u = PAD + i / RES,
        v = PAD + k / RES,
        c = k * nx + i,
        top = tent(G, gw, u, v),
        gx = tent(G, gw, u + 1, v) - tent(G, gw, u - 1, v),
        gy = tent(G, gw, u, v + 1) - tent(G, gw, u, v - 1),
        steep = Math.sqrt(gx * gx + gy * gy) / 2,
        face = cliffs ? OFF * tent(C, gw, u, v) : 0,
        x = box.x + i / RES,
        y = box.y + k / RES;

      tops[c] = top;
      o = c * ny;
      if (face < 0.02) {
        // the ground as the map has it: exact, whatever its slope
        for (j = 0; j < ny; j++) f[o + j] = top - (z0 + j / RES);
        continue;
      }

      var near = 1 / Math.sqrt(1 + steep * steep);

      for (j = 0; j < ny; j++) {
        var z = z0 + j / RES;

        // a rock face: the map read a little off, another way at another
        // height - ledges, ribs, overhangs
        f[o + j] =
          (tent(
            G,
            gw,
            u + face * 1.3 * noise3(seed + 521, x / 5, z / 2.6, y / 5),
            v + face * 1.3 * noise3(seed + 522, x / 5, z / 2.6, y / 5),
          ) -
            z) *
          near;
      }
    }

  strokes.forEach(carve);

  // only the samples a stroke comes near: it is no nearer than it is to
  // its box
  function carve(s) {
    var R = s.r + 2,
      i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - R - box.x) * RES)),
      i1 = Math.min(nx, Math.ceil((Math.max(s.ax, s.bx) + R - box.x) * RES)),
      k0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - R - box.y) * RES)),
      k1 = Math.min(nz, Math.ceil((Math.max(s.ay, s.by) + R - box.y) * RES)),
      j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - R - z0) * RES)),
      j1 = Math.min(ny, Math.ceil((Math.max(s.az, s.bz) + R - z0) * RES));

    for (var k = k0; k < k1; k++)
      for (var i = i0; i < i1; i++)
        for (var j = j0; j < j1; j++) {
          var d = off(s, box.x + i / RES, box.y + k / RES, z0 + j / RES),
            p = (k * nx + i) * ny + j;

          f[p] = s.heap ? Math.max(f[p], -d) : Math.min(f[p], d);
        }
  }

  return {
    f: f,
    nx: nx,
    ny: ny,
    nz: nz,
    z0: z0,
    tops: tops,
  };
}

function clamp(v) {
  return v < 0 ? 0 : v > 0xffff ? 0xffff : v;
}

//a grid's value between its points, the two triangles of a tile split as
//the ground's mesh splits it (shared/mesh ground)
function tent(g, w, x, y) {
  var i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    k = j * w + i,
    a = g[k],
    b = g[k + 1],
    c = g[k + w],
    d = g[k + w + 1];

  if (a + d === b + c || Math.abs(a - d) > Math.abs(b - c))
    return u + v <= 1
      ? a + u * (b - a) + v * (c - a)
      : d + (1 - u) * (c - d) + (1 - v) * (b - d);

  return v >= u ? a + v * (c - a) + u * (d - c) : a + u * (b - a) + v * (d - b);
}
