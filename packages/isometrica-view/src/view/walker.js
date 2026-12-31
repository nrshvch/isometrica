/**
 * What the camera looks at as somebody walking there: a pan takes them over
 * the ground tile edge by tile edge, on the floor they are on - into a cave
 * where there is a way in, up on top only where there is none. No view in
 * it. See packages/isometrica-view/docs/view.md (The walker).
 */
import Terrain from "isometrica/core/terrain";

// how far one leans on a tunnel's wall, tiles, before going up on top of it:
// a pan along a tunnel is never quite straight
export var PUSH = 1.5;

// the ways over a tile's sides, -x, -y, +x, +y (core/roadrules)
var STEPS = [-1, -Terrain.dy, 1, Terrain.dy],
  // how near a wall one comes, tiles
  SHORT = 1e-3,
  MOST = 65536 - SHORT;

/**
 * @param {function(number, number): number} beside the cell over side of a
 *        cell that one can walk to, -1 for none: a wall (Terrain#beside)
 */
export default function Walker(beside) {
  this.beside = beside;
  this.x = 0;
  this.y = 0;
  // the floor stood on (core/terrain, cells)
  this.cell = 0;
  // how far the wall there was leaned on, along x and y
  this.pushX = 0;
  this.pushY = 0;
}

/** Straight to x, y: on top of the ground, or on the floor of cell. */
Walker.prototype.put = function (x, y, cell) {
  this.x = Math.max(0, Math.min(MOST, x));
  this.y = Math.max(0, Math.min(MOST, y));
  this.cell =
    cell === undefined
      ? Terrain.convertToIndex(Math.floor(this.x), Math.floor(this.y))
      : cell;
  this.pushX = this.pushY = 0;
};

/** Whether they are under the ground. */
Walker.prototype.isUnder = function () {
  return Terrain.floorOf(this.cell) !== 0;
};

/**
 * Walks dx, dy tiles on.
 *
 * @param {boolean} [caves] false: no cave is gone into from outside
 * @returns {boolean} whether they stand on another cell
 */
Walker.prototype.walk = function (dx, dy, caves) {
  var was = this.cell;

  // (a way back from a wall lets go of it)
  if (dx * this.pushX < 0) this.pushX = 0;
  if (dy * this.pushY < 0) this.pushY = 0;

  while (dx !== 0 || dy !== 0) {
    var i = Math.floor(this.x),
      j = Math.floor(this.y),
      // the share of the way to the tile's edge, along each
      tx = shareTo(this.x, i, dx),
      ty = shareTo(this.y, j, dy),
      t = Math.min(1, tx, ty);

    if (t === 1 && tx > 1 && ty > 1) {
      this.x += dx;
      this.y += dy;
      break;
    }

    var alongX = tx <= ty,
      side = alongX ? (dx > 0 ? 2 : 0) : dy > 0 ? 3 : 1;

    this.x += dx * t;
    this.y += dy * t;
    dx *= 1 - t;
    dy *= 1 - t;
    if (over(this, side, alongX ? dx : dy, caves)) {
      if (alongX) this.x = side === 2 ? i + 1 : i - SHORT;
      else this.y = side === 3 ? j + 1 : j - SHORT;
      continue;
    }
    // along the wall with what is left
    if (alongX) {
      this.x = side === 2 ? i + 1 - SHORT : i;
      dx = 0;
    } else {
      this.y = side === 3 ? j + 1 - SHORT : j;
      dy = 0;
    }
  }

  return this.cell !== was;
};

// how much of the way d from v is left of its tile i: over 1, all of it
function shareTo(v, i, d) {
  return d > 0 ? (i + 1 - v) / d : d < 0 ? (i - v) / d : Infinity;
}

// over side of the tile, `left` still to go that way: whether they went
function over(self, side, left, caves) {
  var ground = Terrain.tileOf(self.cell),
    x = Terrain.extractX(ground) + (side === 2 ? 1 : side === 0 ? -1 : 0),
    y = Terrain.extractY(ground) + (side === 3 ? 1 : side === 1 ? -1 : 0);

  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return false;

  var under = self.isUnder(),
    next = self.beside(self.cell, side);

  if (next !== -1 && (under || caves !== false || !Terrain.floorOf(next))) {
    self.cell = next;
    self.pushX = self.pushY = 0;

    return true;
  }
  if (under) {
    if (side % 2 === 0) self.pushX += left;
    else self.pushY += left;
    if (Math.abs(self.pushX) < PUSH && Math.abs(self.pushY) < PUSH)
      return false;
  }
  // up on top
  self.cell = (ground + STEPS[side]) | 0;
  self.pushX = self.pushY = 0;

  return true;
}
