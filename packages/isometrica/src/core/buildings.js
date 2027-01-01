//TODO do something with trees
//if trees are simply generated and planted on start up, then
//when saving game they all appear in savegame file making it huuuge
//BUT you can make trees being generated on the fly , each time when undentified tile is requsted,
//don't forget that second approach will take more cpu time.
//Try instancing only one tree and each time, when tile is requested put that instance in tile. Kinda singleton tree))

import Events from "shared/events";
import BuildingData from "../data/buildings";
import Building from "./building";
import BuildingState from "./buildingstate";
/**
 * @type {BuildingClassCode}
 */
import BuildingClassCode from "../data/classcode";

/**
 * @type {ErrorCode}
 */
import ErrorCode from "./errorcode";
/**
 * @type {Terrain}
 */
import Terrain from "./terrain";
import TerrainType from "./terraintype";
import TileIterator from "./tileiterator";
import { baseOf, heightOf } from "./levels";
import "./tileiteratoraction";
import { Heap, NumMap } from "shared/typed";
/**
 * @type {BuildingPositioning}
 */
import BuildingPositioning from "./buildingpositioning";

import Namespace from "./namespace.js";
import Surface from "./surface";
import Rotation from "./rotation";
import { regionOfTile } from "./persistence/regions";

var Core = Namespace("Isometrica.Core");
Core.ConstructionService = Buildings;

var events = {
  buildingBuilt: 0,
  buildingUpdated: 1,
  buildingRemoved: 2,
  buildingStateChange: 3,
  //a building about to come down by itself, and come down (core/blast collapse)
  buildingCollapse: 4,
  buildingCollapsed: 5,
  //a building to be demolished, its tiles still standing being cleared
  //(core/clearing carryOut): {building, tiles} - for whoever shows it to send
  //the bulldozers to them
  buildingDemolish: 6,
};

/**
 *
 * @param {Buildings} self
 * @returns {number}
 */
function buildTest(self, code, tile, rotation) {
  var data = BuildingData[code],
    positioning = data.positioning || BuildingPositioning.flat,
    sizeX = Rotation.sizeX(data, rotation),
    sizeY = Rotation.sizeY(data, rotation),
    terrain,
    terrainType,
    resource,
    tile1 = tile + (sizeX - 1) + (sizeY - 1) * Terrain.dy,
    tileIterator = new TileIterator(tile, tile1),
    //how far the ground under it rises and falls
    ground = groundRange(self.world.terrain, tile, sizeX, sizeY),
    //in a hollow, how high what goes up there stands (core/levels)
    high = Terrain.isUnder(tile) ? heightOf(data, baseOf(data), rotation) : 0,
    //a building stands on a flat surface at its highest corner, on concrete
    //where the ground is lower (core/surface) - as long as that fits every
    //tile of it. A tree grows on the slope as it is, a road has a surface of
    //its own, and a cliff wants it flat
    levelled =
      data.classCode !== BuildingClassCode.tree &&
      data.classCode !== BuildingClassCode.road,
    flat = [ground.max, ground.max, ground.max, ground.max];

  while (!tileIterator.done) {
    tile = TileIterator.next(tileIterator);

    terrain = self.world.terrain;
    if (high > 0) {
      //in the rock beside a hollow
      if (!terrain.hasCell(tile)) return ErrorCode.CANT_BUILD_HERE;
      if (ground.max + high > Math.min.apply(null, terrain.ceilingOf(tile)))
        return ErrorCode.NO_HEADROOM;
    }
    terrainType = terrain.getTerrainType(tile);
    resource = terrain.getResource(tile);

    if (terrainType === TerrainType.water) return ErrorCode.CANT_BUILD_ON_WATER;
    //nothing grows on the beach - the world never puts a tree there either
    else if (
      data.classCode === BuildingClassCode.tree &&
      terrainType === TerrainType.shore
    )
      return ErrorCode.LAND_NOT_SUITABLE;
    //a deposit does not keep an ordinary building off a tile - nothing
    //draws deposits, and nothing can be built on them either while the
    //mines are out of the game, so a tile that looks like bare grass has
    //to take a building like bare grass does. Put back the flat-building
    //CANT_BUILD_HERE check here once deposits are drawn and mined again
    else if (
      positioning === BuildingPositioning.resource &&
      resource !== data.resource
    )
      return ErrorCode.WRONG_RESOURCE_TILE;
    //on ground a surface does not fit (core/surface): a building's flat
    //one over it, a road's own - too steep for a step of concrete
    else if (levelled && !Surface.fits(terrain, tile, flat))
      return ErrorCode.LAND_NOT_SUITABLE;
    else if (
      data.classCode === BuildingClassCode.road &&
      !Surface.fits(terrain, tile, Surface.natural(terrain, tile))
    )
      return ErrorCode.LAND_NOT_SUITABLE;
    //a tile with a corner gone (a cliff's) is not whole: nothing stands on it
    else if (data.classCode !== BuildingClassCode.tree && terrain.isCut(tile))
      return ErrorCode.LAND_NOT_SUITABLE;
    //what was cleared off it is not all gone yet - or it is, but the rest
    //of what stood there is not, and something is to go up in its place
    //(reserve)
    else if (terrain.beingCleared(tile) || self.reserved(tile))
      return ErrorCode.BEING_CLEARED;
    else {
      var b = self.get(tile);
      if (
        b !== null &&
        BuildingData[b.buildingCode].classCode !== BuildingClassCode.tree
      )
        return ErrorCode.TILE_TAKEN;
    }
  }

  return ErrorCode.NONE;
}

/**
 * The lowest and the highest grid point under sizeX by sizeY tiles from tile.
 */
function groundRange(terrain, tile, sizeX, sizeY) {
  var x0 = Terrain.extractX(tile),
    y0 = Terrain.extractY(tile),
    min = Infinity,
    max = -Infinity,
    x,
    y,
    h;

  //a hollow's floor, tile by tile
  if (Terrain.isUnder(tile)) return cornersRange(terrain, tile, sizeX, sizeY);

  //corners of their own, tile by tile
  for (x = 0; terrain.hasOwn() && x < sizeX; x++)
    for (y = 0; y < sizeY; y++)
      if (terrain.ownCorners(Terrain.off(tile, x, y)) !== null)
        return cornersRange(terrain, tile, sizeX, sizeY);

  for (x = x0; x <= x0 + sizeX; x++)
    for (y = y0; y <= y0 + sizeY; y++) {
      h = terrain.getGridPointHeight(x, y);
      if (h < min) min = h;
      if (h > max) max = h;
    }

  return { min: min, max: max };
}

function cornersRange(terrain, tile, sizeX, sizeY) {
  var min = Infinity,
    max = -Infinity;

  for (var x = 0; x < sizeX; x++)
    for (var y = 0; y < sizeY; y++)
      Surface.ground(terrain, Terrain.off(tile, x, y)).forEach(function (h) {
        min = Math.min(min, h);
        max = Math.max(max, h);
      });

  return { min: min, max: max };
}

function onTileCleared(terrain, tile, self) {
  var building = self.byTile[tile];
  if (building !== null && building !== undefined) remove(self, building);
}

function onBuildingStateChange(building, state, self) {
  touch(self, building);
  Events.fire(self, self.events.buildingUpdated, building);
  Events.fire(self, events.buildingStateChange, building);
}

function onBuildingDispose(building, args, meta) {
  Events.off(building, Building.events.stateChange, meta[0]);
  //Events.off(building, Building.events.update, meta[1]);
}

function removeTree(self, tile) {
  var tree;
  tree = self.byTile[tile];
  if (
    tree !== undefined &&
    tree !== null &&
    tree.data.classCode === BuildingClassCode.tree
  )
    remove(self, tree);
}

function remove(self, building) {
  var tile,
    occupiedTiles,
    id = building.id;

  if (building !== null && building !== undefined) {
    occupiedTiles = building.occupiedTiles();

    while (!occupiedTiles.done) {
      tile = TileIterator.next(occupiedTiles);
      self.byTile[tile] = null;
    }

    delete self.buildings[id];
    self.all.splice(self.all.indexOf(building), 1);
    unlist(self, building);
    touch(self, building);

    building.dispose();

    Events.fire(self, self.events.buildingRemoved, building);

    return true;
  }
  return false;
}

//the buildings by the region of the tile they stand on (#inRegion)
function list(self, building) {
  var key = regionOfTile(building.tile),
    l = self.regions.get(key);

  if (l === undefined) self.regions.set(key, (l = []));
  l.push(building);
}

function unlist(self, building) {
  var key = regionOfTile(building.tile),
    l = self.regions.get(key),
    i = l === undefined ? -1 : l.indexOf(building);

  if (i < 0) return;
  l[i] = l[l.length - 1];
  l.pop();
  if (l.length === 0) self.regions.delete(key);
}

//something of a building changed: its region is saved again (Logic#touch)
function touch(self, building) {
  if (self.world.touch !== undefined) self.world.touch(building.tile);
}

/**
 * @class Buildings
 * @param world {World}
 * @constructor
 */
function Buildings(world) {
  this.world = world;
  this.buildings = Object.create(null);
  //every one of them, in the order they were put up (by name they lose it, past
  //2^32: a share's names are counted far apart)
  this.all = [];
  this.byTile = Object.create(null);
  //the buildings of each region (core/persistence/regions), by its key
  this.regions = new Map();
  //the tiles kept for something to go up on once all of them are cleared
  //(reserve), by the tile
  this.held = Object.create(null);
  //what is going up, by the name, soonest finished first: when on the
  //world's clock (Construction start)
  this.dueAt = Heap(64);
  //the one live entry of each in it: when, by the name (schedule)
  this.queued = NumMap(64);
  //the game's: told of every building each tick, as the world is done with that
  //one and before it comes to the next - or null, for none
  this.ticked = null;
}

Buildings.events = events;

Buildings.prototype.events = events;

Buildings.prototype.init = function () {
  var terrain = this.world.terrain;
  Events.on(terrain, Terrain.events.tileCleared, onTileCleared, this);
};

/**
 * The buildings standing in a region (core/persistence/regions regionOf),
 * by the tile they were put down on - in no order.
 *
 * @param key {number}
 * @returns {Building[]}
 */
Buildings.prototype.inRegion = function (key) {
  return this.regions.get(key) || NONE;
};

var NONE = [];

Buildings.prototype.get = function (idx, y) {
  if (arguments.length === 2) idx = Terrain.convertToIndex(idx, y);

  return this.byTile[idx] || null;
};

Buildings.prototype.build = function (building) {
  var tile,
    iter = building.occupiedTiles();

  this.buildings[building.id] = building;
  this.all.push(building);
  list(this, building);
  touch(this, building);

  while (!iter.done) {
    tile = TileIterator.next(iter);
    removeTree(this, tile);
    this.byTile[tile] = building;
  }
  if (building.surface)
    this.world.terrain.straighten(Surface.footprint(building));

  var sub1 = Events.on(
    building,
    Building.events.stateChange,
    onBuildingStateChange,
    this,
  );

  Events.once(building, "dispose", onBuildingDispose, [sub1]);

  Events.fire(this, events.buildingBuilt, building);
};

/**
 * Has something going up finished at a time on the world's clock (due): one
 * live entry a building - an entry of one no later is left to come up, and
 * pushed again then for the rest (a site a bench paces sets its time every
 * frame: the 2D lab's benches did). Stale entries are dropped once they are as many
 * as the live ones (compact).
 *
 * @param building {Construction}
 * @param at {number}
 */
Buildings.prototype.schedule = function (building, at) {
  var queued = this.queued.get(building.id, -1);

  if (queued >= 0 && queued <= at) return;

  this.queued.set(building.id, at);
  this.dueAt.push(at, building.id);
  if (this.dueAt.size > 2 * this.queued.size + 64) compact(this);
};

//the heap made again of the live entries alone
function compact(self) {
  var heap = self.dueAt;

  heap.clear();
  self.queued.forEach(function (id, at) {
    heap.push(at, id);
  });
}

/**
 * Finishes whatever is going up whose time is up by the world's clock
 * (Logic#advance), soonest first - not one set going again, or waiting for
 * its ground, since (Construction dueAt); one set to finish later since is
 * put back in for then.
 *
 * @param clock {number}
 */
Buildings.prototype.due = function (clock) {
  var heap = this.dueAt,
    queued = this.queued;

  while (heap.size > 0 && heap.peekKey() <= clock) {
    var at = heap.peekKey(),
      id = heap.pop(),
      building = this.buildings[id];

    //an entry left behind by an earlier one since
    if (queued.get(id, -1) !== at) continue;
    queued.delete(id);
    if (building === undefined) continue;

    var due = building.dueAt();

    if (due === at) building.finish();
    else if (due > at) this.schedule(building, due);
  }
};

/**
 * Whatever is still going up.
 *
 * @returns {Building[]}
 */
Buildings.prototype.underConstruction = function () {
  var r = [],
    building;

  for (var id in this.buildings) {
    building = this.buildings[id];

    if (building.getState() === BuildingState.underConstruction)
      r.push(building);
  }

  return r;
};

Buildings.prototype.test = function (code, tile, rotation) {
  return buildTest(this, code, tile, rotation);
};

/**
 * Keeps tiles for whatever is to go up on them once what stood there is
 * cleared away (core/sites replaceLater): nothing else is built
 * on them meanwhile, nor the ground under them moved - not even on the
 * ones the bulldozers are done with while they are still at the rest.
 *
 * @param tiles {number[]}
 */
Buildings.prototype.reserve = function (tiles) {
  for (var i = 0; i < tiles.length; i++) this.held[tiles[i]] = true;
};

/**
 * Lets go of tiles kept (reserve).
 *
 * @param tiles {number[]}
 */
Buildings.prototype.release = function (tiles) {
  for (var i = 0; i < tiles.length; i++) delete this.held[tiles[i]];
};

/**
 * Whether a tile is kept for something to go up on it (reserve).
 *
 * @param tile {number}
 * @returns {boolean}
 */
Buildings.prototype.reserved = function (tile) {
  return this.held[tile] === true;
};

export default Buildings;
