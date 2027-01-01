/**
 * The world's roads as cars read them: every finished road, loaded or not,
 * in the shape the road rules ask for (core/roadrules canDrive: getRoad,
 * with data, typeCode and surface) - for the core's own cars
 * (core/responders) and the traffic (traffic/coreroads).
 */
import Surface from "./surface";
import BuildingState from "./buildingstate";
import BuildingClassCode from "../data/classcode";

var roadCode = BuildingClassCode.road;

//a road as the rules read one: its model, its surface, and its shape - a
//ramp 1..4 (Surface.shapeOf), anything else flat (90000, as client/road
//profile has a flat piece)
function GraphRoad(roads, model) {
  this.roads = roads;
  this.data = model;
}

GraphRoad.prototype.surface = function () {
  var model = this.data;

  return Array.isArray(model.surface)
    ? model.surface
    : Surface.natural(this.roads.core.terrain, model.tile);
};

Object.defineProperty(GraphRoad.prototype, "typeCode", {
  get: function () {
    var shape = Surface.shapeOf(this.surface());

    return shape > 0 ? shape : 90000;
  },
});

GraphRoad.prototype.isStop = function () {
  return !!(this.data.look && this.data.look.stop);
};

/**
 * @param core {Logic} the world: its buildings and terrain
 */
function RoadGraph(core) {
  this.core = core;
  //a road's model -> its GraphRoad: by the model, not the tile - a tile far
  //down the world is no small integer, and as a key is boxed at every look
  this._roads = new WeakMap();
}

//the road model on tile, or null
// @hot every tick, a car, a few times
function modelOf(self, tile) {
  var model = self.core.buildingService.get(tile);

  return model !== null &&
    model.data &&
    model.data.classCode === roadCode &&
    typeof model.tile === "number"
    ? model
    : null;
}

// @hot every tick, a car, a few times: a model's view, kept
function wrap(self, model) {
  var road = self._roads.get(model);

  // alloc: the first time a road is asked for
  if (road === undefined) {
    road = new GraphRoad(self, model);
    self._roads.set(model, road);
  }

  return road;
}

/**
 * The finished road on tile, which a car can drive - or null.
 */
// @hot every tick, a car, a few times: the road under it and ahead
RoadGraph.prototype.getRoad = function (tile) {
  var model = modelOf(this, tile);

  if (model === null) return null;
  if (model.getState && model.getState() === BuildingState.underConstruction)
    return null;

  return wrap(this, model);
};

/**
 * The road on tile, finished or still being laid, or null.
 */
RoadGraph.prototype.anyRoad = function (tile) {
  var model = modelOf(this, tile);

  return model === null ? null : wrap(this, model);
};

/** The cell a road on tile leads onto over side (core/terrain beside). */
RoadGraph.prototype.beside = function (tile, side) {
  return this.core.terrain.beside(tile, side);
};

/** Whether there is a floor under the ground anywhere. */
RoadGraph.prototype.floors = function () {
  return this.core.terrain.hollows.size() > 0;
};

RoadGraph.GraphRoad = GraphRoad;

export default RoadGraph;
