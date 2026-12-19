/**
 * The real Earth as a source (skill `terrain` §2): a place's elevation from
 * the open Terrain Tiles (Mapzen/AWS, terrarium PNGs), laid at the world's
 * middle (32768, 32768) at the world's scale (scale.mjs: TERRAIN_TILE_M
 * metres a tile, TERRAIN_STEP_M a step; city-sim's by default), resampled
 * from the zoom whose pixel is nearest a tile. The ground truth a generated
 * world is measured and looked at against.
 *
 * TERRAIN_REAL="lat,lon" (or a name below); sea level 0. Tiles are cached
 * in terrain/out/real/.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import { SCALE, toSteps, SQUASH, KNEE } from "./scale.mjs";

var require = createRequire(import.meta.url),
  PNG = require("pngjs").PNG;

export var PLACES = {
  alps: "45.9763,7.6586", //the Matterhorn
  dover: "51.1295,1.3576",
  monument: "36.9980,-110.0985", //Monument Valley
  drakensberg: "-28.6950,28.9300", //the Amphitheatre
  fjord: "61.1000,7.1000", //Sognefjord
  plains: "48.5,2.5", //the Paris basin
};

var env = globalThis.process?.env || {},
  spec = PLACES[env.TERRAIN_REAL] || env.TERRAIN_REAL || PLACES.alps,
  [lat, lon] = spec.split(",").map(Number),
  M = SCALE.stepM,
  //metres a pixel at zoom z here: 156543 cos(lat) / 2^z - the zoom whose
  //pixel is a tile or a little finer, resampled to tiles below
  mpp0 = 156543.03 * Math.cos((lat * Math.PI) / 180),
  Z = Math.min(15, Math.max(1, Math.ceil(Math.log2(mpp0 / SCALE.tileM)))),
  T = SCALE.tileM / (mpp0 / (1 << Z)), //mosaic pixels a tile
  n = 1 << Z,
  fx = ((lon + 180) / 360) * n,
  r = (lat * Math.PI) / 180,
  fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n,
  //a 3 x 3 mosaic of tiles round the place: 768 px a side
  tx0 = Math.floor(fx) - 1,
  ty0 = Math.floor(fy) - 1,
  W = 768,
  elev = new Float32Array(W * W),
  dir = path.resolve("terrain/out/real");

fs.mkdirSync(dir, { recursive: true });

for (var j = 0; j < 3; j++)
  for (var i = 0; i < 3; i++) {
    var file = path.join(dir, Z + "-" + (tx0 + i) + "-" + (ty0 + j) + ".png");

    if (!fs.existsSync(file)) {
      var res = await fetch(
        "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" +
          Z +
          "/" +
          (tx0 + i) +
          "/" +
          (ty0 + j) +
          ".png",
      );

      if (!res.ok) throw new Error("terrain tile " + res.status);
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    }

    var png = PNG.sync.read(fs.readFileSync(file));

    for (var y = 0; y < 256; y++)
      for (var x = 0; x < 256; x++) {
        var k = (y * 256 + x) * 4,
          e =
            png.data[k] * 256 + png.data[k + 1] + png.data[k + 2] / 256 - 32768;

        elev[(j * 256 + y) * W + i * 256 + x] = e;
      }
  }

//the place's own pixel in the mosaic
var px = Math.floor((fx - tx0) * 256),
  py = Math.floor((fy - ty0) * 256);

export default {
  name:
    "real: " +
    spec +
    " at " +
    SCALE.tileM +
    " m a tile, " +
    M +
    " m a step" +
    (SQUASH > 1 ? ", x" + SQUASH + " above " + KNEE + " m" : ""),
  replicates: "the Earth (Terrain Tiles: SRTM, ETOPO and others)",
  height(x, y) {
    //world y grows north; the mosaic's rows grow south
    var u = px + (x - 32768) * T,
      v = py - (y - 32768) * T;

    if (u < 0 || v < 0 || u >= W - 1 || v >= W - 1) return -40;

    var i0 = Math.floor(u),
      j0 = Math.floor(v),
      a = u - i0,
      b = v - j0,
      k = j0 * W + i0,
      e =
        (elev[k] * (1 - a) + elev[k + 1] * a) * (1 - b) +
        (elev[k + W] * (1 - a) + elev[k + W + 1] * a) * b;

    return e <= 0
      ? Math.min(-1, Math.round(e / M))
      : Math.max(1, Math.round(toSteps(e)));
  },
};
