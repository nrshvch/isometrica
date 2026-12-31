/**
 * What the generators make is what it was: the boxes of the buildings, roads
 * and vehicles, the trees, stones and ground, every sound, a piece of music of
 * every place and time. Nothing here says it looks or sounds right: a seed, a
 * rounding, a table's row changed shows here and nowhere else. Meant to
 * change: looked at (the lab) and listened to first, then the numbers the
 * failed test shows put in, the hashes by `npx vitest run src/shared/gen -u`.
 */
import { describe, expect, it } from "vitest";
import { near, print, weighed } from "../../../fixtures/pins.js";
import * as Animals from "./animals.js";
import * as Civic from "./civic.js";
import * as Flats from "./flats.js";
import * as Foundations from "./foundations.js";
import * as Houses from "./houses.js";
import * as Music from "./music.js";
import * as Offices from "./offices.js";
import * as Oldtown from "./oldtown.js";
import * as Parks from "./parks.js";
import * as Roads from "./roads.js";
import * as Shops from "./shops.js";
import * as Sites from "./sites.js";
import * as Smoke from "./smoke.js";
import * as Sounds from "./sounds.js";
import * as Stones from "./stones.js";
import * as Terrain from "./terrain.js";
import * as Trees from "./trees.js";
import * as Utilities from "./utilities.js";
import * as Vehicles from "./vehicles.js";
import { SHAPES } from "./vehicleshapes.js";

// (the numbers of weighed)
var SOUNDS = {
    baa: 0.1110525,
    bells: -0.0200239,
    blast: 0.1502486,
    carhorn: -0.0304282,
    city: -0.1051728,
    fire: -0.0351385,
    forest: -0.0614985,
    gulls: -0.0035357,
    gust: 0.028718,
    horn: -0.1047801,
    moo: 0.2275222,
    motor: -0.0687994,
    offshore: 0.0478989,
    police: -0.0526125,
    sea: 0.0595508,
    siren: -0.4507764,
    skyline: 0.0009961,
    squall: 0.0176664,
    thunder: 0.1128744,
    whistle: -0.0072078,
    wind: 0.0067871,
    woods: 0.0130924,
  },
  MUSIC = {
    "city/day/storm": 0.1707199,
    "city/night/clear": 0.0235342,
    "outside/day/rain": 0.0200712,
    "outside/night/storm": 0.1997665,
    "town/day/clear": 0.0891701,
    "town/night/rain": -0.0517119,
  };

// every one of names, and what of() makes of one in `every`
function named(names, every, of) {
  return print(
    [names].concat(names.filter((name, i) => i % every === 0).map(of)),
  );
}

describe("what the generators make is what it was", function () {
  it("the parts buildings are put together out of", function () {
    var out = {};

    // (the big ones a few of their parts: hundreds of megabytes in all)
    [
      ["civic", Civic, 1],
      ["flats", Flats, 1],
      ["houses", Houses, 41],
      ["offices", Offices, 1],
      ["oldtown", Oldtown, 11],
      ["parks", Parks, 7],
      ["shops", Shops, 11],
      ["sites", Sites, 1],
      ["utilities", Utilities, 1],
    ].forEach(function (g) {
      out[g[0]] = named(Object.keys(g[1].PARTS), g[2], function (key) {
        // turned too: some of a site's fence goes by it
        return [g[1].partBoxes(key, 0), g[1].partBoxes(key, 1)];
      });
    });
    expect(out).toMatchInlineSnapshot(`
      {
        "civic": "103 5bb085b21027f9f0",
        "flats": "175 99319c21e4acf3e6",
        "houses": "104 2d07d17862c47d57",
        "offices": "125 8697d69153807007",
        "oldtown": "83 da73c90d0182280f",
        "parks": "44 6ed797e4d2212004",
        "shops": "118 e3d20c5705fb89ac",
        "sites": "101 e234dc6920681ca6",
        "utilities": "52 e3d6a1a2c0b1c798",
      }
    `);
  });

  it("the roads, foundations, vehicles and animals", function () {
    expect({
      roads: named(Object.keys(Roads.describe().sizes), 3, Roads.boxesOf),
      roadsData: print([Roads.describe().data]),
      foundations: print([Foundations.describe()]),
      vehicles: print([Vehicles.describe()]),
      vehicleBoxes: print(
        Object.values(Vehicles.TYPES).flatMap((t) =>
          (t.colors || Object.keys(Vehicles.COLORS))
            .map((c) => t.build([200, 40, 30], c))
            .concat(t.lamps ? t.lamps() : []),
        ),
      ),
      shapes: print([SHAPES]),
      animals: print([Animals.describe()]),
    }).toMatchInlineSnapshot(`
      {
        "animals": "1 311164a7688e2e4d",
        "foundations": "1 6422b0ea200e171a",
        "roads": "87 23acf6c3b3b4253a",
        "roadsData": "1 e5294160d50f2fc9",
        "shapes": "1 ce8184d7e919dfb9",
        "vehicleBoxes": "66 8ca03b6c591f8ff3",
        "vehicles": "1 1950287b8f0dfb3b",
      }
    `);
  });

  it("the trees, stones and smoke", function () {
    expect({
      trees: named(Trees.NAMES, 1, function (name) {
        var p = name.split("-"),
          m = Trees.model(p[0], +p[1], 1);

        return [m.kind, m.plan, m.scale, m.seed];
      }),
      stones: named(
        Object.keys(Stones.describe()).filter((n) => /^[a-z0-9]+$/.test(n)),
        1,
        Stones.layout,
      ),
      smoke: named(Object.keys(Smoke.describe()), 5, function (name) {
        return Array.from(Smoke.paint(name).data);
      }),
    }).toMatchInlineSnapshot(`
      {
        "smoke": "10 f6274e13dd325cb9",
        "stones": "9 a7685455feda3c6b",
        "trees": "47 ab5fe7ab7854744e",
      }
    `);
  });

  it("the ground, a tile of every kind", function () {
    var out = {},
      WAS = {
        earth: -53.0564791,
        earth_regrowing: -36.3553339,
        grass: -18.8275194,
        grass_boreal: -34.3721489,
        grass_south: -63.9788618,
        grass_tropical: -12.6570114,
        ice: -121.6891626,
        rock_basalt: -36.4909376,
        rock_dolomite: -53.1845682,
        rock_granite: -51.6209656,
        rock_kopje: -52.2420012,
        rock_limestone: -98.5376225,
        rock_sandstone: -54.4735892,
        sand_dunes: -90.0277586,
        savannah: -71.2720556,
        snow: -138.3395803,
        water_deep: -53.0998068,
        water_shallow: -65.5545123,
      };

    Terrain.PRECEDENCE.forEach(function (id) {
      out[id] = weighed([Terrain.swatch(id, 16, 1)]);
    });
    // (a pixel on the line between two numbers goes either way: 0.02 or so)
    expect(near(out, WAS, 0.1)).toEqual(WAS);
  });

  // (each apart: a minute of sound takes a second where the cores are busy)
  it.each(Object.keys(Sounds.SOUNDS))(
    "a sound, every way of it: %s",
    function (sound) {
      var is = weighed(
        Sounds.list()
          .filter((s) => s.sound === sound)
          .flatMap((s) => Sounds.generate(s.name, 4000).channels),
      );

      expect(near({ is: is }, { is: SOUNDS[sound] }).is).toBe(SOUNDS[sound]);
    },
  );

  // (the weathers in turn)
  it.each(
    Music.list()
      .map((piece) => piece.name)
      .filter((name, i) => i % 3 === Math.floor(i / 3) % 3),
  )("a piece of music of every place and time: %s", function (name) {
    var is = weighed(Music.generate(name, 2000).channels);

    expect(near({ is: is }, { is: MUSIC[name] }).is).toBe(MUSIC[name]);
  });

  it("the music there is", function () {
    expect(print(Music.list())).toMatchInlineSnapshot(`"18 7754e1da529c71d5"`);
  });
});
