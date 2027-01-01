/**
 * An economy that asks nothing of anybody: all of it the world needs to be given
 * (Logic options rules) and no more, everything free, nobody living anywhere. A
 * world goes on it as on the game's, so whatever the world asks besides fails a
 * test (core/rules.test.js).
 */
import BuildingData from "../src/data/buildings";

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

export default {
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
