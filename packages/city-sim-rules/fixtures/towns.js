/**
 * Two towns on the Earth and what is done to them, tick by tick, for
 * src/towns.test.js: one generated, opened with nobody living in it, its people
 * moving in; one founded and built by hand, out of what a city starts with.
 */
import Data from "isometrica/data/buildings";
import Terrain from "isometrica/core/terrain";
import { materialOf, serves } from "isometrica/core/roadrules";
import { worldOf } from "isometrica/fixtures/cities/check";
import { PLACES, cityOn } from "isometrica/fixtures/earth";
import { useTerragen } from "isometrica/land/index";
import { SECOND, founded, moneyOf, newWorld, opened } from "./play.js";
import { citiesOf, newWorld as made } from "../src/world.js";

var ROAD = 4;

/** Where the town opened stands, and the town founded. */
export var COAST = PLACES["town, coast"],
  LEVEL = PLACES["first town, level"];

/** A generated town's save with nobody in its houses. */
export function emptied(place) {
  var save = cityOn(place).save;

  return Object.assign({}, save, {
    city: Object.assign({}, save.city, {
      population: { residents: {}, joining: 0 },
    }),
  });
}

/**
 * The city as its economy has it, now: {line: what a person reads of it, all:
 * every house's people and every business's too}.
 */
export function booksOf(city) {
  var wants = {},
    each = [],
    budget = city.getBudget();

  city.buildings.getBuildings().forEach(function (b) {
    var want = city.rules.want(city, b),
      row = [
        b.id,
        city.population.getResidents(b),
        city.jobs.getWorkers(b),
        city.getBuildingIncome(b),
      ];

    if (want !== null) wants[want] = (wants[want] || 0) + 1;
    if (row[1] || row[2] || row[3] || want) each.push(row.concat(want).join());
  });

  return {
    line: [
      "$" + moneyOf(city),
      "people " +
        city.population.getPopulation() +
        " of " +
        city.population.getCapacity(),
      "joining " + city.population.getJoining().toFixed(3),
      "work " + city.jobs.getFilled() + " of " + city.jobs.getJobs(),
      "taxes " + budget.taxes,
      "trade " + Math.round(budget.commerce * 1000) / 1000,
      "upkeep " + [budget.water, budget.cityHall, budget.other].join("/"),
      "net " + Math.round(budget.net * 1000) / 1000,
      "without " +
        (Object.keys(wants)
          .sort()
          .map((w) => w + " " + wants[w])
          .join(", ") || "nothing"),
    ].join("; "),
    all: [
      moneyOf(city),
      city.population.getJoining(),
      JSON.stringify(budget),
      city.getHousingSlots(),
      JSON.stringify(city.getMissingServices()),
      each.join(" "),
    ].join("|"),
  };
}

// what came of a command, and what it took
function did(city, c) {
  var had = moneyOf(city),
    r = city.world.command(c);

  return (
    c.type +
    (c.code === undefined || c.code === ROAD ? "" : " " + Data[c.code].name) +
    (r && r.error ? " error " + r.error : "") +
    (r && r.cost !== undefined ? " costs " + r.cost : "") +
    " paid " +
    (had - moneyOf(city))
  );
}

/**
 * A town played by a plan, {second: [commands, or what gives one]}, a tick at
 * a time: each(city, second, [what was done]) after every one.
 */
export function play(world, plan, seconds, each) {
  for (var s = 0; s < seconds; s++) {
    var city = citiesOf(world).getCities()[0],
      done = counted(
        (plan[s] || []).flatMap((c) =>
          []
            .concat(typeof c === "function" ? c(city) : c)
            .map((one) => did(city, one)),
        ),
      );

    world.advance(SECOND);
    each(city, s, done);
  }
}

// the same done several times over, told once: "11 x build paid 750"
function counted(list) {
  var out = [];

  list.forEach(function (what) {
    var last = out[out.length - 1];

    if (last !== undefined && last.what === what) last.n++;
    else out.push({ what: what, n: 1 });
  });

  return out.map((o) => (o.n > 1 ? o.n + " x " : "") + o.what);
}

// where code may go up by the nearest road to the middle of the city, at least
// so good
function spot(city, code, least) {
  var x0 = Terrain.extractX(city.tile()),
    y0 = Terrain.extractY(city.tile()),
    far = (t) =>
      Math.abs(Terrain.extractX(t) - x0) + Math.abs(Terrain.extractY(t) - y0),
    roads = city.roads
      .networkTiles()
      .filter((t) => serves(materialOf(city.world.buildings.get(t)), least))
      .sort((a, b) => far(a) - far(b) || a - b);

  for (var t of roads)
    for (var at of [Terrain.off(t, 0, 1), Terrain.off(t, 0, -Data[code].sizeY)])
      if (city.world.buildingService.test(code, at, 0) === 0) return at;

  throw new Error("nowhere for " + code);
}

/** The town opened: what is done to it. */
export function coastPlan(tile) {
  var at = (x, y) => Terrain.off(tile, x, y),
    build = (code, least) => (city) => ({
      type: "build",
      code: code,
      tile: spot(city, code, least || "cobble"),
      rotation: 0,
    }),
    road = (x) => ({
      type: "build",
      code: ROAD,
      tile: at(x, -1),
      rotation: 0,
      look: { material: "gravel" },
    }),
    // ground off the town, over and over
    dig = { type: "terraform", tiles: [at(0, -40)], direction: 1 };

  return {
    // more than there is; then till there is none left
    1: [build(4333, "gravel"), build(4232, "gravel"), dig, dig, dig],
    // its water gone
    70: [{ type: "clear", tiles: [at(-9, -13)] }],
    // every lane made a street
    75: [
      (city) =>
        city.roads
          .networkTiles()
          .filter((t) => materialOf(city.world.buildings.get(t)) === "gravel")
          .map((t) => ({
            type: "build",
            code: ROAD,
            tile: t,
            rotation: 0,
            look: { material: "cobble" },
          })),
    ],
    // a farm's road
    130: [{ type: "clear", tiles: [at(-32, -1)] }],
    140: [build(4222), build(4222), build(430), build(430)],
    160: [
      road(-32),
      { type: "build", code: 11, tile: at(-9, -13), rotation: 0 },
    ],
    // a shop with everybody in it, a house with its people
    200: [{ type: "clear", tiles: [at(-4, 0), at(-3, 0)] }],
    210: [{ type: "fire", tile: at(2, 0) }],
    220: [{ type: "explode", tile: at(3, 0) }],
    230: [{ type: "replace", tile: at(-8, 0), code: 4013, rotation: 0 }],
    330: [build(430), build(430), build(430), build(430)],
    420: [
      (city) => ({
        type: "upgrade",
        tile: city.buildings
          .getBuildings()
          .find((b) => b.buildingCode === 430 && b.getProgress() === 1).tile,
      }),
    ],
  };
}

/** The town founded, on the first flat ground from a place. */
export function foundTown() {
  useTerragen();

  var world = newWorld(),
    tile = flat(world, LEVEL.near, 40, 6);

  world.persistence.open("economy00002");
  founded(world, tile);

  return world;
}

function flat(world, near, wide, deep) {
  for (var r = 0; r < 200; r++)
    for (var x = -r; x <= r; x++) {
      var tile = Terrain.convertToIndex(near[0] + x, near[1] + 30 + r),
        ok = true;

      for (var i = 0; ok && i < wide * deep; i++)
        ok =
          world.buildingService.test(
            ROAD,
            Terrain.off(tile, i % wide, Math.floor(i / wide) - 3),
            0,
          ) === 0;
      if (ok) return tile;
    }

  throw new Error("no flat ground");
}

/** What is built of it: a street, a lane to another, then more than it pays. */
export function foundPlan(tile) {
  var at = (x, y) => Terrain.off(tile, x, y),
    build = (code, x, y) => ({
      type: "build",
      code: code,
      tile: at(x, y),
      rotation: 0,
    }),
    roads = (from, to, material) =>
      Array.from({ length: to - from }, (_, i) =>
        Object.assign(build(ROAD, from + i, 0), {
          look: { material: material },
        }),
      );

  return {
    // (the park is up first: nobody to pay for it yet)
    0: [build(4012, 0, 1), build(5011, 0, -1)],
    50: roads(0, 12, "gravel").concat(build(4013, 1, 1), build(3011, 2, 1)),
    100: [build(4112, 3, 1), build(10, 4, 1), build(7012, 5, 1)],
    // the shop wants cobbles
    150: roads(0, 12, "cobble"),
    // further off, along a lane
    210: roads(12, 34, "gravel").concat(
      build(4012, 30, 1),
      build(4011, 32, 1),
      build(5011, 33, 1),
    ),
    // not enough left for a church
    215: [build(9112, 7, 1), build(5011, 8, 1)],
    300: [{ type: "clear", tiles: [at(20, 0)] }],
    360: [Object.assign(build(ROAD, 20, 0), { look: { material: "gravel" } })],
    // and what it does not earn the keep of
    420: [build(120, 9, -1), build(5011, 10, 1), build(5011, 11, 1)],
    520: [{ type: "clear", tiles: [at(0, 1), at(1, 1), at(3, 1)] }],
    560: [{ type: "upgrade", tile: at(9, -1) }],
    // parks it cannot keep: the money runs out, and under
    600: [12, 15, 18, 21, 24, 27, 30].map((x) => build(5033, x, -3)),
  };
}

/** A world saved, and opened again ms later as the player's own. */
export function away(world, ms) {
  return opened(world.persistence.snapshot(), ms);
}

/** A save opened, and every building asked what it lacks (test:cities). */
export function wantsOf(save) {
  var city = citiesOf(worldOf(save, made)).getCities()[0],
    wants = {},
    beds = 0,
    jobs = 0;

  city.buildingService.getBuildings().forEach(function (b) {
    var want = city.rules.want(city, b);

    if (want !== null)
      (wants[want] || (wants[want] = [])).push(
        (b.tile & 0xffff) + "," + (b.tile >>> 16) + ":" + b.buildingCode,
      );

    beds += city.bedsOf(b);
    jobs += city.jobsOf(b);
  });

  return {
    wants: wants,
    population: city.population.getPopulation(),
    capacity: city.population.getCapacity(),
    beds: beds,
    jobs: jobs,
    budget: city.getBudget(),
  };
}
