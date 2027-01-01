/**
 * A building's numbers by its code (numbers.js): for the economy, and for the
 * catalogue, which tells them before there is a world to ask. By itself, as
 * card.js is: a page's first load has it, and none of the world's core.
 */
import Data from "isometrica/data/buildings";
import { needsJobs as needsJobsOf } from "isometrica/data/houses";
import Levels from "isometrica/core/levels";
import { BUILDINGS, TAX, UPGRADE } from "./numbers";

//by code, a variant's its type's
var COST = {},
  MADE = {},
  KEEP = {};

Object.keys(Data).forEach(function (code) {
  var row = rowOf(code);

  if (row === undefined)
    throw new Error("No price for building " + code + " (numbers.js)");

  COST[code] = money(row.cost);
  MADE[code] = money(row.made);
  KEEP[code] = money(row.keep);
});

function rowOf(code) {
  return BUILDINGS[code] || BUILDINGS[Data[code].variantOf];
}

//as resources: nothing at all for nothing
function money(amount) {
  return amount === undefined ? {} : { money: amount };
}

/**
 * @returns {Object} resources to put it up: a road, in asphalt (economy.js costOf
 *          has the others)
 */
export function costOf(code) {
  return COST[code];
}

/** @returns {Object} resources it makes a tick, with everybody at work */
export function madeBy(code) {
  return MADE[code];
}

/** @returns {Object} resources it costs a tick */
export function keepOf(code) {
  return KEEP[code];
}

/** @returns {number} money a tick for each who lives in it */
export function taxOf(code) {
  var tax = rowOf(code).tax;

  return tax !== undefined ? tax : TAX;
}

/** @returns {boolean} whether who lives in it has to have work to move in */
export function needsJobs(code) {
  return needsJobsOf(Data[code]);
}

/**
 * What the upgrade of a block from a level to the next costs (isometrica
 * core/levels).
 *
 * @param code {number}
 * @param level {number} the one it is at
 * @returns {number} money, -1 for none: at the top, or for what has no level
 */
export function upgradeCost(code, level) {
  var data = Data[code];

  if (!Levels.levelled(data) || level >= Levels.MAX) return -1;

  return Math.round(
    (costOf(code).money || 0) *
      UPGRADE.first *
      Math.pow(UPGRADE.grows, Math.max(0, level - Levels.baseOf(data))),
  );
}
