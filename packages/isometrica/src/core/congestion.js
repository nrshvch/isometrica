/**
 * How busy the roads are, where the traffic is not driven car by car: how
 * much of its own pace something driving keeps on a road at a game time -
 * all of it on empty roads, less at the rush hours, and the less the more
 * people its city has for its roads. What the world's own cars
 * (core/responders) go at. Where the traffic is driven in full and the
 * world knows it (once the cars are all the world's agents), that is what
 * counts instead (measured). Skill traffic, cars.md (Called out).
 */
import { mod } from "shared/scalar";

var HOUR = 3600000,
  DAY = 24 * HOUR;

//the rush hours, of the day, and how long each goes on either side, hours;
//how busy the roads are at their height, between them and at night - a
//share of as busy as they get
var RUSH = [8, 17.5],
  RUSH_WIDTH = 1.1,
  DAYTIME = 0.35,
  NIGHT = 0.05;

//how many people a road tile takes before its roads are as busy as they
//get at the rush hours; and how much of its pace a car loses then at most
var PEOPLE_PER_ROAD = 8,
  MOST = 0.6;

//how busy the roads are at that hour of the day, 0..1, as busy as a city's
//are at the height of the rush hour
function rush(hour) {
  var day = hour >= 7 && hour < 20 ? DAYTIME : NIGHT,
    peak = 0;

  for (var i = 0; i < RUSH.length; i++) {
    var d = (hour - RUSH[i]) / RUSH_WIDTH;

    peak = Math.max(peak, Math.exp(-d * d));
  }

  return Math.max(day, peak);
}

function Congestion(world) {
  this.world = world;
  //the pace measured where the traffic is driven in full, or null: a
  //function(tile, now) -> 0..1, or -1 for not known there
  this.measured = null;
  //how busy each city is, by its id, worked out again each tick (now)
  this._busy = new Map();
  this._busyAt = -1;
}

Congestion.rush = rush;

//how full of people a city is for its roads, 0..1
function busyOf(city) {
  var roads = city.roads.getNetworkSize(),
    people = city.population.getPopulation();

  return roads > 0 ? Math.min(1, people / (roads * PEOPLE_PER_ROAD)) : 0;
}

//the city whose roads a tile is of, or null
function cityOf(world, tile) {
  var cities = world.cities.getCities();

  for (var i = 0; i < cities.length; i++)
    if (cities[i].roads.inNetwork(tile)) return cities[i];

  return null;
}

/**
 * The share of its own pace something keeps driving onto tile at the
 * game's time now, MOST..1.
 *
 * @param tile {number}
 * @param now {number} the game's time, ms
 */
Congestion.prototype.pace = function (tile, now) {
  if (this.measured !== null) {
    var m = this.measured(tile, now);

    if (m >= 0) return m;
  }

  var city = cityOf(this.world, tile);

  if (city === null) return 1;

  if (now !== this._busyAt) {
    this._busy.clear();
    this._busyAt = now;
  }

  var busy = this._busy.get(city._id),
    hour = mod(now, DAY) / HOUR;

  if (busy === undefined) this._busy.set(city._id, (busy = busyOf(city)));

  return 1 - MOST * rush(hour) * busy;
};

export default Congestion;
