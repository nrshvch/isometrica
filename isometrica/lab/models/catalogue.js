/**
 * What the models page shows: every model the go3d program has made as
 * one (step 11 on) - the street vehicles (src/view3d/carmodels.js) and the
 * buildings drawn as their generator's own (src/view3d/buildings.js
 * MODELS) - each with its levels, the colours and looks it comes in.
 */
import { TYPES, COLORS } from "../../src/shared/gen/vehicles.js";
import { BRANDS } from "../../src/shared/gen/brands.js";
import { NAMES, looksOf, modelsOf, atlas } from "../../src/view3d/carmodels.js";
import { MODELS } from "../../src/view3d/buildings.js";
import { houseModels } from "../../src/view3d/models.js";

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
      names = made.looks.concat([made.site + "1", made.site + "2"]);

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
  });
  list.forEach(function (m) {
    m.bytes = function (level) {
      return bytesOf(m.levels[level]);
    };
  });
  return list;
}
