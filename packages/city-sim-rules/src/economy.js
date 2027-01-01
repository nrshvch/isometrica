/**
 * The game's economy, as a world asks for it (`Logic` options rules): prices,
 * the treasury, people, jobs, what a building makes and costs. Given to every
 * world of the game: the page's, its worker's, the server's. All of the world's
 * core comes with it, so not out of index.js: a page's first load has none.
 * Each call and who asks it: isometrica's skill `buildings`, rules.md; how it
 * goes: the skill `economy` here.
 */
import BuildingClassCode from "isometrica/data/classcode";
import BuildingData from "isometrica/data/buildings";
import Config from "isometrica/core/config";
import Levels from "isometrica/core/levels";
import * as RoadRules from "isometrica/core/roadrules";
import { budget, income, tick } from "./books";
import { wantOf, wordFor } from "./card";
import CityJobs from "./cityjobs";
import CityPopulation from "./citypopulation";
import CityResources from "./cityresources";
import CityStats from "./citystats";
import Laboratory from "./laboratory";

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
