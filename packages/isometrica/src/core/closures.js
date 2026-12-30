/**
 * Roads shut for a while - stood across by a police car at a call
 * (core/responders), or by anything else that closes a road: which sides of
 * a tile may not be driven across, and by whom. State, saved with the
 * world, the same for every player; what drives finds one only when it
 * comes up to it (ahead; skill traffic, cars.md).
 */
import Terrain from "./terrain";

//a side of a tile, 0..3 for -x, -y, +x, +y, as a bit
function bit(side) {
  return 1 << side;
}

//the side of tile `to` something comes into it by from the tile next to
//it, 0..3 - -1 for one not next to it
function sideInto(from, to) {
  //(whatever floor each is on)
  from = Terrain.tileOf(from);
  to = Terrain.tileOf(to);
  for (var side = 0; side < 4; side++)
    if (Terrain.step(to, side) === from) return side;

  return -1;
}

function Closures() {
  //tile -> [sides, by]
  this.byTile = new Map();
  //counted on at every change, for whoever keeps something worked out
  //from them
  this.version = 0;
}

Closures.bit = bit;
Closures.sideInto = sideInto;

//both sides along an axis: 1 for x (the -x and +x sides), 2 for y
Closures.across = function (axis) {
  return axis === 1 ? bit(0) | bit(2) : bit(1) | bit(3);
};

/**
 * Shuts the sides of tile (a mask of bit(side)) - by something of that
 * name, whose it is to open again.
 */
Closures.prototype.shut = function (tile, sides, by) {
  this.byTile.set(tile, [sides, by]);
  this.version++;
};

//opens what was shut on tile by something of that name
Closures.prototype.open = function (tile, by) {
  var c = this.byTile.get(tile);

  if (c === undefined || c[1] !== by) return;

  this.byTile.delete(tile);
  this.version++;
};

//the sides shut of a tile, a mask of bit(side); 0 for none
Closures.prototype.sides = function (tile) {
  var c = this.byTile.get(tile);

  return c === undefined ? 0 : c[0];
};

/**
 * Whether going from a tile into the next one, across that one's side
 * (0..3: the side of `to` it comes in by), is shut.
 */
Closures.prototype.shutInto = function (to, side) {
  return (this.sides(to) & bit(side)) !== 0;
};

/**
 * What something going along a way sees shut as it comes up to it: the
 * first of the next n tiles of way after way[at] - the one it is on - it
 * would come into across a side shut. Its index in way, or -1 for none.
 *
 * @param way {number[]} tiles, each next to the one before
 */
Closures.prototype.ahead = function (way, at, n) {
  if (this.byTile.size === 0) return -1;

  for (var i = at + 1; i < way.length && i <= at + n; i++) {
    var side = sideInto(way[i - 1], way[i]);

    if (side !== -1 && this.shutInto(way[i], side)) return i;
  }

  return -1;
};

Closures.prototype.size = function () {
  return this.byTile.size;
};

Closures.prototype.forEach = function (f) {
  this.byTile.forEach(function (c, tile) {
    f(tile, c[0], c[1]);
  });
};

//as they go into the world's save, by tile
Closures.prototype.save = function () {
  var out = [];

  this.byTile.forEach(function (c, tile) {
    out.push([tile, c[0], c[1]]);
  });

  return out.sort(function (a, b) {
    return a[0] - b[0];
  });
};

Closures.prototype.load = function (rows) {
  var self = this;

  this.byTile.clear();
  (rows || []).forEach(function (r) {
    self.byTile.set(r[0], [r[1], r[2]]);
  });
  this.version++;
};

export default Closures;
