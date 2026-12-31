import namespace from "./namespace.js";
import Events from "shared/events";
import Laboratory from "./city/laboratory";
import CityStats from "./city/citystats";
import CityBuildings from "./city/citybuildings";
import CityResources from "./city/cityresources";
import CityTilesParams from "./city/citytilesparams";
import CityPopulation from "./city/citypopulation";
import CityJobs from "./city/cityjobs";
import CityWater from "./city/citywater";
import CityRoads from "./city/cityroads";
import ServiceCode from "./servicecode";
import Resource from "./resourcecode";
import BuildingCode from "../data/buildingcode";
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import Config from "./config";
import Terrain from "./terrain";
import ErrorCode from "./errorcode";
import TerrainType from "./terraintype";
import Surface from "./surface";
import { weather } from "./scree";
import Rotation from "./rotation";
import BuildingState from "./buildingstate";
import Levels from "./levels";

var Core = namespace("Isometrica.Core");

Core.City = City;

//what the chance of the pile a building's rubble is of is told apart by
//(Logic#chance salt)
var PILE = 4;

var events =
  (City.events =
  City.prototype.events =
    {
      update: 0,
      rename: 1,
    });

/**
 *
 * @param world
 * @param tile
 * @param [id] {number} its name, from a save: the world's next otherwise
 *        (CityService#nameCity)
 * @constructor
 */
function City(world, tile, id) {
  this.update = Events.event(events.update);
  this.rename = Events.event(events.rename);

  this.root = this.world = world;
  this._id = world.cities.nameCity(id);
  this._tile = tile;
  //founded when, game time (VTime#now: saved, unlike Logic#clock); a save
  //puts its own back (#load)
  this.timeEstablished = world.time ? world.time.now : 0;

  this.tilesParams = this.tileParamsService = new CityTilesParams(this);
  this.resourcesModule =
    this.resources =
    this.resourcesService =
      new CityResources(this);
  this.statsService = new CityStats(this);
  this.populationService = this.population = new CityPopulation(this);
  this.jobs = this.jobsService = new CityJobs(this);
  this.lab = this.laboratoryService = new Laboratory(this);
  this.buildings = this.buildingService = new CityBuildings(this);
  this.water = this.waterService = new CityWater(this);
  this.roads = this.roadService = new CityRoads(this);

  this.statsService.init();
  this.waterService.init();
  this.roadService.init();
  this.populationService.init();
  this.buildingService.init();

  Events.on(world, world.events.tick, this.onTick, { self: this });
}

City.events = events;

City.prototype._name = "";
City.prototype.world = null;
City.prototype._tile = -1;

/**
 * A city is founded with whatever goes up first - its first house, a family
 * or a few settling somewhere, as often as not (City.quoteFounding) - and
 * puts up a town hall once it has grown into a town.
 */
City.prototype.init = function () {};

/**
 * What this building wants from the city and is not getting.
 *
 * A street comes before the mains - it is the first thing the player should
 * put right, and the one the game complains about first - so a house with
 * neither road nor water is reported as missing its road.
 *
 * @param building {Building}
 * @returns {string|null} a ServiceCode, or null when the building has all it
 *                        asks for (which is everything a shed asks for)
 */
City.prototype.missing = function (building) {
  var requires = BuildingData[building.buildingCode].requires;

  //part of the city first, standing near enough to it - whatever it is, and
  //all a village's house wants (core/city/cityroads)
  if (this.roadService.cutOff(building) !== null) return ServiceCode.linked;

  if (requires === undefined) return null;

  //true for any road, or the least of one it wants - a cobbled street for a
  //house in town, say (data/buildings)
  var road = requires[ServiceCode.road];

  if (road && !this.roadService.reaches(building, road))
    return ServiceCode.road;

  if (
    requires[ServiceCode.water] === true &&
    !this.waterService.serves(building)
  )
    return ServiceCode.water;

  return null;
};

/**
 * What a building did for the treasury on the last tick: what it made, less
 * what it cost to run, plus the taxes of whoever lives in it.
 *
 * @param building {Building}
 * @returns {number} money per tick, negative when it costs more than it brings
 */
City.prototype.getBuildingIncome = function (building) {
  return (
    (building.producing[Resource.money] || 0) -
    (building.demanding[Resource.money] || 0) +
    this.populationService.getTaxes(building)
  );
};

/**
 * Where the city's money came from and went on the last tick, the way the
 * buildings were paid and billed for it (see Building): the taxes of the
 * people in the houses, what the businesses took over the counter, and the
 * upkeep of the water towers, the city hall and the rest - the roads cost
 * nothing to keep.
 *
 * @returns {{taxes: number, commerce: number, income: number, water: number,
 *          cityHall: number, other: number, upkeep: number, net: number}}
 *          money per tick, upkeep as what is paid
 */
City.prototype.getBudget = function () {
  var buildings = this.buildingService.getBuildings(),
    r = {
      taxes: this.populationService.getTaxIncomeAmount(),
      commerce: 0,
      water: 0,
      cityHall: 0,
      other: 0,
    },
    building,
    data,
    paid,
    i;

  for (i = 0; i < buildings.length; i++) {
    building = buildings[i];
    data = building.data;

    r.commerce += building.producing[Resource.money] || 0;

    paid = building.demanding[Resource.money] || 0;

    if (paid === 0) continue;

    if (data.waterRadius) {
      //whatever waters the town: a water tower, a pump station
      r.water += paid;
    } else if (building.buildingCode === BuildingCode.cityHall) {
      r.cityHall += paid;
    } else {
      r.other += paid;
    }
  }

  r.income = r.taxes + r.commerce;
  r.upkeep = r.water + r.cityHall + r.other;
  r.net = r.income - r.upkeep;

  return r;
};

/**
 * How many people all the houses have room for, jobs or no jobs - unlike
 * CityPopulation#getCapacity, which only counts the beds there is work for.
 *
 * @returns {number}
 */
City.prototype.getHousingSlots = function () {
  var buildings = this.buildingService.getBuildings(),
    r = 0,
    i;

  for (i = 0; i < buildings.length; i++) r += buildings[i].citizenCapacity();

  return r;
};

/**
 * How many of the city's buildings are going without, per service - one cut
 * off from it going without being part of it (ServiceCode.linked), whatever
 * else it wants. What is still going up wants nothing yet.
 *
 * @returns {Object} ServiceCode -> count
 */
City.prototype.getMissingServices = function () {
  var buildings = this.buildingService.getBuildings(),
    r = {},
    missing,
    i;

  for (var name in ServiceCode) r[ServiceCode[name]] = 0;

  for (i = 0; i < buildings.length; i++) {
    if (buildings[i].getState() !== BuildingState.ready) continue;

    missing = this.missing(buildings[i]);

    if (missing !== null) r[missing]++;
  }

  return r;
};

City.prototype.onTick = function (sender, args, meta) {
  var self = meta.self;
  //research done by the world's clock, done
  self.laboratoryService.due();
  Events.fire(self, self.events.update, self);
};

//whether what stands is a building that is demolished - brought down a
//tile at a time, the world keeping it till its last tile is down - rather
//than cleared away at once: anything but a tree or a road
function demolished(building) {
  return (
    building !== null &&
    building.data.classCode !== BuildingClassCode.tree &&
    building.data.classCode !== BuildingClassCode.road
  );
}

//what of a building demolishing it would clear (demolished): its tiles still
//standing that are not being cleared already - and what it comes to, one
//clearTileCost for every tile of it, but nothing for one being demolished,
//paid for already. Nothing of one up yet, its ground still being cleared
//for it to go up (Construction awaitClearing): nothing to bring down, so
//called off there and then, for nothing (demolish) - its tiles still being
//cleared, cleared all the same
function demolitionOf(self, building) {
  var terrain = self.world.terrain,
    waiting =
      building.clearing !== undefined && building.clearing()
        ? building.tiles().filter(function (t) {
            return terrain.beingCleared(t);
          })
        : [];

  if (waiting.length > 0) return { tiles: waiting, cost: 0, calledOff: true };

  return {
    tiles: building.tilesLeft().filter(function (t) {
      return !terrain.beingCleared(t);
    }),
    cost: building.demolishing
      ? 0
      : building.tiles().length * Config.clearTileCost,
  };
}

/**
 * The tiles clearing the tile clears: every tile of whatever stands on it -
 * a building comes down whole - or the tile, for a tree or stones the world
 * put there; none, for bare ground, which has nothing to clear away.
 */
function clearedBy(self, tile) {
  var building = self.world.buildingService.get(tile),
    out = [];

  if (building === null)
    return self.world.envService.hasScenery(tile) ? [tile] : out;

  //anything standing is the city's to clear - there are no borders - and a
  //tree or a rock is part of the world, so it can go anywhere
  var iter = building.occupiedTiles();

  while (!iter.done) out.push(iter.next());

  return out;
}

/**
 * What clearing these tiles would come to - one clearTileCost for every
 * tile it clears, every tile of a building on any of them - without
 * clearing any of them.
 *
 * @param tiles {number[]}
 * @returns {{error: number, tile: number, cost: number}} as #quoteTerraform;
 *          BEING_CLEARED, rather than nothing to clear, for tiles still
 *          being cleared from before (Terrain#beingCleared)
 */
City.prototype.quoteClear = function (tiles) {
  var cleared = Object.create(null),
    count = 0,
    busy = false,
    i;

  var buildings = [],
    paid = 0,
    more = false;

  for (i = 0; i < tiles.length; i++) {
    var building = this.world.buildingService.get(tiles[i]);

    //a building, demolished: what of it is left to clear, once
    if (demolished(building)) {
      if (buildings.indexOf(building) !== -1) continue;
      buildings.push(building);

      var d = demolitionOf(this, building);

      if (d.tiles.length === 0) busy = true;
      else {
        paid += d.cost;
        more = true;
      }
      continue;
    }

    clearedBy(this, tiles[i]).forEach(function (tile) {
      if (cleared[tile] === true) return;

      cleared[tile] = true;
      count++;
    });

    if (this.world.terrain.beingCleared(tiles[i])) busy = true;
  }

  var cost = count * Config.clearTileCost + paid;

  return {
    error:
      cost === 0 && !more
        ? busy
          ? ErrorCode.BEING_CLEARED
          : ErrorCode.NOTHING_TO_CLEAR
        : this.resourcesService.hasEnoughResource(Resource.money, cost)
          ? ErrorCode.NONE
          : ErrorCode.NOT_ENOUGH_RES,
    tile: tiles[0],
    cost: cost,
  };
};

/**
 * Clears a tile, and pays one clearTileCost for it - a tree, a road, stones
 * the world put there, gone there and then. A building standing on it is
 * demolished instead: paid for once, one clearTileCost for every tile of it,
 * and kept, being demolished (Building demolishing), till its last tile is
 * down (#tileDown) - asked again, after a reload say, it is only its tiles
 * still standing sent for again, for nothing (buildingDemolish). The tiles
 * cleared are being cleared from then on (Terrain#beingCleared) - nothing
 * built on them, nor the ground moved under them - until a bulldozer gets
 * there (core/works).
 *
 * @param tile {number}
 * @returns {number[]} the tiles cleared - none where there was nothing to
 *          clear, or not the money to - with what it came to, cost
 */
City.prototype.clearTile = function (tile) {
  var building = this.world.buildingService.get(tile);

  if (demolished(building)) return demolish(this, building);

  var tiles = clearedBy(this, tile),
    terrain = this.world.terrain,
    cost = tiles.length * Config.clearTileCost,
    i;

  if (
    tiles.length === 0 ||
    !this.resourcesService.hasEnoughResource(Resource.money, cost)
  )
    return [];

  //being cleared before any of it goes, till a bulldozer gets there
  for (i = 0; i < tiles.length; i++) terrain.startClearing(tiles[i]);
  for (i = 0; i < tiles.length; i++) terrain.clear(tiles[i]);

  this.resourcesModule.subResource(Resource.money, cost);
  tiles.cost = cost;

  return tiles;
};

/**
 * Demolishes a building (#clearTile): its tiles still standing being cleared
 * - paid for the first time it is asked, every tile of it - and whoever shows
 * it told to send the bulldozers to them (buildingDemolish), the building
 * kept till they have brought it down, a tile at a time (#tileDown).
 */
function demolish(self, building) {
  var d = demolitionOf(self, building),
    terrain = self.world.terrain,
    service = self.world.buildingService,
    tiles = d.tiles;

  if (
    tiles.length === 0 ||
    !self.resourcesService.hasEnoughResource(Resource.money, d.cost)
  )
    return [];

  //nothing of it up yet: gone at once, the bulldozers clearing its ground
  //going on with it (demolitionOf)
  if (d.calledOff) {
    building.tiles().forEach(function (t) {
      terrain.clear(t);
    });
    tiles.cost = 0;
    return tiles;
  }

  var first = !building.demolishing;

  if (first) {
    building.demolishing = true;
    building.down = building.down || [];
    self.resourcesModule.subResource(Resource.money, d.cost);
  }

  tiles.forEach(function (t) {
    terrain.startClearing(t);
  });
  Events.fire(service, service.events.buildingDemolish, {
    building: building,
    tiles: tiles,
  });
  //out of service from now on
  if (first)
    Events.fire(building, building.events.stateChange, building.getState());
  tiles.cost = d.cost;

  return tiles;
}

/**
 * A tile of a building being demolished is down, its rubble pushed away
 * (core/works): the ground there bare - and the building gone once
 * its last tile is.
 *
 * @param tile {number}
 */
City.prototype.tileDown = function (tile) {
  var building = this.world.buildingService.get(tile),
    terrain = this.world.terrain;

  if (building === null || !building.demolishing || building.isDown(tile))
    return;

  building.down.push(tile);
  //a tile of it down: its region is saved again (Logic#touch)
  if (this.world.touch) this.world.touch(building.tile);
  terrain.bare(tile);

  if (building.tilesLeft().length === 0)
    building.tiles().forEach(function (t) {
      terrain.clear(t);
    });
  else Events.fire(building, building.events.stateChange, building.getState());
};

/**
 * What putting code up in the place of what stands on tile would come to -
 * what stands there cleared away first, every tile of it, as clearing it
 * would (#clearTile), and code going up on its ground once it is gone
 * (#replace) - without doing any of it. code has to cover just the ground
 * that stands on, turned rotation times.
 *
 * @param tile {number} any tile of what stands there
 * @param code {number} a building, or a type - any of its variants
 * @param rotation {number} quarter turns, 0..3
 * @returns {{error: number, tile: number, cost: number, clearing: number}}
 *          error an ErrorCode, tile the corner of what stands there; cost
 *          all of it, clearing included - even when the city cannot
 *          afford it (NOT_ENOUGH_RES)
 */
City.prototype.quoteReplace = function (tile, code, rotation) {
  var building = this.world.buildingService.get(tile),
    data = BuildingData[parseInt(code, 10)],
    r = { error: ErrorCode.NONE, tile: tile, cost: 0, clearing: 0 };

  if (
    building === null ||
    building.data.classCode === BuildingClassCode.tree ||
    building.data.classCode === BuildingClassCode.road
  ) {
    r.error = ErrorCode.NOTHING_TO_CLEAR;
    return r;
  }

  r.tile = building.tile;

  if (data === undefined || data.classCode === BuildingClassCode.road) {
    r.error = ErrorCode.BUILDING_NOT_AVAIL;
    return r;
  }

  if (
    Rotation.sizeX(data, rotation) !==
      Rotation.sizeX(building.data, building.rotation) ||
    Rotation.sizeY(data, rotation) !==
      Rotation.sizeY(building.data, building.rotation)
  ) {
    r.error = ErrorCode.WRONG_FOOTPRINT;
    return r;
  }

  var cost = CityBuildings.costOf(parseInt(code, 10)),
    money;

  //demolished, paid for already; being brought down, nothing more to send
  var d = demolitionOf(this, building);

  if (d.tiles.length === 0) {
    r.error = ErrorCode.BEING_CLEARED;
    return r;
  }

  r.clearing = d.cost;
  money = (cost[Resource.money] || 0) + r.clearing;
  r.cost = money;

  if (this.laboratoryService.getAvailableBuildings()[code] !== true)
    r.error = ErrorCode.BUILDING_NOT_AVAIL;
  //one town hall to a city - unless it is the town hall going
  else if (
    parseInt(code, 10) === BuildingCode.cityHall &&
    this.buildingService.cityHall !== null &&
    this.buildingService.cityHall !== building
  )
    r.error = ErrorCode.CITY_HALL_ALREADY_BUILT;
  else if (
    tooHigh(
      this.world.terrain,
      building,
      Levels.heightOf(data, Levels.baseOf(data), rotation),
    )
  )
    r.error = ErrorCode.NO_HEADROOM;
  else if (
    !this.resourcesService.hasEnoughResource(Resource.money, money) ||
    !this.resourcesService.hasEnough(withoutMoney(cost))
  )
    r.error = ErrorCode.NOT_ENOUGH_RES;

  return r;
};

//a bill, but for the money on it
function withoutMoney(cost) {
  var out = {};

  for (var key in cost) if (key !== Resource.money) out[key] = cost[key];

  return out;
}

/**
 * Puts code up in the place of what stands on tile: what stands there
 * cleared away (#clearTile) - fenced off, coming down as the bulldozers get
 * to it, in the game (client/clearworks, client/demolition) - and code
 * going up on its ground, a building site, as soon as the last of it is
 * gone (CityBuildings#replaceLater), its ground kept for it meanwhile. All
 * of it paid for there and then - the clearing and code alike - so that
 * what was asked for goes up whatever the money does meanwhile, and goes
 * up from a save too (CityBuildings#saveReplacing).
 *
 * @param tile {number} any tile of what stands there
 * @param code {number} a building, or a type - any of its variants
 * @param rotation {number} quarter turns, 0..3
 * @param [look] {Object} for one put together out of parts, what it looks
 *        like (client/compoundbuilding) - one is picked for it otherwise
 * @returns {{error: number, tile: number, cost: number, tiles: number[]}}
 *          as #quoteReplace, and the tiles cleared - none, for an error
 */
City.prototype.replace = function (tile, code, rotation, look) {
  code = CityBuildings.variantIn(this.world, parseInt(code, 10), tile);

  var quote = this.quoteReplace(tile, code, rotation),
    tiles;

  if (quote.error !== ErrorCode.NONE)
    return {
      error: quote.error,
      tile: quote.tile,
      cost: quote.cost,
      tiles: [],
    };

  tiles = this.clearTile(tile);

  if (tiles.length === 0)
    return {
      error: ErrorCode.NOT_ENOUGH_RES,
      tile: quote.tile,
      cost: quote.cost,
      tiles: [],
    };

  this.resourcesService.sub(CityBuildings.costOf(code));
  this.buildingService.replaceLater(code, quote.tile, rotation, look);

  return {
    error: ErrorCode.NONE,
    tile: quote.tile,
    cost: quote.cost,
    tiles: tiles,
  };
};

//how hard a blast hits a part of a building so many tiles off the nearest
//part of what went up, out of its health (core/building damage): next to
//it, and across a road from it, all of it - down that part comes - and
//less and less of it further off; and how far off a tree goes over
var BLAST = [100, 100, 100, 70, 35],
  TREES_FALL = 2;

//a part hit less hard than that may come down all the same, the harder the
//likelier: from how hard; and a building burnt out, a shell, comes down
//altogether, hit as hard as that
var GIVES_FROM = 40,
  RUIN_GIVES = 30;

//a number 0..1 for a tile and a salt, the same every time
function hashOf(tile, salt) {
  var h = Math.imul((tile | 0) ^ Math.imul(salt | 0, 0x27d4eb2d), 0x9e3779b1);

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

//the nearest of tiles to a tile, and how far it is: the fewest across or
//along - [distance, the tile]
function nearest(tile, tiles) {
  var x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    best = [Infinity, null];

  tiles.forEach(function (u) {
    var d = Math.max(
      Math.abs(x - Terrain.extractX(u)),
      Math.abs(y - Terrain.extractY(u)),
    );

    if (d < best[0]) best = [d, u];
  });

  return best;
}

//what stands on tile x, y on a level with a cell, more or less (Terrain#near)
function nearBuilding(world, from, x, y) {
  var cells = world.terrain.near(
    from,
    x - Terrain.extractX(from),
    y - Terrain.extractY(from),
    [],
  );

  for (var i = 0; i < cells.length; i++) {
    var b = world.buildingService.get(cells[i]);

    if (b !== null) return b;
  }

  return null;
}

/**
 * What a blast off tiles hits round it (explode) - its parts, the tiles of
 * the building that went up, not its yard: every building within reach of
 * them - nothing that is nobody's, a tree, a heap of rubble, nor a road -
 * every tile of it in reach, and how hard each is hit; a part of the
 * building itself, how hard by how far off it is (BLAST); its yard, if it
 * gets as hard, wrecked. What of each comes down, falls says.
 *
 * @param tiles {number[]} where it went up
 * @param [except] {Building} what went up
 * @param [yard] {function(number): boolean} whether a tile is only a yard,
 *        as whoever draws it knows - as each building knows, without
 * @returns {{building: Building, distance: number, parts: Object[]}[]}
 *          parts {tile, distance, damage, yard} each; nearest first
 */
City.prototype.blast = function (tiles, except, yard) {
  var reach = BLAST.length - 1,
    x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    seen = [],
    out = [];

  if (tiles.length === 0) return out;

  tiles.forEach(function (t) {
    x0 = Math.min(x0, Terrain.extractX(t));
    y0 = Math.min(y0, Terrain.extractY(t));
    x1 = Math.max(x1, Terrain.extractX(t));
    y1 = Math.max(y1, Terrain.extractY(t));
  });

  for (var x = x0 - reach; x <= x1 + reach; x++)
    for (var y = y0 - reach; y <= y1 + reach; y++) {
      var b = nearBuilding(this.world, tiles[0], x, y);

      //nor a building being demolished: the bulldozers bring that down, a
      //tile at a time (demolish)
      if (
        b === null ||
        b === except ||
        b.demolishing ||
        seen.indexOf(b) >= 0 ||
        b.data.classCode === BuildingClassCode.tree ||
        b.data.classCode === BuildingClassCode.road
      )
        continue;

      seen.push(b);

      var parts = [],
        d = Infinity;

      b.tiles().forEach(function (t) {
        var n = nearest(t, tiles)[0];

        if (n > reach || b.isDown(t)) return;

        parts.push({
          tile: t,
          distance: n,
          damage: BLAST[n],
          yard: yard ? yard(t) : b.isYard(t),
        });
        d = Math.min(d, n);
      });

      //only its yard in reach, and that not hard enough to be wrecked - a
      //burnt-out shell, anything of it
      if (
        parts.filter(function (p) {
          return (
            !p.yard || p.damage >= 100 || b.getState() === BuildingState.ruin
          );
        }).length > 0
      )
        out.push({ building: b, distance: d, parts: parts });
    }

  return out.sort(function (a, b) {
    return a.distance - b.distance;
  });
};

/**
 * The trees a blast off tiles knocks down (explode): every tree within
 * TREES_FALL of them - one the world grew, one planted - and the way each
 * goes over, away from the nearest of them: {tile, way, code, rotation,
 * world} each, way "x+", "x-", "y+", "y-".
 *
 * @param tiles {number[]}
 * @returns {Object[]}
 */
City.prototype.treesIn = function (tiles) {
  var service = this.world.buildingService,
    env = this.world.envService,
    seen = {},
    out = [];

  tiles.forEach(function (t) {
    for (var dx = -TREES_FALL; dx <= TREES_FALL; dx++)
      for (var dy = -TREES_FALL; dy <= TREES_FALL; dy++) {
        //(no tree stands under a roof)
        if (Terrain.isUnder(t)) continue;

        var u = t + dx + dy * Terrain.dy;

        if (seen[u]) continue;
        seen[u] = true;

        var b = service.get(u),
          planted =
            b !== null &&
            b.data.classCode === BuildingClassCode.tree &&
            b.data.variantOf !== BuildingCode.rubble,
          code = planted ? b.buildingCode : b === null ? env.getTree(u) : null;

        if (code === null || code === undefined) continue;

        var from = nearest(u, tiles)[1],
          wx = Terrain.extractX(u) - Terrain.extractX(from),
          wy = Terrain.extractY(u) - Terrain.extractY(from),
          way =
            Math.abs(wx) >= Math.abs(wy)
              ? wx >= 0
                ? "x+"
                : "x-"
              : wy >= 0
                ? "y+"
                : "y-";

        out.push({
          tile: u,
          way: way,
          code: code,
          rotation: planted ? b.rotation || 0 : 0,
          world: !planted,
        });
      }
  });

  return out;
};

/**
 * Brings down what stands on tile: gone from the world, the ground under it
 * bare earth, never grown over by the world again (Terrain clear) - a heap
 * of rubble left on every tile of it that was the building itself
 * (CityBuildings#leaveRubble), all of them one pile of its own, and every
 * tile of it that was only its yard - its car park, its playground, its
 * garden, a park - left as it was, wrecked (CityBuildings#leaveWreck); both
 * there till cleared away or built over.
 *
 * @param yard {function(number): boolean} whether a tile of it was only its
 *        yard - as whoever draws it knows; as it knows, without
 * @returns {number[]} every tile of it
 */
function bringDown(self, building, yard) {
  var terrain = self.world.terrain,
    tiles = building.tiles(),
    //a site going up has no yard yet to wreck: bare ground
    wrecks = building.getState() !== BuildingState.underConstruction,
    //which pile its heaps are, of all the piles there are
    pile =
      1 +
      Math.floor(
        self.world.chance(building.tile, building.id, self.world.clock, PILE) *
          2147483646,
      ),
    //burnt out, its rubble charred
    burnt = building.getState() === BuildingState.ruin;

  //which is which, while it still stands to be told
  var yards = tiles.map(function (t) {
    return yard ? !!yard(t) : building.isYard(t);
  });

  tiles.forEach(function (t) {
    terrain.clear(t);
  });

  tiles.forEach(function (t, i) {
    if (yards[i]) {
      if (wrecks) self.buildingService.leaveWreck(t, building);
    } else self.buildingService.leaveRubble(t, pile, building, burnt);
  });

  return tiles;
}

/**
 * Blows up what stands on tile, for nothing - any building at all, a church,
 * a water tower or the town hall as much as a house: it comes down (see
 * bringDown), its rubble not burning, and the blast off it - off
 * the building itself, not its yard - knocks the health out of whatever
 * stands round it (blast), a part of it at a time: a part next to it or
 * across a road from it comes down, a yard as near is wrecked (Building
 * knock), and the rest stands; what has no part of it left standing comes
 * down altogether, rubble and wrecked yards of its own; further off, less of
 * it. And the trees round it go over (treesIn), to lie there till they are
 * cleared away (CityBuildings#leaveFallen). Not a building being demolished:
 * the bulldozers are bringing that down already.
 *
 * @param tile {number} any tile of what stands there
 * @param [yard] {function(number): boolean} whether a tile is only a yard
 *        of what stands on it - as whoever draws it knows: no rubble there,
 *        and no blast off it; as each building knows, without
 * @returns {{error: number, tile: number, tiles: number[], hit: Object[],
 *          trees: Object[]}} error an ErrorCode - NOTHING_TO_CLEAR for
 *          nothing there to blow up, a tree or a road, BEING_CLEARED for one
 *          being demolished; tile the corner of
 *          what stood there, and tiles every tile of it - none, for an
 *          error; hit what the blast got to, {tile, tiles, distance,
 *          health, whole} each - tiles the parts of it that came down, and
 *          whole whether all of it did; trees the ones that went over
 */
City.prototype.explode = function (tile, yard) {
  var building = this.world.buildingService.get(tile),
    self = this;

  if (
    building === null ||
    building.data.classCode === BuildingClassCode.tree ||
    building.data.classCode === BuildingClassCode.road
  )
    return {
      error: ErrorCode.NOTHING_TO_CLEAR,
      tile: tile,
      tiles: [],
      hit: [],
      trees: [],
    };

  if (building.demolishing)
    return {
      error: ErrorCode.BEING_CLEARED,
      tile: tile,
      tiles: [],
      hit: [],
      trees: [],
    };

  var all = building.tiles(),
    //off the building itself - a park, all of it
    built = all.filter(function (t) {
      return !(yard ? yard(t) : building.isYard(t));
    }),
    from = built.length > 0 ? built : all,
    round = this.blast(from, building, yard),
    trees = this.treesIn(from),
    corner = building.tile,
    hit = [];

  building.damage(100);
  bringDown(this, building, yard);

  round.forEach(function (r) {
    hit.push(self.hit(r.building, r.parts, yard, corner));
  });

  //the police and a fire engine called out to it (core/responders)
  if (this.world.responders) this.world.responders.blast(corner, from, this);

  trees.forEach(function (t) {
    var b = self.world.buildingService.get(t.tile);

    if (t.world) self.world.terrain.fell(t.tile);
    else if (b !== null) self.world.terrain.clearTile(t.tile);

    self.buildingService.leaveFallen(t.tile, {
      code: t.code,
      rotation: t.rotation,
      world: t.world,
      way: t.way,
    });
  });

  return {
    error: ErrorCode.NONE,
    tile: corner,
    tiles: all,
    hit: hit,
    trees: trees,
  };
};

/**
 * What of a building a blast hits (blast) comes down: every part of it hit
 * as hard as can be, and of the rest hit less hard, some - the harder, the
 * likelier, the same every time for the same part and the same blast (from)
 * - and its yard, where it is hit as hard as can be, wrecked. And all of it
 * - whole - where none of it would be left standing, or less than half of
 * it; where it is not put together a tile at a time (data/buildings
 * compound) and any of it comes down; where it is burnt out, a shell,
 * anything of it hit at all hard (RUIN_GIVES). What draws it coming down
 * asks first, as the world does after.
 *
 * @param parts {{tile, damage, yard}[]} (blast)
 * @param [yard] {function(number): boolean} whether a tile is only a yard,
 *        as whoever draws it knows - as it knows itself, without
 * @param [from] {number} the tile of what went up
 * @returns {{tiles: number[], whole: boolean}} tiles: its parts and its
 *          yards coming down, that are not down already - every one of
 *          them, whole
 */
City.prototype.falls = function (building, parts, yard, from) {
  var isYard = function (t) {
      return yard ? yard(t) : building.isYard(t);
    },
    own = building.tiles(),
    builtOf = own.filter(function (t) {
      return !isYard(t);
    }),
    burnt = building.getState() === BuildingState.ruin,
    hit = {};

  parts.forEach(function (p) {
    var gives =
      p.damage >= 100 ||
      (!p.yard &&
        p.damage >= GIVES_FROM &&
        hashOf(p.tile, from || 0) <
          (p.damage - GIVES_FROM) / (100 - GIVES_FROM));

    if (gives) hit[p.tile] = true;
  });

  var down = builtOf.filter(function (t) {
      return hit[t] === true && !building.isDown(t);
    }),
    left = builtOf.filter(function (t) {
      return hit[t] !== true && !building.isDown(t);
    }),
    whole =
      (burnt &&
        parts.some(function (p) {
          return p.damage >= RUIN_GIVES;
        })) ||
      (down.length > 0 &&
        (left.length === 0 ||
          !building.data.compound ||
          left.length < builtOf.length / 2));

  return {
    tiles: own.filter(function (t) {
      return !building.isDown(t) && (whole || hit[t] === true);
    }),
    whole: whole,
  };
};

/**
 * A building hit by a blast (explode), parts of it as hard as parts say:
 * which of its tiles are only its yard told it, if it is; the parts of it
 * that come down (falls) down (Building knock), and its health down by as
 * much of it as the blast took out of all its parts together - or down
 * altogether (bringDown), as falls says.
 *
 * @param parts {{tile, damage, yard}[]} (blast)
 * @param [from] {number} the tile of what went up
 * @returns {{tile, tiles, distance, health, whole}}
 */
City.prototype.hit = function (building, parts, yard, from) {
  var tile = building.tile,
    now = this.world.time.now,
    distance = Infinity,
    lost = 0,
    falls = this.falls(building, parts, yard, from);

  if (yard) building.yards = building.tiles().filter(yard);

  parts.forEach(function (p) {
    distance = Math.min(distance, p.distance);
    if (!p.yard) lost += p.damage;
  });

  var built = building.builtTiles().length || building.tiles().length,
    knocked = falls.whole ? [] : building.knock(falls.tiles);

  building.damage(lost / built);

  //all of it coming down (falls) - or a park, all of it yard, wrecked all
  //over
  var ofIt = building.builtTiles().length;

  if (
    falls.whole ||
    (ofIt === 0 && (building.down || []).length === building.tiles().length)
  ) {
    building.damage(100);
    return {
      tile: tile,
      tiles: bringDown(this, building, yard),
      distance: distance,
      health: 0,
      whole: true,
    };
  }

  return {
    tile: tile,
    tiles: knocked,
    distance: distance,
    health: building.getHealth(now),
    whole: false,
  };
};

/**
 * A building come down by itself, so little health left it (core/building
 * hazards) - all of it there is left, no fence, no bulldozer: rubble on
 * what was the building, its yard wrecked (bringDown). Whoever shows it is
 * told first (core/buildings buildingCollapse), what it looks like still
 * there to show coming down, and then once it is down (buildingCollapsed).
 *
 * @param building {Building}
 */
City.prototype.collapse = function (building) {
  var tiles = building.standingTiles(),
    service = this.world.buildingService;

  Events.fire(service, service.events.buildingCollapse, {
    building: building,
    tiles: tiles,
  });
  building.damage(100);
  bringDown(this, building, null);
  Events.fire(service, service.events.buildingCollapsed, {
    tile: building.tile,
    tiles: tiles,
  });
};

/**
 * Sets what stands on tile on fire, for nothing (core/building ignite): it
 * burns down over a day of the game's time - nobody in it, nothing made or
 * paid for meanwhile - into a ruin, there till it is cleared away. Only
 * something standing finished: not a tree nor a road, not one going up, on
 * fire already or burnt down, nor one being demolished.
 *
 * @param tile {number} any tile of what stands there
 * @returns {number} ErrorCode
 */
City.prototype.fireUp = function (tile) {
  var building = this.world.buildingService.get(tile);

  if (
    building === null ||
    building.data.classCode === BuildingClassCode.tree ||
    building.data.classCode === BuildingClassCode.road
  )
    return ErrorCode.NOTHING_TO_CLEAR;

  if (building.getState() !== BuildingState.ready || building.demolishing)
    return ErrorCode.CANT_BURN;

  building.ignite(this.world.time.now);

  return ErrorCode.NONE;
};

//whether something `high` steps high, where a building of a hollow stands,
//would not fit under its ceiling
function tooHigh(terrain, building, high) {
  if (!Terrain.isUnder(building.tile)) return false;

  var top = Math.max.apply(null, building.surface) + high;

  return building.tiles().some(function (t) {
    var c = terrain.ceilingOf(t);

    return c !== null && Math.min.apply(null, c) < top;
  });
}

/**
 * What upgrading the building on tile would come to (core/levels): what it
 * costs and the level it goes up to - or why it cannot be: it has no levels,
 * is not standing finished (going up, on fire, burnt down, being
 * demolished) or is being upgraded already (CANT_UPGRADE), is at the top
 * level (TOP_LEVEL), or the city is short of the money (NOT_ENOUGH_RES, its
 * cost said all the same).
 *
 * @param tile {number}
 * @returns {{error: number, cost: number, level: number}} level the one it
 *          would go up to
 */
City.prototype.quoteUpgrade = function (tile) {
  var building = this.world.buildingService.get(tile),
    r = { error: ErrorCode.NONE, cost: 0, level: 0 };

  if (building === null || !Levels.levelled(building.data))
    r.error = ErrorCode.CANT_UPGRADE;
  else if (building.level >= Levels.MAX) r.error = ErrorCode.TOP_LEVEL;
  else if (
    building.getState() !== BuildingState.ready ||
    building.demolishing ||
    building.upgrading()
  )
    r.error = ErrorCode.CANT_UPGRADE;
  else {
    r.cost = Levels.costOf(building.data, building.level);
    r.level = building.level + 1;
    if (
      tooHigh(
        this.world.terrain,
        building,
        Levels.heightOf(building.data, r.level, building.rotation),
      )
    ) {
      r.cost = 0;
      r.error = ErrorCode.NO_HEADROOM;
      return r;
    }
    if (!this.resourcesService.hasEnoughResource(Resource.money, r.cost))
      r.error = ErrorCode.NOT_ENOUGH_RES;
  }

  return r;
};

/**
 * Upgrades the building on tile to the next level, a storey more on it, for
 * what #quoteUpgrade says: paid for now, it goes on standing as it is, its
 * people and jobs in it, while the storey goes up (Building#upgrade).
 *
 * @param tile {number}
 * @returns {{error: number, cost: number, level: number}} as #quoteUpgrade
 */
City.prototype.upgrade = function (tile) {
  var r = this.quoteUpgrade(tile);

  if (r.error !== ErrorCode.NONE) return r;

  this.resourcesService.subResource(Resource.money, r.cost);
  this.world.buildingService.get(tile).upgrade();

  return r;
};

/**
 * Raises or lowers tiles as one piece of land, whatever shape they make - see
 * Terrain#planLevel for what that does to the ground - and pays for it. The
 * ground belongs to the world, not to the city, so it can be shaped anywhere;
 * the city only foots the bill.
 *
 * Every tile the ground moves under is a tile modified, whether it was picked
 * or only dragged along: each costs terraformTileCost - ten times that for
 * water being raised - plus clearing whatever tree or rock was on it, the
 * ones the player put there included. A building or a road on any of them
 * stays standing where its surface still fits the ground (core/surface), on
 * concrete that takes up the difference, the way OpenTTD lets land be shaped
 * under a building; any other stops the whole thing.
 *
 * @param tiles {number[]}
 * @param direction {number} 1 to raise, -1 to lower
 * @param [moves] {Object[]} instead of a step that way, what was pulled
 *        (Terrain#planMoves)
 * @returns {{error: number, tile: number, cost: number, tiles: number[],
 *          kept: Building[]}} error is an ErrorCode, and tile the tile it is
 *          about; cost is what was paid; tiles every tile the ground moved
 *          under, and kept what stood on them and stays
 */
City.prototype.terraform = function (tiles, direction, moves) {
  if (Terrain.isUnder(tiles[0]))
    return reshape(this, this.quoteTerraform(tiles, direction));

  var quote = this.quoteTerraform(tiles, direction, moves),
    terrain = this.world.terrain,
    keep = Object.create(null),
    i;

  if (quote.error !== ErrorCode.NONE)
    return { error: quote.error, tile: quote.tile, cost: 0 };

  //cleared by hand, since the ground only clears the tiles it never did
  //before
  for (i = 0; i < quote.planted.length; i++)
    terrain.clearTile(quote.planted[i]);

  //what stays stands on its surface where it stood, the ground under it
  //moved
  quote.kept.forEach(function (building) {
    var iter = building.occupiedTiles();

    while (!iter.done) keep[iter.next()] = true;
  });

  terrain.modify(screed(this.world, quote.plan, moves), keep);
  this.resourcesModule.subResource(Resource.money, quote.cost);

  return {
    error: ErrorCode.NONE,
    tile: quote.tile,
    cost: quote.cost,
    tiles: quote.plan.tiles,
    kept: quote.kept,
  };
};

//a plan of moves with what its walls get once made (core/scree) - which moves
//the ground under more tiles, those with nothing on them: cleared as well
function screed(world, plan, moves) {
  if (!moves) return plan;

  var made = weather(world.terrain, plan, function (tile) {
    return (
      world.buildingService.get(tile) !== null ||
      world.terrain.beingCleared(tile) ||
      world.buildingService.reserved(tile)
    );
  });

  if (made.leaned)
    made.tiles = Array.from(new Set(plan.tiles.concat(made.leaned)));

  return made;
}

//what a plan of the hollows (core/hollows) comes to, cost each of them, and
//what is in its way: {error, tile, cost, plan, blocked}, as #quoteTerraform
function quoteReshape(self, plan, cost, tile0) {
  var world = self.world,
    terrain = world.terrain,
    after = terrain.hollowedBy(plan),
    count = plan.put.length + plan.gone.length,
    cells = plan.gone.concat(
      plan.put.map(function (h) {
        return h.cell;
      }),
    ),
    blocked = [],
    check;

  if (count === 0)
    return { error: ErrorCode.NOTHING_TO_DIG, tile: tile0, cost: 0 };

  cells.forEach(function (cell) {
    var b = world.buildingService.get(cell);

    if (
      b !== null &&
      blocked.indexOf(cell) === -1 &&
      !(after.hasCell(cell) && Surface.standsOn(after, b))
    )
      blocked.push.apply(blocked, b.tiles());
  });
  if (blocked.length > 0)
    return {
      error: ErrorCode.TILE_TAKEN,
      tile: blocked[0],
      cost: 0,
      blocked: blocked,
    };

  //as the ground's (#quoteTerraform)
  for (var i = 0; i < cells.length; i++)
    if (
      terrain.beingCleared(cells[i]) ||
      world.buildingService.reserved(cells[i])
    )
      return { error: ErrorCode.BEING_CLEARED, tile: cells[i], cost: 0 };

  check = after.hollows.check(after, after.hollows.tilesOf(plan));
  //without the scree on the ground as well, which goes when it is built on
  if (check.error === ErrorCode.NONE)
    check = after.hollows.check(after.plain(), after.hollows.tilesOf(plan));
  if (check.error !== ErrorCode.NONE)
    return { error: check.error, tile: check.tile, cost: 0 };

  return {
    error: self.resourcesService.hasEnoughResource(Resource.money, count * cost)
      ? ErrorCode.NONE
      : ErrorCode.NOT_ENOUGH_RES,
    tile: tile0,
    cost: count * cost,
    plan: plan,
  };
}

function reshape(self, quote) {
  if (quote.error !== ErrorCode.NONE)
    return { error: quote.error, tile: quote.tile, cost: 0 };

  self.world.terrain.reshape(quote.plan);
  self.resourcesModule.subResource(Resource.money, quote.cost);

  return {
    error: ErrorCode.NONE,
    tile: quote.tile,
    cost: quote.cost,
    tiles: self.world.terrain.hollows.tilesOf(quote.plan),
    kept: [],
  };
}

/**
 * What digging blocks of rock out would come to, or raising the ceilings of
 * taller a storey (core/hollows dig): as #quoteTerraform.
 *
 * @param blocks {number[][]} [tile, the floor's height, steps] each
 * @param [taller] {number[]} cells
 */
City.prototype.quoteDig = function (blocks, taller) {
  return quoteReshape(
    this,
    this.world.terrain.hollows.dig(blocks, taller),
    Config.digTileCost,
    blocks.length > 0 ? blocks[0][0] : taller ? taller[0] : -1,
  );
};

/** Digs what #quoteDig says, as #terraform. */
City.prototype.dig = function (blocks, taller) {
  return reshape(this, this.quoteDig(blocks, taller));
};

/** What putting the rock back into cells would come to, as #quoteTerraform. */
City.prototype.quoteFill = function (cells) {
  return quoteReshape(
    this,
    this.world.terrain.hollows.fill(cells),
    Config.digTileCost,
    cells[0],
  );
};

City.prototype.fill = function (cells) {
  return reshape(this, this.quoteFill(cells));
};

//how far the corner of tile that goes furthest does, steps: what it is
//charged for, where more than one is asked for at once
function stepsOf(before, after, tile) {
  var a = before.tileCorners(tile, [0, 0, 0, 0]),
    b = after.tileCorners(tile, [0, 0, 0, 0]);

  return a.reduce(function (most, h, k) {
    return Math.max(most, Math.abs(b[k] - h));
  }, 1);
}

//whether tile ends up higher
function rises(before, after, tile) {
  function sum(c) {
    return c[0] + c[1] + c[2] + c[3];
  }

  return (
    sum(after.tileCorners(tile, [0, 0, 0, 0])) >
    sum(before.tileCorners(tile, [0, 0, 0, 0]))
  );
}

// What was pulled as a plan (Terrain#planMoves) torn off what is in its way:
// the tiles of a building that would not stand on the ground as it would be,
// those being cleared or kept for one, stay as they are and the rest goes on
// past them. {plan, held: Set of them, blocked: the buildings' among them}
function planRound(world, tiles, moves) {
  var terrain = world.terrain,
    plan = terrain.planMoves(tiles, moves),
    held = new Set(),
    blocked = [];

  if (plan !== null) {
    var after = terrain.after(plan);

    plan.tiles.forEach(function (tile) {
      if (held.has(tile)) return;

      var b = world.buildingService.get(tile);

      if (terrain.beingCleared(tile) || world.buildingService.reserved(tile))
        held.add(tile);
      else if (
        b !== null &&
        BuildingData[b.buildingCode].classCode !== BuildingClassCode.tree &&
        !Surface.standsOn(after, b)
      )
        for (var iter = b.occupiedTiles(); !iter.done;) {
          var t = iter.next();

          held.add(t);
          blocked.push(t);
        }
    });
    if (held.size > 0) plan = terrain.planMoves(tiles, moves, held);
  }

  return { plan: plan, held: held, blocked: blocked };
}

/**
 * What #terraform would do and charge, without doing it: cost is the price
 * even when the city cannot afford it (NOT_ENOUGH_RES), and 0 when it cannot
 * be done at all.
 *
 * @param tiles {number[]}
 * @param direction {number} 1 to raise, -1 to lower
 * @param [moves] {Object[]} instead of a step that way, what was pulled
 *        (Terrain#planMoves)
 * @returns {{error: number, tile: number, cost: number, plan: Object,
 *          planted: number[], kept: Building[], blocked: number[],
 *          held: Set}} plan,
 *          planted and kept - what stays standing - are for
 *          #terraform to carry out: the ground to move and the trees put down
 *          in its way. blocked is, with TILE_TAKEN, every tile the buildings
 *          in the way stand on - the whole of each of them; held, with moves,
 *          the tiles the ground is torn round instead (planRound)
 */
City.prototype.quoteTerraform = function (tiles, direction, moves) {
  if (Terrain.isUnder(tiles[0]))
    return quoteReshape(
      this,
      this.world.terrain.hollows.shift(tiles, direction),
      Config.terraformTileCost,
      tiles[0],
    );

  var world = this.world,
    terrain = world.terrain,
    round = moves ? planRound(world, tiles, moves) : null,
    plan = round !== null ? round.plan : terrain.planLevel(tiles, direction),
    tile0 = tiles[0],
    cost = 0,
    planted = [],
    blocked = [],
    blockers = Object.create(null),
    kept = [],
    keeps = Object.create(null),
    //(the scree of a wall is not paid for)
    before = terrain.plain(),
    after,
    tile,
    building,
    occupied,
    i;

  if (plan === null)
    return { error: ErrorCode.TERRAFORM_TOO_LARGE, tile: tile0, cost: 0 };

  //nothing picked but what is in the way
  if (
    round !== null &&
    round.held.size > 0 &&
    tiles.every(function (tile) {
      return round.held.has(tile | 0);
    })
  )
    return round.blocked.length > 0
      ? {
          error: ErrorCode.TILE_TAKEN,
          tile: round.blocked[0],
          cost: 0,
          blocked: round.blocked,
        }
      : {
          error: ErrorCode.BEING_CLEARED,
          tile: tile0,
          cost: 0,
        };

  after = terrain.after(plan);

  //rock enough left over the caves under it, none of them broken into
  var rock = terrain.hollows.check(after, plan.tiles);

  if (rock.error !== ErrorCode.NONE)
    return {
      error: rock.error,
      tile: rock.tile,
      cost: 0,
      held: round === null ? undefined : round.held,
      plan: plan,
    };

  for (i = 0; i < plan.tiles.length; i++) {
    tile = plan.tiles[i];

    //not where the ground is still being cleared - nor where something is
    //to go up once the rest of it is (CityBuildings#replaceLater)
    if (terrain.beingCleared(tile) || world.buildingService.reserved(tile))
      return { error: ErrorCode.BEING_CLEARED, tile: tile, cost: 0 };

    building = world.buildingService.get(tile);

    //a tree or cliff the player put down goes the way a wild one does
    if (building !== null) {
      //one whose surface fits the ground as it will be stays, on concrete
      //that takes up the difference (core/surface) - the ground under it
      //is paid for all the same
      if (keeps[building.tile] === undefined)
        keeps[building.tile] =
          BuildingData[building.buildingCode].classCode !==
            BuildingClassCode.tree && Surface.standsOn(after, building);

      if (keeps[building.tile] === true) {
        if (kept.indexOf(building) === -1) kept.push(building);
      }
      //every one of them, so that the player sees all there is to
      //move out of the way rather than one at a time
      else if (
        BuildingData[building.buildingCode].classCode !== BuildingClassCode.tree
      ) {
        if (blockers[building.tile] !== true) {
          blockers[building.tile] = true;

          occupied = building.occupiedTiles();
          while (!occupied.done) blocked.push(occupied.next());
        }

        continue;
      } else {
        planted.push(building.tile);
        cost += Config.clearTileCost;
      }
    }

    //what the tile is and what grows there are looked up before the
    //ground moves
    cost +=
      Config.terraformTileCost *
      ((moves ? rises(before, after, tile) : direction > 0) &&
      terrain.getTerrainType(tile) === TerrainType.water
        ? Config.terraformWaterFactor
        : 1) *
      (moves ? stepsOf(before, after, tile) : 1);

    if (world.envService.hasScenery(tile)) cost += Config.clearTileCost;
  }

  if (blocked.length > 0)
    return {
      error: ErrorCode.TILE_TAKEN,
      tile: blocked[0],
      cost: 0,
      blocked: blocked,
    };

  return {
    error: this.resourcesService.hasEnoughResource(Resource.money, cost)
      ? ErrorCode.NONE
      : ErrorCode.NOT_ENOUGH_RES,
    tile: tile0,
    cost: cost,
    plan: plan,
    planted: planted,
    kept: kept,
    held: round === null ? undefined : round.held,
  };
};

/**
 *
 * @returns {number}
 */
City.prototype.id = function () {
  return this._id;
};

/**
 *
 * @param value
 * @returns {*}
 */
City.prototype.name = function (value) {
  if (value !== undefined) {
    this._name = value;
    Events.fire(this, events.rename, value);
    return value;
  }
  return this._name;
};

/**
 *
 * @param value
 * @returns {int}
 */
City.prototype.tile = function (value) {
  if (value !== undefined) return (this._tile = value);
  return this._tile;
};

/**
 * The middle of the town, which is where its name goes and the camera goes
 * back to: its town hall, if one stands in it (CityRoads#townHall) - a
 * town's centre need not be the thick of it, it can be a square or a park -
 * and otherwise the middle of what is part of it, the roads left out.
 * Before anything is, the middle of whatever it has built; before that,
 * where it was founded.
 *
 * @returns {{x: number, y: number}} in tiles, not whole ones
 */
City.prototype.center = function () {
  var hall = this.roadService.townHall(),
    buildings = this.buildingService.getBuildings(),
    on = [],
    all = [],
    classCode,
    b,
    i;

  if (hall !== null) return middleOf([hall]);

  for (i = 0; i < buildings.length; i++) {
    b = buildings[i];
    classCode = b.data.classCode;

    if (
      classCode === BuildingClassCode.road ||
      classCode === BuildingClassCode.tree
    )
      continue;

    all.push(b);
    if (this.roadService.linked(b)) on.push(b);
  }

  if (on.length > 0) return middleOf(on);
  if (all.length > 0) return middleOf(all);

  return {
    x: Terrain.extractX(this.tile()),
    y: Terrain.extractY(this.tile()),
  };
};

//the middle of the footprints of buildings, in tiles
function middleOf(buildings) {
  var x = 0,
    y = 0,
    b,
    i;

  for (i = 0; i < buildings.length; i++) {
    b = buildings[i];

    x +=
      Terrain.extractX(b.tile) + Rotation.sizeX(b.data, b.rotation) / 2 - 0.5;
    y +=
      Terrain.extractY(b.tile) + Rotation.sizeY(b.data, b.rotation) / 2 - 0.5;
  }

  return { x: x / buildings.length, y: y / buildings.length };
}

/**
 * Everything of the city that came from the player: what they named it, where
 * they put it, what they have and what they built. What they cleared away is
 * the world's, and saved with it (see Terrain#save).
 * Anything the game can work out on its own - production, ratings, what the
 * research opened up - is left to it.
 *
 * @returns {Object}
 */
City.prototype.save = function () {
  return {
    id: this._id,
    name: this.name(),
    tile: this.tile(),
    established: this.timeEstablished,
    resources: this.resourcesService.save(),
    population: this.populationService.save(),
    research: this.laboratoryService.save(),
    buildings: this.buildingService.save(),
    //what is to go up where something is coming down for it
    replacing: this.buildingService.saveReplacing(),
  };
};

/**
 * The city's own part of a save by region (core/persistence/regions): all
 * of #save but its buildings and who lives in which - those go by region.
 *
 * @returns {Object}
 */
City.prototype.saveHead = function () {
  return {
    id: this._id,
    name: this.name(),
    tile: this.tile(),
    established: this.timeEstablished,
    resources: this.resourcesService.save(),
    population: { joining: this.populationService.getJoining() },
    research: this.laboratoryService.save(),
    replacing: this.buildingService.saveReplacing(),
  };
};

/**
 * Puts a saved city back together. The order is the one the city grew in:
 * research opens the buildings up, the ground is cleared,
 * and only then does anything stand on it.
 *
 * @param data {Object} as City#save left it
 */
City.prototype.load = function (data) {
  this.name(data.name || "");

  //saves from before it was kept have none: founded at the world's start
  this.timeEstablished =
    typeof data.established === "number" && isFinite(data.established)
      ? data.established
      : 0;

  this.laboratoryService.load(data.research || {});
  //the land a save of before bought (data.area) is no more: the city has
  //it all
  //saves from before the world kept its own cleared tiles have them here -
  //they move over to the world, which saves them from then on
  var cleared = data.clearedTiles || [];
  for (var i = 0; i < cleared.length; i++) this.world.terrain.clear(cleared[i]);

  this.buildingService.load(data.buildings || []);
  //and what was to go up where something was coming down for it, on ground
  //that is clear by now
  this.buildingService.loadReplacing(data.replacing);

  //last, so that nothing the restoring did can show up on the bill
  if (data.resources !== undefined) this.resourcesService.load(data.resources);

  this.populationService.load(data.population);
};

/**
 * @deprecated
 * @returns {{name: *, population: *, maxPopulation: *, x: *, y: *, resources: *, resourceProduce: *, resourceDemand: *, maintenanceCost: *}}
 */
City.prototype.toJSON = function () {
  var data = {
    name: this.name(),
    population: this.populationService.getPopulation(),
    maxPopulation: this.populationService.getCapacity(),
    tile: this.tile(),
    resources: this.resources.getResources(),
    resourceProduce: this.statsService.getCityResourceProduce(),
    resourceDemand: this.statsService.getCityResourceDemand(),
    maintenanceCost: this.statsService.getCityBuildingMaintenanceCost(),
  };

  return data;
};

/**
 * What putting code down on each of anchors would come to as the first of a
 * city - which they would found: quoted the way CityBuildings#quoteSelection
 * quotes, out of what a city is founded with, for anything that is offered to
 * be built.
 *
 * @param world
 * @param code {number}
 * @param anchors {number[]}
 * @param [rotation] {number}
 * @returns {Array} as CityBuildings#quoteSelection
 */
City.quoteFounding = function (world, code, anchors, rotation) {
  var data = BuildingData[code];

  if (data === undefined || data.hidden) return [];

  return CityBuildings.quote(
    {
      world: world,
      resources: CityResources.START,
      available: null,
      cityHall: false,
    },
    code,
    anchors,
    rotation,
  );
};

/**
 * A city, founded where the first of it is to go up - which the founder
 * builds then, as any other.
 *
 * @param world
 * @param tile
 * @param name
 * @returns {City}
 */
City.establish = function (world, tile, name) {
  var city = new City(world, tile);
  city.name(name);
  return city;
};

export default City;
