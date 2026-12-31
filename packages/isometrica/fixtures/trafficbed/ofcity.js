/**
 * The testbed's "city" scenario on the roads of a city open in the core, as
 * they lie: the surfaces and ramps its ground gave them (core/roadgraph). A
 * file of its own: the lab's page takes in the others, and no core.
 */
import RoadGraph from "../../src/core/roadgraph.js";
import Terrain from "../../src/core/terrain.js";
import { SCENARIOS } from "./scenarios.js";

var KINDS = ["car", "car", "car", "small", "van", "lorry", "truck"];

// a city's finished roads, a row each as bed.js World takes them
function roadsOf(core) {
  var graph = new RoadGraph(core);

  return core.cities
    .getCities()[0]
    .buildingService.getBuildings()
    .map((b) => b.tile)
    .filter((tile) => graph.getRoad(tile) !== null)
    .sort((a, b) => a - b)
    .map(function (tile) {
      var road = graph.getRoad(tile),
        look = road.data.look || {};

      return [
        Terrain.extractX(tile),
        Terrain.extractY(tile),
        look.way >= 0 ? look.way : -1,
        Array.from(road.surface()),
        road.typeCode < 5 ? road.typeCode : 0,
        road.isStop() ? 1 : 0,
        look.material,
      ];
    });
}

/** A car to every four tiles of road, sixty at most, driving anywhere. */
export function cityOf(name, core) {
  var roads = roadsOf(core),
    most = Math.min(60, roads.length >> 2),
    city = SCENARIOS.find((s) => s.name === "city");

  return Object.assign({}, city, {
    name: name,
    roads: roads,
    setup: function (bed) {
      for (
        var tries = 0;
        bed.cars.length < most && tries < most * 20;
        tries++
      ) {
        var tile = bed.anyTile();

        bed.add({ type: KINDS[(bed.random() * KINDS.length) | 0], at: tile });
      }
    },
  });
}
