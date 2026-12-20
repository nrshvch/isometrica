/**
 * The roads the traffic drives on, from the core: every finished road in the
 * world, loaded or not - in the shape `traffic.js` asks for (getRoad, with
 * data, typeCode and surface, as client/roadman's) - and the cities' road
 * tiles sorted by region. Skill traffic, agents.md.
 */
import Core from "../../core/main";
import RoadGraph from "../../core/roadgraph";

var Terrain = Core.Terrain;

/**
 * @param core {Logic} the world's core: its buildings, terrain and cities
 * @param regionOf {function(number, number): number} the region a tile x, y
 *        is in (client/tilesman or view/traffic/regions regionOf)
 */
function CoreRoads(core, regionOf) {
  RoadGraph.call(this, core);
  this.regionOf = regionOf;
  //the cities' network tiles by region, and what they were sorted for
  this._byRegion = new Map();
  this._sortedFor = "";
}

CoreRoads.prototype = Object.create(RoadGraph.prototype);
CoreRoads.prototype.constructor = CoreRoads;

/**
 * The cities' road network tiles (core/city/cityroads networkTiles) in the
 * regions keys[0..n), into out - sorted by region again only when a
 * network has changed.
 *
 * @param keys {ArrayLike<number>}
 * @returns {number[]} out
 */
CoreRoads.prototype.cityTiles = function (keys, n, out) {
  var cities = this.core.cities.getCities(),
    stamp = "",
    i;

  for (i = 0; i < cities.length; i++)
    stamp += cities[i]._id + ":" + cities[i].roads.version() + ",";

  if (stamp !== this._sortedFor) {
    this._sortedFor = stamp;
    this._byRegion.clear();

    for (i = 0; i < cities.length; i++) {
      var tiles = cities[i].roads.networkTiles();

      for (var k = 0; k < tiles.length; k++) {
        var t = tiles[k],
          key = this.regionOf(Terrain.extractX(t), Terrain.extractY(t)),
          list = this._byRegion.get(key);

        if (list === undefined) this._byRegion.set(key, (list = []));
        list.push(t);
      }
    }
  }

  out.length = 0;
  for (i = 0; i < n; i++) {
    var found = this._byRegion.get(keys[i]);

    if (found !== undefined)
      for (var j = 0; j < found.length; j++)
        if (this.getRoad(found[j]) !== null) out.push(found[j]);
  }

  return out;
};

export default CoreRoads;
