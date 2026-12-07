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
  //however it is turned (core/city quoteReplace)
  WRONG_FOOTPRINT: 15,
  //set on fire, what is not standing finished - going up, on fire already,
  //burnt down (core/city fireUp)
  CANT_BURN: 16,
  //upgraded, what has no levels, or is not standing finished, or is being
  //upgraded already (core/city quoteUpgrade)
  CANT_UPGRADE: 17,
  //upgraded, a block at the top level already (core/levels MAX)
  TOP_LEVEL: 18,
  //a fire put out where nothing is burning (core/city putOut)
  NOT_BURNING: 19,
  //a fire put out once it has burnt too much of the building: it burns
  //down (core/city putOut, Building HAZARD)
  TOO_LATE: 20,
};

export default ErrorCode;
