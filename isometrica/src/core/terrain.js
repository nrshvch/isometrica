//TODO cache terrain Z values

import namespace from "namespace";
import DepositCode from "./depositcode";
import TerrainType from "./terraintype";
import Events from "events";
import Simplex from "../shared/seeded-simplex";
import { shapeLevel } from "../terragen/shape.js";
import { cliffs, cornerAt } from "../terragen/cliffs.js";
import { along, CRUST, Dug, off, rule } from "../terragen/solid.js";
import Climate from "./climate";
//var TileIterator = require("./tileiterator");

namespace("Isometrica.Core").Terrain = Terrain;

var events = {
  tileCleared: 0,
  gridUpdate: 1,
  //what was on a tile being cleared is gone (endClearing): the tile
  clearingEnded: 2,
  //the rock was dug or heaped up along a stroke (dig): {stroke, tiles}
  dug: 3,
};

//how long, of the game's time, the earth a tile was cleared down to lies
//bare before the grass has grown back over it - most of the second half of
//that growing back (client/terrain): half a day
var REGROWS = 43200000;

//how long a tile is being cleared at the most, on the world's clock, ms -
//should
//whoever shows it being done never say it is (beingCleared)
var CLEARING_MOST = 180000;

/**
 * @type {TileIterator}
 */
//Terrain.TileIterator = Terrain.TerrainIterator = TileIterator;

var simplex = new Simplex([
  151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225, 140,
  36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247, 120, 234,
  75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57, 177, 33, 88, 237,
  149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74, 165, 71, 134, 139, 48,
  27, 166, 77, 146, 158, 231, 83, 111, 229, 122, 60, 211, 133, 230, 220, 105,
  92, 41, 55, 46, 245, 40, 244, 102, 143, 54, 65, 25, 63, 161, 1, 216, 80, 73,
  209, 76, 132, 187, 208, 89, 18, 169, 200, 196, 135, 130, 116, 188, 159, 86,
  164, 100, 109, 198, 173, 186, 3, 64, 52, 217, 226, 250, 124, 123, 5, 202, 38,
  147, 118, 126, 255, 82, 85, 212, 207, 206, 59, 227, 47, 16, 58, 17, 182, 189,
  28, 42, 223, 183, 170, 213, 119, 248, 152, 2, 44, 154, 163, 70, 221, 153, 101,
  155, 167, 43, 172, 9, 129, 22, 39, 253, 19, 98, 108, 110, 79, 113, 224, 232,
  178, 185, 112, 104, 218, 246, 97, 228, 251, 34, 242, 193, 238, 210, 144, 12,
  191, 179, 162, 241, 81, 51, 145, 235, 249, 14, 239, 107, 49, 192, 214, 31,
  181, 199, 106, 157, 184, 84, 204, 176, 115, 121, 50, 45, 127, 4, 150, 254,
  138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243, 141, 128, 195, 78, 66, 215,
  61, 156, 180,
]);

function stoneDistribution(x, y) {
  var d;

  d = simplex.noise2D(x / 8, y / 8);
  d *= simplex.noise2D(x / 24, y / 24);
  return d * 64 > 40;
}

function ironDistribution(x, y) {
  if (simplex.noise2D(x / 64, y / 64) * 64 > 50)
    return simplex.noise2D(x / 8, y / 8) * 64 > 50;
}

function oilDistribution(x, y) {
  if (simplex.noise2D(y / 64, x / 64) * 64 > 50)
    return simplex.noise2D(y / 8, x / 8) * 64 > 50;
}

/**
 * How high the ground at grid point index is, as the noise has it - for any
 * point the ground has not been shaped at (getGridPointHeight). The four
 * finest octaves go into the land and into the islands both, and are worked
 * out once for the two: the same numbers, added up in the same order.
 */
function calcZ(index) {
  var land = 0,
    island = 0;

  var x = Terrain.extractX(index);
  var y = Terrain.extractY(index);

  x += 640;
  y += 700;

  var n64 = simplex.noise2D(x / 64, y / 64),
    n32 = simplex.noise2D(x / 32, y / 32),
    n16 = simplex.noise2D(x / 16, y / 16),
    n8 = simplex.noise2D(x / 8, y / 8);

  land += simplex.noise2D(x / 512, y / 512) / 2; //noisemap of continents
  land += simplex.noise2D(x / 256, y / 256) / 4; //of smaller lands
  land += simplex.noise2D(x / 128, y / 128) / 8; //...
  land += n64 / 16; //...
  land += n32 / 32; //...
  land += n16 / 64; //...
  land += n8 / 64; //smallest details

  island += n64 / 10;
  island += n32 / 20;
  island += n16 / 40;
  island += n8 / 40;

  return Math.floor((0.8 * land + 0.2 * island) * 16);
}

//calcZ, worked out once a grid point and kept: the ground, the trees, the
//roads and the buildings ask how high it is over and over - a tile's four
//corners for every tile drawn, the tiles round it for its edges, and every
//one of them again as the camera turns - and eleven octaves of noise for
//every one of those asks was most of what a turn took. Kept beside
//gridPoints, not in it: that is the ground as it was shaped, saved whole
//(save), and planned changes are laid over it (after) - this is only ever
//what the noise says, the same for every terrain there is.
//
//The world WINDOW by WINDOW grid points at a time, wrapped round: grid point
//x, y is kept at slot x, y of the window, each worked out the first time it
//is asked - with which grid point it is, the whole of its index, for one
//further off on the same slot to be told apart and worked out in its place.
//Anywhere WINDOW across, as much as is ever on the screen, every grid point
//has a slot of its own; asked far and wide, they only take each other's
//place. Nothing is made as it is asked: two typed arrays, made once.
var WINDOW_BITS = 9,
  WINDOW_MASK = (1 << WINDOW_BITS) - 1,
  keptAt = new Int32Array(1 << (2 * WINDOW_BITS)),
  kept = new Int8Array(1 << (2 * WINDOW_BITS));

//none kept yet: a grid point that is never asked for at each slot - 0, the
//grid point 0, 0, on every slot but its own, 0, which has 1, 1, 0's
keptAt[0] = 1;

//the world's ground from Terragen instead of the noise (Terrain.useGround):
//its own blocks kept, heights past a byte
var ground = null;

function noiseHeight(index) {
  if (ground !== null) return ground.pointHeight(index & 0xffff, index >>> 16);

  var x = index & 0xffff,
    y = index >>> 16,
    slot = ((y & WINDOW_MASK) << WINDOW_BITS) | (x & WINDOW_MASK),
    //the index as convertToIndex makes it, whatever it came in as
    key = (y << 16) ^ x,
    z;

  if (keptAt[slot] === key) return kept[slot];

  z = calcZ(index);

  //kept if a byte holds it, which it always does: worked out every time
  //otherwise, never kept wrong
  if (z >= -128 && z < 128) {
    keptAt[slot] = key;
    kept[slot] = z;
  }

  return z;
}

//levelling one tile can pull a whole hillside along with it, and past this
//many grid points it is not a tile being levelled any more
var MAX_LEVEL_POINTS = 4096;

/**
 * The four grid points around p that the heights are kept in step with -
 * any two of them next to each other differ by one step at most, which is
 * all the tile sprites can show.
 */
function neighbourPoints(p) {
  return [p + 1, p - 1, p + dy, p - dy];
}

//A = x,y, B = x+1,y, C = x,y+1, D = x+1,y+1
var A = 0x1,
  B = 0x100,
  C = 0x10000,
  D = 0x1000000;
var SlopeType = {
  FLAT: 0,

  A: A,
  B: B,
  C: C,
  D: D,

  A_STEEP: 0x2 | B | C,
  B_STEEP: 0x200 | A | D,
  C_STEEP: 0x20000 | A | D,
  D_STEEP: 0x2000000 | B | C,

  AB: A | B,
  AC: A | C,
  BD: D | B,
  CD: D | C,
  AD: A | D,
  BC: B | C,

  ABC: A | B | C,
  ABD: A | B | D,
  ACD: C | D | A,
  BCD: C | B | D,
};

function isSlope(slope) {
  return slope !== SlopeType.FLAT;
}

function isSlopeSmooth(slope) {
  return (
    slope === SlopeType.AB ||
    slope === SlopeType.AC ||
    slope === SlopeType.CD ||
    slope === SlopeType.BD
  );
}

/**
 *
 * @param idx {number}
 * @param n {number} 0-3
 * @returns {number}
 */
function gridpointTile(idx, n) {
  return idx - (n & 1) - ((n >> 1) & 1) * dy;
}

function max(tile0, tile1) {
  var x0 = Terrain.extractX(tile0);
  var x1 = Terrain.extractX(tile1);
  var y0 = Terrain.extractY(tile0);
  var y1 = Terrain.extractY(tile1);

  return Terrain.convertToIndex(Math.max(x0, x1), Math.max(y0, y1));
}

function min(tile0, tile1) {
  var x0 = Terrain.extractX(tile0);
  var x1 = Terrain.extractX(tile1);
  var y0 = Terrain.extractY(tile0);
  var y1 = Terrain.extractY(tile1);

  return Terrain.convertToIndex(Math.min(x0, x1), Math.min(y0, y1));
}

function contains(tile0, tile1, t) {
  var t0 = min(tile0, tile1);
  var t1 = max(tile0, tile1);

  var x0 = Terrain.extractX(t0);
  var x1 = Terrain.extractX(t1);
  var y0 = Terrain.extractY(t0);
  var y1 = Terrain.extractY(t1);
  var x = Terrain.extractX(t);
  var y = Terrain.extractY(t);

  return x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

/**
 * @exports
 * @param world
 * @constructor
 */
function Terrain(world) {
  this.world = world;
  //only the grid points that were edited - everything else is worked
  //out from the noise every time it is asked for
  this.gridPoints = Object.create(null);
  //what was dug out of the rock and heaped up on it, past what a height
  //over a place can say (terragen/solid)
  this.dug = new Dug();
  //the tiles a tool is at in there (aim)
  this.aims = null;
  //the tiles shaping the ground left empty
  this.clearedTiles = Object.create(null);
  //and when, of the game's time, the ground of each was last cleared or
  //moved, for as long as it lies bare (REGROWS)
  this.bareSince = Object.create(null);
  //the tiles being cleared, and since when, real time (startClearing) -
  //not kept: the bulldozers' save puts them back (core/works load)
  this.clearing = Object.create(null);
}

Terrain.REGROWS = REGROWS;

//how far off the ground dug there something may be put up, steps: the bed
//made for it digs or heaps the rest
var BED_REACH = 6;

Terrain.BED_REACH = BED_REACH;

Terrain.SlopeType = SlopeType;

/**
 * The world's ground from now on: Terragen's (terragen/ground makeGround),
 * or the noise's again with null. Every terrain asks it where its ground
 * was not shaped; a game sets it before its world is made.
 */
Terrain.useGround = function (g) {
  ground = g || null;
  //its heights cool the climate (core/climate setHeight); the noise's do not
  Climate.setHeight(ground === null ? null : ground.roughHeight);
};

Terrain.ground = function () {
  return ground;
};

/**
 * The seed of the rock under the ground, its caves (terragen/solid) - null
 * on the noise's ground, which is a height over a place and no more.
 */
Terrain.prototype.rock = function () {
  return ground === null || ground.seed === undefined ? null : ground.seed;
};

//how many steps a tile's edge may rise before the ground breaks into a
//wall (terragen/shape). A step of the map is a quarter of a tile: four are 45
//degrees, more is a cliff, all of the break a wall
Terrain.MAX_SLOPE = 4;

rule.slope = function () {
  return Terrain.MAX_SLOPE;
};

/**
 * A tile's own four corners - x, y; x + 1, y; x, y + 1; x + 1, y + 1 -
 * into out: its grid points, unless an edge rises more than MAX_SLOPE,
 * where the tile keeps to one side of the break and the rest is a wall
 * between it and its neighbour (terragen/shape shapeLevel).
 *
 * @param tile {number}
 * @param [out] {number[]}
 * @returns {number[]}
 */
Terrain.prototype.tileCorners = function (tile, out) {
  var own = this.standing(tile);

  if (own === null) return this.mapCorners(tile, out);
  out = out || [0, 0, 0, 0];
  out[0] = own[0];
  out[1] = own[1];
  out[2] = own[2];
  out[3] = own[3];

  return out;
};

/**
 * The ground a tile has in what was dug, not on the map: the one a tool is
 * at (aim), or the bed what stands there was put up on - its corners, or
 * null.
 */
Terrain.prototype.standing = function (tile) {
  if (this.aims !== null) {
    var aimed = this.aims.get(tile);

    if (aimed !== undefined) return aimed;
  }
  if (this.dug.beds.size === 0) return null;

  var bed = this.dug.bedAt(tile & 0xffff, (tile >>> 16) & 0xffff),
    b = bed === undefined ? null : this.world.buildingService.get(tile);

  return b !== null &&
    Array.isArray(b.surface) &&
    Math.max.apply(null, b.surface) === Math.max.apply(null, bed)
    ? bed
    : null;
};

/**
 * Tiles taken for the time being to be where a tool points in what was dug
 * (view/level) - or where a command puts something up (raise): a Map of
 * tile to corners; null: none.
 */
Terrain.prototype.aim = function (aims) {
  this.aims = aims !== null && aims.size > 0 ? aims : null;
};

/**
 * The ground of tile nearest to `near` steps up, as what was dug left it:
 * whole steps - or null where the map's own ground is the nearest, NaN
 * where there is only rock within `reach` steps.
 */
Terrain.prototype.levelAt = function (tile, near, reach) {
  var x = tile & 0xffff,
    y = (tile >>> 16) & 0xffff,
    c = this.mapCorners(tile),
    top = (c[0] + c[1] + c[2] + c[3]) / 4,
    list =
      this.rock() === null
        ? null
        : this.dug.floors(x + 0.5, y + 0.5, top * 0.25),
    best = NaN;

  if (list === null) list = [top];
  for (var i = 0; i < list.length; i++)
    if (
      Math.abs(list[i] - near) <= reach &&
      !(Math.abs(list[i] - near) >= Math.abs(best - near))
    )
      best = list[i];

  return Math.abs(best - top) < 0.5 ? null : Math.round(best);
};

/** The map's own corners of tile, whatever was dug there (tileCorners). */
Terrain.prototype.mapCorners = function (tile, out) {
  var a = this.getGridPointHeight(tile),
    b = this.getGridPointHeight(tile + 1),
    c = this.getGridPointHeight(tile + dy),
    d = this.getGridPointHeight(tile + dy + 1),
    m = Terrain.MAX_SLOPE;

  out = out || [0, 0, 0, 0];

  if (
    Math.abs(a - b) > m ||
    Math.abs(a - c) > m ||
    Math.abs(b - d) > m ||
    Math.abs(c - d) > m
  ) {
    var t = shapeLevel([a, b, c, d], m);

    a = t[0];
    b = t[1];
    c = t[2];
    d = t[3];
  }
  out[0] = a;
  out[1] = b;
  out[2] = c;
  out[3] = d;

  return out;
};

/**
 * Whether tile is not whole: a corner of it stands alone over a cliff and is
 * cut off it (terragen/cliffs cornerAt; view3d/solidmesh draws it so).
 */
Terrain.prototype.isCut = function (tile) {
  var seed = this.rock();

  if (seed === null || !cliffs.carved || this.standing(tile) !== null)
    return false;

  var own = this.mapCorners(tile, []),
    x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    c = [0, 0, 0, 0];

  for (var k = 0; k < 4; k++) {
    var px = x + (k & 1),
      py = y + (k >> 1),
      alone = cornerAt(seed, px, py) > 0;

    // the other three round that point, a storey under it or more
    for (var q = 0; alone && q < 4; q++)
      if (q !== 3 - k)
        alone =
          this.mapCorners(
            Terrain.convertToIndex(px - 1 + (q & 1), py - 1 + (q >> 1)),
            c,
          )[3 - q] <=
          own[k] - 4;
    if (alone) return true;
  }

  return false;
};

/**
 * How high corner k (0 x, y; 1 x + 1, y; 2 x, y + 1; 3 x + 1, y + 1) of tile
 * x, y is, the tile's own (tileCorners).
 */
var cornersOut = [0, 0, 0, 0];

Terrain.prototype.cornerHeight = function (x, y, k) {
  return this.tileCorners(Terrain.convertToIndex(x, y), cornersOut)[k];
};

Terrain.convertToIndex = function (x, y) {
  return (y << 16) ^ x;
};

Terrain.extractX = function (index) {
  return index & 0xffff;
};

Terrain.extractY = function (index) {
  return index >>> 16;
};

Terrain.dx = Terrain.convertToIndex(1, 0);
var dy = (Terrain.dy = Terrain.convertToIndex(0, 1));

Terrain.events = events;

//Terrain.prototype.events = events;

/**
 * Works out what levelling tiles would do to the ground, without doing it.
 *
 * The tiles are levelled as one, whatever shape they make: ground that is
 * not flat is brought to its highest corner going up and to its lowest
 * going down, and ground that is flat already goes a whole step up or
 * down. Every grid point around it that ends up more than a step from its
 * neighbour is dragged along, so the slopes around the levelled ground
 * stay ones the tiles can draw.
 *
 * @param tiles {number[]}
 * @param direction {number} 1 to raise, -1 to lower
 * @returns {{points: Object, tiles: number[]}|null}
 *          points: grid point -> its new height, for every point that moves
 *          tiles: every tile with a corner that moves
 *          or null when it would drag more of the land along than it may
 */
Terrain.prototype.planLevel = function (tiles, direction) {
  var corners = [],
    seenCorner = Object.create(null),
    points = Object.create(null),
    queue = [],
    count = 0,
    lo = Infinity,
    hi = -Infinity,
    target,
    x,
    y,
    p,
    z,
    h,
    hn,
    nbs,
    i,
    j;

  //the corners of tile x, y are the grid points x, y to x + 1, y + 1
  for (i = 0; i < tiles.length; i++) {
    for (j = 0; j < 4; j++) {
      x = Terrain.extractX(tiles[i]) + (j & 1);
      y = Terrain.extractY(tiles[i]) + (j >> 1);
      p = Terrain.convertToIndex(x, y);

      if (seenCorner[p] === true) continue;

      seenCorner[p] = true;
      corners.push(p);

      z = this.getGridPointHeight(p);
      lo = Math.min(lo, z);
      hi = Math.max(hi, z);
    }
  }

  if (lo === hi) target = hi + direction;
  else target = direction > 0 ? hi : lo;

  for (i = 0; i < corners.length; i++) {
    p = corners[i];

    if (this.getGridPointHeight(p) !== target) {
      points[p] = target;
      queue.push(p);
      count++;
    }
  }

  //every point that moved can leave a neighbour too far behind, which
  //then moves as little as it has to and passes it on
  while (queue.length > 0) {
    p = queue.pop();
    h = points[p];
    nbs = neighbourPoints(p);

    for (i = 0; i < nbs.length; i++) {
      hn = points[nbs[i]];

      if (hn === undefined) hn = this.getGridPointHeight(nbs[i]);

      //a step, or as steep as the ground was there: a slope or a wall
      //of Terragen's stays one
      var lim = Math.max(
        1,
        Math.abs(this.getGridPointHeight(p) - this.getGridPointHeight(nbs[i])),
      );

      if (hn < h - lim) points[nbs[i]] = h - lim;
      else if (hn > h + lim) points[nbs[i]] = h + lim;
      else continue;

      if (++count > MAX_LEVEL_POINTS) return null;

      queue.push(nbs[i]);
    }
  }

  tiles = [];

  var seen = Object.create(null),
    tile,
    n;

  for (p in points) {
    p = +p;

    for (n = 0; n < 4; n++) {
      tile = gridpointTile(p, n);

      if (seen[tile] === true) continue;

      seen[tile] = true;
      tiles.push(tile);
    }
  }

  return {
    points: points,
    tiles: tiles,
  };
};

/**
 * Carries out what Terrain#planLevel worked out. Every tile the ground
 * moves under is an override of the generated world from then on, so it
 * is cleared as well: whatever the world would have grown there - a tree
 * that shows now, or one that would once the tile is dry land or flat -
 * is gone for good.
 *
 * @param plan {Object} as Terrain#planLevel returned it
 * @param [keep] {Object} tile -> true for every tile whatever stands on is to
 *        stay standing (City#terraform)
 */
Terrain.prototype.modify = function (plan, keep) {
  var tiles = plan.tiles,
    i;

  for (i = 0; i < tiles.length; i++) {
    //what stands on a tile kept stays: the ground is cleared for good, but
    //nothing is cleared off it
    if (keep !== undefined && keep[tiles[i]] === true)
      this.clearedTiles[tiles[i]] = true;
    else if (this.clearedTiles[tiles[i]] !== true) this.clear(tiles[i]);

    //and the earth that was moved lies bare, whatever stood on it
    this.bareSince[tiles[i]] = now(this);
    touch(this, tiles[i]);
  }

  for (var p in plan.points) {
    this.gridPoints[p] = plan.points[p];
    touch(this, +p);
  }

  Events.fire(this, events.gridUpdate, {
    points: plan.points,
    tiles: tiles,
  });
};

/**
 * The ground as plan would leave it, to look at without moving it: the
 * terrain itself, but for the grid points the plan moves.
 *
 * @param plan {Object} as Terrain#planLevel returned it
 * @returns {Terrain}
 */
Terrain.prototype.after = function (plan) {
  var ground = Object.create(this);

  ground.gridPoints = Object.create(this.gridPoints);

  for (var p in plan.points) ground.gridPoints[p] = plan.points[p];

  return ground;
};

/**
 * Clears a tile for good: whatever stands or grows there goes, and the
 * world never grows anything there again - it is kept with the ground's
 * other overrides, not with whoever paid for it.
 *
 * @param tile {number}
 */
Terrain.prototype.clear = function (tile) {
  this.clearedTiles[tile] = true;
  this.bareSince[tile] = now(this);
  touch(this, tile);
  this.clearTile(tile);
};

/**
 * A tile whose tree is knocked down (City#explode): the tree the world grew
 * there gone for good, as cleared - but the ground under it the grass it
 * was, not the bare earth a bulldozer leaves.
 *
 * @param tile {number}
 */
Terrain.prototype.fell = function (tile) {
  this.clearedTiles[tile] = true;
  touch(this, tile);
  this.clearTile(tile);
};

//the game's time now, ms - 0 for a world with no clock
function now(self) {
  var time = self.world && self.world.time;

  return time ? time.now : 0;
}

//the world's clock (core/logic advance), not the game's time of day
function clock(self) {
  var world = self.world;

  return world && typeof world.clock === "number" ? world.clock : 0;
}

/**
 * Has the ground of a tile bare earth, the grass to grow back over it (as
 * #clear has it) - whatever stands there left standing: a tile of a
 * building being demolished, down (City#tileDown).
 *
 * @param tile {number}
 */
Terrain.prototype.bare = function (tile) {
  this.clearedTiles[tile] = true;
  this.bareSince[tile] = now(this);
  touch(this, tile);
};

/**
 * Has a tile being cleared - from before whatever is on it goes until a
 * bulldozer gets there (endClearing, core/works): nothing is built on it,
 * nor the ground under it moved, meanwhile. Should none ever come, it is
 * done after CLEARING_MOST.
 *
 * @param tile {number}
 */
Terrain.prototype.startClearing = function (tile) {
  this.clearing[tile] = clock(this);
};

/**
 * Every tile being cleared counted as being cleared from now (Logic#catchUp):
 * the world's clock gone on at once, the bulldozers still on their way to
 * them are not given up on.
 */
Terrain.prototype.restartClearing = function () {
  for (var tile in this.clearing) this.clearing[tile] = clock(this);
};

//what was on a tile is gone now (startClearing) - and whoever waits for
//the ground to build on it again told (clearingEnded: core/city/
//citybuildings replacing)
Terrain.prototype.endClearing = function (tile) {
  if (this.clearing[tile] === undefined) return;

  delete this.clearing[tile];
  Events.fire(this, events.clearingEnded, tile);
};

/**
 * Whether a tile is being cleared still (startClearing).
 *
 * @param tile {number}
 * @returns {boolean}
 */
Terrain.prototype.beingCleared = function (tile) {
  var since = this.clearing[tile];

  if (since === undefined) return false;
  if (clock(this) - since < CLEARING_MOST) return true;

  delete this.clearing[tile];
  return false;
};

/**
 * How long ago, of the game's time, the ground of a tile was cleared down
 * to the earth - or moved - while it still lies bare: -1 once the grass has
 * grown back over it (REGROWS), or where it never was.
 *
 * @param tile {number}
 * @returns {number} ms
 */
Terrain.prototype.bareFor = function (tile) {
  var since = this.bareSince[tile];

  if (since === undefined) return -1;

  var t = now(this) - since;

  return t < REGROWS ? Math.max(0, t) : -1;
};

/**
 * Everything that overrides the generated world: the grid points that were
 * moved, the tiles that were cleared, and when the ground of those still
 * bare was - the rest are grown over, and forgotten.
 *
 * @returns {{points: Array[], cleared: number[], bare: Array[]}}
 */
Terrain.prototype.save = function () {
  var points = [],
    cleared = [],
    bare = [],
    k;

  for (k in this.gridPoints) points.push([+k, this.gridPoints[k]]);

  for (k in this.clearedTiles) cleared.push(+k);

  for (k in this.bareSince)
    if (this.bareFor(+k) >= 0) bare.push([+k, this.bareSince[k]]);
    else delete this.bareSince[k];

  //by the tile as unsigned, as a save by region puts them back together
  //(core/persistence/regions): an object's own order, but for tiles from
  //y 32768 on, which it keeps in the order they came
  points.sort(firstByTile);
  cleared.sort(function (a, b) {
    return (a >>> 0) - (b >>> 0);
  });
  bare.sort(firstByTile);

  return {
    points: points,
    cleared: cleared,
    bare: bare,
    //what was dug, in its order (terragen/solid rows) - none, nothing: a
    //save from before it was kept reads the same
    dug: this.dug.strokes.length > 0 ? this.dug.rows() : undefined,
  };
};

function firstByTile(a, b) {
  return (a[0] >>> 0) - (b[0] >>> 0);
}

//the ground of a tile changed: its region is saved again (Logic#touch)
function touch(self, tile) {
  var world = self.world;

  if (world && world.touch !== undefined) world.touch(tile);
}

/**
 * Puts the ground back the way Terrain#save left it. Nothing is drawn yet
 * when a save is opened, so only whoever keeps track of what grows where
 * hears about it.
 *
 * @param data {{points: Array[], cleared: number[], bare: Array[]}} - a save
 *        from before the bare ground was kept has every tile grown over
 */
Terrain.prototype.load = function (data) {
  var points = data.points || [],
    cleared = data.cleared || [],
    bare = data.bare || [],
    i;

  for (i = 0; i < points.length; i++) {
    this.gridPoints[points[i][0]] = points[i][1];
    touch(this, points[i][0]);
  }

  for (i = 0; i < bare.length; i++) {
    this.bareSince[bare[i][0]] = bare[i][1];
    touch(this, bare[i][0]);
  }

  for (i = 0; data.dug && i < data.dug.length; i++) {
    this.dug.put(data.dug[i]);
    touch(this, tileOf(data.dug[i]));
  }

  for (i = 0; i < cleared.length; i++) {
    this.clearedTiles[cleared[i]] = true;
    this.clearTile(cleared[i]);
    touch(this, cleared[i]);
  }
};

/**
 * Digs along a stroke - a ball of radius r, from one place (x, y, z; tiles)
 * to another - or, heap true, heaps earth up, by the ground's own rules
 * (docs/view.md): on the open ground the map's grid points go down or up,
 * whole steps, as shaped (modify); under it a hollow (Dug hollow). Where a
 * free stroke of an older save is, one more of those. False, and nothing
 * done, where something built is in the way or there is nothing to move.
 */
Terrain.prototype.dig = function (from, to, r, heap) {
  var x0 = Math.floor(Math.min(from[0], to[0]) - r) - 1,
    x1 = Math.ceil(Math.max(from[0], to[0]) + r) + 1,
    y0 = Math.floor(Math.min(from[1], to[1]) - r) - 1,
    y1 = Math.ceil(Math.max(from[1], to[1]) + r) + 1,
    buildings = this.world && this.world.buildingService,
    stroke = new Dug().add(from, to, r, heap),
    free = this.dug.freeAt(from) || this.dug.freeAt(to),
    tiles = [],
    c = [0, 0, 0, 0],
    x,
    y,
    i;

  if (this.rock() === null || x0 < 0 || y0 < 0 || x1 > 0xffff || y1 > 0xffff)
    return false;

  if (!free && !this.under(stroke)) {
    var plan = this.planDig(stroke, x0, y0, x1, y1);

    if (plan === null) return false;
    for (i = 0; buildings && i < plan.tiles.length; i++)
      if (buildings.get(plan.tiles[i]) !== null) return false;
    this.modify(plan);
    // (not kept: the map has it; whoever follows the water is told)
    Events.fire(this, events.dug, { stroke: stroke, tiles: plan.tiles });

    return true;
  }

  for (y = y0; y <= y1; y++)
    for (x = x0; x <= x1; x++) {
      i = Terrain.convertToIndex(x, y);
      this.tileCorners(i, c);

      var top = ((c[0] + c[1] + c[2] + c[3]) / 4) * 0.25;

      if (
        buildings &&
        buildings.get(i) !== null &&
        off(stroke, x + 0.5, y + 0.5, top) < 1.2
      )
        return false;
      if (off(stroke, x + 0.5, y + 0.5, top) < 1.5) tiles.push(i);
    }

  if (free) this.dug.add(from, to, r, heap);
  else stroke = this.dug.hollow(from, to, r, heap);
  //deep under it nothing of the ground's changed, but its chunk is drawn
  if (tiles.length === 0)
    tiles.push(
      Terrain.convertToIndex(Math.floor(from[0]), Math.floor(from[1])),
      Terrain.convertToIndex(Math.floor(to[0]), Math.floor(to[1])),
    );
  touch(this, Terrain.convertToIndex(Math.floor(from[0]), Math.floor(from[1])));
  Events.fire(this, events.dug, { stroke: stroke, tiles: tiles });

  return true;
};

/**
 * Whether rock is left over a stroke on any tile it digs (heaping, on those
 * it goes over): a cliff dug into from its foot is hollowed out, not taken
 * down. A slope beside it is none, the steepest there is (45 degrees both
 * ways) rises OVER more than the ball does a tile.
 */
Terrain.prototype.under = function (s) {
  var wide = s.heap ? 0.75 : Math.max(s.r, 0.75),
    c = [0, 0, 0, 0],
    x0 = Math.floor(Math.min(s.ax, s.bx) - wide),
    x1 = Math.floor(Math.max(s.ax, s.bx) + wide),
    y1 = Math.floor(Math.max(s.ay, s.by) + wide);

  for (var y = Math.floor(Math.min(s.ay, s.by) - wide); y <= y1; y++)
    for (var x = x0; x <= x1; x++) {
      var a = along(s, x + 0.5, y + 0.5);

      if (a.d >= wide) continue;
      this.mapCorners(Terrain.convertToIndex(x, y), c);
      if (
        (c[0] + c[1] + c[2] + c[3]) / 16 - (a.hi + s.r) >=
        CRUST + OVER * Math.max(0, a.d - 0.71)
      )
        return true;
    }

  return false;
};

var OVER = 0.42;

/**
 * The grid points a stroke on the open ground moves, as #modify takes them,
 * or null: each to the ball's underside (heaping, its top) over it, but none
 * left more than a slope past all four beside it (terragen/shape
 * clampNeedles).
 */
Terrain.prototype.planDig = function (s, x0, y0, x1, y1) {
  var self = this,
    way = s.heap ? 1 : -1,
    points = Object.create(null),
    seen = Object.create(null),
    tiles = [],
    p,
    q;

  function high(p) {
    return points[p] !== undefined ? points[p] : self.getGridPointHeight(p);
  }

  for (var y = y0; y <= y1; y++)
    for (var x = x0; x <= x1; x++) {
      var a = along(s, x, y);

      if (a.d >= Math.max(s.r, 0.75)) continue;

      // a little of it goes at its rim too
      var z =
          (way > 0 ? a.hi : a.lo) +
          way * Math.sqrt(Math.max(0.0625, s.r * s.r - a.d * a.d)),
        h = Math.round(z * 4);

      p = Terrain.convertToIndex(x, y);
      if ((h - this.getGridPointHeight(p)) * way > 0) points[p] = h;
    }

  for (p in points) {
    var near = neighbourPoints(+p).map(high),
      most = Terrain.MAX_SLOPE;

    points[p] =
      way > 0
        ? Math.min(points[p], Math.max.apply(null, near) + most)
        : Math.max(points[p], Math.min.apply(null, near) - most);
    if (points[p] === this.getGridPointHeight(+p)) delete points[p];
  }
  for (p in points)
    for (q = 0; q < 4; q++) {
      var tile = gridpointTile(+p, q);

      if (seen[tile] === true) continue;
      seen[tile] = true;
      tiles.push(tile);
    }

  return tiles.length > 0 ? { points: points, tiles: tiles } : null;
};

/** A spring at x, y, z (tiles): water comes up there (view/water.js). */
Terrain.prototype.spring = function (at, rate) {
  var stroke = this.dug.spring(at, rate),
    tile = Terrain.convertToIndex(Math.floor(at[0]), Math.floor(at[1]));

  touch(this, tile);
  Events.fire(this, events.dug, { stroke: stroke, tiles: [tile] });
};

/**
 * What a saved row of what was dug (terragen/solid rows) is kept with: the
 * tile it starts on.
 */
export function tileOf(row) {
  return Terrain.convertToIndex(Math.floor(row[2]), Math.floor(row[3]));
}

/**
 * Something put up on sx by sy tiles of what was dug, `level` steps up: do
 * puts it there on level ground, and has its bed made under it once it
 * stands (its surface's shape). False, and nothing done, where there is no
 * such ground.
 *
 * @param put {function()} Whether it stands: its surface, or null
 */
Terrain.prototype.raise = function (tile, sx, sy, level, put) {
  var x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    was = this.aims,
    aims = new Map(),
    tiles = [],
    surface = null;

  for (var j = 0; j < sy; j++)
    for (var i = 0; i < sx; i++) {
      var t = Terrain.convertToIndex(x + i, y + j),
        there = this.levelAt(t, level, BED_REACH);

      if (there === null || isNaN(there)) return false;
      aims.set(t, [level, level, level, level]);
      tiles.push(t);
    }
  this.aims = aims;
  try {
    surface = put();
  } finally {
    this.aims = was;
  }
  if (!Array.isArray(surface)) return true;

  var stroke = this.dug.bed(x, y, sx, sy, surface);

  touch(this, tile);
  Events.fire(this, events.dug, { stroke: stroke, tiles: tiles });

  return true;
};

Terrain.prototype.getAreaGrid = function (x0, y0, w, l) {
  var result = [];

  var x1 = x0 + w;
  var y1 = y0 + l;

  for (var x = x0; x <= x1; x++) {
    for (var y = y0; y <= y1; y++) {
      result.push(this.getGridPointHeight(x, y));
    }
  }

  return result;
};

Terrain.prototype.getTerrainTypes = function (x0, y0, w, l) {
  var result = [];

  var x1 = x0 + w;
  var y1 = y0 + l;

  for (var x = x0; x < x1; x++) {
    for (var y = y0; y < y1; y++) {
      result.push(this.getTerrainType(x, y));
    }
  }

  return result;
};

Terrain.prototype.getGridPointHeight = function (indexOrX, y) {
  var index = indexOrX;
  var x = indexOrX;

  if (arguments.length === 2) index = (y << 16) ^ x;

  var gp = this.gridPoints[index];

  //where the ground was not shaped, as the noise has it
  if (gp === undefined) gp = noiseHeight(index);

  return gp;
};

/**
 * How high grid point x, y is for a look over a wide area (a map): as
 * shaped where it was, else the noise's - or, on Terragen's ground, the
 * Earth's unshaped height (terragen/ground roughHeight), with no block of
 * it worked out or pushed out of the kept ones for it.
 */
Terrain.prototype.getRoughHeight = function (x, y) {
  var gp = this.gridPoints[(y << 16) ^ x];

  if (gp !== undefined) return gp;
  if (ground !== null) return ground.roughHeight(x, y);

  return noiseHeight((y << 16) ^ x);
};

Terrain.prototype.getHeight = function (x, y) {
  var subx = x % (x | 0);
  var suby = y % (y | 0);

  //normalize the values, because
  //interpolation is done for 0 - 1 interval
  //subx += 0.5;
  //suby += 0.5;

  //bilinear interpolation
  var t = this.tileCorners(Terrain.convertToIndex(x | 0, y | 0), cornersOut),
    x00 = t[0],
    x01 = t[1],
    x10 = t[2],
    x11 = t[3],
    i1 = x00 * (1 - subx) + x01 * subx,
    i2 = x10 * (1 - subx) + x11 * subx;

  return i1 * suby + i2 * (1 - suby);
};

Terrain.prototype.getTerrainType = function (idxOrX, y) {
  var idx, a, b, c, d;

  if (idxOrX === undefined) throw "first argument is mandatory";

  if (arguments.length === 2) idx = Terrain.convertToIndex(idxOrX, y);
  else idx = idxOrX;

  this.tileCorners(idx, cornersOut);
  a = cornersOut[0];
  b = cornersOut[1];
  c = cornersOut[2];
  d = cornersOut[3];

  if (a <= 0 && b <= 0 && c <= 0 && d <= 0) return TerrainType.water;
  else if (a <= 0 || b <= 0 || c <= 0 || d <= 0) return TerrainType.shore;
  else return TerrainType.grass;
};

//TODO slopeId could be int where each gridPoint height is stored in two bits
//TODO: If each point z pos would be relative to lowest point, instead of x0-y0 point, then each point could be described in 0-2 int.
/*Terrain.prototype.calcSlopeId = function (idx, y) {
        var x = idx;
        if (arguments.length === 1) {
            x = Terrain.extractX(idx);
            y = Terrain.extractY(idx);
        }
        var terrainType = this.getTerrainType(x, y);

        if (terrainType === TerrainType.water) return 2222;

        var z0 = this.getGridPointHeight(x, y),
            z1 = this.getGridPointHeight(x + 1, y),
            z2 = this.getGridPointHeight(x, y + 1),
            z3 = this.getGridPointHeight(x + 1, y + 1);

        return 2000 + (z1 - z0 + 2) * 100 + (z2 - z0 + 2) * 10 + (z3 - z0 + 2);
    };
    */

Terrain.prototype.tileSlope = function (tile) {
  //slope id is calculated from tile point heights relative to lowest.

  var t = this.tileCorners(tile, cornersOut),
    z0 = t[0],
    z1 = t[1],
    z2 = t[2],
    z3 = t[3];

  var baseZ = Math.min(z0, z1, z2, z3);
  z0 -= baseZ;
  z1 -= baseZ;
  z2 -= baseZ;
  z3 -= baseZ;

  return (z3 << 24) ^ (z2 << 16) ^ (z1 << 8) ^ z0;
};

Terrain.prototype.tilePoints = function (tile) {
  var t = this.tileCorners(tile, cornersOut),
    z0 = t[0],
    z1 = t[1],
    z2 = t[2],
    z3 = t[3];

  //height is 0-255 (8 bits);
  //0-7 bits: x y height
  //8-15 bits: x+1 y height
  //16-23 bits: x y+1 height
  //24-32 bits: x+1 y+1 height
  return (z3 << 24) ^ (z2 << 16) ^ (z1 << 8) ^ z0;
};

Terrain.prototype.resourceDistribution = function (x, y) {
  if (stoneDistribution(x, y)) return DepositCode.stone;
  else if (ironDistribution(x, y)) return DepositCode.iron;
  else if (oilDistribution(x, y)) return DepositCode.oil;
  else return null;
};

Terrain.prototype.getResource = function (idxOrX, y) {
  var x;

  if (arguments.length === 1) {
    x = Terrain.extractX(idxOrX);
    y = Terrain.extractY(idxOrX);
  } else x = idxOrX;

  if (!isSlope(this.tileSlope(Terrain.convertToIndex(x, y)))) {
    var r = this.resourceDistribution(x, y);

    //oil is the one that lies offshore; everything else is on land
    if (
      r === DepositCode.oil &&
      this.getTerrainType(x, y) === TerrainType.water
    ) {
      return DepositCode.oil;
    } else if (
      r !== null &&
      r !== DepositCode.oil &&
      this.getTerrainType(x, y) !== TerrainType.water
    ) {
      return r;
    }
  }
  return null;
};

Terrain.prototype.clearTile = function (idx) {
  Events.fire(this, events.tileCleared, idx);
};

Terrain.isSlope = isSlope;
Terrain.isSlopeSmooth = isSlopeSmooth;
Terrain.min = min;
Terrain.max = max;
Terrain.contains = contains;

export default Terrain;
