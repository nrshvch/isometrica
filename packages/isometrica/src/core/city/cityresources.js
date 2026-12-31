/**
 * Created by User on 20.08.2014.
 */
import Resources from "../resources";
import Resource from "../resourcecode";

import namespace from "../namespace.js";
var CityService = namespace("Isometrica.Core.CityService");
CityService.Resource = CityResources;

/**
 * @param city {City}
 * @constructor
 */
function CityResources(city) {
  this.city = city;
  this._resources = Resources.clone(START);
}

//what a city is founded with: the founders' savings, enough for a village
//and the start of a town
var START = {
  money: 100000,
};
CityResources.START = START;

/**
 * @type {City}
 */
CityResources.prototype.city = null;

/**
 * @type {Resources}
 * @private
 */
CityResources.prototype._resources = null;

CityResources.prototype.add = function (resources) {
  Resources.add(this._resources, this._resources, resources);
};

CityResources.prototype.sub = function (resources) {
  Resources.sub(this._resources, this._resources, resources);
};

CityResources.prototype.addResource = function (resource, amount) {
  Resources.addOne(this._resources, this._resources, resource, amount);
};

CityResources.prototype.subResource = function (resource, amount) {
  Resources.subOne(this._resources, this._resources, resource, amount);
};

CityResources.prototype.addMoney = function (amount) {
  this.addResource(Resource.money, amount);
};

CityResources.prototype.subMoney = function (amount) {
  this.subResource(Resource.money, amount);
};

CityResources.prototype.hasEnoughResource = function (resource, amount) {
  return this._resources[resource] >= amount;
};

CityResources.prototype.hasEnough = function (resReq) {
  return Resources.every(resReq, hasEnoughCheck, this);
};

CityResources.prototype.getResources = function () {
  return this._resources;
};

/**
 * @returns {Object} the treasury, as it goes into a save
 */
CityResources.prototype.save = function () {
  return Resources.clone(this._resources);
};

/**
 * Takes only what the city still keeps books on - a save written when there
 * were nine resources carries eight the game no longer has, and they would
 * sit in the treasury forever, being written back out on every save.
 *
 * @param resources {Object}
 */
CityResources.prototype.load = function (resources) {
  resources = resources || {};

  var kept = {};

  for (var name in Resource) {
    var key = Resource[name];

    if (resources[key] !== undefined) kept[key] = resources[key];
  }

  this._resources = kept;
};

function hasEnoughCheck(key, value, self) {
  return self._resources[key] >= value;
}

export default CityResources;
