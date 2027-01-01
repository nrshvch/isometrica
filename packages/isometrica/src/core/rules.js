/**
 * The game's economy, as the world asks for it: what things cost, who lives
 * and works where, the treasury - all the world knows of any of it is what is
 * exported here (`Logic` options.rules). These are the city builder's, the
 * default till they are a package's own (docs/restructure/ECONOMY.md); nothing
 * else of the world takes in what they are made of (rules.test.js).
 * Each call and who asks it: packages/isometrica/.claude/skills/buildings/rules.md.
 */
import BuildingCode from "../data/buildingcode";
import BuildingClassCode from "../data/classcode";
import BuildingData from "../data/buildings";
import BuildingState from "./buildingstate";
import Config from "./config";
import CityJobs from "./city/cityjobs";
import CityPopulation from "./city/citypopulation";
import CityResources from "./city/cityresources";
import CityStats from "./city/citystats";
import GatherReq from "./gatherreq";
import Laboratory from "./city/laboratory";
import Levels from "./levels";
import Resource from "./resourcecode";
import Resources from "./resources";
import * as RoadRules from "./roadrules";
import Rotation from "./rotation";
import Terrain from "./terrain";
import TerrainType from "./terraintype";
import TileIterator from "./tileiterator";
import { wantOf, wordFor } from "./worth";

//what the ground costs, a tile (core/config)
var prices = {
  clearTile: Config.clearTileCost,
  digTile: Config.digTileCost,
  terraformTile: Config.terraformTileCost,
  //times more, to raise the bottom of the sea
  terraformWater: Config.terraformWaterFactor,
};

/**
 * What putting code down costs: what the catalogue says - for a road, the
 * share of it what it is laid in costs (core/roadrules costShare).
 *
 * @param code {number}
 * @param [look] {Object} what it would look like - for a road, {material}
 * @returns {Object} resources: not the asker's to change
 */
function costOf(code, look) {
  var data = BuildingData[code],
    cost = data.constructionCost || {},
    out = {},
    share;

  if (data.classCode !== BuildingClassCode.road) return cost;

  share = RoadRules.costShare(look);
  for (var key in cost) out[key] = Math.round(cost[key] * share);

  return out;
}

/**
 * What the upgrade of code from a level to the next costs (core/levels).
 *
 * @param code {number}
 * @param level {number} the one it is at
 * @returns {number} money, -1 for none
 */
function upgradeCost(code, level) {
  return Levels.costOf(BuildingData[code], level);
}

/**
 * The services of a city that are the game's, made but not started: they
 * listen to nothing till City calls their init, among its own services' - who
 * is told first is how the game goes.
 *
 * @param city {City} being made: nothing of it there yet but its world
 */
function open(city) {
  return {
    resources: new CityResources(city),
    stats: new CityStats(city),
    population: new CityPopulation(city),
    jobs: new CityJobs(city),
    lab: new Laboratory(city),
  };
}

/**
 * A tick of a building, once the world is done with it (core/building
 * onTick): what it makes paid in, what it costs to run taken, and both kept on
 * it (producing, demanding). Hot: every building, every tick.
 *
 * @param building {Building}
 */
function tick(building) {
  //coming down: nothing made, nothing wanted
  if (building.demolishing) {
    Resources.clear(building.producing);
    Resources.clear(building.demanding);
    return;
  }

  produce(building);
  demand(building);
}

function produce(building) {
  Resources.clear(building.producing);

  var data = BuildingData[building.buildingCode];
  var city = building.getCity();

  //before a city is founded there is no treasury to pay into
  if (city === null) return;

  //a shop with no street to it or no water in it takes nothing over the counter
  if (city.missing(building) !== null) return;

  if (
    building.getState() === BuildingState.ready &&
    (data.requirement === undefined ||
      data.requirement === GatherReq.none ||
      checkFullfilRequirements(building))
  ) {
    //a business makes what it makes only as far as it has the people for
    //it - and a storey's worth more for every storey it has been upgraded
    Resources.mul(
      building.producing,
      data.producing,
      city.jobs.getStaffing(building) * Levels.share(data, building.level),
    );
    city.resources.add(building.producing);
  }
}

function demand(building) {
  Resources.clear(building.demanding);

  var data = BuildingData[building.buildingCode];
  var city = building.getCity();

  if (city === null) return;

  //a town nobody has moved into yet runs up no bills - the player gets to
  //look around before the clock starts ticking
  if (city.population.getPopulation() === 0) return;

  //and what is cut off from it is not the city's to keep up
  if (city.roadService.cutOff(building) !== null) return;

  if (building.getState() === BuildingState.ready) {
    Resources.add(building.demanding, building.demanding, data.demanding);

    city.resources.sub(building.demanding);
  }
}

//whether it stands where what it makes is made: nothing asks it today
function checkFullfilRequirements(building) {
  var world = building.world;
  var data = BuildingData[building.buildingCode];
  //turned round, the footprint's sides swap
  var sizeX = Rotation.sizeX(data, building.rotation),
    sizeY = Rotation.sizeY(data, building.rotation);

  if (!world) throw "World is not set yet";

  if (data.requirement === GatherReq.inGrassLand) {
    var occupiedIterator = building.occupiedTiles();

    while (!occupiedIterator.done) {
      var tile = occupiedIterator.next();
      var terrainType = world.terrain.getTerrainType(tile);
      if (terrainType !== TerrainType.grass) return false;
    }
  } else if (data.requirement === GatherReq.nearTree) {
    var iter = new TileIterator(
      building.tile - Terrain.dx,
      building.tile - Terrain.dy,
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
      building.tile - Terrain.dx,
      building.tile - Terrain.dy,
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
 * What a building did for the treasury on the last tick: what it made, less
 * what it cost to run, plus the taxes of whoever lives in it.
 *
 * @param city {City}
 * @param building {Building}
 * @returns {number} money per tick, negative when it costs more than it brings
 */
function income(city, building) {
  return (
    (building.producing[Resource.money] || 0) -
    (building.demanding[Resource.money] || 0) +
    city.population.getTaxes(building)
  );
}

/**
 * Where the city's money came from and went on the last tick, the way the
 * buildings were paid and billed for it (see Building): the taxes of the
 * people in the houses, what the businesses took over the counter, and the
 * upkeep of the water towers, the city hall and the rest - the roads cost
 * nothing to keep.
 *
 * @param city {City}
 * @returns {{taxes: number, commerce: number, income: number, water: number,
 *          cityHall: number, other: number, upkeep: number, net: number}}
 *          money per tick, upkeep as what is paid
 */
function budget(city) {
  var buildings = city.buildingService.getBuildings(),
    r = {
      taxes: city.population.getTaxIncomeAmount(),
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
}

export default {
  //what a city is founded with: resources
  start: CityResources.START,
  prices: prices,
  costOf: costOf,
  upgradeCost: upgradeCost,
  open: open,
  tick: tick,
  income: income,
  budget: budget,
  //what a building goes without, a word of the game's, or null (core/worth)
  want: wantOf,
  //and that in words, for over it
  wordFor: wordFor,
};
