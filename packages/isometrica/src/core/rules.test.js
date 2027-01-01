/**
 * The seam between the world and the game's economy (core/rules): who may know
 * what it is made of, and that the world goes on any other just as well. What
 * the game's comes to is held in city-sim-rules.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import generate from "../citygen/index";
import FREE from "../../fixtures/freerules";
import ErrorCode from "./errorcode";
import Logic from "./logic";
import Mirror from "./mirror";
import Rules from "./rules";
import Server from "./server";
import ShareClient from "./shareclient";
import ShareHub from "./sharehub";
import Terrain from "./terrain";
import serve from "./serve";
import { wholeSave } from "./share";

var ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../.."),
  // the economy's own files (docs/restructure/ECONOMY.md), and what of the
  // world may take them in
  GAME = [
    "src/core/city/citypopulation",
    "src/core/city/cityjobs",
    "src/core/city/cityresources",
    "src/core/city/citystats",
    "src/core/city/laboratory",
    "src/core/gatherreq",
    "src/core/researchdirection",
    "src/core/researchstate",
    "src/core/worth",
  ],
  DOOR = "src/core/rules";

var files = ["src", "fixtures", "tools"]
  .flatMap((dir) =>
    fs
      .readdirSync(path.join(ROOT, dir), { recursive: true })
      .map((file) => path.join(dir, file).split(path.sep).join("/")),
  )
  .filter(
    (file) =>
      /\.m?js$/.test(file) &&
      file !== "src/data/initialcity.js" &&
      file !== "src/core/rules.test.js",
  )
  .map((file) => ({
    name: file.replace(/\.m?js$/, ""),
    // (without the comments: they may speak of any of it)
    text: fs
      .readFileSync(path.join(ROOT, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""),
  }));

describe("what the economy is made of", function () {
  it("is taken in by the rules alone", function () {
    var by = [];

    files.forEach(function (file) {
      var asked = file.text.matchAll(
        /(?:\bfrom|\bimport|\bimport\(|ssrLoadModule\()\s*["'`]([^"'`]+)["'`]/g,
      );

      for (var [, name] of asked) {
        var what = name
          .replace(/^\/src\//, "./src/")
          .replace(/^isometrica\//, "./src/");

        what = path.posix
          .join(
            /^\.\/src\//.test(what) ? "" : path.posix.dirname(file.name),
            what,
          )
          .replace(/\.js$/, "");
        if (GAME.includes(what) && !GAME.includes(file.name))
          by.push(file.name + " <- " + what);
      }
    });

    expect(by.sort()).toEqual([
      "src/core/rules <- src/core/city/cityjobs",
      "src/core/rules <- src/core/city/citypopulation",
      "src/core/rules <- src/core/city/cityresources",
      "src/core/rules <- src/core/city/citystats",
      "src/core/rules <- src/core/city/laboratory",
      "src/core/rules <- src/core/gatherreq",
      "src/core/rules <- src/core/worth",
    ]);
  });

  // each number by the files it is written in and read by, no other
  it("its numbers are read by the rules alone", function () {
    var NUMBERS = {
        constructionCost: /^src\/data\/|^src\/core\/levels$/,
        taxPerResident: /^src\/data\//,
        "data\\.producing|data\\.demanding": /^$/,
        "producing:|demanding:": /^src\/data\//,
        // (made empty by a building, the rules' to fill; a pump's out of a tower's)
        "\\.producing|\\.demanding":
          /^src\/core\/building$|^src\/data\/buildings$/,
        "clearTileCost|digTileCost|terraformTileCost|terraformWaterFactor":
          /^src\/core\/config$/,
        "costShare|gravel: 0\\.5": /^src\/core\/roadrules$/,
        "Levels\\.costOf|function costOf": /^src\/core\/levels$/,
        "TAX_MONEY|researchLevel|researchDirection": /^$/,
      },
      off = [];

    Object.keys(NUMBERS).forEach(function (words) {
      var seen = 0;

      files.forEach(function (file) {
        if (!new RegExp(words).test(file.text)) return;
        seen++;
        // (a tool that plays the game's own town may look at its price)
        if (/^tools\//.test(file.name)) return;
        if (file.name === DOOR || GAME.includes(file.name)) return;
        if (!NUMBERS[words].test(file.name)) off.push(file.name + ": " + words);
      });
      expect(seen, words).toBeGreaterThan(0);
    });

    expect(off).toEqual([]);
  });
});

var AT = Date.UTC(2026, 0, 1),
  TICK = 300000;

function options(rules) {
  return {
    tick: TICK,
    saves: "rulestest",
    catchUp: true,
    initialCity: null,
    storage: null,
    rules: rules,
  };
}

function open(rules, save) {
  var world = new Logic(Object.assign(options(rules), { now: () => AT }));

  world.driveBy();
  world.start();
  world.persistence.open("rules0000001", JSON.parse(JSON.stringify(save)));

  return world;
}

// everything a player can have done to a town
function played(tile, house) {
  var off = (x, y) => Terrain.off(tile, x, y);

  return [
    { type: "clear", tiles: [house] },
    { type: "build", code: 4013, tile: off(20, -12), rotation: 0 },
    { type: "build", code: 130, tile: off(24, -12), rotation: 0 },
    { type: "build", code: 4, tile: off(20, -14), rotation: 0 },
    {
      type: "build",
      code: 4,
      tile: off(20, -14),
      rotation: 0,
      look: { material: "gravel" },
    },
    { type: "terraform", tiles: [off(30, -20)], direction: 1 },
    { type: "terraform", tiles: [off(30, -20)], direction: -1 },
    { type: "dig", blocks: [[off(30, -20), 0]] },
  ];
}

describe("a world on rules of its own", function () {
  var made = generate({ size: "tiny", seed: 3, near: [31979, 27187] }).save;

  // none of its own to fall back on: that would be another game
  it("is not made without them", function () {
    expect(() => new Logic({ storage: null })).toThrow("given no rules");
    expect(() => new Logic()).toThrow("given no rules");
    expect(() => wholeSave("rules0000001", made, options(), AT)).toThrow(
      "given no rules",
    );
    expect(() =>
      new ShareHub(options(), () => AT).open(
        open(FREE, made).persistence.snapshot(),
      ),
    ).toThrow("given no rules");
  });

  it("asks them nothing but what core/rules has", function () {
    expect(Object.keys(FREE).sort()).toEqual(Object.keys(Rules).sort());

    var world = open(FREE, made),
      city = world.cities.getCities()[0],
      standing = city.buildings
        .getBuildings()
        .filter((b) => b.data.citizenCapacity > 0),
      cans = Object.keys(FREE.open());

    expect(city.rules).toBe(FREE);
    expect(cans.sort()).toEqual(Object.keys(Rules.open(city)).sort());

    var server = new Server(world),
      copy = open(FREE, made),
      mirror = new Mirror(copy, false);

    function flush() {
      if (server.flush() !== null) mirror.apply(server.writer.copy());
    }

    flush();
    played(city.tile(), standing[0].tile)
      .concat([
        {
          type: "replace",
          tile: standing[1].tile,
          code: standing[1].buildingCode,
          rotation: standing[1].rotation,
        },
        { type: "fire", tile: standing[2].tile },
        { type: "explode", tile: standing[3].tile },
      ])
      .forEach(function (c, i) {
        server.receive(JSON.stringify(c), i + 1);
        for (var k = 0; k < 20; k++) server.run(500);
        flush();
      });
    server.run(200000);
    flush();

    // free, and it is done all the same
    var flats = world.buildings.get(Terrain.off(city.tile(), 24, -12));

    expect(flats.getProgress()).toBe(1);
    expect(city.quoteUpgrade(flats.tile)).toEqual({
      error: ErrorCode.NONE,
      cost: 0,
      level: 3,
    });
    server.receive(JSON.stringify({ type: "upgrade", tile: flats.tile }), 99);
    server.run(100000);
    flush();
    expect(flats.level).toBe(3);
    expect(world.buildings.get(standing[0].tile)).not.toBe(standing[0]);
    expect(city.getBudget()).toEqual({});
    expect(city.getBuildingIncome(flats)).toBe(0);
    expect(mirror.diverged).toBe(0);

    // saved, and opened again
    var save = world.persistence.snapshot(),
      again = open(FREE, save).persistence.snapshot();

    expect(again.city.buildings).toEqual(save.city.buildings);

    // and in shares: every world of them on the same rules
    var hub = new ShareHub(options(FREE), () => AT);

    hub.open(save);
    hub.run(1000);
    hub.shares.forEach((share) => expect(share.world.rules).toBe(FREE));
    hub.close();
  });

  // the world's own words for a city, which only somebody's console reads
  it("tells of its city by them", function () {
    var city = open(FREE, made).cities.getCities()[0],
      { name, tile, ...told } = JSON.parse(JSON.stringify(city));

    expect([name, tile]).toEqual([city.name(), city.tile()]);
    expect(told).toEqual({
      population: 0,
      maxPopulation: 0,
      resources: {},
      resourceProduce: {},
      resourceDemand: {},
      maintenanceCost: {},
    });
  });

  // rules counted: how many cities were opened on them
  function counted() {
    var rules = Object.assign({}, FREE, {
      cities: 0,
      open: function () {
        rules.cities++;

        return FREE.open();
      },
    });

    return rules;
  }

  it("is copied on them, a share of it at a time", function () {
    var hub = new ShareHub(options(FREE), () => AT),
      rules = counted(),
      client = new ShareClient(options(rules), function () {}),
      who;

    hub.open(open(FREE, made).persistence.snapshot());
    who = hub.connect((m) => client.receive(m, 0));
    hub.receive(who, { type: "subscribe", added: hub.keys() });
    expect(client.copies.size).toBe(hub.shares.size);
    client.copies.forEach((copy) => expect(copy.world.rules).toBe(rules));
    expect(rules.cities).toBeGreaterThan(0);
    client.close();
    hub.close();
  });

  // what the shares are cut from, of a save of before or a city made ahead
  it("is made whole on them, out of a save of another shape", function () {
    var rules = counted(),
      whole = wholeSave("rules0000001", made, options(rules), AT);

    expect(whole.city.buildings.length).toBe(made.city.buildings.length);
    expect(rules.cities).toBe(1);
  });

  // going up, a storey more going up, coming down: all but what burns
  it("asks them of every building, every tick", function () {
    var ticked = new Map(),
      world = open(
        Object.assign({}, FREE, {
          tick: (b) => ticked.set(b, (ticked.get(b) || 0) + 1),
        }),
        made,
      ),
      city = world.cities.getCities()[0],
      build = (code, x) =>
        world.command({
          type: "build",
          code: code,
          tile: Terrain.off(city.tile(), x, -12),
          rotation: 0,
        }),
      at = (x) => world.buildings.get(Terrain.off(city.tile(), x, -12)),
      homes = city.buildings.getBuildings().filter((b) => b.data.jobs);

    build(130, 24);
    for (var i = 0; i < 400; i++) world.advance(500);
    expect(at(24).getProgress()).toBe(1);
    world.command({ type: "upgrade", tile: at(24).tile });
    world.command({ type: "clear", tiles: [homes[0].tile] });
    build(130, 30);

    var site = at(30);

    ticked.clear();
    for (i = 0; i < 3; i++) world.tick();
    expect(at(24).upgrading()).toBe(true);
    expect(site.getProgress()).toBeLessThan(1);
    expect(homes[0].demolishing).toBe(true);
    expect(
      [at(24), site, homes[0], homes[1]].map((b) => ticked.get(b)),
    ).toEqual([3, 3, 3, 3]);
  });

  it("is told them by whoever starts it on a worker, by no message", function () {
    var asked = 0,
      rules = Object.assign({}, FREE, {
        open: function () {
          asked++;

          return FREE.open();
        },
      }),
      receive = serve(function () {}, false, rules);

    receive({
      type: "open",
      options: { tick: TICK, saves: "rulestest", catchUp: true },
      opened: { id: "rules0000001", data: made, saved: false, now: AT },
    });
    receive({ type: "close" });
    expect(asked).toBe(1);
  });

  // (the page hears of it: what its worker throws is the worker's error)
  it("is not opened on a worker that was given none", function () {
    var told = [];

    expect(() =>
      serve(
        (m) => told.push(m),
        false,
      )({
        type: "open",
        options: { tick: TICK, saves: "rulestest", catchUp: true },
        opened: { id: "rules0000001", data: made, saved: false, now: AT },
      }),
    ).toThrow("given no rules");
    expect(told).toEqual([]);
  });
});
