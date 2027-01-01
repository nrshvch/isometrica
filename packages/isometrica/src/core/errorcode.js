/**
 * @exports ErrorCode
 * @enum {number}
 */
var ErrorCode = {
  NONE: 0,
  CITY_HALL_ALREADY_BUILT: 1,
  BUILDING_NOT_AVAIL: 2,
  NOT_ENOUGH_RES: 3,
  CANT_BUILD_ON_WATER: 4,
  CANT_BUILD_HERE: 5,
  WRONG_RESOURCE_TILE: 6,
  LAND_NOT_SUITABLE: 7,
  FLAT_LAND_REQUIRED: 8,
  TILE_TAKEN: 9,
  TERRAFORM_TOO_LARGE: 11,
  //clearing tiles that have nothing on them to clear
  NOTHING_TO_CLEAR: 12,
  //a road down to the water's edge, where the land is all beach
  ON_SHORE: 13,
  //on ground still being cleared (core/terrain beingCleared)
  BEING_CLEARED: 14,
  //a building put up in another's place that does not cover its ground,
  //however it is turned (core/sites planReplace)
  WRONG_FOOTPRINT: 15,
  //set on fire, what is not standing finished - going up, on fire already,
  //burnt down (core/blast fireUp)
  CANT_BURN: 16,
  //upgraded, what has no levels, or is not standing finished, or is being
  //upgraded already (core/sites planUpgrade)
  CANT_UPGRADE: 17,
  //upgraded, a block at the top level already (core/levels MAX)
  TOP_LEVEL: 18,
  //a fire fought where nothing is burning (core/fire fight)
  NOT_BURNING: 19,
  //a fire fought once it has burnt too much of the building: it burns
  //down (core/fire SAVE_FROM)
  TOO_LATE: 20,
  //dug, or the ground lowered, so that there would be no rock left over a
  //hollow or between two, or too little beside it (core/hollows check)
  TOO_THIN: 21,
  //put up in a hollow, or a storey more on it, higher than its ceiling
  NO_HEADROOM: 22,
  //dug or filled where there is nothing to
  NOTHING_TO_DIG: 23,
};

export default ErrorCode;
