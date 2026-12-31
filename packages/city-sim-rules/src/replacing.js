/**
 * What putting one building up in the place of another costs, told before it
 * is asked for: every tile of what stands there cleared away, and the new one
 * built. What is charged is isometrica's (core/city quoteReplace), the same
 * sum but where nothing is left to pay for clearing: see replacing.test.js.
 */
import Data from "isometrica/data/buildings";
import CoreConfig from "isometrica/core/config";
import Rotation from "isometrica/core/rotation";

/**
 * @param building {Building} the core's, standing
 * @returns {number} what clearing it away costs
 */
export function clearingCost(building) {
  return (
    Rotation.sizeX(building.data, building.rotation) *
    Rotation.sizeY(building.data, building.rotation) *
    CoreConfig.clearTileCost
  );
}

/**
 * @param building {Building} the core's, standing
 * @param code {number|string} what goes up in its place
 * @returns {number} all of it, the clearing included
 */
export function replacementCost(building, code) {
  return (
    ((Data[code].constructionCost || {}).money || 0) + clearingCost(building)
  );
}
// a trial of the deploy paths
