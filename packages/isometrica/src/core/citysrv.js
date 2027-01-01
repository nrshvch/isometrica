/**
 * Created by denis on 9/17/14.
 */
import City from "./city";
import commandsOf from "./city/citycommands";
import namespace from "./namespace.js";
import Events from "shared/events";

var Core = namespace("Isometrica.Core");
Core.CityService = CityService;

var events = {
  cityNew: 0,
  cityRemove: 1,
};

function addCity(self, city) {
  if (self._citiesById[city.id()] === undefined) {
    self._cities.push(city);
    self._citiesByName[city.name()] = city;
    self._citiesByTile[city.tile()] = city;
    self._citiesById[city.id()] = city;
    self.root.networks.push(city.roads.network());
    self.root.digests.push(digestOf(city));
    self.root.persistence.keep(sectionOf(city));
    //what stands pays and is paid for from the first city on
    if (self._cities.length === 1)
      self.root.buildings.ticked = function (building) {
        city.rules.tick(building, city);
      };
  } else throw "City with id: " + city.id() + " already exists";
}

//what a copy of the world is checked by, of a city (core/server digest)
function digestOf(city) {
  return function (table, row) {
    table.set(row, 0, city.id());
    table.set(row, 1, city.resources.getResources().money || 0);
    table.set(row, 2, city.populationService.getPopulation());
    table.set(row, 3, city.buildingService.getBuildings().length);
  };
}

//what of a save is a city's (core/persistence/citypersistence keep)
function sectionOf(city) {
  return {
    head: function () {
      return city.saveHead();
    },
    whole: function () {
      return city.save();
    },
    numberOf: function (building) {
      return city.populationService.getResidents(building);
    },
    made: function () {
      return city.resources.getResources().money || 0;
    },
  };
}

/**
 * The cities of a world, which knows none: they add to it what a player can do
 * (its commands), and each city its road network, its row of the digest and its
 * part of the save; the first, what a tick of a building is to its treasury.
 *
 * @param root {Logic}
 * @param rules {Object} the economy they are on (skill buildings, rules.md): none
 *        is made without
 * @constructor
 */
function CityService(root, rules) {
  this.root = root;
  this.rules = rules || null;
  this._cities = [];
  this._citiesByName = {};
  this._citiesByTile = {};
  this._citiesById = {};
  //the next name for a city of the world (nameCity)
  this._named = 0;

  this.onNewCity = Events.event(events.cityNew);

  var self = this;

  CITIES.set(root, this);
  root.commands.add(commandsOf(this));
  root.persistence.opens = function (data) {
    self.restoreCity(data);
  };
}

CityService.events = events;

//a world's cities: the game's to know, not the world's
var CITIES = new WeakMap();

/**
 * @param world {Logic} made with cities in it
 * @returns {CityService}
 */
export function citiesOf(world) {
  return CITIES.get(world);
}

/**
 * A city's name, for good: the one it had (a save), or the next - from 0,
 * the world's first city's, which saves from before cities kept theirs are
 * given too.
 *
 * @param [id] {number}
 * @returns {number}
 */
CityService.prototype.nameCity = function (id) {
  if (!(id >= 0)) id = this._named;
  this._named = Math.max(this._named, id + 1);
  return id;
};

CityService.prototype.establishCity = function (tile, name) {
  var city = City.establish(this, tile, name);
  if (city === null) return false;
  addCity(this, city);
  Events.fire(this, events.cityNew, city);
  city.init();
  return city;
};

/**
 * What putting code down on each of anchors would come to as the first of a
 * city (City.quoteFounding).
 */
CityService.prototype.quoteFounding = function (code, anchors, rotation) {
  return City.quoteFounding(this, code, anchors, rotation);
};

/**
 * Brings a city back from a save. It is not founded - it has been there all
 * along, so nothing is tested, nothing is charged, and no city hall is put up:
 * the save says what stands where.
 *
 * @param data {Object} as City#save left it
 * @returns {City}
 */
CityService.prototype.restoreCity = function (data) {
  var city = new City(this, data.tile, data.id);

  addCity(this, city);
  Events.fire(this, events.cityNew, city);

  city.load(data);

  return city;
};

CityService.prototype.getCity = function (id) {
  return this._citiesById[id];
};

/**
 * The city a building is of: the first, wherever it stands and whoever put it up
 * - there are no borders to say otherwise - or null before one is founded.
 *
 * @returns {City|null}
 */
CityService.prototype.of = function () {
  return this._cities.length > 0 ? this._cities[0] : null;
};

/**
 * @returns {City[]}
 */
CityService.prototype.getCities = function () {
  return this._cities;
};

export default CityService;
