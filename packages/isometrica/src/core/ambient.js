/**
 * Created by User on 13.07.2014.
 */
import Simplex from "simplex-noise";
import TerrainType from "./terraintype";
import Rocks from "../data/rocks";
import Woods from "./woods";
import BuildingService from "./buildings";
import Terrain from "./terrain";
import Events from "shared/events";
import { clamp, smoothstep } from "shared/scalar";
import namespace from "./namespace.js";
import Climate from "./climate";

var Core = namespace("Isometrica.Core");
Core.EnvService = Ambient;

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

var events = {
  //whatever the world put on the tile - a tree, a rock - is gone for good
  sceneryRemove: 0,
};

//how likely stones are on a tile in the very middle of a rock field, and of a
//handful together - never all of them, so there is grass in between
var FIELD_ROCKS = 0.8;
var GROUP_ROCKS = 0.55;
//how likely stones are on any tile of dry land, rock field or not - the lone
//ones out in the fields
var LONE_ROCKS = 0.003;
//and how much likelier, at the most, on a hillside that has some
var SLOPE_ROCKS = 0.16;

//the rock codes of either kind of picture, by the climate they lie in
//(data/rocks), to pick one of
var HEAPS = {},
  STREWN = {};

Rocks.forEach(function (rock, code) {
  var kinds = rock.heap ? HEAPS : STREWN;

  (kinds[rock.climate] = kinds[rock.climate] || []).push(code);
});

/**
 * The stones of each zone of the climate (core/climate ZONES), by its id:
 * which kind of them lie there (data/rocks climate), and how many to the
 * green's - the savannah stony, sandstone and pale rock showing through its
 * grass; the arctic's the green's, snowed over by the lit pass as anything
 * is (the snowy stones of data/rocks only shown in the lab); in the north
 * only a few of those, and in the desert nothing but sand.
 */
var ROCKS = {
  desert: { kind: "hot", more: 0 },
  savannah: { kind: "hot", more: 2 },
  temperate: { kind: "temperate", more: 1 },
  arctic: { kind: "temperate", more: 1 },
  polar: { kind: "temperate", more: 0.1 },
};

//a tile's corners of its own, read and let go of at once
var OWN = [0, 0, 0, 0];

//the height of the lowest corner of the tile
// @hot every tile a chunk's trees are looked for on
function lowest(self, tile) {
  var terrain = self.root.terrain,
    own = OWN;

  if (terrain.ownInto(tile, own))
    return Math.min(own[0], own[1], own[2], own[3]);

  return Math.min(
    terrain.getGridPointHeight(tile),
    terrain.getGridPointHeight(tile + Terrain.dx),
    terrain.getGridPointHeight(tile + Terrain.dy),
    terrain.getGridPointHeight(tile + Terrain.dx + Terrain.dy),
  );
}

/**
 * The tree the woods have on the tile (core/woods), as its building code, or
 * null - whether anything was built there or not.
 */
// @hot every tile a chunk's trees are looked for on
function treeAt(self, tile) {
  return Woods.treeAt(
    Terrain.extractX(tile),
    Terrain.extractY(tile),
    lowest(self, tile),
  );
}

function hasTree(self, tile) {
  return !self._usedTiles.has(+tile) && treeAt(self, tile) !== null;
}

/**
 * A number in [0, 1) for every tile, as good as random and nothing like the
 * one next to it - which the noise is too smooth to be. Every salt gives
 * another one.
 */
// @hot every tile a chunk's stones are looked for on
function hash(x, y, salt) {
  var h =
    Math.imul(x, 0x27d4eb2d) ^
    Math.imul(y, 0x165667b1) ^
    Math.imul(salt, 0x9e3779b1);

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * How thick stones lie around x, y, from 0 to 1: now and then a field of
 * them, packed tight in the middle and thinning out far around it, and here
 * and there a handful together. Both are bent out of round by the same
 * smaller noise.
 */
// @hot every tile a chunk's stones are looked for on
function rockField(x, y) {
  var warp = simplex.noise2D(x / 7 - 91.1, y / 7 + 433.9),
    field = simplex.noise2D(x / 40 + 311.7, y / 40 - 57.3) + warp * 0.15,
    group = simplex.noise2D(x / 9 - 731.3, y / 9 + 127.7) + warp * 0.1;

  //squared, so that it thins out slowly towards the edge and fast only in
  //the middle
  field = Math.pow(clamp((field - 0.35) / 0.55, 0, 1), 2) * FIELD_ROCKS;
  group = smoothstep(0.72, 1, group) * GROUP_ROCKS;

  return 1 - (1 - field) * (1 - group);
}

/**
 * How likely a stone is on a slope around x, y: some hillsides have a few,
 * most none, and the higher up the more.
 *
 * @param low {number} the height of the lowest corner of the tile
 */
// @hot every sloped tile a chunk's stones are looked for on
function slopeRocks(x, y, low) {
  return (
    SLOPE_ROCKS *
    smoothstep(0.1, 0.7, simplex.noise2D(x / 9 + 173.3, y / 9 + 619.1)) *
    (0.4 + 0.6 * smoothstep(2, 6, low))
  );
}

/**
 * The rock code of the stones on the tile, or null. Only dry land has them,
 * sloped or not, and never a tile anything was built on or cleared - but
 * for ever: what lay there before.
 */
// @hot every tile a chunk's trees and stones are looked for on
function rockAt(self, tile, ever) {
  var terrain = self.root.terrain,
    x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    a,
    b,
    c,
    d,
    low,
    field,
    density,
    kinds;

  if (!ever && self._usedTiles.has(+tile)) return null;

  a = terrain.getGridPointHeight(tile);
  b = terrain.getGridPointHeight(tile + Terrain.dx);
  c = terrain.getGridPointHeight(tile + Terrain.dy);
  d = terrain.getGridPointHeight(tile + Terrain.dx + Terrain.dy);
  if (terrain.ownInto(tile, OWN)) {
    a = OWN[0];
    b = OWN[1];
    c = OWN[2];
    d = OWN[3];
  }
  low = Math.min(a, b, c, d);

  //on the shore they would lie half in the water
  if (low <= 0) return null;

  var rocks = ROCKS[Climate.zoneAt(x, y).id] || ROCKS.temperate,
    more = rocks.more;

  if (more === 0) return null;

  //where there are fewer, the rock fields thin out as well
  field = rockField(x, y) * Math.min(1, more);
  density = 1 - (1 - field) * (1 - LONE_ROCKS * more);

  if (a !== b || a !== c || a !== d)
    density = 1 - (1 - density) * (1 - slopeRocks(x, y, low) * more);

  if (hash(x, y, 1) >= density) return null;

  //heaps where the field is thick, a few stones where it is thin - of the
  //zone's own kind
  kinds = (hash(x, y, 2) < field * 0.9 ? HEAPS : STREWN)[rocks.kind];

  return kinds[Math.floor(hash(x, y, 3) * kinds.length)];
}

/**
 * Nothing the world put on the tile grows or lies there again - whether
 * there was anything or not, whoever draws it is told.
 */
function clear(self, tile) {
  if (Terrain.isUnder(tile)) return;
  if (self._usedTiles.has(+tile)) return;

  self._usedTiles.add(+tile);
  Events.fire(self, events.sceneryRemove, tile);
}

function onTileCleared(terrainman, tile, self) {
  clear(self, tile);
}

function onConstructionBuilt(buildman, building, self) {
  var tiles = building.occupiedTiles();

  while (!tiles.done) clear(self, tiles.next());
}

function Ambient(root) {
  this.root = root;
  //the tiles built on or cleared, by their numbers (a Set: asked of every
  //tile of every chunk, and a tile past row 32767 is no index of an object,
  //a string made every time it is asked for)
  this._usedTiles = new Set();
}

Ambient.events = events;

/**
 *
 * What stands on the tile: a tree - as its building code, or null. The
 * world puts no cliffs down any more; one a player put down stays a building
 * of its own.
 *
 * @param tileIdx
 * @returns {number|null}
 */
// @hot every tile a chunk's ground and trees are looked for on
Ambient.prototype.getTree = function (tile) {
  return this._usedTiles.has(+tile) ? null : treeOn(this, tile);
};

//the tree the world grew on the tile, whatever was done there since
// @hot every tile a chunk's ground and trees are looked for on
function treeOn(self, tile) {
  var world = self.root,
    terrain = world.terrain,
    terrainType = terrain.getTerrainType(tile),
    resource = terrain.getResource(tile);

  //nothing grows where there are stones
  if (
    terrainType !== TerrainType.water &&
    terrainType !== TerrainType.shore &&
    resource === null &&
    rockAt(self, tile, true) === null
  )
    return treeAt(self, tile);

  return null;
}

/**
 * What the world had on the tile before it was built on or cleared: {tree,
 * rock}, their codes as getTree's and getRock's, null for none - for whoever
 * shows it a while after (view/fells).
 */
Ambient.prototype.had = function (tile) {
  return { tree: treeOn(this, tile), rock: rockAt(this, tile, true) };
};

/**
 * Whether the tile was built on or cleared: nothing of the world's own
 * stands or grows there any more.
 */
// @hot every tile of a chunk looked over (view3d/chunkmesh touched)
Ambient.prototype.used = function (tile) {
  return this._usedTiles.has(+tile);
};

Ambient.prototype.hasTree = function (tile) {
  return hasTree(this, tile);
};

/**
 * The stones lying on the tile, as their rock code - see data/rocks - or
 * null. They are there to look at and nothing else: they can be cleared away
 * like a tree, but nobody puts them down.
 *
 * @param tile {number}
 * @returns {number|null}
 */
// @hot every tile a chunk's stones are looked for on
Ambient.prototype.getRock = function (tile) {
  return rockAt(this, tile);
};

/**
 * Whether the world put anything on the tile - a tree or stones - that has to
 * be cleared off it before it is bare ground.
 *
 * @param tile {number}
 * @returns {boolean}
 */
Ambient.prototype.hasScenery = function (tile) {
  //nothing grows under a roof
  if (Terrain.isUnder(tile)) return false;

  return this.getTree(tile) !== null || rockAt(this, tile) !== null;
};

Ambient.prototype.init = function () {
  var world = this.root;
  var terrain = world.terrain;
  var buildman = world.buildingService;

  Events.on(terrain, Terrain.events.tileCleared, onTileCleared, this);
  Events.on(
    buildman,
    BuildingService.events.buildingBuilt,
    onConstructionBuilt,
    this,
  );
};

export default Ambient;
