/**
 * What the models page shows: every model the go3d program has made as
 * one (step 11 on) - the street vehicles (packages/isometrica-view/src/view3d/carmodels.js) and the
 * buildings drawn as their generator's own (packages/isometrica-view/src/view3d/buildings.js
 * MODELS) - each with its levels, the colours and looks it comes in.
 */
import { TYPES, COLORS } from "isometrica/shared/gen/vehicles";
import { BRANDS } from "isometrica/shared/gen/brands";
import {
  NAMES,
  looksOf,
  modelsOf,
  atlas,
} from "isometrica-view/view3d/carmodels";
import { plantModel } from "isometrica-view/view3d/plantmodels";
import { alone } from "isometrica-view/view3d/treemesh";
import TREES from "isometrica/data/trees";
import Rocks from "isometrica/data/rocks";
import { MODELS } from "isometrica-view/view3d/buildings";
import { houseModels, lookModels } from "isometrica-view/view3d/models";
import { FOOTPRINTS, lookFor } from "isometrica/shared/gen/houses";
import BuildingData from "isometrica/data/buildings";
import { POSES } from "isometrica/shared/gen/animals";
import {
  KINDS as ANIMALS,
  animalModel,
} from "isometrica-view/view3d/animalmodels";

/**
 * A footprint's looks to show: one a design and layout, [{name, look}] -
 * the other options (walls, roof) each taken in turn down the list.
 */
export function samples(footprint) {
  var designs = FOOTPRINTS[footprint] || [],
    out = [],
    turn = 0;

  designs.forEach(function (d, di) {
    (d.axes.layout || [""]).forEach(function (layout) {
      var rolls = [(di + 0.5) / designs.length],
        words = [d.design, layout];

      Object.keys(d.axes).forEach(function (axis) {
        var of = d.axes[axis],
          at = axis === "layout" ? of.indexOf(layout) : turn++ % of.length;

        rolls.push((at + 0.5) / of.length);
        if (axis !== "layout") words.push(of[at]);
      });

      var i = 0;

      out.push({
        name: words.join("-"),
        look: lookFor(footprint, function () {
          return rolls[i++];
        }),
      });
    });
  });
  return out;
}

function bytesOf(g) {
  var n = 0;

  [
    "positions",
    "normals",
    "colors",
    "details",
    "uvs",
    "shifts",
    "indices",
  ].forEach(function (k) {
    if (g[k]) n += g[k].byteLength;
  });
  return n;
}

/**
 * The models: {id, name, kind ("car" or "house"), levels (its three
 * geometries), colours (keys it is painted in; a firm's is a look),
 * bytes(level), texture: bytes of the texture it reads}.
 */
export function catalogue() {
  var list = [],
    a = atlas();

  NAMES.forEach(function (name) {
    var T = TYPES[name],
      looks = looksOf(name);

    list.push({
      id: "car/" + name,
      name: name,
      kind: "car",
      levels: modelsOf(name),
      colours: (T.colors || Object.keys(COLORS)).slice(),
      // a colour key's paint, 0..1 as painted, and its look
      paint: function (key) {
        var rgb = COLORS[key] || (BRANDS[key] && BRANDS[key].main);

        return rgb.map(function (v) {
          return v / 255;
        });
      },
      look: function (key) {
        return Math.max(0, looks.indexOf(key));
      },
      texture: a.data.byteLength,
    });
  });
  Object.keys(MODELS).forEach(function (code) {
    var made = MODELS[code],
      names = made.looks
        ? made.looks.concat([made.site + "1", made.site + "2"])
        : [];

    names.forEach(function (n) {
      list.push({
        id: "house/" + code + "/" + n.replace(/^houses\//, ""),
        name: code + " " + n.replace(/^houses\//, ""),
        kind: "house",
        levels: houseModels(n),
        colours: [],
        texture: 0,
      });
    });
    // every design and layout of its footprint, the walls and roofs taken
    // in turn; and one of them going up
    samples(made.footprint).forEach(function (q, k) {
      var data = BuildingData[code];

      list.push({
        id: "farm/" + code + "/" + q.name,
        name: code + " " + q.name,
        kind: "house",
        size: [data.sizeX, data.sizeY],
        levels: lookModels(q.look, 0),
        colours: [],
        texture: 0,
      });
      // burnt down each way it may be (isobox ruined), and come down
      if (k === 0)
        ["k", "s", "b", "c"].forEach(function (ruin) {
          list.push({
            id: "farm/" + code + "/ruin-" + ruin,
            name: code + " ruin " + ruin,
            kind: "house",
            size: [data.sizeX, data.sizeY],
            levels: lookModels(q.look, 0, ruin),
            colours: [],
            texture: 0,
          });
        });
      if (k === 0)
        [1, 2].forEach(function (stage) {
          list.push({
            id: "farm/" + code + "/site" + stage,
            name: code + " site " + stage,
            kind: "house",
            size: [data.sizeX, data.sizeY],
            levels: lookModels(q.look, stage),
            colours: [],
            texture: 0,
          });
        });
    });
  });
  ANIMALS.forEach(function (kind) {
    POSES.forEach(function (pose, k) {
      list.push({
        id: "animal/" + kind + "/" + pose,
        name: kind + " " + pose,
        kind: "animal",
        levels: [
          animalModel(kind, k),
          animalModel(kind, k),
          animalModel(kind, k),
        ],
        colours: [],
        texture: 0,
      });
    });
  });
  // what grows and lies on the land (plantmodels), each as it is and with
  // all the snow the climate can lay on it
  TREES.TREES.map(function (t) {
    return t.sprite;
  })
    .concat(
      Rocks.map(function (r) {
        return r.path.replace("gen/scenery/", "");
      }),
    )
    .filter(function (name) {
      return !/^snow/.test(name);
    })
    .forEach(function (name) {
      function levels(snow) {
        return [0, 1, 2, 3].map(function (k) {
          return alone(plantModel(name, k), snow);
        });
      }

      list.push({
        id: "nature/" + name,
        name: name,
        kind: "nature",
        levels: levels(0),
        snowed: levels(1),
        colours: ["plain", "snow"],
        texture: 0,
      });
    });
  list.forEach(function (m) {
    m.bytes = function (level) {
      return bytesOf(m.levels[level]);
    };
  });
  return list;
}
