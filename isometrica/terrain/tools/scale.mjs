/**
 * The world's scale (skill `terrain` §1, CONCEPT "Scale"): metres a tile
 * and metres a height step - the one parameter a generator is built on, so
 * landforms keep their real sizes whatever the game. City-sim's by default,
 * from its buildings (isobox: a tile 32 units across, a storey 12 px high,
 * a step 8 px): a tile ~3.3 storeys ~10 m, a step 2/3 storey ~2 m.
 * TERRAIN_TILE_M, TERRAIN_STEP_M override it.
 */
var env = globalThis.process?.env || {};

export var CITY_SIM = { tileM: 10, stepM: 2 };

export var SCALE = {
  tileM: +(env.TERRAIN_TILE_M || CITY_SIM.tileM),
  stepM: +(env.TERRAIN_STEP_M || CITY_SIM.stepM),
};
