//TODO cache terrain Z values

import namespace from "./namespace.js";
import DepositCode from "./depositcode";
import TerrainType from "./terraintype";
import Events from "shared/events";
import Simplex from "./seeded-simplex";
import { shapeLevelInto } from "ground/shape";
import { cornerAt } from "terragen/cliffs";
import Climate from "./climate";
import Hollows from "./hollows";
import { Ground } from "ground";
//var TileIterator = require("./tileiterator");

namespace("Isometrica.Core").Terrain = Terrain;

var events = {
  tileCleared: 0,
  gridUpdate: 1,
  //what was on a tile being cleared is gone (endClearing): the tile
  clearingEnded: 2,
  //hollows were dug, filled or their floors moved (reshape): {tiles}
  hollowed: 3,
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
// @hot a grid point of the noise's ground not in the window kept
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
//every one of those asks was most of what a turn took. This is only ever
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

// @hot every grid point anything reads where the ground was not shaped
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

//the generator's height at a grid point: what a world's ground is shaped over
function generated(x, y) {
  return noiseHeight((y << 16) ^ x);
}

//levelling one tile can pull a whole hillside along with it, and past this
//many grid points it is not a tile being levelled any more
var MAX_LEVEL_TILES = 4096,
  //how many moves are one plan, and how many steps one of them goes
  MAX_MOVES = 64,
  MAX_STEPS = 256;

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
  return (idx - (n & 1) - ((n >> 1) & 1) * dy) | 0;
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
 * @param [base] {function(number, number): number} the height of a grid point
 *        nobody shaped, instead of the generator's (tests, a bench)
 * @constructor
 */
function Terrain(world, base) {
  this.world = world;
  //every edit of the ground (packages/ground): grid points moved; corners a tile
  //has for its own, whatever those are - shaped without its neighbours, or by
  //a cliff; how a tile leans by a wall made by hand (core/scree); what is dug
  this.store = new Ground(base || generated, { slope: Terrain.MAX_SLOPE });
  //the tiles shaping the ground left empty
  this.clearedTiles = Object.create(null);
  //and when, of the game's time, the ground of each was last cleared or
  //moved, for as long as it lies bare (REGROWS)
  this.bareSince = Object.create(null);
  //the tiles being cleared, and since when, real time (startClearing) -
  //not kept: the bulldozers' save puts them back (core/works load)
  this.clearing = Object.create(null);
  //the caves and tunnels under it: more floors over a tile (cellOf)
  this.hollows = new Hollows(Terrain, this.store);
  //anyBare: how many more asks go tile by tile before the names are counted
  this.bareAsks = 0;
}

Terrain.REGROWS = REGROWS;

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
 * The seed of the rock the cliffs are cut out of (terragen/cliffs) - null on
 * the noise's ground, which has none.
 */
Terrain.prototype.rock = function () {
  return ground === null || ground.seed === undefined ? null : ground.seed;
};

//how many steps a tile's edge may rise before the ground breaks into a
//wall (ground/shape). A step of the map is a quarter of a tile: four are 45
//degrees, more is a cliff, all of the break a wall
Terrain.MAX_SLOPE = 4;

/**
 * A tile's own four corners - x, y; x + 1, y; x, y + 1; x + 1, y + 1 -
 * into out: those it has for its own (own), else its grid points, unless an
 * edge rises more than MAX_SLOPE, where the tile keeps to one side of the break and the rest is a wall
 * between it and its neighbour (ground/shape shapeLevel).
 *
 * @param tile {number}
 * @param [out] {number[]}
 * @returns {number[]}
 */
// @hot every tile anything reads the corners of, into the caller's out
Terrain.prototype.tileCorners = function (tile, out) {
  // cold: a cell under the ground, a tunnel's floor, which few tiles have
  if (tile !== (tile | 0) && Terrain.floorOf(tile) !== 0)
    return hollowCorners(this, tile, out);

  // alloc: only for a caller that hands no out in
  out = out || [0, 0, 0, 0];

  return this.store.ownAt(tile & 0xffff, tile >>> 16, out)
    ? out
    : gridCorners(this, tile, out);
};

/**
 * The corners a tile is drawn at when they are its own, its lean with them, or
 * null: the grid points'.
 */
Terrain.prototype.ownCorners = function (tile) {
  if (!this.hasOwn()) return null;

  var out = [0, 0, 0, 0];

  return this.store.ownAt(tile & 0xffff, tile >>> 16, out) ? out : null;
};

/**
 * ownCorners into out, nothing made: whether tile has corners of its own.
 */
// @hot every tile a chunk's ground, trees and stones are read at
Terrain.prototype.ownInto = function (tile, out) {
  return this.hasOwn() && this.store.ownAt(tile & 0xffff, tile >>> 16, out);
};

/** Whether any tile has (ownCorners). */
// @hot every tile a chunk's ground, trees and stones are read at
Terrain.prototype.hasOwn = function () {
  return this.store.own.keys > 0 || this.store.lean.keys > 0;
};

/** Whether the ground is shaped anywhere (dug or not). */
Terrain.prototype.isShaped = function () {
  return this.store.points.keys > 0 || this.hasOwn();
};

/** How much each corner of a tile leans, or null. */
Terrain.prototype.leanOf = function (tile) {
  var out = [0, 0, 0, 0];

  return this.store.lean.read(tile >>> 0, out) > 0 ? out : null;
};

/** How high a grid point was shaped to be, or undefined: nobody did. */
Terrain.prototype.shapedHeight = function (index) {
  var points = this.store.points;

  return points.keys > 0 && points.read(index >>> 0, point) > 0
    ? point[0]
    : undefined;
};

/** The grid points that were. */
Terrain.prototype.shapedPoints = function () {
  return this.store.points.list().map(Terrain.tileOf);
};

/**
 * The ground with no lean to it: what a plan goes by, and what is built, which
 * takes the lean away (straighten).
 */
Terrain.prototype.plain = function () {
  return this.store.lean.keys === 0 ? this : over(this, this.store.plain());
};

/** The ground as the generator has it, nothing done to it. */
Terrain.prototype.untouched = function () {
  return over(this, new Ground(this.store.base, { slope: Terrain.MAX_SLOPE }));
};

//this terrain with another ground, itself untouched
function over(self, store) {
  var ground = Object.create(self);

  ground.store = store;

  return ground;
}

/** A tile's corners with no lean to them (tileCorners). */
Terrain.prototype.plainCorners = function (tile, out) {
  var store = this.store;

  if (store.lean.keys === 0 || Terrain.isUnder(tile))
    return this.tileCorners(tile, out);

  out = out || [0, 0, 0, 0];

  return store.own.read(tile >>> 0, out) > 0
    ? out
    : gridCorners(this, tile, out);
};

//a tile's corners by the grid points
// @hot every tile anything reads the corners of
function gridCorners(self, tile, out) {
  var a = self.getGridPointHeight(tile),
    b = self.getGridPointHeight(tile + 1),
    c = self.getGridPointHeight(tile + dy),
    d = self.getGridPointHeight(tile + dy + 1),
    m = Terrain.MAX_SLOPE;

  if (
    Math.abs(a - b) > m ||
    Math.abs(a - c) > m ||
    Math.abs(b - d) > m ||
    Math.abs(c - d) > m
  ) {
    broke[0] = a;
    broke[1] = b;
    broke[2] = c;
    broke[3] = d;

    return shapeLevelInto(broke, m, out);
  }
  out[0] = a;
  out[1] = b;
  out[2] = c;
  out[3] = d;

  return out;
}

//gridCorners' own: the grid points of a tile the ground breaks on
var broke = [0, 0, 0, 0];

/**
 * Whether tile is not whole: a corner of it stands alone over a cliff and is
 * cut off it (terragen/cliffs cornerAt; ground/mesh draws it so).
 */
Terrain.prototype.isCut = function (tile) {
  if (Terrain.isUnder(tile)) return false;

  var seed = this.rock();

  //(one with corners of its own is drawn whole)
  if (seed === null || this.ownInto(tile, ownOut)) return false;

  var own = this.tileCorners(tile, []),
    x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    c = [0, 0, 0, 0];

  for (var k = 0; k < 4; k++) {
    var px = x + (k & 1),
      py = y + (k >> 1),
      alone = cornerAt(seed, px, py) > 0 && !ownsRound(this, px, py);

    // the other three round that point, a storey under it or more
    for (var q = 0; alone && q < 4; q++)
      if (q !== 3 - k)
        alone =
          this.tileCorners(
            Terrain.convertToIndex(px - 1 + (q & 1), py - 1 + (q >> 1)),
            c,
          )[3 - q] <=
          own[k] - 4;
    if (alone) return true;
  }

  return false;
};

//whether a tile round grid point x, y has corners of its own: the cliffs
//stand straight there (ground/mesh)
function ownsRound(self, x, y) {
  if (!self.hasOwn()) return false;
  for (var q = 0; q < 4; q++)
    if (
      self.ownInto(
        Terrain.convertToIndex(x - 1 + (q & 1), y - 1 + (q >> 1)),
        ownOut,
      )
    )
      return true;

  return false;
}

/**
 * How high corner k (0 x, y; 1 x + 1, y; 2 x, y + 1; 3 x + 1, y + 1) of tile
 * x, y is, the tile's own (tileCorners).
 */
var cornersOut = [0, 0, 0, 0],
  //ownInto's, where only whether there are any is asked
  ownOut = [0, 0, 0, 0],
  point = [0];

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

/**
 * A cell is a floor over a tile: the tile and the floor's name, 0 the ground
 * on top - so a tile is a cell as it is - over 0 a hollow's (core/hollows).
 * Made here and stepped by #step alone: past row 32767 tile + dy is another
 * number for the same tile, as tile >>> 0 is, and neither is a floor.
 */
var FLOORS = 4294967296,
  FIRST = 16;

Terrain.cellOf = function (tile, floor) {
  return (tile | 0) + floor * FLOORS;
};

/** The tile a cell is over, the ground on top of it. */
Terrain.tileOf = function (cell) {
  return cell | 0;
};

/** The name of a cell's floor. */
Terrain.floorOf = function (cell) {
  var name = Math.round((cell - (cell | 0)) / FLOORS);

  return name < FIRST ? 0 : name;
};

/** Whether a cell is a hollow's floor. */
Terrain.isUnder = function (cell) {
  return cell !== (cell | 0) && Terrain.floorOf(cell) !== 0;
};

//over a tile's sides, -x, -y, +x, +y (core/roadrules SIDE_OF)
var OVER = [-1, -65536, 1, 65536];

/** The cell of the same name over a side, 0..3 for -x, -y, +x, +y. */
Terrain.step = function (cell, side) {
  var next = ((cell | 0) + OVER[side]) | 0;

  return cell === (cell | 0)
    ? next
    : Terrain.cellOf(next, Terrain.floorOf(cell));
};

/** The cell of the same name dx, dy tiles off. */
Terrain.off = function (cell, dx, dy) {
  var next = ((cell | 0) + dx + dy * 65536) | 0;

  return cell === (cell | 0)
    ? next
    : Terrain.cellOf(next, Terrain.floorOf(cell));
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
 * down. The ground round it stays where it is until a tile's edge would
 * rise more than MAX_SLOPE: then it comes after it, as on a rope - from tile
 * to tile where they are drawn joined, over a wall only once it is past the
 * other side. sharp: nothing
 * comes after the tiles.
 *
 * All of it goes by the corners the tiles are drawn at (tileCorners); what
 * the grid points cannot say a tile gets for its own (settle).
 *
 * @param tiles {number[]}
 * @param direction {number} 1 to raise, -1 to lower
 * @param [how] {{steps: number, corner: number, sharp: boolean}}
 *        so many steps at once (1), levelling the first of them; corner
 *        (0..3): only that one of the first tile; sharp: the tiles alone
 * @returns {{points: Object, own: Object, tiles: number[]}|null}
 *          points: grid point -> its new height, for every point that moves
 *          own: tile -> the corners it has for its own from then on, or null
 *          for one that gives them up
 *          tiles: every tile that moves
 *          or null when it would drag more of the land along than it may, or
 *          further than there is
 */
Terrain.prototype.planLevel = function (tiles, direction, how) {
  var self = this.plain(),
    by = direction * Math.max(1, (how && how.steps) || 1),
    corner = how && how.corner >= 0 ? how.corner : -1,
    sharp = !!how && how.sharp === true,
    m = Terrain.MAX_SLOPE,
    //tile -> its corners as they are, and as they will be
    was = new Map(),
    will = new Map(),
    //the corners that moved, each with what is joined to it still to follow:
    //tile, corner
    queue = [],
    target = 0;

  function before(tile) {
    var c = was.get(tile);

    if (c === undefined)
      was.set(tile, (c = self.tileCorners(tile, [0, 0, 0, 0])));

    return c;
  }

  function put(tile, k, h) {
    var c = will.get(tile);

    if (c === undefined) will.set(tile, (c = before(tile).slice()));
    if (c[k] === h) return;
    c[k] = h;
    if (!sharp) queue.push(tile, k);
  }

  // only ever further the way it goes: two joined corners pulled by
  // different ways settle at the further
  function pulled(tile, k, h) {
    var c = will.get(tile) || before(tile);

    if (by > 0 ? h > c[k] : h < c[k]) put(tile, k, h);
  }

  if (corner !== -1 && sharp)
    cornerMoved(before(tiles[0] | 0), corner, by).forEach(function (h, k) {
      put(tiles[0] | 0, k, h);
    });
  else if (corner !== -1)
    put(tiles[0] | 0, corner, before(tiles[0] | 0)[corner] + by);
  else {
    target = levelOf(tiles, before, by);
    for (var i = 0; i < tiles.length; i++)
      for (var j = 0; j < 4; j++) put(tiles[i] | 0, j, target);
  }

  for (var q = 0; q < queue.length; q += 2) {
    var tile = queue[q],
      k = queue[q + 1],
      own = will.get(tile),
      h = own[k],
      at = before(tile)[k],
      x = Terrain.extractX(tile) + (k & 1),
      y = Terrain.extractY(tile) + (k >> 1),
      n;

    if (will.size > MAX_LEVEL_TILES) return null;
    //the tiles joined to it there, and those over a wall it has got past
    for (n = 0; n < 4; n++) {
      var tx = x - (n & 1),
        ty = y - (n >> 1);

      if (tx < 0 || ty < 0 || tx > 0xffff || ty > 0xffff) continue;

      var next = Terrain.convertToIndex(tx, ty);

      if (next !== tile && (before(next)[n] - at) * by >= 0) pulled(next, n, h);
    }
    //and the corners either side of it
    for (n = 1; n < 3; n++) {
      var hn = own[k ^ n];

      if (by > 0) pulled(tile, k ^ n, Math.max(hn, h - m));
      else pulled(tile, k ^ n, Math.min(hn, h + m));
    }
  }

  if (will.size > MAX_LEVEL_TILES) return null;

  return settle(self, was, will, this);
};

//where tiles come to, levelled as one and moved `by` steps, the levelling
//the first of them: up from their highest corner, down from their lowest
function levelOf(tiles, cornersOf, by) {
  var lo = Infinity,
    hi = -Infinity;

  for (var i = 0; i < tiles.length; i++) {
    var c = cornersOf(tiles[i] | 0);

    lo = Math.min(lo, c[0], c[1], c[2], c[3]);
    hi = Math.max(hi, c[0], c[1], c[2], c[3]);
  }
  if (lo === hi) return hi + by;

  return by > 0 ? hi + by - 1 : lo + by + 1;
}

//a tile's corners with corner k moved `by` steps, the others after it as far
//as MAX_SLOPE has them
function cornerMoved(corners, k, by) {
  var c = corners.slice(),
    m = Terrain.MAX_SLOPE,
    to = (c[k] += by);

  function pull(q, h) {
    c[q] = Math.max(h - m, Math.min(h + m, c[q]));
  }

  pull(k ^ 1, to);
  pull(k ^ 2, to);
  pull(3 - k, c[k ^ 1]);
  pull(3 - k, c[k ^ 2]);

  return c;
}

//A plan of tiles' corners as they were and will be: a grid point all the
//tiles round it come to be at goes there; a tile the grid points then have
//otherwise than it will be - or than it was, untouched - has its corners for
//its own, and one they have right none.
//ground: the terrain itself, whose lean by what moves is let go
function settle(self, was, will, ground) {
  var points = Object.create(null),
    own = Object.create(null),
    tiles = [],
    seen = new Set(),
    look = new Set(),
    grid = [0, 0, 0, 0],
    far = false,
    n;

  //past what is kept of a height
  function tooFar(h) {
    return Math.abs(h) > self.store.most;
  }

  function drawn(tile) {
    var c = will.get(tile) || was.get(tile);

    if (c === undefined)
      was.set(tile, (c = self.tileCorners(tile, [0, 0, 0, 0])));

    return c;
  }

  will.forEach(function (c, tile) {
    if (same(c, was.get(tile))) return;
    far = far || c.some(tooFar);
    tiles.push(tile);
    look.add(tile);
    for (var k = 0; k < 4; k++) {
      var x = Terrain.extractX(tile) + (k & 1),
        y = Terrain.extractY(tile) + (k >> 1),
        p = Terrain.convertToIndex(x, y),
        all = x > 0 && y > 0 && x <= 0xffff && y <= 0xffff;

      if (seen.has(p)) continue;
      seen.add(p);
      for (n = 0; all && n < 4; n++)
        all = drawn(gridpointTile(p, n))[n] === c[k];
      if (!all || self.getGridPointHeight(p) === c[k]) continue;
      points[p] = c[k];
      for (n = 0; n < 4; n++) look.add(gridpointTile(p, n));
    }
  });

  if (far) return null;

  var moved = self.after({ points: points });

  look.forEach(function (tile) {
    var c = drawn(tile),
      had = self.ownCorners(tile);

    if (same(c, gridCorners(moved, tile, grid))) {
      if (had !== null) own[tile] = null;
    } else if (had === null || !same(c, had)) own[tile] = c.slice();
  });

  return { points: points, own: own, tiles: tiles, lean: letGo(ground, tiles) };
}

//the lean at every corner of tiles gone, those beside them too, as a plan has
//it: tile -> what is left of it, or null. level: of those beside only what is
//as high there: the brow of a wall over them is not theirs
function letGo(self, tiles, level) {
  var out = Object.create(null),
    plain = self.plain(),
    c = [0, 0, 0, 0],
    d = [0, 0, 0, 0];

  if (self.store.lean.keys === 0) return out;
  tiles.forEach(function (tile) {
    if (level) plain.tileCorners(tile, c);
    for (var k = 0; k < 4; k++)
      for (var n = 0; n < 4; n++) {
        var next = gridpointTile((tile + (k & 1) + (k >> 1) * dy) | 0, n),
          had = out[next] === undefined ? self.leanOf(next) : out[next];

        if (!had || had[n] === 0) continue;
        if (level && plain.tileCorners(next, d)[n] !== c[k]) continue;
        had = had.slice();
        had[n] = 0;
        out[next] = had.some(Boolean) ? had : null;
      }
  });

  return out;
}

function same(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

/**
 * Several moves of tiles one after another as one plan (as #planLevel's):
 * what a player pulled before saying it is so.
 *
 * @param tiles {number[]}
 * @param moves {{by: number, corner: number, sharp: boolean}[]} by: whole
 *        steps, up or down; the rest as #planLevel's how
 * @param [held] {Set} tiles that stay as they are, the ground torn off
 *        them and gone on past them
 * @returns {?Object} null: too much ground, or no such moves (they come from
 *        a player's page)
 */
Terrain.prototype.planMoves = function (tiles, moves, held) {
  var self = this.plain(),
    ground = self,
    was = new Map(),
    will = new Map(),
    moved = new Set();

  if (!Array.isArray(moves) || moves.length > MAX_MOVES) return null;

  for (var i = 0; i < moves.length; i++) {
    if (
      !moves[i] ||
      !Number.isInteger(moves[i].by) ||
      Math.abs(moves[i].by) > MAX_STEPS
    )
      return null;

    var plan = ground.planLevel(tiles, moves[i].by < 0 ? -1 : 1, {
      steps: Math.abs(moves[i].by),
      corner: [0, 1, 2, 3].indexOf(moves[i].corner),
      sharp: moves[i].sharp,
    });

    if (plan === null) return null;
    ground = ground.after(plan);
    plan.tiles.forEach(moved.add, moved);
  }
  moved.forEach(function (tile) {
    if (held && held.has(tile)) return;
    was.set(tile, self.tileCorners(tile, [0, 0, 0, 0]));
    will.set(tile, ground.tileCorners(tile, [0, 0, 0, 0]));
  });

  return settle(self, was, will, this);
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
 *        stay standing (core/shaping)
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

  var changed = this.store.apply(plan);

  for (i = 0; i < changed.length; i++) touch(this, changed[i]);
  this.hollows.reread();

  //(those that stay as they are but by corners of their own, too: what is
  //drawn of them may be of another make)
  Events.fire(this, events.gridUpdate, {
    points: plan.points,
    tiles: Array.from(new Set(tiles.concat(changed))),
  });
};

/**
 * Has the ground under tiles without its lean: something is built there, on
 * the ground as it was pulled (core/surface).
 */
Terrain.prototype.straighten = function (tiles) {
  var lean = letGo(this, tiles, true);

  if (Object.keys(lean).length > 0)
    this.modify({ points: {}, own: {}, tiles: [], lean: lean });
};

/**
 * The ground as plan would leave it, to look at without moving it: the
 * terrain itself, but for the grid points the plan moves.
 *
 * @param plan {Object} as Terrain#planLevel returned it
 * @returns {Terrain}
 */
Terrain.prototype.after = function (plan) {
  return over(this, this.store.after(plan));
};

/**
 * Clears a tile for good: whatever stands or grows there goes, and the
 * world never grows anything there again - it is kept with the ground's
 * other overrides, not with whoever paid for it.
 *
 * @param tile {number}
 */
Terrain.prototype.clear = function (tile) {
  //(nothing grows in a hollow: what was built there goes, no more)
  if (!Terrain.isUnder(tile)) {
    this.clearedTiles[tile] = true;
    this.bareSince[tile] = now(this);
  }
  touch(this, tile);
  this.clearTile(tile);
};

/**
 * A tile whose tree is knocked down (core/blast): the tree the world grew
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
 * building being demolished, down (core/clearing tileDown).
 *
 * @param tile {number}
 */
Terrain.prototype.bare = function (tile) {
  if (Terrain.isUnder(tile)) return;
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
//the ground to build on it again told (clearingEnded:
//core/sites settle)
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

//past how many bare tiles anyBare asks tile by tile, and for how many asks
var BARE_NAMES = 4096,
  BARE_ASKS = 64;

/**
 * Whether any tile of x0..x1, y0..y1 lies bare or lately did (bareSince).
 * Past row 32767 a tile is no index of an object but a name, a string made at
 * every ask: there the names kept are gone through instead, while they are
 * few. Once a chunk looked over; the names listed are the one thing made.
 */
Terrain.prototype.anyBare = function (x0, y0, x1, y1) {
  var bare = this.bareSince,
    names = y1 > 32767,
    x,
    y,
    row,
    top;

  if (names && this.bareAsks > 0) {
    this.bareAsks--;
    names = false;
  }
  top = names ? 32767 : y1;
  for (y = y0; y <= top; y++) {
    row = y << 16;
    for (x = x0; x <= x1; x++) if (bare[row ^ x] !== undefined) return true;
  }
  if (!names) return false;

  var n = 0;

  for (var k in bare) {
    var t = +k;

    n++;
    x = t & 0xffff;
    y = t >>> 16;
    if (
      t < 0 &&
      x >= x0 &&
      x <= x1 &&
      y >= y0 &&
      y <= y1 &&
      ((y << 16) ^ x) === t &&
      bare[k] !== undefined
    )
      return true;
  }
  if (n > BARE_NAMES) this.bareAsks = BARE_ASKS;

  return false;
};

/**
 * Everything that overrides the generated world: the ground's edits (packages/ground
 * save), the names of what is dug, the tiles that were cleared, and when the
 * ground of those still bare was - the rest are grown over, and forgotten.
 *
 * @returns {{points: Array[], cleared: number[], bare: Array[], own: Array[],
 *          lean: Array[], spans: Array[], sides: Array[], names: Array[]}}
 *          undefined for those from own on there are none of
 */
Terrain.prototype.save = function () {
  var ground = this.store.save(),
    cleared = [],
    bare = [],
    k;

  for (k in this.clearedTiles) cleared.push(+k);

  for (k in this.bareSince)
    if (this.bareFor(+k) >= 0) bare.push([+k, this.bareSince[k]]);
    else delete this.bareSince[k];

  //by the tile as unsigned, as a save by region puts them back together
  //(core/persistence/regions): an object's own order, but for tiles from
  //y 32768 on, which it keeps in the order they came
  cleared.sort(function (a, b) {
    return (a >>> 0) - (b >>> 0);
  });
  bare.sort(firstByTile);

  return {
    points: ground.points || [],
    cleared: cleared,
    bare: bare,
    own: ground.own,
    lean: ground.lean,
    spans: ground.spans,
    sides: ground.sides,
    names: this.hollows.save(),
  };
};

/** What #save has of one tile's ground, added to out's lists of it. */
Terrain.prototype.saveAt = function (tile, out) {
  this.store.saveAt(tile, out);
  if (this.hollows.under(tile).length > 0)
    out.names.push.apply(out.names, this.hollows.save(tile));
};

/**
 * The ground and the names in it as two numbers, the same for the same,
 * whatever came first: what a copy is checked by (core/server digest).
 */
Terrain.prototype.digest = function () {
  return [this.store.digest(), this.hollows.names.digest()].map(function (hex) {
    //as many of its bits as a number holds
    return parseInt(hex.slice(0, 13), 16);
  });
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
 * @param data {{points: Array[], cleared: number[], bare: Array[]}} as #save
 *        has it - a save from before the bare ground was kept has every tile
 *        grown over; one there is no opening is looked for before
 *        (core/persistence/refusal)
 */
Terrain.prototype.load = function (data) {
  var cleared = data.cleared || [],
    bare = data.bare || [],
    edited = this.store.load(data),
    i;

  for (i = 0; i < edited.length; i++) touch(this, edited[i]);
  if (data.names) this.hollows.load(data.names);

  for (i = 0; i < bare.length; i++) {
    this.bareSince[bare[i][0]] = bare[i][1];
    touch(this, bare[i][0]);
  }

  for (i = 0; i < cleared.length; i++) {
    this.clearedTiles[cleared[i]] = true;
    this.clearTile(cleared[i]);
    touch(this, cleared[i]);
  }
};

//a hollow's floor as its tile's corners
function hollowCorners(self, cell, out) {
  var h = self.hollows.get(cell);

  out = out || [0, 0, 0, 0];
  for (var k = 0; k < 4; k++) out[k] = h === undefined ? -1e6 : h.floor[k];

  return out;
}

/** Whether there is such a floor: the ground always, a hollow while dug. */
Terrain.prototype.hasCell = function (cell) {
  return !Terrain.isUnder(cell) || this.hollows.get(cell) !== undefined;
};

/** A cell's ceiling, its four corners in steps, or null: the sky. */
Terrain.prototype.ceilingOf = function (cell) {
  var h = Terrain.isUnder(cell) ? this.hollows.get(cell) : undefined;

  return h === undefined ? null : h.ceiling;
};

/**
 * The cell one comes to over side of a cell (0..3 for -x, -y, +x, +y), whose
 * air meets its own there, the nearest in height - -1 for rock, or for one
 * that rises more than up steps. The one rule for roads, cars, the camera
 * and marks; two grounds side by side always meet, a cliff a rise.
 */
Terrain.prototype.beside = function (cell, side, up) {
  var next = Terrain.step(Terrain.tileOf(cell), side),
    under = Terrain.isUnder(cell);

  if (up === undefined) up = Infinity;
  if (!under && this.hollows.under(next).length === 0) {
    if (up === Infinity) return next;
    cell = Terrain.tileOf(cell);
  }

  return this.hollows.beside(this, cell, next, side, up);
};

/**
 * Every cell on the tile dx, dy off a cell that is on a level with it, more
 * or less (a tile up or down), into out: the ground of another ground
 * whatever its height, as it always was. What is "near" for a city.
 */
Terrain.prototype.near = function (cell, dx, dy, out) {
  var ground = Terrain.off(Terrain.tileOf(cell), dx, dy),
    list = this.hollows.under(ground),
    under = Terrain.isUnder(cell);

  if (!under) out.push(ground);
  if (!under && list.length === 0) return out;

  var z = middle(this.tileCorners(cell));

  if (under && Math.abs(middle(this.tileCorners(ground)) - z) <= LEVEL)
    out.push(ground);
  for (var i = 0; i < list.length; i++)
    if (Math.abs(middle(list[i].floor) - z) <= LEVEL) out.push(list[i].cell);

  return out;
};

var LEVEL = 4;

function middle(c) {
  return (c[0] + c[1] + c[2] + c[3]) / 4;
}

/** This ground with its hollows as a plan (core/hollows) would leave them. */
Terrain.prototype.hollowedBy = function (plan) {
  var hollows = this.hollows.after(plan),
    ground = over(this, hollows.store);

  ground.hollows = hollows;

  return ground;
};

/** Carries out a plan of core/hollows: dug, filled, or floors moved. */
Terrain.prototype.reshape = function (plan) {
  var tiles = this.hollows.tilesOf(plan);

  this.hollows.apply(plan);
  for (var i = 0; i < tiles.length; i++) touch(this, tiles[i]);
  Events.fire(this, events.hollowed, { tiles: tiles });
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

// @hot every grid point anything reads: a tile's corners, four of them
Terrain.prototype.getGridPointHeight = function (indexOrX, y) {
  var index = indexOrX;
  var x = indexOrX;

  if (y !== undefined) index = (y << 16) ^ x;

  //(asked millions of times: shapedHeight, by hand)
  var store = this.store,
    points = store.points;

  if (points.keys > 0 && points.read(index >>> 0, point) > 0) return point[0];

  //where the ground was not shaped, as the generator has it
  return store.base === generated
    ? noiseHeight(index)
    : store.base(index & 0xffff, index >>> 16);
};

/**
 * How high grid point x, y is for a look over a wide area (a map): as
 * shaped where it was, else the noise's - or, on Terragen's ground, the
 * Earth's unshaped height (terragen/ground roughHeight), with no block of
 * it worked out or pushed out of the kept ones for it.
 */
Terrain.prototype.getRoughHeight = function (x, y) {
  var gp = this.shapedHeight((y << 16) ^ x);

  if (gp !== undefined) return gp;
  if (ground !== null && this.store.base === generated)
    return ground.roughHeight(x, y);

  return this.store.base(x, y);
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

  if (y !== undefined) idx = Terrain.convertToIndex(idxOrX, y);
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

  if (y === undefined) {
    if (Terrain.isUnder(idxOrX)) return null;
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
