/**
 * How far into the rock a cliff's wall is carved where it stands on the line
 * over a grid point: the one rule of the rock's skin (mesh) - what is dug too -
 * and of the walls round tiles on corners of their own (ledge).
 * See packages/isometrica/docs/view.md (The ground in three axes).
 */
import { carvedAt, cornerAt } from "../terragen/cliffs.js";
import { STEP } from "./spans.js";

var NONE = [0, 0],
  OUT = [0, 0];

/**
 * @param {number} seed the rock's (its world's)
 * @param {number} x @param {number} z the grid point
 * @param {number} y how high on it, tiles
 * @param {boolean[]} rock which of the four tiles round it, -x -z, +x -z,
 *        -x +z, +x +z, are rock there
 * @param {number} brow the one of them that is a cliff's corner with its brow
 *        there, -1: none
 * @param {number} clear how far from the wall's brow and foot, tiles; 0: at
 *        one of them
 * @param {function(number, number): boolean} stone whether the tile so many
 *        off the first of the four is rock there, all of it
 * @param {function(): boolean} level whether a foot may go in under the rock:
 *        the ground before it is level
 * @param {function(number, number): boolean} [open] whether a tile past rock a
 *        tile thick is of the open air by a wall nobody dug: that wall goes in
 *        as if nothing were behind it, and this one not at all
 * @returns {number[]} along x and z, tiles; kept until the next
 */
export function carve(seed, x, z, y, rock, brow, clear, stone, level, open) {
  var n = 0,
    sx = 0,
    sz = 0;

  for (var q = 0; q < 4; q++)
    if (rock[q]) {
      n++;
      sx += q & 1 ? 1 : -1;
      sz += q >> 1 ? 1 : -1;
    }
  // (rock at two corners across from each other: as it is)
  if (n === 0 || n === 4 || (n === 2 && sx === 0 && sz === 0)) return NONE;

  var by = brow < 0 ? carvedAt(seed, x, z, y) : 0;

  // a corner of the cliff: cut the same from foot to brow
  if (n === 1) by = Math.max(by, cornerAt(seed, x, z));
  if (brow < 0)
    by = Math.min(
      by,
      clear > 0 ? Math.floor(clear / STEP + 1e-6) : level() ? 2 : 0,
    );
  if (by === 0) return NONE;
  sx = Math.sign(sx);
  sz = Math.sign(sz);
  // (both ways, and a wall across the tile it goes into as well: the two
  // meet in its middle)
  if (sx !== 0 && sz !== 0 && !stone(sx > 0 ? 2 : -1, sz > 0 ? 2 : -1)) by = 1;
  OUT[0] =
    sx * Math.min(by, thick(stone, sx, 0, n === 1 ? sz : 0, open)) * STEP;
  OUT[1] =
    sz * Math.min(by, thick(stone, 0, sz, n === 1 ? sx : 0, open)) * STEP;

  return OUT;
}

// how far a wall may go in along sx, sz, steps, 3 at most: one where the
// rock before it, or a tile to a side of that, is a tile wide - from both
// sides so, a half of it is left; on that side alone the corner goes to
// (one: 1 or -1 along the wall, 0: a wall both ways)
function thick(stone, sx, sz, one, open) {
  if (sx + sz === 0) return 0;

  var a = sx + sz > 0 ? 1 : 0,
    most = 3;

  for (var q = one > 0 ? 1 : -1; q <= (one < 0 ? 0 : 2); q++) {
    var i = sx !== 0 ? a : q,
      k = sx !== 0 ? q : a;

    if (!stone(i, k) || stone(i + sx, k + sz)) continue;
    if (open && open(i + sx, k + sz)) return 0;
    most = 1;
  }

  return most;
}
