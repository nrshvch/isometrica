/**
 * A building's numbers by its code, as the catalogue tells them before there is
 * a world to ask: what it costs, makes and costs to keep, and what those who
 * live in it pay. The same as the economy goes by (prices.test.js); read where
 * the world has them still (docs/restructure/ECONOMY.md, step 5). By itself, as
 * worth.js is.
 */
import Data from "isometrica/data/buildings";
import { needsJobs as needsJobsOf } from "isometrica/data/houses";
import CityPopulation from "./citypopulation";

/** @returns {Object} resources to put it up: a road, in asphalt */
export function costOf(code) {
  return Data[code].constructionCost || {};
}

/** @returns {Object} resources it makes a tick, with everybody at work */
export function madeBy(code) {
  return Data[code].producing || {};
}

/** @returns {Object} resources it costs a tick */
export function keepOf(code) {
  return Data[code].demanding || {};
}

/** @returns {number} money a tick for each who lives in it */
export function taxOf(code) {
  return CityPopulation.taxPerResident(Data[code]);
}

/** @returns {boolean} whether who lives in it has to have work to move in */
export function needsJobs(code) {
  return needsJobsOf(Data[code]);
}
