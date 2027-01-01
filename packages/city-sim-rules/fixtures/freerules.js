/**
 * An economy that asks nothing of anybody: all of it cities need to be given
 * (CityService) and no more, everything free, nobody living anywhere. They go on
 * it as on the game's, so whatever they ask besides fails a test
 * (src/rules.test.js). And a world with cities on it, or on another.
 */
import BuildingData from "isometrica/data/buildings";
import CityService, { citiesOf } from "../src/city/citysrv.js";
import Logic from "isometrica/core/logic";

function nothing() {}

function yes() {
  return true;
}

function none() {
  return 0;
}

var everything = {};

Object.keys(BuildingData).forEach(function (code) {
  everything[code] = true;
});

var FREE = {
  start: {},
  prices: { clearTile: 0, digTile: 0, terraformTile: 0, terraformWater: 1 },
  costOf: () => ({}),
  upgradeCost: none,
  tick: nothing,
  income: none,
  budget: () => ({}),
  want: () => null,
  wordFor: () => "",
  open: () => ({
    resources: {
      hasEnough: yes,
      hasEnoughResource: yes,
      sub: nothing,
      subResource: nothing,
      getResources: () => ({}),
      save: () => ({}),
      load: nothing,
    },
    stats: {
      init: nothing,
      getCityResourceProduce: () => ({}),
      getCityResourceDemand: () => ({}),
      getCityBuildingMaintenanceCost: () => ({}),
    },
    population: {
      init: nothing,
      getPopulation: none,
      getCapacity: none,
      getResidents: none,
      getJoining: none,
      save: () => ({ residents: {}, joining: 0 }),
      load: nothing,
    },
    jobs: {},
    lab: {
      due: nothing,
      getAvailableBuildings: () => everything,
      save: () => ({}),
      load: nothing,
    },
  }),
};

export { citiesOf };

/**
 * A world made with cities on rules, the way a game makes its own.
 *
 * @param rules {Object}
 * @returns {function(Object): Logic} given Logic's options
 */
export function worldOn(rules) {
  return function (options) {
    var world = new Logic(options);

    new CityService(world, rules);

    return world;
  };
}

export default FREE;
