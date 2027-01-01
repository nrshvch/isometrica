/**
 * The ground page's world: the core on Terragen's Earth, a city of nobody
 * with money enough at a scene's place, and the ground changed there the way
 * a player's tools change it, by commands (core/commands).
 */
import Core from "isometrica/core/main";
import rules from "city-sim-rules/economy";

var Terrain = Core.Terrain,
  PURSE = 1e9,
  // the most goes at making a run of tiles level
  LEVELS = 40;

/** The world up, its city at tile x, y. */
export function open(x, y) {
  var core = new Core.Logic({
    tick: 300000,
    saves: "lab.ground",
    //the city builder's economy: what its tools' price tags tell
    rules: rules,
  });

  // its clock is moved on by `pass` alone, never by a timer
  core.driveBy();
  core.start();

  return new World(core, x, y);
}

function World(core, x, y) {
  this.core = core;
  this.x = x;
  this.y = y;
  this.city = core.cities.restoreCity({
    tile: Terrain.convertToIndex(x, y),
    name: "",
    resources: { money: PURSE },
  });
}

/** The tile dx, dy from the scene's place. */
World.prototype.tile = function (dx, dy) {
  return Terrain.convertToIndex(this.x + dx, this.y + dy);
};

/** The tiles of w by h from dx, dy. */
World.prototype.tiles = function (dx, dy, w, h) {
  var out = [];

  for (var j = 0; j < h; j++)
    for (var i = 0; i < w; i++) out.push(this.tile(dx + i, dy + j));

  return out;
};

/** A cell's four corners, steps. */
World.prototype.corners = function (cell) {
  return Array.from(this.core.terrain.tileCorners(cell, [0, 0, 0, 0]));
};

/** A command given; turned down, the scene is not what it says: thrown. */
World.prototype.command = function (c) {
  var r = this.core.command(Object.assign({ city: this.city.id() }, c));

  if (r && r.error)
    throw new Error(c.type + " turned down: " + JSON.stringify(r));

  return r;
};

/** Tiles pulled by so many steps: corner 0..3 alone, or -1 all of each. */
World.prototype.pull = function (tiles, by, corner, sharp) {
  this.command({
    type: "terraform",
    tiles: tiles,
    direction: 1,
    moves: [{ by: by, corner: corner, sharp: sharp }],
  });
};

/** Tiles brought to one height: `to`, or their highest corner's. */
World.prototype.level = function (tiles, to) {
  for (var n = 0; n < LEVELS; n++) {
    var c = tiles.flatMap(this.corners, this),
      high = Math.max.apply(null, c);

    if (Math.min.apply(null, c) === high && (to === undefined || high === to))
      return;
    this.command({
      type: "terraform",
      tiles: tiles,
      direction: to !== undefined && high > to ? -1 : 1,
    });
  }
  throw new Error("not level");
};

/** The hollow under tile dx, dy: {cell, floor, ceiling}. */
World.prototype.under = function (dx, dy) {
  return this.core.terrain.hollows.under(this.tile(dx, dy))[0];
};

/** Built on every one of cells. */
World.prototype.build = function (code, cells, look) {
  cells.forEach(function (cell) {
    this.command({
      type: "build",
      code: code,
      tile: cell,
      rotation: 0,
      look: look || null,
    });
  }, this);
};

/** The clock on: what is being cleared cleared, what is going up up. */
World.prototype.pass = function () {
  for (var i = 0; i < 400; i++) this.core.advance(1000);
};
