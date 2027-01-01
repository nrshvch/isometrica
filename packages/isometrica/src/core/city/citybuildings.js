/**
 * Created by User on 19.08.2014.
 */
import Events from "shared/events";
import BuildingCode from "../../data/buildingcode";
import ErrorCode from "../errorcode";
import Resource from "../resourcecode";
import * as Sites from "../sites";
import Terrain from "../terrain";
import namespace from "../namespace.js";

var CityService = namespace("Isometrica.Core.CityService");
CityService.Buildings = CityBuildings;

/**
 * @param city {City}
 * @constructor
 */
function CityBuildings(city) {
  this._buildings = [];
  this.city = this._city = city;
}

/**
 * @type {City}
 * @private
 */
CityBuildings.prototype._city = null;

/**
 * @type {Array}
 * @private
 */
CityBuildings.prototype._buildings = null;

CityBuildings.prototype.cityHall = null;

var events = (CityBuildings.prototype.events = {
  new: 0,
  remove: 1,
});

CityBuildings.prototype.init = function () {
  var buildings = this.city.root.buildings;

  //whatever takes a building down - a bulldozer, the terrain being cleared -
  //goes through the world's register, and the city's own list has to follow
  //it, or a save would put razed buildings back up
  Events.on(
    buildings,
    buildings.events.buildingRemoved,
    onBuildingRemoved,
    this,
  );

  var world = this.city.world,
    sites = world.sites;

  //what goes up later than it was asked for, or is left lying (core/sites)
  Events.on(
    sites,
    sites.events.settled,
    function (sender, args, self) {
      if (args.owner === self.city.id()) take(self, args.building);
    },
    this,
  );

  //what waits for its ground goes up as soon as the last of it is clear - or,
  //should nobody say so, once it is by the clock (core/terrain beingCleared)
  Events.on(
    world.terrain,
    Terrain.events.clearingEnded,
    function (sender, tile, self) {
      sites.settle(self.city.id());
    },
    this,
  );
  Events.on(
    world,
    world.events.tick,
    function (sender, args, self) {
      sites.settle(self.city.id());
    },
    this,
  );
};

//what stands is the city's from now on
function take(self, building) {
  self._buildings.push(building);

  if (building.buildingCode === BuildingCode.cityHall) self.cityHall = building;

  Events.fire(self, events.new, building);
}

/**
 * @param code {number} a building, or a type - which goes up as any of its
 *        variants
 * @param tile {number}
 * @param [rotate] {number} quarter turns, 0..3 - see core/rotation
 * @param [look] {Object} for a building put together out of parts, what it
 *        looks like - the look it was shown with while it was placed (see
 *        client/compoundbuilding); one is picked for it otherwise
 * @param [surface] {number[]} for a road, the surface it is laid with
 *        (core/surface) - the one it has on its own otherwise
 */
CityBuildings.prototype.buildBuilding = function (
  code,
  tile,
  rotate,
  look,
  surface,
) {
  var city = this.city,
    world = city.world;

  //the catalogue hands codes over as the strings they are in the markup, and
  //"3" is not BuildingCode.cityHall however much it looks like it
  code = Sites.variantIn(world, parseInt(code, 10), tile);

  //a road laid over a lesser one: that one laid again where it lies, for the
  //price of a road, rather than turned down for the tile being taken
  var road = Sites.lesserRoad(world, code, tile, look),
    errorCode =
      road !== null
        ? upgradeTest(this, code, look)
        : buildTest(this, code, tile, rotate, look),
    cost = city.rules.costOf(code, look),
    money = cost[Resource.money] || 0;

  if (errorCode !== ErrorCode.NONE) {
    world.messagingService.sendTileMessage(
      tile,
      Isometrica.Core.MessageType.tileError,
      errorCode,
    );
    return;
  }

  if (road !== null) {
    city.resources.sub(cost);
    Sites.pave(road, look, money);
    return;
  }

  //the trees and rocks the site stands on are cleared by the build itself,
  //and the clearing goes on the bill - counted before, while they are
  //still there. Not for the city hall: it comes with the city, and
  //founding one is free
  var clearing =
    code === BuildingCode.cityHall
      ? 0
      : clearingCost(world, code, tile, rotate);

  var building = world.sites.putUp(
    code,
    tile,
    rotate,
    look,
    surface,
    money + clearing,
    city.id(),
  );

  //paid for once everybody has heard of it, and the city's only then
  city.resources.sub(cost);
  if (clearing > 0) city.resources.subResource(Resource.money, clearing);
  take(this, building);
};

/**
 * What putting code down on each of anchors would come to, without putting
 * anything down - so the bill can be shown before the click.
 *
 * Goes through them in the order a build of the selection does, and holds
 * what the ones before would have taken against the ones after: the money
 * they would have spent, a city hall one of them would have put up. A
 * building the build would turn down is left out, save one turned down for
 * want of money only - its price is still worth knowing.
 *
 * A road laid over a lesser one is quoted at a road's price (lesserRoad) -
 * and a road at what it is laid in costs (the rules' costOf).
 *
 * @param code {number}
 * @param anchors {number[]} the tile each building would stand on
 * @param [rotation] {number} quarter turns, 0..3
 * @param [looks] {Array<Object|null>} what each would look like - for a
 *        road, what it is laid in
 * @returns {{tile: number, cost: number, error: number, upgrade: boolean}[]}
 */
CityBuildings.prototype.quoteSelection = function (
  code,
  anchors,
  rotation,
  looks,
) {
  var world = this.city.world;

  return quote(
    {
      world: world,
      resources: this.city.resources.getResources(),
      available: this.city.laboratoryService.getAvailableBuildings(),
      cityHall: this.cityHall !== null,
      upgrade: function (code, tile, look) {
        return Sites.lesserRoad(world, code, tile, look) !== null;
      },
    },
    code,
    anchors,
    rotation,
    looks,
  );
};

/**
 * #quoteSelection for a city that is not there yet - the one the first
 * buildings put down would found (City.quoteFounding): what it would have,
 * what it could put up, and the world they would go up in.
 *
 * @param context {{world: Logic, resources: Object, available: Object|null,
 *        cityHall: boolean, upgrade: function|undefined}} available null for
 *        anything at all
 * @returns {Array} as #quoteSelection
 */
CityBuildings.quote = function (context, code, anchors, rotation, looks) {
  return quote(context, code, anchors, rotation, looks);
};

function quote(context, code, anchors, rotation, looks) {
  code = parseInt(code, 10);

  var resources = context.resources,
    cost,
    spent = Object.create(null),
    cityHall = context.cityHall,
    r = [],
    tile,
    errorCode,
    clearing,
    upgrading,
    money,
    key,
    enough,
    i;

  for (i = 0; i < anchors.length; i++) {
    tile = anchors[i];
    cost = context.world.rules.costOf(code, looks ? looks[i] : undefined);

    //a road paved over is there already, on ground that took it
    upgrading =
      context.upgrade !== undefined &&
      context.upgrade(code, tile, looks ? looks[i] : undefined);
    errorCode = upgrading
      ? ErrorCode.NONE
      : context.world.buildingService.test(code, tile, rotation);

    //the rest of buildTest, less what is about money - that is held
    //against what the buildings before would have spent instead
    if (errorCode === ErrorCode.NONE) {
      if (context.available !== null && context.available[code] !== true)
        errorCode = ErrorCode.BUILDING_NOT_AVAIL;
      else if (code === BuildingCode.cityHall && cityHall)
        errorCode = ErrorCode.CITY_HALL_ALREADY_BUILT;
    }

    if (errorCode !== ErrorCode.NONE) continue;

    //nothing to clear under a road there already
    clearing = upgrading
      ? 0
      : clearingCost(context.world, code, tile, rotation);
    money = (cost[Resource.money] || 0) + clearing;

    enough =
      (resources[Resource.money] || 0) - (spent[Resource.money] || 0) >= money;
    for (key in cost) {
      if (
        key !== Resource.money &&
        (resources[key] || 0) - (spent[key] || 0) < cost[key]
      )
        enough = false;
    }

    if (!enough) {
      r.push({
        tile: tile,
        cost: money,
        error: ErrorCode.NOT_ENOUGH_RES,
        upgrade: upgrading,
      });
      continue;
    }

    for (key in cost) spent[key] = (spent[key] || 0) + cost[key];
    spent[Resource.money] = (spent[Resource.money] || 0) + clearing;

    if (code === BuildingCode.cityHall) cityHall = true;

    r.push({
      tile: tile,
      cost: money,
      error: ErrorCode.NONE,
      upgrade: upgrading,
    });
  }

  return r;
}

/**
 * Puts a building of the city's back where a save says it stood, unpaid
 * (core/sites restore).
 *
 * @returns {Building}
 */
CityBuildings.prototype.restore = function (
  code,
  tile,
  rotation,
  progress,
  look,
  surface,
  fire,
  more,
  demolition,
) {
  var building = this.city.world.sites.restore(
    code,
    tile,
    rotation,
    progress,
    look,
    surface,
    fire,
    more,
    demolition,
    this.city.id(),
  );

  take(this, building);

  return building;
};

/**
 * @returns {Object[]} what stands in the city, as it goes into a save
 */
CityBuildings.prototype.save = function () {
  return this._buildings.map(this.city.world.sites.row);
};

/**
 * @param list {Object[]}
 */
CityBuildings.prototype.load = function (list) {
  for (var i = 0; i < list.length; i++)
    this.restore(
      list[i].code,
      list[i].tile,
      list[i].rotation,
      list[i].progress,
      list[i].look,
      list[i].surface,
      list[i].fire,
      list[i],
      list[i].demolition,
    );
};

/**
 * Has code go up in the city on tile once its ground is clear (core/sites
 * replaceLater), paid for already.
 */
CityBuildings.prototype.replaceLater = function (code, tile, rotation, look) {
  this.city.world.sites.replaceLater(
    code,
    tile,
    rotation,
    look,
    this.city.id(),
  );
};

/**
 * What is waiting to go up, as it goes into a save - or undefined for
 * nothing. The ground being cleared is not kept (core/terrain clearing): a
 * save has it clear, and what waited for it goes up as it is loaded
 * (loadReplacing).
 *
 * @returns {Object[]|undefined}
 */
CityBuildings.prototype.saveReplacing = function () {
  var waiting = this.city.world.sites.replacing(this.city.id());

  if (waiting.length === 0) return undefined;

  return waiting.map(function (r) {
    return { code: r.code, tile: r.tile, rotation: r.rotation, look: r.look };
  });
};

/**
 * @param [list] {Object[]} as saveReplacing left it
 */
CityBuildings.prototype.loadReplacing = function (list) {
  this.city.world.sites.loadReplacing(list, this.city.id());
};

CityBuildings.prototype.getBuildings = function () {
  return this._buildings;
};

/**
 * What it costs to clear the site of a building - one clearing charge for
 * every tile of its footprint that has a tree or a rock on it.
 *
 * @returns {number}
 */
function clearingCost(world, code, tile, rotation) {
  return (
    Sites.sceneryOn(world, code, tile, rotation) * world.rules.prices.clearTile
  );
}

function onBuildingRemoved(sender, building, self) {
  var index = self._buildings.indexOf(building);

  if (index === -1) return;

  self._buildings.splice(index, 1);

  if (self.cityHall === building) self.cityHall = null;
}

//what buildTest asks of a road paved over another, the ground aside - the
//road is there already
function upgradeTest(self, code, look) {
  var city = self.city;

  if (city.laboratoryService.getAvailableBuildings()[code] !== true)
    return ErrorCode.BUILDING_NOT_AVAIL;
  if (!city.resources.hasEnough(city.rules.costOf(code, look)))
    return ErrorCode.NOT_ENOUGH_RES;

  return ErrorCode.NONE;
}

function buildTest(self, code, tile, rotation, look) {
  var test = self.city.root.buildingService.test(code, tile, rotation);

  if (test !== ErrorCode.NONE) return test;

  var city = self.city;

  var cost = city.rules.costOf(code, look),
    availableBuildingList = city.laboratoryService.getAvailableBuildings();

  if (availableBuildingList[code] !== true) return ErrorCode.BUILDING_NOT_AVAIL;
  else if (code === BuildingCode.cityHall && self.cityHall !== null)
    return ErrorCode.CITY_HALL_ALREADY_BUILT;
  else if (!city.resources.hasEnough(cost)) return ErrorCode.NOT_ENOUGH_RES;
  else if (
    !city.resources.hasEnoughResource(
      Resource.money,
      (cost[Resource.money] || 0) +
        clearingCost(city.world, code, tile, rotation),
    )
  )
    return ErrorCode.NOT_ENOUGH_RES;

  return ErrorCode.NONE;
}

export default CityBuildings;
