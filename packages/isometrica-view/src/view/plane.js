/**
 * The plane the ground's tool works on: the ground its selection stands on,
 * as far as one gets over it with no wall to climb. A tile over a wall from
 * there - in the rock, or out over the drop - is not worked on, and lies on
 * the plane as if the rock were not there: a selection dragged into a cliff
 * goes on into it, not up on top. See packages/isometrica-view/docs/view.md (Tools).
 */
import Terrain from "isometrica/core/terrain";
import { WALL } from "shared/tileray";

// the corners over side -x, +x, -y, +y of a tile, and the tile's there that
// lie against them
var SIDES = [
    { dx: -1, dy: 0, own: [0, 2], its: [1, 3] },
    { dx: 1, dy: 0, own: [1, 3], its: [0, 2] },
    { dx: 0, dy: -1, own: [0, 1], its: [2, 3] },
    { dx: 0, dy: 1, own: [2, 3], its: [0, 1] },
  ],
  // what castRay leaves (shared/tileray)
  FACE = 3,
  C = [0, 0, 0, 0],
  D = [0, 0, 0, 0];

export default function Plane() {
  // the tile it was last known by, and its height there, steps
  this.seat = -1;
  this.h = 0;
}

function middle(ground, tile) {
  ground.tileCorners(tile, C);

  return (C[0] + C[1] + C[2] + C[3]) / 4;
}

function beside(tile, side) {
  return Terrain.convertToIndex(
    Math.max(0, Math.min(0xffff, Terrain.extractX(tile) + side.dx)),
    Math.max(0, Math.min(0xffff, Terrain.extractY(tile) + side.dy)),
  );
}

// whether there is no wall between tile and the one on its side
function open(ground, tile, side) {
  ground.tileCorners(tile, C);
  ground.tileCorners(beside(tile, side), D);

  for (var i = 0; i < 2; i++)
    if (Math.abs(C[side.own[i]] - D[side.its[i]]) > Terrain.MAX_SLOPE)
      return false;

  return true;
}

// whether one gets from tile a to b straight, over no wall
function reaches(ground, a, b) {
  var x1 = Terrain.extractX(b),
    y1 = Terrain.extractY(b),
    dx = x1 - Terrain.extractX(a),
    dy = y1 - Terrain.extractY(a);

  while (a !== b) {
    var x = x1 - Terrain.extractX(a),
      y = y1 - Terrain.extractY(a),
      // the axis it is further behind on
      side =
        Math.abs(x * dy) >= Math.abs(y * dx) && x !== 0
          ? SIDES[x < 0 ? 0 : 1]
          : SIDES[y < 0 ? 2 : y > 0 ? 3 : x < 0 ? 0 : 1];

    if (!open(ground, a, side)) return false;
    a = beside(a, side);
  }

  return true;
}

/** Whether one gets from it to tile straight, over no wall. */
Plane.prototype.reaches = function (ground, tile) {
  return reaches(ground, this.seat, tile);
};

Plane.prototype.near = function (ground, tile) {
  return Math.abs(middle(ground, tile) - this.h) <= Terrain.MAX_SLOPE;
};

/** The plane is tile's from now on. */
Plane.prototype.sit = function (ground, tile) {
  this.seat = tile;
  this.h = Math.round(middle(ground, tile));
};

/**
 * The tile of the plane a ray (View#ray) that found ground tile `cell` (or
 * -1) is over, into hit x, y where: the tile found, if there is no wall on
 * the way - or it is moved to (move) and lower, a drop gone down - else
 * where the ray comes through the plane. moved to, the plane goes with it.
 */
Plane.prototype.at = function (ground, cell, ray, hit, move) {
  // (a wall's face is found as the tile on top of it: past its edge)
  if (!move && hit[FACE] === WALL) cell = -1;
  this.sit(ground, this.seat);
  if (
    cell === -1 ||
    !(this.reaches(ground, cell) || (move && middle(ground, cell) < this.h))
  ) {
    cell = this.through(ray, hit, this.h);
    if (cell === -1 || !this.near(ground, cell)) return cell;
  }
  if (move) this.sit(ground, cell);

  return cell;
};

/** The tile a ray comes through height h over, into hit x, y; or -1. */
Plane.prototype.through = function (ray, hit, h) {
  var t = (h - ray[2]) / ray[5],
    x = ray[0] + ray[3] * t,
    y = ray[1] + ray[4] * t;

  if (!(t > 0) || x < 0 || y < 0 || x >= 65536 || y >= 65536) return -1;
  hit[0] = x;
  hit[1] = y;

  return Terrain.convertToIndex(Math.floor(x), Math.floor(y));
};

/**
 * Which of the picked tiles are on the plane - at its height, or up and down
 * slopes from one that is, over the picked tiles - and which are not:
 * {on, off}. The plane keeps to a tile that is.
 */
Plane.prototype.split = function (ground, tiles) {
  this.sit(ground, this.seat);

  var self = this,
    left = new Set(tiles),
    on = tiles.filter(function (tile) {
      return self.near(ground, tile) && left.delete(tile);
    });

  for (var i = 0; i < on.length; i++)
    SIDES.forEach(function (side) {
      var next = beside(on[i], side);

      if (left.has(next) && open(ground, on[i], side)) {
        left.delete(next);
        on.push(next);
      }
    });
  if (on.length > 0 && on.indexOf(this.seat) === -1) this.sit(ground, on[0]);

  return { on: on, off: Array.from(left) };
};

/**
 * Where the picked tiles that are not on it (off) lie: each level with the
 * one on it (on) that it is got to from over the picked - the wall's foot
 * by it - or at the plane's height: their corners, by tile (a Map).
 */
Plane.prototype.lying = function (ground, on, off) {
  var tops = new Map(),
    left = new Set(off),
    queue = on.slice();

  for (var i = 0; i < queue.length; i++)
    SIDES.forEach(function (side) {
      var next = beside(queue[i], side);

      if (!left.delete(next)) return;

      var c = tops.get(queue[i]) || ground.tileCorners(queue[i], C),
        h = (c[side.own[0]] + c[side.own[1]]) / 2;

      tops.set(next, [h, h, h, h]);
      queue.push(next);
    });

  var h = this.h;

  left.forEach(function (tile) {
    tops.set(tile, [h, h, h, h]);
  });

  return tops;
};

/**
 * Which of the tiles round the picked are the plane's: those got to from
 * the picked on it (on) straight away from them, with no wall climbed, or
 * at its height - a Set.
 */
Plane.prototype.round = function (ground, on, tiles) {
  var self = this,
    ways = new Set(tiles),
    // every tile round, by how many steps it is from the picked
    far = new Map(),
    queue = on.slice(),
    out = new Set(),
    i;

  queue.forEach(function (tile) {
    far.set(tile, 0);
  });
  for (i = 0; i < queue.length; i++)
    SIDES.forEach(function (side) {
      var next = beside(queue[i], side);

      if (!ways.has(next) || far.has(next)) return;
      far.set(next, far.get(queue[i]) + 1);
      queue.push(next);
    });
  queue.forEach(function (tile) {
    if (far.get(tile) > 0 && !out.has(tile)) return;
    SIDES.forEach(function (side) {
      var next = beside(tile, side);

      if (far.get(next) === far.get(tile) + 1 && open(ground, tile, side))
        out.add(next);
    });
  });
  tiles.forEach(function (tile) {
    if (self.near(ground, tile)) out.add(tile);
  });

  return out;
};
