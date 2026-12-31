/**
 * What height a tool's selection lies at: the ground, as it always was, or a
 * level under it - the floor of a tunnel, or that of a wall tapped, with the
 * blocks of rock behind it to be dug. The selection itself stays one of
 * tiles (view/selection); which cell of a tile is meant is told here.
 * See packages/isometrica-view/docs/view.md (Floors, Tools).
 */
import Terrain from "isometrica/core/terrain";
import { STOREY } from "isometrica/core/hollows";
import { WALL } from "shared/tileray";
import { CUT, NOTHING } from "./pick";

// what castRay leaves (shared/tileray)
var FACE = 3,
  SIDE = 4,
  HEIGHT = 5,
  AIR = 6;

// a floor so many steps off the level is still on it: one walks there
var NEAR = 4,
  // the least a floor is dug at, over the sea
  LOWEST = 1,
  C = [0, 0, 0, 0],
  // the corners over side -x, -y, +x, +y
  OVER = [
    [0, 2],
    [0, 1],
    [1, 3],
    [2, 3],
  ];

/**
 * @param terrain {Terrain}
 * @param {function(): ?Object} open where the world is cut open (View#cutAt)
 * @param {boolean} [walls] a wall is tapped for the rock behind it (the
 *        ground's tool), not for the tile on top of it
 */
export default function Level(terrain, open, walls) {
  this.terrain = terrain;
  this.open = open;
  this.walls = walls === true;
  // the height, steps, or null: the ground
  this.h = null;
  // the side the wall tapped is dug in from, or -1
  this.into = -1;
}

function middle(c) {
  return (c[0] + c[1] + c[2] + c[3]) / 4;
}

function at(terrain, tile, h) {
  if (h === null) return tile;

  var best = Terrain.cellOf(tile, h + 16),
    off = NEAR + 0.01;

  function nearer(cell, floor) {
    var d = Math.abs(middle(floor) - h);

    if (d >= off) return;
    off = d;
    best = cell;
  }

  nearer(tile, terrain.tileCorners(tile, C));
  terrain.hollows.under(tile).forEach(function (o) {
    nearer(o.cell, o.floor);
  });

  return best;
}

/** The cell of tile at the level: a floor there, or rock's yet to be dug. */
Level.prototype.cell = function (tile) {
  return at(this.terrain, tile, this.h);
};

Level.prototype.cells = function (tiles) {
  return this.h === null ? tiles : tiles.map(this.cell, this);
};

/**
 * What a tap that castRay found `cell` with, its hit 7 long, is on:
 * {tile, h, into, cell}, or null.
 */
Level.prototype.tap = function (cell, hit) {
  var face = hit[FACE],
    terrain = this.terrain,
    tile,
    h = null,
    into = -1;

  if (face === NOTHING) return null;
  if (this.walls && (face === CUT || face === WALL)) {
    tile = Terrain.convertToIndex(hit[0], hit[1]);
    if (face === CUT) h = this.open().floor;
    else if (hit[AIR] !== -1) {
      // from the floor before it up, a storey at a time
      var over = (hit[SIDE] + 2) & 3,
        // (without its scree: what is built before it takes that away)
        c = terrain.plainCorners(hit[AIR], C),
        foot = Math.max(c[OVER[over][0]], c[OVER[over][1]]);

      into = over;
      h = Math.max(
        LOWEST,
        Math.round(foot) +
          STOREY * Math.max(0, Math.floor((hit[HEIGHT] - foot) / STOREY)),
      );
    }
  } else if (cell === -1) return null;
  else {
    tile = Terrain.tileOf(cell);
    if (Terrain.isUnder(cell))
      h = Math.round(middle(terrain.tileCorners(cell, C)));
  }

  return { tile: tile, h: h, into: into, cell: at(terrain, tile, h) };
};

/**
 * Where a ray comes through the level, or height h, into hit x, y (fractions
 * of a tile): the tile there, or -1.
 */
Level.prototype.through = function (ray, hit, h) {
  var t = ((h === undefined ? this.h : h) - ray[2]) / ray[5],
    x = ray[0] + ray[3] * t,
    y = ray[1] + ray[4] * t;

  if (!(t > 0) || x < 0 || y < 0 || x >= 65536 || y >= 65536) return -1;
  hit[0] = x;
  hit[1] = y;

  return Terrain.convertToIndex(Math.floor(x), Math.floor(y));
};
