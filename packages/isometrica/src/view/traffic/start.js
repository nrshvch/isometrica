/**
 * The traffic for a view with no 2D client round it (the 3D view): the kept
 * records (cars.js) on the core's roads, their regions levelled round the
 * view's footprint (regions.js), the body types as the generator describes
 * them, without pictures. The host steps it a frame (Cars#frame); a view
 * reads `agents`. Skill traffic, agents.md.
 */
import Cars from "./cars";
import Regions from "./regions";
import { describe } from "../../shared/gen/vehicles.js";

// tiles a region is across (2D's chunks are 12 or 24: client/config)
export var REGION = 24;

// the loaded roads as client/roadman gives them to the traffic: here the
// cities' roads in the regions in view (CoreRoads cityTiles), and their stops
function Roads(regions) {
  this.regions = regions;
  this.cars = null;
  this.tiles = [];
  this.stops = [];
  this.at = -1;
  this.sortedFor = "";
}

function fresh(self) {
  var roads = self.cars.roads,
    list = self.regions.list;

  if (self.at === self.regions.version && self.sortedFor === roads._sortedFor)
    return;
  roads.cityTiles(list.items, list.count, self.tiles);
  self.at = self.regions.version;
  self.sortedFor = roads._sortedFor;
  self.stops.length = 0;
  for (var i = 0; i < self.tiles.length; i++) {
    var road = roads.getRoad(self.tiles[i]);

    if (road !== null && road.isStop()) self.stops.push(self.tiles[i]);
  }
}

Roads.prototype.getRoad = function (tile) {
  return this.cars.roads.getRoad(tile);
};

Roads.prototype.anyRoad = function (tile) {
  return this.cars.roads.anyRoad(tile);
};

Roads.prototype.beside = function (tile, side) {
  return this.cars.roads.beside(tile, side);
};

Roads.prototype.floors = function () {
  return this.cars.roads.floors();
};

Roads.prototype.getRoadTiles = function () {
  fresh(this);
  return this.tiles;
};

Roads.prototype.getStops = function () {
  fresh(this);
  return this.stops.slice();
};

/**
 * @param core {Object} the world (core/logic Logic), its city open
 * @param host {Object} where it runs (view/host): a stop put on a road is a
 *        command, as 2D's client/vkaria look
 * @returns {Cars} started: `frame(gone, now)` a frame, `regions.update(box,
 *          now)` the box of tiles in view
 */
export function startTraffic(core, host) {
  var regions = new Regions(REGION),
    roads = new Roads(regions),
    root = {
      core: core,
      tilesman: regions,
      roadman: roads,
      frameClock: false,
      generated: { vehicles: describe().types },
      look: function (building, look) {
        host.command({ type: "look", tile: building.tile, look: look });
        if (!host.inThread) building.look = look;
      },
      carman: null,
    },
    cars = new Cars(root);

  root.carman = roads.cars = cars;
  cars.regions = regions;
  cars.init();

  return cars;
}
