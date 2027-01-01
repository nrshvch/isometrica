/**
 * A building's level, and what an upgrade to the next one is: a block of
 * flats or offices (data/flats, data/offices) has a level, a storey more each
 * - level 1 two storeys high, up to MAX at MAX + 1 - and what it holds, its
 * people, jobs and the money it makes, goes with its storeys. Nothing else
 * has a level (0). See packages/isometrica/.claude/skills/buildings/going-up.md
 * (Upgrades).
 */

import Rotation from "./rotation";

//the highest level, MAX + 1 storeys
export var MAX = 10;

//what the first upgrade costs of what the building cost to put up, and how
//many times the one before each upgrade after it costs
export var FIRST = 0.5,
  GROWS = 2;

//how long an upgrade takes, of the building's own constructionTime
export var TIME = 0.5;

/**
 * Whether what data is can be upgraded: a block put together out of storeys.
 *
 * @param data {Object} data/buildings
 * @returns {boolean}
 */
export function levelled(data) {
  var compound = data ? data.compound : undefined;

  return (
    compound !== undefined &&
    (compound.gen === "flats" || compound.gen === "offices") &&
    compound.storeys > 0
  );
}

/**
 * The level it is put up at - as many storeys high as its kind is, less one -
 * or 0 for one that has none.
 *
 * @param data {Object}
 * @returns {number}
 */
export function baseOf(data) {
  return levelled(data) ? Math.min(MAX, data.compound.storeys - 1) : 0;
}

/**
 * How many storeys high a block of a level is.
 *
 * @param level {number}
 * @returns {number}
 */
export function storeysAt(level) {
  return level + 1;
}

/**
 * How many storeys high it stands: its level's, or its kind's for one with
 * none.
 *
 * @param data {Object}
 * @param level {number}
 * @returns {number}
 */
export function storeysOf(data, level) {
  return levelled(data) ? storeysAt(level) : data.compound.storeys;
}

//a storey in tiles
export var STOREY = 0.375;

//storeys where a building's row has none: a box's worth
var GUESS = { house: 2, shop: 1.5, church: 4, townhall: 4 };

/** How many storeys a building is drawn, its level's or a guess. */
export function storeys(data, level) {
  if (data.compound) {
    if (levelled(data)) return storeysOf(data, level || 0);
    if (data.compound.storeys > 0) return data.compound.storeys;
  }

  return GUESS[data.compound && data.compound.gen] || 2;
}

/**
 * How high a roof rises over its eaves, tiles: a small low building's is
 * pitched, a third of its narrower side between its walls (view3d
 * standin.js, buildings.js INSET 0.06); any other's flat, 0.
 */
export function roofOf(data, level, sx, sy) {
  return storeys(data, level) <= 3 && sx * sy <= 4
    ? 0.35 * (Math.min(sx, sy) - 0.12)
    : 0;
}

/**
 * How high it stands over its lot at a level, whole steps of the ground (a
 * quarter of a tile): what a hollow's ceiling must leave it
 * (ErrorCode.NO_HEADROOM). A road's: the highest that drives on it.
 */
export function heightOf(data, level, rotation) {
  if (!data.compound && data.sizeX * data.sizeY === 1 && data.classCode === 1)
    return 3;

  return Math.ceil(
    4 *
      (storeys(data, level) * STOREY +
        roofOf(
          data,
          level,
          Rotation.sizeX(data, rotation),
          Rotation.sizeY(data, rotation),
        )),
  );
}

/**
 * What it holds at a level, of what its kind holds as it is put up - its
 * people, its jobs, the money it makes - a storey's worth more for every
 * storey more, rounded.
 *
 * @param data {Object}
 * @param level {number}
 * @param amount {number} its kind's, at baseOf
 * @returns {number}
 */
export function scaled(data, level, amount) {
  if (!amount || !levelled(data) || level === baseOf(data)) return amount || 0;

  return Math.round((amount * storeysAt(level)) / data.compound.storeys);
}

/**
 * The share of what its kind holds that it holds at a level: 1 at baseOf.
 *
 * @param data {Object}
 * @param level {number}
 * @returns {number}
 */
export function share(data, level) {
  if (!levelled(data)) return 1;

  return storeysAt(level) / data.compound.storeys;
}

/**
 * What a block is called at a level: its kind's name, as many storeys high
 * as it stands - "5-storey tower with a yard" (data/flats, data/offices name
 * them by their storeys first).
 *
 * @param data {Object}
 * @param level {number}
 * @returns {string}
 */
export function nameAt(data, level) {
  if (!levelled(data)) return data.name;

  return data.name.replace(/^\d+-storey/, storeysAt(level) + "-storey");
}

/**
 * What the upgrade from a level to the next costs: FIRST of its price the
 * first time, GROWS times the one before each time after - or -1 for no
 * upgrade, at MAX or for what has no level. The world asks its rules
 * (core/rules upgradeCost).
 *
 * @param data {Object}
 * @param level {number} the one it is at
 * @returns {number} money
 */
export function costOf(data, level) {
  if (!levelled(data) || level >= MAX) return -1;

  var price = (data.constructionCost && data.constructionCost.money) || 0,
    done = Math.max(0, level - baseOf(data));

  return Math.round(price * FIRST * Math.pow(GROWS, done));
}

/**
 * How long an upgrade takes on the world's clock, ms.
 *
 * @param data {Object}
 * @returns {number}
 */
export function timeOf(data) {
  return Math.max(1, Math.round(data.constructionTime * TIME));
}

export default {
  MAX: MAX,
  levelled: levelled,
  baseOf: baseOf,
  storeysAt: storeysAt,
  storeysOf: storeysOf,
  heightOf: heightOf,
  scaled: scaled,
  share: share,
  nameAt: nameAt,
  costOf: costOf,
  timeOf: timeOf,
};
