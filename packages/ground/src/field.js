/**
 * The ground of a box as shared/voxel's field: over 0 rock, under 0 air, about
 * how many tiles from the skin between. A column a tile, sampled at its middle,
 * a sample a step up. And where each column goes from rock to air and back,
 * with the corners each of those surfaces has: a sample cannot say them.
 *
 * A layer of rock has its lower bound in it and not its upper one, and in the
 * tile's middle the lower bound is rounded down to a step: rock with anything
 * of it over the middle has a sample.
 * See packages/isometrica-view/docs/view.md (The ground in three axes).
 */
import { clamp } from "shared/scalar";
import { shapeLevel } from "./shape.js";
import { STEP, middleOf } from "./spans.js";

/** Samples to a tile up. */
export var LAYERS = 4;

// what a surface is: it looks up, it is dug or heaped, something stands on it
export var UP = 1,
  DUG = 2,
  BED = 4;

var LAST = 0xffff,
  // a bound's own sample is rock, if only just
  JUST = 1e-4;

// the field and its surfaces are the last one's until the next
var F = new Float32Array(0),
  G = new Float64Array(0),
  FIRST = new Int32Array(0),
  NATURAL = new Float64Array(0),
  GRID = new Float64Array(0),
  own = [0, 0, 0, 0],
  at = [0, 0, 0, 0];

/**
 * @param {Object} ground store.js Ground
 * @param {number} x0 @param {number} y0 the box's corner, tiles
 * @param {number} w @param {number} h its size; a tile more is read round it
 * @param {function(number, number, ?number[]): boolean} [stands] whether
 *        something stands on tile x, y: on the ground (null) or on a floor
 *        under or over it, its four corners, steps
 * @returns {Object} f, nx, ny, nz: shared/voxel's field, its y from z0 tiles
 *          up. The surfaces, by column c first[c]..first[c + 1], from below:
 *          j under which sample each is, mid and own its middle and corners,
 *          tiles, kind UP | DUG | BED. natural: how high a column's top was
 *          before anything was dug or heaped, tiles, and grid by the grid
 *          points alone; beds, dug: whether there
 *          are any. All kept until the next fill.
 */
export function fill(ground, x0, y0, w, h, stands) {
  var nx = w + 2,
    nz = h + 2,
    gw = nx + 1,
    gh = nz + 1,
    n = nx * nz,
    slope = ground.slope,
    J = [],
    MID = [],
    OWN = [],
    KIND = [],
    lo = Infinity,
    hi = -Infinity,
    dug = false,
    beds = false,
    owned = ground.own.keys > 0 || ground.lean.keys > 0,
    i,
    k,
    c,
    e,
    q;

  if (G.length < gw * gh) G = new Float64Array(gw * gh);
  if (FIRST.length < n + 1) {
    FIRST = new Int32Array(n + 1);
    NATURAL = new Float64Array(n);
    GRID = new Float64Array(n);
  }
  for (k = 0, q = 0; k < gh; k++)
    for (i = 0; i < gw; i++, q++)
      G[q] = ground.heightAt(
        clamp(x0 - 1 + i, 0, LAST),
        clamp(y0 - 1 + k, 0, LAST),
      );

  for (k = 0, c = 0; k < nz; k++)
    for (i = 0; i < nx; i++, c++) {
      var x = x0 - 1 + i,
        y = y0 - 1 + k,
        column = null;

      q = k * gw + i;
      own[0] = G[q];
      own[1] = G[q + 1];
      own[2] = G[q + gw];
      own[3] = G[q + gw + 1];
      if (
        Math.abs(own[0] - own[1]) > slope ||
        Math.abs(own[0] - own[2]) > slope ||
        Math.abs(own[1] - own[3]) > slope ||
        Math.abs(own[2] - own[3]) > slope
      )
        own = shapeLevel(own, slope);
      GRID[c] = middleOf(own) * STEP;
      // by the grid points alone, as if no tile were on corners of its own
      // (ledge.js draws those) - but where something is dug or heaped by it
      if (owned && ground.isDug(x - 1, y - 1, x + 1, y + 1))
        ground.ownAt(x, y, own);
      FIRST[c] = J.length;
      NATURAL[c] = middleOf(own) * STEP;
      if (ground.isDug(x, y, x, y)) column = ground.columnAt(x, y);
      if (column === null) {
        surface(own, NATURAL[c] / STEP, UP);
        if (stands && stands(x, y, null)) bed();
      } else
        for (e = 0; e < column.at.length; e++) {
          var b = column.at[e];

          surface(b, b[4], (e & 1 ? 0 : UP) | (column.dug[e] ? DUG : 0));
          if (column.dug[e]) dug = true;
          if (
            !(e & 1) &&
            stands &&
            stands(x, y, column.dug[e] ? b.slice(0, 4) : null)
          )
            bed();
        }
    }
  FIRST[n] = J.length;

  function surface(c4, middle, kind) {
    var m = middle * STEP;

    MID.push(m);
    OWN.push(c4[0] * STEP, c4[1] * STEP, c4[2] * STEP, c4[3] * STEP);
    KIND.push(kind);
    J.push(0);
    lo = Math.min(
      lo,
      m,
      c4[0] * STEP,
      c4[1] * STEP,
      c4[2] * STEP,
      c4[3] * STEP,
    );
    hi = Math.max(
      hi,
      m,
      c4[0] * STEP,
      c4[1] * STEP,
      c4[2] * STEP,
      c4[3] * STEP,
    );
  }

  function bed() {
    KIND[KIND.length - 1] |= BED;
    beds = true;
  }

  var z0 = Math.floor(lo) - 3,
    ny = (Math.ceil(hi) + 3 - z0) * LAYERS + 1,
    size = nx * nz * ny;

  if (F.length < size) F = new Float32Array(size);
  for (c = 0; c < n; c++) {
    var o = c * ny,
      from = FIRST[c],
      to = FIRST[c + 1],
      j = 0;

    if (to - from === 1) {
      var top = MID[from];

      J[from] = Math.ceil((top - z0) * LAYERS) - 1;
      for (; j < ny; j++) F[o + j] = top - (z0 + j / LAYERS);
      continue;
    }
    // each stretch by the nearer of its two ends
    for (e = from; e <= to; e++) {
      var up = e < to && KIND[e] & UP,
        under = e > from ? MID[e - 1] : -Infinity,
        over = e < to ? MID[e] : Infinity,
        end =
          e === to
            ? ny
            : up
              ? Math.ceil((over - z0) * LAYERS)
              : Math.floor((over - z0) * LAYERS),
        rock = e < to ? up : 0;

      if (e < to) J[e] = end - 1;
      for (; j < end; j++) {
        var z = z0 + j / LAYERS,
          by = Math.min(z - under, over - z);

        F[o + j] = rock ? (by > 0 ? by : JUST) : by > 0 ? -by : 0;
      }
    }
  }

  return {
    f: F,
    nx: nx,
    ny: ny,
    nz: nz,
    z0: z0,
    first: FIRST,
    j: J,
    mid: MID,
    own: OWN,
    kind: KIND,
    natural: NATURAL,
    grid: GRID,
    beds: beds,
    dug: dug,
  };
}

/**
 * Whether the ground of w by h tiles from x0, y0 has to come out of a field:
 * an edge of a tile in it or beside it is a wall, a tile there is on corners
 * of its own, or something is dug or heaped within two tiles.
 */
export function broken(ground, x0, y0, w, h) {
  var most = ground.slope,
    owned = ground.own.keys > 0 || ground.lean.keys > 0;

  if (ground.isDug(x0 - 2, y0 - 2, x0 + w + 1, y0 + h + 1)) return true;
  for (var y = y0 - 2; y <= y0 + h + 2; y++)
    for (var x = x0 - 2; x <= x0 + w + 2; x++) {
      if (x < 0 || y < 0 || x > 0xfffe || y > 0xfffe) continue;

      var a = ground.heightAt(x, y);

      if (
        (owned && ground.ownAt(x, y, at)) ||
        Math.abs(a - ground.heightAt(x + 1, y)) > most ||
        Math.abs(a - ground.heightAt(x, y + 1)) > most
      )
        return true;
    }

  return false;
}
