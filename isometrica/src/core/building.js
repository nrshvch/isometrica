/**
 * Created with JetBrains WebStorm.
 * User: User
 * Date: 20.09.13
 * Time: 18:56
 * To change this template use File | Settings | File Templates.
 */
import BuildingState from "./buildingstate";
import Resources from "./resources";
import Events from "events";
import VTime from "./vtime";
import Burning from "./burning";
/**
 * @type {BuildingClassCode}
 */
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import TileIterator from "./tileiterator";
/**
 * @type {TileIteratorRadial}
 */
import TileIteratorRadial from "./tileiteratorradial";
/**
 * @type {TerrainType}
 */
import TerrainType from "./terraintype";
/**
 * @type {GatherReq}
 */
import GatherReq from "./gatherreq";
import Terrain from "./terrain";

import Construction from "./construction";
import Rotation from "./rotation";
import Surface from "./surface";
import Levels from "./levels";

var events = {
  stateChange: 0,
};

function Building() {
  Construction.constructor(this);

  this.producing = {};
  this.demanding = {};
}

Building.events = events;

Building.prototype = Object.create(Construction.prototype);
Building.prototype.constructor = Building;

Building.prototype.createdAt = null; //game time
Building.prototype.demanding = null;
Building.prototype.producing = null;
Building.prototype.permanent = true;
//what it looks like, for a building put together out of parts: picked for it
//by whoever first draws it, and kept in the save with the rest of it - the
//core only keeps it, see client/compoundbuilding
Building.prototype.look = null;
//when it was set on fire, of the game's time (ignite) - kept in the save -
//or null for one that never was
Building.prototype.fire = null;

//how sound it is, 0..100 (getHealth): knocked about by a blast next to it
//(City#explode, damage) - kept in the save - and down once there is none
//of it left
Building.prototype.health = 100;

//the tiles of it that are down - a part of the building come down, a heap
//of rubble there now; a yard wrecked - knocked down by a blast next to it
//(City#explode, knock), the rest of it standing; kept in the save - or
//null for none
Building.prototype.down = null;

//the tiles of it that are only its yard - a car park, a playground, a
//garden - as whoever draws it has said (City#explode); kept in the save -
//or null, not known
Building.prototype.yards = null;

//how likely it is to come down by itself, or catch fire, by how little
//health it has (hazards): none at all over HAZARD; the hours it stands,
//on average, with none left, and the hours it goes before catching fire
//with next to none
var HAZARD = 50,
  COLLAPSES = 4,
  CATCHES = 36;

var HOUR = 3600000;

/**
 * How a fire goes, of the game's time from when it was set: the building
 * burns, a window at a time and then a floor, till it comes down (BURNS);
 * what is left of it burns on (REMAINS), then smoulders (SMOULDERS) - and
 * after that it is a cold ruin, till it is cleared away. A day in all.
 */
Building.BURNS = 7 * HOUR;
Building.REMAINS = 15 * HOUR;
Building.SMOULDERS = 24 * HOUR;

//how sound a building on fire has to be still for its fire to be put out
//(putOut) - under it, it is a wreck that may come down or catch fire by
//itself anyway (hazards)
Building.HAZARD = HAZARD;

/**
 * Sets it on fire at the game's time at: nobody lives or works in it from
 * then on, it makes nothing and costs nothing (BuildingState burning) -
 * and it burns down (burn).
 *
 * @param at {number} the game's time, ms
 */
Building.prototype.ignite = function (at) {
  this.fire = at;
  //going up no further (Buildings#due), nor a storey more
  this._dueAt = -1;
  this._upgradeAt = null;
  this._state = BuildingState.burning;
  Events.fire(this, Construction.events.stateChange, this._state);
};

/**
 * Its fire put out at the game's time now (City#putOut): standing again as
 * sound as the fire left it (getHealth), people and work back in it.
 *
 * @param now {number} the game's time, ms
 */
Building.prototype.putOut = function (now) {
  this.health = Math.floor(this.getHealth(now));
  this.fire = null;
  this._state = BuildingState.ready;
  Events.fire(this, Construction.events.stateChange, this._state);
};

/**
 * Has it come down, if it has burnt long enough by now - the game's time,
 * ms: a ruin from then on (BuildingState ruin). Told every tick, and by
 * whoever shows it burning, by its own clock.
 *
 * @param now {number}
 */
Building.prototype.burn = function (now) {
  if (
    this._state !== BuildingState.burning ||
    this.fire === null ||
    now - this.fire < Building.BURNS
  )
    return;

  this._state = BuildingState.ruin;
  Events.fire(this, Construction.events.stateChange, this._state);
};

/**
 * How sound it is now, 0..100 - the game's time now, ms: as sound as it has
 * been left by whatever has knocked it about (damage), and on fire, less and
 * less of that as it burns, none once it is down (BURNS); burnt down, none.
 *
 * @param now {number}
 * @returns {number}
 */
Building.prototype.getHealth = function (now) {
  if (this._state === BuildingState.ruin) return 0;

  if (this._state === BuildingState.burning && this.fire !== null)
    return (
      this.health *
      Math.max(0, Math.min(1, 1 - (now - this.fire) / Building.BURNS))
    );

  return this.health;
};

/**
 * How sound it would be now (getHealth) with so much more knocked off it -
 * for whoever shows it coming down to know before it does.
 *
 * @param amount {number} 0..100
 * @param now {number} the game's time, ms
 * @returns {number}
 */
Building.prototype.healthAfter = function (amount, now) {
  var was = this.health,
    out;

  this.health = Math.max(0, was - Math.max(0, amount));
  out = this.getHealth(now);
  this.health = was;

  return out;
};

/**
 * Knocks so much of its health off it (getHealth) - none left, it is to
 * come down.
 *
 * @param amount {number} 0..100
 * @returns {number} how much of it is left
 */
Building.prototype.damage = function (amount) {
  this.health = Math.max(0, this.health - Math.max(0, amount));

  return this.health;
};

/**
 * Whether a tile of it is down (knock): a part of the building come down,
 * a yard wrecked.
 */
Building.prototype.isDown = function (tile) {
  return this.down !== null && this.down.indexOf(tile) >= 0;
};

/**
 * Whether a tile of it is only its yard, as far as is known (yards).
 */
Building.prototype.isYard = function (tile) {
  return this.yards !== null && this.yards.indexOf(tile) >= 0;
};

/**
 * Every tile of it, and of those the ones of the building itself - not its
 * yard - and of those the ones still standing.
 *
 * @returns {number[]}
 */
Building.prototype.tiles = function () {
  var out = [],
    iter = this.occupiedTiles();

  while (!iter.done) out.push(iter.next());

  return out;
};

Building.prototype.builtTiles = function () {
  var self = this;

  return this.tiles().filter(function (t) {
    return !self.isYard(t);
  });
};

Building.prototype.standingTiles = function () {
  var self = this;

  return this.builtTiles().filter(function (t) {
    return !self.isDown(t);
  });
};

/**
 * Knocks tiles of it down - parts of the building come down to heaps of
 * rubble, yards wrecked - the rest standing as it was; drawn so at once.
 *
 * @param tiles {number[]}
 * @returns {number[]} the ones that were not down already
 */
Building.prototype.knock = function (tiles) {
  var self = this,
    now = tiles.filter(function (t) {
      return !self.isDown(t);
    });

  if (now.length === 0) return now;

  this.down = (this.down || []).concat(now);
  Events.fire(this, Construction.events.stateChange, this._state);

  return now;
};

//a chance of this tick for it, from the world's seed, where it stands, its
//name and the game's time (Logic#chance): the same played again
function chance(self, salt) {
  return self.world.chance(self.tile, self.id, self.world.time.now, salt);
}

/**
 * Whether, so little health left, it comes down by itself or catches fire
 * this tick - more likely the less health it has, and none of it over
 * HAZARD: with none, it stands COLLAPSES hours or so; with next to none it
 * catches fire in CATCHES or so. Coming down, the city brings it down
 * (City#collapse); on fire, it burns (ignite). Being demolished, neither:
 * the bulldozers bring it down, a tile at a time.
 *
 * @param hours {number} how long a tick is, hours
 * @returns {boolean} whether it came down
 */
function hazards(self, hours) {
  var health = self.health;

  if (
    self._state !== BuildingState.ready ||
    self.demolishing ||
    health >= HAZARD
  )
    return false;

  var k = 1 - health / HAZARD,
    city = self.getCity(),
    collapse = health <= 0 ? 1 / COLLAPSES : (k * k * k) / (COLLAPSES * 6),
    fire = (k * k) / CATCHES;

  if (city !== null && chance(self, 1) < 1 - Math.exp(-collapse * hours)) {
    city.collapse(self);
    return true;
  }

  if (health > 0 && chance(self, 2) < 1 - Math.exp(-fire * hours))
    self.ignite(self.world.time.now);

  return false;
}

/**
 * Whether, gutted by fire to its frame of concrete, it comes down now - as
 * a building of it may some hours after (core/burning collapsesAt): the
 * city brings it down (City#collapse) - unless the bulldozers are bringing
 * it down already (demolishing).
 *
 * @returns {boolean} whether it came down
 */
function fallsLater(self) {
  if (self._state !== BuildingState.ruin || self.demolishing) return false;

  var at = Burning.collapsesAt(self),
    city = self.getCity();

  if (at === null || city === null || self.world.time.now < at) return false;

  city.collapse(self);

  return true;
}

/**
 * Put back on fire as a save has it, set at at - burning still, or burnt
 * down by now.
 */
Building.prototype.restoreFire = function (at) {
  this.fire = at;
  this._dueAt = -1;
  this._upgradeAt = null;
  this._state =
    this.world.time.now - at >= Building.BURNS
      ? BuildingState.ruin
      : BuildingState.burning;
};
//what it stands on (core/surface): a road's own, a building's flat at the
//highest corner under it as it went up - kept as the ground is shaped under
//it (City#terraform), and in the save. Null for a tree
Building.prototype.surface = null;
//a demolition under way (City#clearTile): paid for, fenced off, the building
//coming down a tile at a time as the bulldozers get to it - nobody in it,
//nothing made or wanted of it - its tiles down already as down has them
//(City#tileDown), the ground bare there. Kept in the save: after a reload it
//stands as far down as it had come, fenced off still, till the bulldozers
//are sent to the rest of it - which is paid for already
Building.prototype.demolishing = false;
//how far it has been upgraded (core/levels): a block of flats or offices
//from the level it was put up at, a storey a level - kept in the save; 0
//for anything with no levels
Building.prototype.level = 0;
//an upgrade to the next level going on (upgrade): when it started on the
//world's clock, which may be before it began (a save opened again) - or
//null for none
Building.prototype._upgradeAt = null;
Building.prototype.events = events;

/**
 * Its tiles not down - its yard as well as the building itself: what of it a
 * demolition is still to bring down (City#clearTile).
 *
 * @returns {number[]}
 */
Building.prototype.tilesLeft = function () {
  var self = this;

  return this.tiles().filter(function (tile) {
    return !self.isDown(tile);
  });
};

Building.prototype.init = function (world, code, tile, rot, done) {
  Construction.init(this, world, code, tile, rot, done);

  //the level it goes up at - not a change to save (its own field, not the
  //setter's: the build marks its region)
  this._level = Levels.baseOf(this.data);

  this.surface = Surface.of(world.terrain, this);

  this.createdAt = this.createdAt || this.world.time.now;

  Events.on(this, Construction.events.stateChange, onStateChange, this);

  if (this.data.classCode !== BuildingClassCode.tree) {
    Events.once(
      this,
      "dispose",
      onDispose,
      Events.on(this.world, this.world.events.tick, onTick, this),
    );
  }
};

Building.prototype.dispose = function () {
  Events.fire(this, "dispose");
};

/**
 * Has a storey more go up on it - an upgrade to the next level (City#upgrade,
 * core/levels), paid for: it goes on standing as it is, its people and jobs
 * in it, for Levels.timeOf on the world's clock, and is a level up once that
 * is over (finish, by Buildings#due) - and whoever draws it told.
 *
 * @param [progress] {number} 0..1, how far along it is already - one coming
 *        back from a save picks up where it was left
 */
Building.prototype.upgrade = function (progress) {
  var time = Levels.timeOf(this.data);

  this._upgradeAt =
    Construction.clockOf(this.world) -
    Math.min(1, Math.max(0, progress || 0)) * time;
  if (this.world.buildings && this.world.buildings.schedule)
    this.world.buildings.schedule(this, this._upgradeAt + time);
  Events.fire(this, Construction.events.stateChange, this._state);
};

/**
 * Whether an upgrade is going on: one started, and it stands as it did then
 * - not on fire nor being demolished since.
 *
 * @returns {boolean}
 */
Building.prototype.upgrading = function () {
  return (
    this._upgradeAt !== null &&
    this._state === BuildingState.ready &&
    !this.demolishing
  );
};

/**
 * How far along the upgrade going on is, 0..1 - or null for none.
 *
 * @returns {number|null}
 */
Building.prototype.upgradeProgress = function () {
  if (!this.upgrading()) return null;

  return Math.min(
    1,
    Math.max(
      0,
      (Construction.clockOf(this.world) - this._upgradeAt) /
        Levels.timeOf(this.data),
    ),
  );
};

/**
 * When what goes on is to be finished on the world's clock: an upgrade, or
 * going up (Construction) - -1 for nothing.
 *
 * @returns {number}
 */
Building.prototype.dueAt = function () {
  return this.upgrading()
    ? this._upgradeAt + Levels.timeOf(this.data)
    : this._dueAt;
};

/**
 * Finished, there and then (Buildings#due): an upgrade, a level up from
 * now; or going up (Construction).
 */
Building.prototype.finish = function () {
  if (!this.upgrading()) {
    Construction.prototype.finish.call(this);
    return;
  }

  this._upgradeAt = null;
  this.level = Math.min(Levels.MAX, this.level + 1);
  Events.fire(this, Construction.events.stateChange, this._state);
};

/**
 * How many it has beds for at its level, as it stands or not (Levels scaled).
 *
 * @returns {number}
 */
Building.prototype.bedsAtLevel = function () {
  return Levels.scaled(this.data, this.level, this.data.citizenCapacity || 0);
};

/**
 * How many it has jobs for at its level, as it stands or not.
 *
 * @returns {number}
 */
Building.prototype.jobsAtLevel = function () {
  return Levels.scaled(this.data, this.level, this.data.jobs || 0);
};

Building.prototype.citizenCapacity = function () {
  var data = BuildingData[this.buildingCode];

  if (this._state !== BuildingState.ready || this.demolishing) return 0;

  //nobody moves into a house that is not part of the city, or has no street
  //to it or no water in it
  var city = this.getCity();

  if (city !== null && city.missing(this) !== null) return 0;

  return data.citizenCapacity ? this.bedsAtLevel() : 0;
};

/**
 * @returns {number} how many people it can employ - none, like a house full of
 *                   nobody, until it is built and has everything it needs
 */
Building.prototype.jobs = function () {
  var data = BuildingData[this.buildingCode];

  if (!data.jobs || this._state !== BuildingState.ready || this.demolishing)
    return 0;

  var city = this.getCity();

  if (city !== null && city.missing(this) !== null) return 0;

  return this.jobsAtLevel();
};

function onDispose(self, args, tickSubscriptionId) {
  Events.off(self.world, self.world.events.tick, tickSubscriptionId);

  self._state = BuildingState.none;
  updateEffectOnTileParams(self);
}

function checkFullfilRequirements(self) {
  var world = self.world;
  var data = BuildingData[self.buildingCode];
  //turned round, the footprint's sides swap
  var sizeX = Rotation.sizeX(data, self.rotation),
    sizeY = Rotation.sizeY(data, self.rotation);

  if (!world) throw "World is not set yet";

  if (data.requirement === GatherReq.inGrassLand) {
    var occupiedIterator = self.occupiedTiles();

    while (!occupiedIterator.done) {
      var tile = occupiedIterator.next();
      var terrainType = world.terrain.getTerrainType(tile);
      if (terrainType !== TerrainType.grass) return false;
    }
  } else if (data.requirement === GatherReq.nearTree) {
    var iter = new TileIterator(
      self.tile - Terrain.dx,
      self.tile - Terrain.dy,
      sizeX + 2,
      sizeY + 2,
    );
    while (!iter.done) {
      tile = iter.next();
      var b = world.buildings.get(tile);

      if (b === undefined && world.envService.hasTree(tile)) return true;
      else if (b !== null) {
        var d = BuildingData[b.buildingCode];
        if (d.classCode === BuildingClassCode.tree) return true;
      }
    }
  } else if (data.requirement === GatherReq.nearWater) {
    iter = new TileIterator(
      self.tile - Terrain.dx,
      self.tile - Terrain.dy,
      sizeX + 2,
      sizeY + 2,
    );
    while (!iter.done) {
      tile = iter.next();
      var t = world.terrain.getTerrainType(tile);
      if (t === TerrainType.water || t === TerrainType.shore) {
        return true;
      }
    }
  }

  return true;
}

/**
 * Updates params of tiles that are affected by effect of this building
 * @param self
 */
function updateEffectOnTileParams(self) {
  var key = "building_" + self.id;
  var paramsMan = self.world.tileParams;
  var circle, tile, data, tilesParams, effect, effectRadius;

  data = BuildingData[self.buildingCode];
  effect = data.tileEffect || null;
  effectRadius = data.tileEffectRadius || 1;

  if (self._state === BuildingState.ready) {
    if (effect !== null) {
      if (paramsMan.has(key)) paramsMan.remove(key);

      circle = new TileIteratorRadial(self.tile, effectRadius);
      tilesParams = {};

      while (!circle.done) {
        tile = TileIteratorRadial.next(circle);
        tilesParams[tile] = effect;
      }

      paramsMan.add(key, tilesParams);
    }
  } else {
    if (effect !== null && paramsMan.has(key)) paramsMan.remove(key);
  }
}

function onTick(sender, args, self) {
  self.getCity();
  self.burn(self.world.time.now);
  //come down by itself: gone
  if (hazards(self, VTime.millisecondsPerTick / HOUR)) return;
  if (fallsLater(self)) return;

  //coming down: nothing made, nothing wanted
  if (self.demolishing) {
    Resources.clear(self.producing);
    Resources.clear(self.demanding);
    return;
  }

  produce(self);
  demand(self);
}

function onStateChange(sender, args, self) {
  updateEffectOnTileParams(self);
}

function produce(self) {
  Resources.clear(self.producing);

  var data = BuildingData[self.buildingCode];
  var city = self.getCity();

  //before a city is founded there is no treasury to pay into
  if (city === null) return;

  //a shop with no street to it or no water in it takes nothing over the counter
  if (city.missing(self) !== null) return;

  if (
    self._state == BuildingState.ready &&
    (data.requirement === undefined ||
      data.requirement === GatherReq.none ||
      checkFullfilRequirements(self))
  ) {
    //a business makes what it makes only as far as it has the people for
    //it - and a storey's worth more for every storey it has been upgraded
    Resources.mul(
      self.producing,
      data.producing,
      city.jobs.getStaffing(self) * Levels.share(data, self.level),
    );
    city.resources.add(self.producing);
  }
}

function demand(self) {
  Resources.clear(self.demanding);

  var data = BuildingData[self.buildingCode];
  var city = self.getCity();

  if (city === null) return;

  //a town nobody has moved into yet runs up no bills - the player gets to
  //look around before the clock starts ticking
  if (city.population.getPopulation() === 0) return;

  //and what is cut off from it is not the city's to keep up
  if (city.roadService.cutOff(self) !== null) return;

  if (self._state == BuildingState.ready) {
    Resources.add(self.demanding, self.demanding, data.demanding);

    city.resources.sub(self.demanding);
  }
}

//what of a building goes into its save, kept behind a setter that marks its
//region changed (Logic#touch), whoever sets it - so that a save by region
//writes the regions changed, not the world (core/persistence/regions)
var SAVED = [
  "look",
  "fire",
  "health",
  "down",
  "yards",
  "demolishing",
  "surface",
  "level",
];

SAVED.forEach(function (name) {
  var own = "_" + name;

  Building.prototype[own] = Building.prototype[name];
  Object.defineProperty(Building.prototype, name, {
    configurable: true,
    enumerable: true,
    get: function () {
      return this[own];
    },
    set: function (value) {
      this[own] = value;

      var world = this.world;

      if (world !== null && world.touch !== undefined) world.touch(this.tile);
    },
  });
});

export default Building;
