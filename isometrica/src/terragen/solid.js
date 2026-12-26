/**
 * The world's rock in three axes: how solid a place x, y (tiles), z (tiles
 * up from the sea) is - over 0 rock, under 0 air, about how many tiles from
 * the skin between. The map is Terragen's own, never changed here: the
 * ground stands where its heights put it, a cliff a wall between two tiles.
 * See isometrica/docs/view.md (The ground in three axes).
 */
import { shapeLevel } from "./shape.js";

//a step of the map's heights in tiles
export var STEP = 0.25;

// a voxel is a tile across, sampled at the tiles' middles; so many there are
// to a tile up, one a step: a layer comes between the tops either side of the
// lowest wall there may be
var LAYERS = 4;

/**
 * How solid the world is over a box of it, sampled at its tiles' middles
 * from half a tile before it to half a tile past it.
 *
 * @param {function(number, number): number} heightAt the map's height at a
 *        grid point, steps
 * @param {{x: number, y: number, w: number, h: number}} box tiles
 * @param {number} slope how many steps an edge may rise before the ground
 *        breaks there (Terrain.MAX_SLOPE)
 * @param {function(number, number): boolean} [held] whether something stands
 *        on tile x, y: the ground there is the tile's own, whatever is by it
 * @returns {{f: Float32Array, nx, ny, nz, z0, layers: number,
 *        beds: Map<number, number[]>, skin: function(number): Object[]}} f as
 *        shared/voxel's field (its y up from z0 tiles), a column a tile; beds
 *        the four corners of what stands in it and its middle, by column;
 *        skin: where a column goes from rock to air, from below - {j, z, own,
 *        bed}: under which sample, how high in its middle, the corners it has
 *        there, whether something stands on it, all tiles
 */
export function fill(heightAt, box, slope, held) {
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
        steep(own, slope * STEP) ? shapeLevel(own, slope * STEP) : own,
        q * 4,
      );
    }

  var nx = box.w + 2,
    nz = box.h + 2,
    z0 = Math.floor(lo) - 3;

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

  var skins = new Array(nx * nz);

  if (held)
    for (k = 0; k < nz; k++)
      for (i = 0; i < nx; i++) {
        c = k * nx + i;
        if (!held(box.x + i - 1, box.y + k - 1)) continue;
        beds.set(
          c,
          Array.from(corners.subarray(c * 4, c * 4 + 4)).concat(tops[c]),
        );
      }

  function skin(c) {
    if (skins[c] !== undefined) return skins[c];

    var out = [],
      own = Array.from(corners.subarray(c * 4, c * 4 + 4)).concat(tops[c]);

    for (var j = 0; j < ny - 1; j++) {
      var a = f[c * ny + j],
        b = f[c * ny + j + 1];

      if (a > 0 === b > 0) continue;
      out.push({
        j: j,
        z: z0 + (j + a / (a - b)) / LAYERS,
        own: own,
        bed: beds.has(c),
      });
    }

    return (skins[c] = out);
  }

  return {
    f: f,
    skin: skin,
    nx: nx,
    ny: ny,
    nz: nz,
    z0: z0,
    layers: LAYERS,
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
