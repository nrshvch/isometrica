/**
 * What is left of a city by everything but its money: its buildings' rows in a
 * save, to the byte, an old save's too; what was made while it was away; how
 * busy its roads are by the hour, its bus stops and which roads are its; and two
 * cities in one world, as it is today - what stands by itself is the first's.
 * By value (fixtures/keptpins): changed and meant to be, the failed test says
 * what to write there.
 */
import { describe, expect, it } from "vitest";
import Events from "shared/events";
import generate from "isometrica/citygen/index";
import { digest } from "isometrica/core/server";
import Terrain from "isometrica/core/terrain";
import { ensureStops } from "isometrica/traffic/cars";
import CoreRoads from "isometrica/traffic/coreroads";
import { at, quietly, said, scene } from "../fixtures/deeds";
import {
  DAY,
  SECOND,
  hash,
  moneyOf,
  newWorld,
  opened,
  stand,
} from "../fixtures/play";
import PINS from "../fixtures/keptpins";
import { citiesOf } from "./world";

var HALL = 3,
  ROAD = 4,
  OFFICE = 1130,
  LODGE = 4011,
  FARM = 4012,
  BIG = 4022,
  BLOCK = 430;

function pinned(name, does) {
  it(name, function () {
    expect(does()).toEqual(PINS[name]);
  });
}

var cityOf = (world) => citiesOf(world).getCities()[0],
  saved = (world) => JSON.parse(JSON.stringify(world.persistence.snapshot())),
  // what of a save is of the city, a building a line
  lines = (save) =>
    save.city.buildings
      .map((r) => JSON.stringify(r))
      .concat(
        JSON.stringify(Object.assign({}, save.city, { buildings: undefined })),
      );

describe("a save's rows, to the byte", function () {
  // one of everything a building can be in the middle of
  function busy() {
    var s = scene(1e8),
      b = (x) => s.world.buildings.get(at(x, 0)),
      does = (type, x, more) =>
        s.does(
          Object.assign({ type: type, tile: at(x, 0), rotation: 0 }, more),
        );

    s.stand(BIG, 1, 0, { seen: 1 });
    s.stand(OFFICE, 4, 0);
    s.stand(OFFICE, 6, 0).level = 5;
    s.stand(BLOCK, 8, 0);
    s.stand(FARM, 11, 0).health = 60;
    s.stand(FARM, 13, 0);
    s.stand(FARM, 15, 0);
    s.stand(BLOCK, 17, 0);
    does("upgrade", 6);
    does("upgrade", 8);
    does("fire", 13);
    b(8).yards = [at(9, 1)];
    b(8).down = [at(9, 1)];
    does("build", 30, { code: BIG, look: { seen: 2 } });
    does("build", 33, { code: ROAD, surface: [8, 8, 9, 9] });
    s.wait(12);
    does("build", 20, { code: HALL });
    does("build", 22, { code: FARM, rotation: 3 });
    does("clear", 15, { tiles: [at(15, 0)] });
    does("replace", 17, { code: 4222, rotation: 2, look: { seen: 3 } });
    does("replace", 1, { code: BLOCK });
    s.wait(5);

    return s;
  }

  pinned("a city's with everything going on in it", function () {
    var s = busy(),
      save = saved(s.world),
      head = s.city.saveHead(),
      again = lines(saved(opened(save)));

    // (by region what is not of a region, and opened again the same)
    return lines(save).concat(
      JSON.stringify(head),
      "opened again",
      again.filter((l, i) => l !== lines(save)[i]),
    );
  });

  // (what stood still while a save was opened goes on in step)
  pinned("one opened again and played on", function () {
    var world = opened(saved(busy().world));

    for (var i = 0; i < 60; i++) world.advance(SECOND);

    return lines(saved(world));
  });

  pinned("a save's of long before", function () {
    var save = saved(busy().world),
      c = save.city,
      row = (x, more) => Object.assign({ code: FARM, tile: at(x, -5) }, more);

    c.buildings = [
      row(0),
      row(2, { code: "4022", rotation: 1, progress: 0.5 }),
      row(5, { code: "3", progress: 1 }),
      row(7, { code: OFFICE, level: 99, upgrade: 0.5 }),
      row(9, { code: OFFICE, level: 1.5 }),
      row(11, { code: OFFICE, level: 4, upgrade: 0.5, health: 30 }),
      row(13, { id: 900, fire: -1e9, upgrade: 0.5 }),
      row(15, { id: 900, fire: c.timeEstablished }),
      row(17, { progress: 0.9, clearing: true }),
      row(19, { clearing: true }),
      row(21, { demolition: {}, down: [at(21, -5)] }),
      row(23, {
        code: BIG,
        demolition: { down: [at(23, -5), at(24, -5)] },
        down: [at(23, -5)],
        yards: [at(24, -4)],
      }),
      row(26, { demolition: true }),
      row(28, { code: OFFICE, upgrade: 0.5, demolition: { down: [] } }),
      row(34, { clearing: true, progress: 0.05, demolition: { down: [] } }),
      row(30, { code: 6901, look: { pile: 3 } }),
      row(32, { code: ROAD, look: { material: "gravel" } }),
    ];
    c.clearedTiles = [at(40, -5), at(41, -5)];
    c.replacing = [
      // clear; not; being cleared; of nothing; on a tile of each
      { code: "4012", tile: at(44, -5), rotation: 1, look: { seen: 4 } },
      { code: FARM, tile: at(0, -5) },
      { code: BLOCK, tile: at(23, -5), rotation: 6 },
      { code: 99999, tile: at(50, -5) },
      { code: HALL, tile: at(52, -5) },
      { code: BIG, tile: at(20, -5) },
    ];
    delete c.id;
    delete c.established;
    delete c.name;
    delete save.named;
    delete save.works;

    var world = opened(save),
      out = lines(saved(world)),
      names = () =>
        cityOf(world)
          .buildings.getBuildings()
          .map((b) => [b.id, b.buildingCode, b.expense, b.clearing()].join(" "))
          .join(", ");

    out.push(names(), String(world.terrain.clearedTiles[at(41, -5)]));
    world.advance(SECOND);
    out.push(names());
    for (var i = 0; i < 60; i++) world.advance(SECOND);

    return out.concat(names(), lines(saved(world)));
  });
});

// (its ground kept though a tile of it is done with; a storey more on one coming
// down not begun, so nobody is told of it)
pinned("what waits for a building coming down, opened again", function () {
  var s = scene(1e6),
    out = [],
    save,
    world;

  s.stand(BIG, 1, 0);
  s.stand(OFFICE, 5, 0);
  s.does({ type: "replace", tile: at(1, 0), code: BLOCK, rotation: 0 });
  while (s.world.buildings.get(at(1, 0)).down.length < 2)
    s.world.advance(SECOND);
  save = saved(s.world);
  Object.assign(
    save.city.buildings.find((r) => r.code === OFFICE),
    { upgrade: 0.5, demolition: { down: [] } },
  );
  world = newWorld(() => DAY);
  Events.on(
    world.buildings,
    world.buildings.events.buildingStateChange,
    (sender, b) => out.push("told of " + said(b)),
  );
  world.persistence.open("economy00001", save);
  out.push(
    "kept " + said(Object.keys(world.buildings.held).map(Number), "tiles"),
  );
  out.push(
    said(cityOf(world).quoteTerraform([save.city.buildings[0].tile], 1)),
  );

  return out;
});

// over the edge of a region: it is where it stands that it is written
pinned("a building coming down writes its region anew", function () {
  var s = scene(1e6),
    out = [];

  s.stand(BIG, -1, 5);
  s.world.command({ type: "clear", tiles: [at(-1, 5)] });
  s.world.persistence.saver = function (batch) {
    out.push(batch.rows.length);
  };
  for (var i = 0; i < 20; i++) {
    s.world.advance(1);
    s.world.persistence.save();
    s.world.works.tick(700);
  }

  return [out.join(" ")];
});

// (the lab's worlds: a city of nobody's, never saved)
it("a city there before the saving is on is not saved", function () {
  var world = newWorld(() => DAY),
    found = (x) =>
      world.command({ type: "found", tile: at(x, 0), name: "At " + x });

  found(0);
  world.persistence.open("economy00001");
  expect(world.persistence.snapshot()).toBe(null);
  found(9);
  expect(world.persistence.snapshot().city.name).toBe("At 9");
});

// (a day at most is made up for)
pinned("what was made while it was away", function () {
  var save = generate({ size: "tiny", seed: 3, near: [31979, 27187] }).save,
    HOUR = 3600 * 1000,
    was = (data, away) => {
      var world = opened(data, away),
        r = JSON.stringify(world.persistence.caughtUp);

      return r + " $" + moneyOf(cityOf(world));
    },
    data = saved(opened(save)),
    out = [0, 999, 1000, 90500, 72 * HOUR, -5000].map(
      (ms) => ms + ": " + was(data, ms),
    );

  data.city.resources = {};
  out.push("no money written: " + was(data, 90500));

  return out;
});

describe("a city's roads", function () {
  function town() {
    var save = generate({ size: "town", seed: 11, near: [30000, 30000] }).save;

    save.city.buildings.forEach(function (r) {
      if (r.look && r.look.stop) delete r.look.stop;
    });

    return opened(save);
  }

  var near = (world) => (t) => {
    var tile = cityOf(world).tile();

    return (
      Terrain.extractX(t) -
      Terrain.extractX(tile) +
      "," +
      (Terrain.extractY(t) - Terrain.extractY(tile))
    );
  };

  pinned("are as busy as its people and the hour make them", function () {
    var world = town(),
      city = cityOf(world),
      on = city.roads.networkTiles()[0],
      off = Terrain.off(city.tile(), 0, -60),
      pace = (tile, now) => world.congestion.pace(tile, now).toFixed(6),
      hours = (day) =>
        Array.from({ length: 24 }, (_, h) =>
          pace(on, (day * 24 + h) * 3600 * 1000 + DAY),
        ).join(" "),
      out = [city.population.getPopulation() + " people", hours(0)];

    city.population.load({ residents: {}, joining: 0 });
    // (the same moment: counted already)
    out.push(pace(on, 23 * 3600 * 1000 + DAY));
    out.push(hours(1), pace(off, DAY));
    world.congestion.measured = (tile) => (tile === off ? 0.25 : -1);
    out.push(pace(off, DAY), pace(on, DAY));

    return out;
  });

  pinned("with bus stops, and which are its", function () {
    var world = town(),
      city = cityOf(world),
      name = near(world),
      put = [],
      root = {
        core: world,
        roadman: { getRoad: () => null },
        look: (b, look) => put.push(name(b.tile) + " " + JSON.stringify(look)),
      },
      roads = new CoreRoads(
        world,
        (x, y) => Math.floor(y / 24) * 4096 + Math.floor(x / 24),
      ),
      all = [],
      net = () => {
        var tiles = city.roads.networkTiles(),
          keys = Array.from(
            new Set(
              tiles.map((t) =>
                roads.regionOf(Terrain.extractX(t), Terrain.extractY(t)),
              ),
            ),
          );

        roads.cityTiles(keys, keys.length, all);

        return [
          tiles.length + " of it, " + hash(tiles.map(name)),
          "by region " + hash(all.map(name)),
          // (which are streets, drawn paved; and how the view knows of it)
          city.buildings
            .getBuildings()
            .filter(
              (b) => b.buildingCode === ROAD && !city.roads.inNetwork(b.tile),
            )
            .map((b) => name(b.tile))
            .join(" "),
          "version " + city.roads.version(),
        ].join("; ");
      };

    ensureStops(root);
    put.push(net(), said(city.center()));

    // its first town hall gone and a road by the middle, a part falls off
    var middle = city.roads.networkTiles()[40];

    city.resources.addMoney(1e7);
    world.command({ type: "clear", tiles: [middle] });
    put.push(net());
    world.command({
      type: "build",
      code: ROAD,
      tile: Terrain.off(city.tile(), 0, -40),
      rotation: 0,
    });
    put.push(net());
    for (var i = 0; i < 60; i++) world.advance(SECOND);
    put.push(net(), said(city.center()));

    return put;
  });
});

describe("two cities in one world", function () {
  function two() {
    var s = scene(1e6),
      world = s.world,
      out = [],
      second = world.command({
        type: "found",
        tile: at(30, 0),
        name: "Second",
      }),
      both = [s.city, second];

    second.resources.addMoney(9e5);

    function short(city) {
      return (
        "$" +
        moneyOf(city) +
        " " +
        city.buildings
          .getBuildings()
          .map((b) => said(b) + "#" + b.id)
          .join(" ")
      );
    }

    return {
      world: world,
      cities: both,
      out: out,
      does: function (command) {
        var answer = said(quietly(() => world.command(command)));

        out.push(
          [command.type + " " + (command.city ?? "any") + ": " + answer]
            .concat(both.map(short))
            .join(" | "),
        );
      },
      wait: function (seconds) {
        for (var i = 0; i < seconds; i++) world.advance(SECOND);
        out.push(["on"].concat(both.map(short)).join(" | "));
      },
      waiting: () =>
        out.push(said(both.map((c) => c.saveHead().replacing || null))),
    };
  }

  pinned("what is asked of which, and whose it is", function () {
    var t = two(),
      build = (city, code, x) =>
        t.does({ type: "build", city, code, tile: at(x, 0), rotation: 0 });

    t.out.push(said(t.cities.map((c) => [c.id(), c.name(), c.tile()])));
    build(1, FARM, 31);
    build(0, FARM, 1);
    build(undefined, HALL, 4);
    build(1, HALL, 33);
    build(1, HALL, 35);
    build(1, OFFICE, 37);
    t.wait(200);
    t.does({ type: "upgrade", city: 1, tile: at(37, 0) });
    t.does({ type: "terraform", city: 1, tiles: [at(20, 5)], direction: 1 });
    // one another's
    t.does({ type: "clear", city: 1, tiles: [at(1, 0), at(4, 0)] });
    t.does({
      type: "replace",
      city: 1,
      tile: at(31, 0),
      code: OFFICE,
      rotation: 0,
    });
    t.does({
      type: "replace",
      city: 0,
      tile: at(37, 0),
      code: FARM,
      rotation: 0,
    });
    t.waiting();
    t.wait(30);
    t.waiting();
    // two sites, the second's first, their ground done with at one moment
    var told = [],
      b = t.world.buildings;

    build(1, LODGE, 55);
    build(0, LODGE, 57);
    Events.on(b, b.events.buildingStateChange, (sender, site) =>
      told.push(said(site)),
    );
    for (var at1 of [55, 57]) delete t.world.terrain.clearing[at(at1, 0)];
    t.world.tick();
    t.out.push("go up: " + told);
    // the second's asked for first, both clear at one moment
    stand(t.cities[0], LODGE, at(50, 0));
    stand(t.cities[1], LODGE, at(52, 0));
    t.does({
      type: "replace",
      city: 1,
      tile: at(52, 0),
      code: LODGE,
      rotation: 0,
    });
    t.does({
      type: "replace",
      city: 0,
      tile: at(50, 0),
      code: LODGE,
      rotation: 0,
    });
    for (var x of [50, 52]) {
      t.world.terrain.clear(at(x, 0));
      delete t.world.terrain.clearing[at(x, 0)];
    }
    t.wait(1);
    t.does({ type: "explode", city: 1, tile: at(31, 0) });
    t.does({ type: "explode", city: 1, tile: at(37, 0) });
    t.does({ type: "explode", tile: at(33, 0) });
    t.out.push(said(t.world.responders.save()));

    return t.out;
  });

  pinned(
    "what falls by itself is the first's, and whom a save tells of",
    function () {
      var t = two(),
        second = t.cities[1],
        rows = {},
        b = stand(second, BIG, at(31, 0));

      t.out.push(said(citiesOf(t.world).of(b).id()));
      b.health = 0;
      stand(second, FARM, at(36, 0));
      for (var x = 30; x < 42; x++) stand(second, ROAD, at(x, -1));
      stand(second, 7012, at(34, 0));
      second.population.load({ residents: { [at(36, 0)]: 5 }, joining: 0 });
      t.cities[0].population.load({ residents: {}, joining: 0 });
      t.wait(100);
      digest(t.world, { set: (r, c, v) => (rows[r] = rows[r] || []).push(v) });
      t.out.push(said(rows));
      // one city a save: the first's, but for what goes by region
      t.out = t.out.concat(lines(saved(t.world)));

      var written = null;

      t.world.buildings.get(at(36, 0)).health = 90;

      t.world.persistence.saver = function (batch) {
        written = batch.rows.map((r) => r[0] + " " + hash(r[1]));
      };
      t.world.persistence.save();
      t.out.push("by region " + written);

      return t.out;
    },
  );

  // (gutted to its frame, some hours after: and the second's own no more)
  it("what burnt down long ago falls to the first too", function () {
    var t = two(),
      [first, second] = t.cities.map((c) => c.buildings);

    for (var x = 30; x < 46; x += 2)
      stand(t.cities[1], OFFICE, at(x, 0)).ignite(t.world.time.now);
    t.wait(400);
    expect(second.getBuildings().length).toBeLessThan(8);
    expect(first.getBuildings().length).toBe(
      (8 - second.getBuildings().length) * 2,
    );
  });

  it("have a network each, the first's first, and it has the stops", function () {
    var t = two(),
      put = [];

    // (the second's built first)
    for (var [i, x] of [
      [1, 30],
      [0, 0],
    ]) {
      for (var dx of [0, 8, 16]) stand(t.cities[i], BIG, at(x + dx, 1));
      for (dx = 0; dx < 18; dx++)
        stand(t.cities[i], ROAD, at(x + dx, 0), { stop: i === 1 });
    }
    t.world.tick();
    expect(t.world.networks.map((n) => n.id)).toEqual([0, 1]);
    expect(t.world.networks.map((n) => n.has(at(4, 0)))).toEqual([true, false]);
    ensureStops({
      core: t.world,
      roadman: { getRoad: () => null },
      look: (b) => put.push(said(b.tile, "tile")),
    });
    expect(put.length).toBeGreaterThan(1);
    put.forEach((tile) => expect(parseInt(tile, 10)).toBeLessThan(18));

    // (and it says when it is another: who sorts its roads goes by that)
    var was = t.world.networks.map((n) => n.version());

    t.world.terrain.clear(at(17, 0));
    expect(t.world.networks[0].version()).toBeGreaterThan(was[0]);
    expect(t.world.networks[0].tiles()).not.toContain(at(17, 0));

    var ids = [];

    digest(t.world, {
      set: (row, col, v) => row > 0 && col === 0 && ids.push([row, v]),
    });
    expect(ids).toEqual([
      [1, 0],
      [2, 1],
    ]);
  });

  it("are told of a tick one after the other", function () {
    var t = two(),
      world = t.world,
      names = new Map([
        [world.time, "time"],
        [world.persistence, "saves"],
      ]);

    t.cities.forEach(function (c, i) {
      names.set(c.statsService, i + " stats");
      names.set(c.populationService, i + " population");
      names.set(c.buildingService, i + " buildings");
      names.set(c, i + " city");
    });
    expect(
      Events.event(world.events.tick) &&
        world._events[world.events.tick]._subsArr
          .filter((s) => s !== undefined)
          .map((s) => names.get(s.data && s.data.self ? s.data.self : s.data)),
    ).toEqual([
      "time",
      "saves",
      "0 stats",
      "0 population",
      "0 buildings",
      "0 city",
      "1 stats",
      "1 population",
      "1 buildings",
      "1 city",
    ]);
  });
});
