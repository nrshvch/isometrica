/**
 * What the generators' boxes come to as models is what it was: every plant,
 * street car and animal, and a farm of every footprint standing, going up,
 * burnt down and in rubble. Nothing here says it looks right: a face lost, a
 * colour or a shade changed shows here. Meant to change: looked at (the
 * lab's models page) first, then the numbers the failed test shows put in.
 */
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { measured, near, weighed } from "isometrica/fixtures/pins";
import { NAMES as TREES } from "isometrica/shared/gen/trees";
import { describe as rocks } from "isometrica/shared/gen/stones";
import { lookOf, MODELS } from "../view/stands";
import { HERDS, KINDS, animalModel, herdModel } from "./animalmodels";
import { NAMES as CARS, atlas as carAtlas, modelsOf } from "./carmodels";
import { atlas, lookModels, rubbleModel } from "./models";
import { LEVELS, plantModel } from "./plantmodels";

var ROCKS = Object.keys(rocks()).filter((n) => /^[a-z0-9]+(-m)?$/.test(n));

// every array of a model's, and how many faces it has
function arraysOf(models) {
  return models.filter(Boolean).flatMap(function (g) {
    return [[g.triangles || 0]].concat(
      Object.keys(g)
        .sort()
        .map((k) => g[k])
        .filter(ArrayBuffer.isView),
    );
  });
}

function upTo(n) {
  return Array.from({ length: n }, (_, i) => i);
}

it("the animals and the detail atlas are what they were", function () {
  var WAS = {
      animals: -30.546006,
      atlas: -56.6353238,
      herds: -46.585744,
    },
    out = {
      animals: weighed(
        arraysOf(
          KINDS.flatMap((kind) => upTo(4).map((p) => animalModel(kind, p))),
        ),
      ),
      herds: weighed(arraysOf(Object.keys(HERDS).map(herdModel))),
      atlas: weighed(arraysOf([atlas()])),
    };

  expect(near(out, WAS)).toEqual(WAS);
});

// (a number a car: all of them in one, and a tyre a fifth wider passes)
it("every car is what it was, its places and its texels", function () {
  // places, texels, a look's texels further up, normals, faces
  var WAS = {
      bus: [-0.0929999, -0.1314701, 0, 20.6359049, -96.1408257],
      firetruck: [-0.1464981, -0.0282611, 0, 55.9524576, -191.1726388],
      hatchback: [-0.041707, -0.41012, 0, -10.5927458, 7.1994956],
      lorry: [-0.0448803, -0.3295283, 0, 19.017291, -298.3790676],
      pickup: [-0.0728116, -0.2011209, 0, 7.0966551, -150.9226731],
      police: [-0.0710324, -0.2300397, 0, -35.6483841, -69.6867191],
      sedan: [-0.0471604, -0.178594, 0, -16.8629918, 7.1994956],
      taxi: [-0.0225261, -0.342009, 0, -39.256264, -155.5847078],
      truck: [-0.1047763, -0.3600819, 0.0101726, 70.2891358, -80.6587164],
      van: [-0.0639554, 0.0061409, -0.0165526, -14.1487184, -92.3770103],
    },
    out = {};

  CARS.forEach(function (name) {
    out[name] = ["positions", "uvs", "shifts", "normals", "indices"].map((k) =>
      weighed(modelsOf(name).map((g) => g[k])),
    );
  });
  expect(near(out, WAS)).toEqual(WAS);
});

it("the cars' atlas is painted as it was, to the texel", function () {
  var a = carAtlas(),
    hash = createHash("sha256").update(a.data).digest("hex").slice(0, 16);

  expect([a.width, a.height, hash]).toEqual([1024, 832, "1306611caa4c1e6b"]);
});

it("the plants and stones are what they were, at every level", function () {
  var WAS = {
      "alder-1": -0.0367583,
      "alder-2": -0.0334484,
      "ash-1": -0.0311751,
      "ash-2": -0.0328283,
      "beech-1": 0.0228117,
      "beech-2": 0.0140518,
      "birch-1": -0.0818626,
      "birch-2": -0.0956081,
      "cactus-1": -0.1205336,
      "cactus-2": -0.1021812,
      "deadtree-1": -0.0811227,
      "deadtree-2": -0.041423,
      desertstone: 0.1581059,
      "desertstone-m": 0.1598372,
      desertstone0: 0.1302081,
      "desertstone0-m": 0.1342897,
      "drylog-1": 0.2223512,
      "drylog-2": 0.1986162,
      "drylogs-1": 0.1988655,
      "drylogs-2": 0.1549489,
      "drystump-1": 0.1412121,
      "drystump-2": 0.1317019,
      "log-1": 0.1821579,
      "log-2": 0.1886216,
      "logs-1": 0.1588216,
      "logs-2": 0.2214955,
      "oak-1": 0.0153682,
      "oak-2": 0.0334994,
      "pine-1": -0.0829082,
      "pine-2": -0.0732018,
      "pricklypear-1": -0.0381905,
      "pricklypear-2": -0.0284933,
      rubble: 0.2628775,
      "rubble-m": 0.2637293,
      rubble0: 0.2250347,
      "rubble0-m": 0.2422692,
      "snag-1": -0.0505904,
      "snag-2": -0.0464648,
      "snowlog-1": 0.1821579,
      "snowlog-2": 0.1886216,
      "snowlogs-1": 0.1588216,
      "snowlogs-2": 0.2214955,
      "snowpine-1": -0.0829082,
      "snowpine-2": -0.0732018,
      "snowsnag-1": -0.0505904,
      "snowsnag-2": -0.0464648,
      "snowspruce-1": -0.0251548,
      "snowspruce-2": -0.028867,
      snowstone: 0.1948957,
      "snowstone-m": 0.2015585,
      snowstone0: 0.1934966,
      "snowstone0-m": 0.1170014,
      "snowstump-1": 0.1414409,
      "snowstump-2": 0.1295219,
      "spruce-1": -0.0257922,
      "spruce-2": -0.0295045,
      stone: 0.1948957,
      "stone-m": 0.2015585,
      stone0: 0.1934966,
      "stone0-m": 0.1170014,
      "stump-1": 0.1414409,
      "stump-2": 0.1295219,
    },
    out = {};

  TREES.concat(ROCKS).forEach(function (name) {
    out[name] = weighed(upTo(LEVELS).map((k) => measured(plantModel(name, k))));
  });
  // (a prickly pear's colours lie on the line between two numbers and go
  // either way)
  var pear = (o, is) =>
    Object.fromEntries(
      Object.entries(o).filter((e) => e[0].startsWith("pricklypear") === is),
    );

  expect(near(pear(out, false), pear(WAS, false))).toEqual(pear(WAS, false));
  expect(near(pear(out, true), pear(WAS, true), 5e-4)).toEqual(pear(WAS, true));
});

it("the farms are what they were: standing, going up, burnt down, rubble", function () {
  var WAS = {
      4012: -0.2614168,
      4013: -0.4055226,
      4022: -0.8768029,
      4023: -1.3320923,
      4032: -1.6103308,
      4531: -0.8797521,
    },
    out = {};

  Object.keys(MODELS).forEach(function (code) {
    var look = lookOf(null, 600, +code);

    out[code] = weighed(
      []
        .concat(
          lookModels(look),
          lookModels(look, 1),
          lookModels(look, 2),
          lookModels(look, 0, "b"),
          rubbleModel(look, 1, 2, 0, 0) || [],
        )
        .map(measured),
    );
  });
  expect(near(out, WAS)).toEqual(WAS);
});
