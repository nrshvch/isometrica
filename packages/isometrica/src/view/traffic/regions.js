/**
 * The traffic's regions for a view that has no tilesman of its own (the 3D
 * view): chunks of a quadtree in tiles, levelled by the rings round a box of
 * tiles a view says it wants (View#footprint) - what view/traffic/cars asks
 * of client/tilesman on 2D (regionOf, levelOf, listen, list, version).
 * Skill traffic, agents.md (Regions and tiers).
 */
import { Interest, NEAR, UNLOADED, VIEW } from "world-sync/interest";
import { Quadtree } from "shared/spatial";
import { List, NumMap } from "shared/typed";

//as client/tilesman: how long a level is held once the box has gone, ms;
//the coarse ring entered three chunks beyond the view, left beyond four
var HOLD = 2000,
  COARSE_ENTER = 3,
  COARSE_LEAVE = 4;

/** @param chunkSize {number} tiles a region is across */
export default function Regions(chunkSize) {
  var depth = 0;

  while (chunkSize * Math.pow(2, depth) < 65536) depth++;

  var tree = Quadtree(0, 0, chunkSize * Math.pow(2, depth), depth),
    size = chunkSize;

  this.chunkSize = chunkSize;
  this.tree = tree;
  this.depth = depth;
  this.interest = Interest(
    {
      within: function (minX, minZ, maxX, maxZ, out) {
        return tree.within(minX, minZ, maxX, maxZ, depth, out);
      },
      bounds: tree.bounds,
    },
    {
      rings: {
        view: { enter: 0, leave: size },
        near: { enter: size, leave: 2 * size },
        coarse: { enter: COARSE_ENTER * size, leave: COARSE_LEAVE * size },
      },
      hold: HOLD,
      keepAlive: HOLD,
    },
  );
  this.observer = this.interest.observer();
  // the regions in view, by key and listed: the traffic's "chunks drawn"
  this.made = NumMap(64);
  this.list = List(Float64Array, 64);
  this.listeners = [];
  // counted up whenever a region comes into view or leaves it
  this.version = 0;
}

Regions.prototype.regionOf = function (x, y) {
  var s = this.chunkSize;

  return this.tree.key(Math.floor(x / s), Math.floor(y / s), this.depth);
};

Regions.prototype.cornerX = function (key) {
  return this.tree.cellX(key) * this.chunkSize;
};

Regions.prototype.cornerY = function (key) {
  return this.tree.cellZ(key) * this.chunkSize;
};

Regions.prototype.levelOf = function (key) {
  return this.interest.levelOf(key);
};

/** fn(key, from, to) on every level change; at once for those there are. */
Regions.prototype.listen = function (fn) {
  var regions = this.interest.regions;

  this.listeners.push(fn);
  for (var i = 0; i < regions.count; i++) {
    var slot = regions.live[i],
      level = regions.cols.level[slot];

    if (level !== UNLOADED) fn(regions.cols.key[slot], UNLOADED, level);
  }
};

/**
 * Once a frame: the rings round the box of tiles x0, y0 .. x1, y1 (null:
 * where it was), and every change told.
 */
Regions.prototype.update = function (box, now) {
  var interest = this.interest;

  if (box !== null)
    interest.look(this.observer, box[0], box[1], box[2], box[3]);

  var n = interest.update(now),
    changes = interest.changes,
    listeners = this.listeners;

  for (var i = 0; i < n; i++) {
    var key = changes.key[i],
      to = changes.to[i];

    if (to === VIEW && !this.made.has(key)) {
      this.made.set(key, 1);
      this.list.push(key);
      this.version++;
    } else if (to < NEAR && this.made.has(key)) {
      this.made.delete(key);
      this.list.remove(key);
      this.version++;
    }
    for (var k = 0; k < listeners.length; k++)
      listeners[k](key, changes.from[i], to);
  }
};
