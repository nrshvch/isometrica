/**
 * Created by User on 28.07.2014.
 */
import namespace from "./namespace.js";

var Core = namespace("Isometrica.Core");
Core.Config = {
  tickDelay: 1000,
  //the prices: asked of the world's rules, which alone read them here
  //(core/rules prices)
  //what it costs to take one tile's worth of anything off the map, whether
  //that is a bulldozed tile or a tree or rock a construction site has to
  //make way for
  clearTileCost: 250,
  //a block of rock dug out, or put back (core/hollows)
  digTileCost: 5000,
  //what it costs to raise, lower or flatten one tile of land, counting every
  //tile the ground moves under - any tree or rock on it is cleared on top
  //of that, at clearTileCost
  terraformTileCost: 10000,
  //raising the bottom of the sea costs this many times more
  terraformWaterFactor: 10,
};

export default Core.Config;
