/**
 * Who of a city is told of what first: the order is how the game goes - taxes
 * before what is built is paid, a house's people gone after the city is worked
 * out again - and nothing else holds it.
 */
import { expect, it } from "vitest";
import Events from "shared/events";
import Building from "isometrica/core/building";
import Terrain from "isometrica/core/terrain";
import { founded, newWorld, opened, stand } from "../fixtures/play";
import CityService from "./city/citysrv";
import { citiesOf } from "./world";

var ORDER = {
  tick: [
    "world.time",
    "world.persistence",
    "stats",
    "population",
    "buildings",
    "city",
    "building 1",
    "building 2",
  ],
  built: ["world.envService", "water", "roads"],
  changed: ["water", "roads"],
  removed: ["water", "roads", "population", "buildings"],
  cleared: ["buildings"],
  new: ["roads"],
};

var SPOT = Terrain.convertToIndex(48 * 600, 48 * 700);

// who listens to an event of something's, in the order they are told
function told(of, event, city) {
  // (the ground's own services, by what the world calls them)
  var world = Object.entries(city.world).map((e) => [e[1], "world." + e[0]]),
    names = [
      [city.statsService, "stats"],
      [city.waterService, "water"],
      [city.roadService, "roads"],
      [city.populationService, "population"],
      [city.buildingService, "buildings"],
      [city, "city"],
    ].concat(world);

  return ((of._events || {})[event]?._subsArr || [])
    .filter((s) => s !== undefined)
    .map(function (s) {
      var who = s.data && s.data.self ? s.data.self : s.data;

      if (who instanceof Building) return "building " + who.id;

      return (names.find((n) => n[0] === who) || [0, typeof who])[1];
    });
}

function orderOf(world) {
  var city = citiesOf(world).getCities()[0],
    b = world.buildings,
    e = b.events;

  return {
    tick: told(world, world.events.tick, city),
    built: told(b, e.buildingBuilt, city),
    changed: told(b, e.buildingStateChange, city),
    removed: told(b, e.buildingRemoved, city),
    cleared: told(world.terrain, Terrain.events.clearingEnded, city),
    new: told(city.buildings, city.buildings.events.new, city),
  };
}

it("a city founded, and one out of a save, are told in this order", function () {
  var world = newWorld();

  world.persistence.open("economy00003");

  var city = founded(world, SPOT);

  stand(city, 4012, Terrain.off(SPOT, 1, 1));
  stand(city, 4, Terrain.off(SPOT, 1, 0));

  expect(orderOf(world)).toEqual(ORDER);
  expect(orderOf(opened(world.persistence.snapshot()))).toEqual(ORDER);
});

it("a city is told of once it is in the world, founded or out of a save", function () {
  var told = [];

  function listen(world) {
    var cities = citiesOf(world);

    Events.on(cities, CityService.events.cityNew, function (sender, city) {
      told.push([
        cities.getCities().includes(city),
        cities.getCity(city.id()) === city,
        world.networks.some((n) => n.id === city.id()),
        world.digests.length,
        world.buildings.ticked !== null,
      ]);
    });
  }

  var world = newWorld(),
    copy = newWorld();

  listen(world);
  listen(copy);
  world.persistence.open("economy00003");
  founded(world, SPOT);
  copy.persistence.open("economy00004", world.persistence.snapshot());
  expect(told).toEqual([
    [true, true, true, 1, true],
    [true, true, true, 1, true],
  ]);
});
