import Events from "shared/events";
import CityBuildings from "./citybuildings";
import CityTilesParams from "./citytilesparams";
import CityWater from "./citywater";
import CityRoads from "./cityroads";
import ServiceCode from "isometrica/core/servicecode";
import Resource from "isometrica/core/resourcecode";
import BuildingCode from "isometrica/data/buildingcode";
import BuildingClassCode from "isometrica/data/classcode";
import BuildingData from "isometrica/data/buildings";
import * as Clearing from "isometrica/core/clearing";
import * as Shaping from "isometrica/core/shaping";
import * as Sites from "isometrica/core/sites";
import Terrain from "isometrica/core/terrain";
import ErrorCode from "isometrica/core/errorcode";
import Rotation from "isometrica/core/rotation";
import BuildingState from "isometrica/core/buildingstate";

var events =
  (City.events =
  City.prototype.events =
    {
      update: 0,
      rename: 1,
    });

//the economy its cities are on. None to fall back on: it would be another game
function rulesOf(cities) {
  if (!cities.rules)
    throw new Error(
      "A city is given no rules: what things cost and who lives on what are the game's (CityService)",
    );

  return cities.rules;
}

/**
 *
 * @param cities {CityService} of the world it is in
 * @param tile
 * @param [id] {number} its name, from a save: the world's next otherwise
 *        (CityService#nameCity)
 * @constructor
 */
function City(cities, tile, id) {
  var world = cities.root;

  this.update = Events.event(events.update);
  this.rename = Events.event(events.rename);

  this.root = this.world = world;
  this.cities = cities;
  this.rules = rulesOf(cities);
  this._id = cities.nameCity(id);
  this._tile = tile;
  //founded when, game time (VTime#now: saved, unlike Logic#clock); a save
  //puts its own back (#load)
  this.timeEstablished = world.time ? world.time.now : 0;

  //what is the game's of it: made here, started below
  var open = this.rules.open(this);

  this.tilesParams = this.tileParamsService = new CityTilesParams(this);
  this.resourcesModule =
    this.resources =
    this.resourcesService =
      open.resources;
  this.statsService = open.stats;
  this.populationService = this.population = open.population;
  this.jobs = this.jobsService = open.jobs;
  this.lab = this.laboratoryService = open.lab;
  this.buildings = this.buildingService = new CityBuildings(this);
  this.water = this.waterService = new CityWater(this);
  this.roads = this.roadService = new CityRoads(this);

  //in this order: it is who of them is told of a tick first (and of a
  //building gone), which is how the game goes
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
//the game's economy, its cities' (CityService)
City.prototype.rules = null;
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
 * How many people a house of it has room for, as it stands: none till it is
 * finished, none being demolished - and nobody moves into one that is not part
 * of the city, or has no street to it or no water in it.
 *
 * @param building {Building}
 * @returns {number}
 */
City.prototype.bedsOf = function (building) {
  return inUse(this, building) ? building.bedsAtLevel() : 0;
};

/**
 * How many people a building of it can employ: none, like a house full of
 * nobody, until it is built and has everything it needs.
 *
 * @param building {Building}
 * @returns {number}
 */
City.prototype.jobsOf = function (building) {
  return building.data.jobs && inUse(this, building)
    ? building.jobsAtLevel()
    : 0;
};

//whether anybody can live or work in it. (What it goes without is asked of the
//city it is of, which is the first, whoever asks: CityService#of)
function inUse(self, building) {
  return (
    building.getState() === BuildingState.ready &&
    !building.demolishing &&
    self.cities.of(building).missing(building) === null
  );
}

/**
 * What a building did for the treasury on the last tick (the rules' income).
 *
 * @param building {Building}
 * @returns {number} money per tick, negative when it costs more than it brings
 */
City.prototype.getBuildingIncome = function (building) {
  return this.rules.income(this, building);
};

/**
 * Where the city's money came from and went on the last tick (the rules'
 * budget).
 */
City.prototype.getBudget = function () {
  return this.rules.budget(this);
};

/**
 * How many people all the houses have room for, jobs or no jobs - unlike
 * the population's getCapacity, which may count only those there is work for.
 *
 * @returns {number}
 */
City.prototype.getHousingSlots = function () {
  var buildings = this.buildingService.getBuildings(),
    r = 0,
    i;

  for (i = 0; i < buildings.length; i++) r += this.bedsOf(buildings[i]);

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

/**
 * What clearing these tiles would come to - one clearTile for every
 * tile it clears, every tile of a building on any of them - without
 * clearing any of them.
 *
 * @param tiles {number[]}
 * @returns {{error: number, tile: number, cost: number}} as #quoteTerraform;
 *          BEING_CLEARED, rather than nothing to clear, for tiles still
 *          being cleared from before (Terrain#beingCleared)
 */
City.prototype.quoteClear = function (tiles) {
  var asked = Clearing.survey(this.world, tiles),
    cost = asked.takes * this.rules.prices.clearTile;

  return {
    error:
      asked.error !== ErrorCode.NONE
        ? asked.error
        : this.resourcesService.hasEnoughResource(Resource.money, cost)
          ? ErrorCode.NONE
          : ErrorCode.NOT_ENOUGH_RES,
    tile: tiles[0],
    cost: cost,
  };
};

/**
 * Clears a tile (core/clearing), and pays one clearTile for it - a tree, a
 * road, stones the world put there. A building standing on it is demolished
 * instead: paid for once, one clearTile for every tile of it - asked again,
 * after a reload say, it is only its tiles still standing sent for again, for
 * nothing.
 *
 * @param tile {number}
 * @returns {number[]} the tiles cleared - none where there was nothing to
 *          clear, or not the money to - with what it came to, cost
 */
City.prototype.clearTile = function (tile) {
  var plan = Clearing.planOf(this.world, tile),
    tiles = plan.tiles,
    cost = plan.takes * this.rules.prices.clearTile;

  if (
    tiles.length === 0 ||
    !this.resourcesService.hasEnoughResource(Resource.money, cost)
  )
    return [];

  //a demolition before anybody is told of it, ground once it is clear
  if (plan.first) this.resourcesModule.subResource(Resource.money, cost);
  Clearing.carryOut(this.world, plan);
  if (plan.building === null)
    this.resourcesModule.subResource(Resource.money, cost);
  tiles.cost = cost;

  return tiles;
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
  var kind = parseInt(code, 10),
    planned = Sites.planReplace(this.world, tile, kind, rotation),
    r = { error: planned.error, tile: planned.tile, cost: 0, clearing: 0 },
    cost,
    money;

  if (r.error !== ErrorCode.NONE) return r;

  cost = this.rules.costOf(kind);
  //demolished, paid for already
  r.clearing = planned.takes * this.rules.prices.clearTile;
  money = (cost[Resource.money] || 0) + r.clearing;
  r.cost = money;

  if (this.laboratoryService.getAvailableBuildings()[code] !== true)
    r.error = ErrorCode.BUILDING_NOT_AVAIL;
  //one town hall to a city - unless it is the town hall going
  else if (
    kind === BuildingCode.cityHall &&
    this.buildingService.cityHall !== null &&
    this.buildingService.cityHall !== planned.building
  )
    r.error = ErrorCode.CITY_HALL_ALREADY_BUILT;
  else if (
    Sites.headroom(this.world, planned.building, kind, rotation) !==
    ErrorCode.NONE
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
 * gone (core/sites replaceLater), its ground kept for it meanwhile. All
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
  code = Sites.variantIn(this.world, parseInt(code, 10), tile);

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

  this.resourcesService.sub(this.rules.costOf(code));
  this.world.sites.replaceLater(code, quote.tile, rotation, look, this._id);

  return {
    error: ErrorCode.NONE,
    tile: quote.tile,
    cost: quote.cost,
    tiles: tiles,
  };
};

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
  var planned = Sites.planUpgrade(this.world, tile),
    building = planned.building,
    r = { error: planned.error, cost: 0, level: planned.level };

  if (r.error !== ErrorCode.NONE) return r;

  r.cost = this.rules.upgradeCost(building.buildingCode, building.level);
  if (!this.resourcesService.hasEnoughResource(Resource.money, r.cost))
    r.error = ErrorCode.NOT_ENOUGH_RES;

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
 * or only dragged along: each costs terraformTile - ten times that for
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

  var quote = this.quoteTerraform(tiles, direction, moves);

  if (quote.error !== ErrorCode.NONE)
    return { error: quote.error, tile: quote.tile, cost: 0 };

  Shaping.moveGround(this.world, quote, moves);
  this.resourcesModule.subResource(Resource.money, quote.cost);

  return {
    error: ErrorCode.NONE,
    tile: quote.tile,
    cost: quote.cost,
    tiles: quote.plan.tiles,
    kept: quote.kept,
  };
};

//what the world has planned (core/shaping) as it is answered, at cost: why it
//cannot be, for nothing, or is not to be had for the money
function priced(self, planned, cost) {
  var r = Object.assign(
    { error: planned.error, tile: -1, cost: cost },
    planned,
  );

  delete r.takes;
  if (r.error !== ErrorCode.NONE) r.cost = 0;
  else if (!self.resourcesService.hasEnoughResource(Resource.money, cost))
    r.error = ErrorCode.NOT_ENOUGH_RES;

  return r;
}

function reshape(self, quote) {
  if (quote.error !== ErrorCode.NONE)
    return { error: quote.error, tile: quote.tile, cost: 0 };

  Shaping.moveHollows(self.world, quote);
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
 * taller a storey (core/shaping planDig): as #quoteTerraform.
 *
 * @param blocks {number[][]} [tile, the floor's height, steps] each
 * @param [taller] {number[]} cells
 */
City.prototype.quoteDig = function (blocks, taller) {
  var planned = Shaping.planDig(this.world, blocks, taller);

  return priced(this, planned, planned.takes * this.rules.prices.digTile);
};

/** Digs what #quoteDig says, as #terraform. */
City.prototype.dig = function (blocks, taller) {
  return reshape(this, this.quoteDig(blocks, taller));
};

/** What putting the rock back into cells would come to, as #quoteTerraform. */
City.prototype.quoteFill = function (cells) {
  var planned = Shaping.planFill(this.world, cells);

  return priced(this, planned, planned.takes * this.rules.prices.digTile);
};

City.prototype.fill = function (cells) {
  return reshape(this, this.quoteFill(cells));
};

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
  var prices = this.rules.prices,
    planned,
    takes;

  if (Terrain.isUnder(tiles[0])) {
    planned = Shaping.planShift(this.world, tiles, direction);

    return priced(this, planned, planned.takes * prices.terraformTile);
  }

  planned = Shaping.planGround(this.world, tiles, direction, moves);
  takes = planned.takes;

  return priced(
    this,
    planned,
    takes === undefined
      ? 0
      : prices.terraformTile *
          (takes.land + takes.water * prices.terraformWater) +
          prices.clearTile * takes.clear,
  );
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
  this.world.sites.loadReplacing(data.replacing, this._id);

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
 * @param cities {CityService}
 * @param code {number}
 * @param anchors {number[]}
 * @param [rotation] {number}
 * @returns {Array} as CityBuildings#quoteSelection
 */
City.quoteFounding = function (cities, code, anchors, rotation) {
  var data = BuildingData[code];

  if (data === undefined || data.hidden) return [];

  return CityBuildings.quote(
    {
      world: cities.root,
      rules: rulesOf(cities),
      resources: cities.rules.start,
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
 * @param cities {CityService}
 * @param tile
 * @param name
 * @returns {City}
 */
City.establish = function (cities, tile, name) {
  var city = new City(cities, tile);
  city.name(name);
  return city;
};

export default City;
