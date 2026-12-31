/**
 * What the players made of the world, for the map: the tiles whose ground
 * was shaped or cleared, as texels to lay over the map's (gl.js), and what
 * is built, as rectangles. Read from the core again as it changes.
 */
import Rotation from "isometrica/core/rotation";
import Terrain from "isometrica/core/terrain";
import ClassCode from "isometrica/data/classcode";
import { CHANNELS, texel } from "./sample";

// the share of the while the grass takes to grow back that the earth lies
// bare (view3d/chunkmesh earthOf)
var BARE = 0.4;

// what is built, by class
var COLOURS = {
  [ClassCode.road]: [70, 70, 78],
  [ClassCode.house]: [214, 96, 70],
  [ClassCode.commerce]: [60, 120, 220],
  [ClassCode.industry]: [226, 180, 40],
  [ClassCode.tree]: [38, 74, 32],
};
var ELSE = [244, 244, 250];

// floats a building: x, y, its size each way, its colour
export var FLOATS = 7;

export function Changes(core) {
  this.core = core;
  // tile -> its texel, as one number; and the tiles changed lately
  this.texels = new Map();
  this.built = new Float32Array(0);
  this.count = 0;
}

/**
 * The changed tiles read again: those whose texel is another than it was,
 * as [x, y, r, g, b, ...].
 */
Changes.prototype.ground = function () {
  var terrain = this.core.terrain,
    texels = this.texels,
    out = [],
    t = new Uint8Array(CHANNELS);

  function look(k) {
    // a tile's index is signed from y 32768 on
    var tile = k | 0,
      x = Terrain.extractX(tile),
      y = Terrain.extractY(tile),
      h = terrain.getRoughHeight(x, y),
      gx = terrain.shapedHeight(Terrain.convertToIndex(x + 1, y)),
      gy = terrain.shapedHeight(Terrain.convertToIndex(x, y + 1)),
      bare = terrain.bareFor(tile);

    texel(
      t,
      0,
      x,
      y,
      h,
      Math.hypot(gx === undefined ? 0 : gx - h, gy === undefined ? 0 : gy - h),
      0,
      bare >= 0 && bare < Terrain.REGROWS * BARE && !terrain.beingCleared(tile),
    );

    var v = (t[0] << 16) | (t[1] << 8) | t[2];

    if (texels.get(tile) === v) return;
    texels.set(tile, v);
    out.push(x, y, t[0], t[1], t[2]);
  }

  terrain.shapedPoints().forEach(look);
  for (var c in terrain.clearedTiles)
    if (terrain.shapedHeight(+c) === undefined) look(+c);

  return out;
};

/** What is built, read again: FLOATS a building, roads first, trees under. */
Changes.prototype.buildings = function () {
  var regions = this.core.buildingService && this.core.buildingService.regions,
    out = [[], [], []];

  if (regions)
    regions.forEach(function (list) {
      for (var n = 0; n < list.length; n++) {
        var b = list[n],
          d = b.data;

        if (!d) continue;

        var c = COLOURS[d.classCode] || ELSE;

        out[
          d.classCode === ClassCode.tree
            ? 0
            : d.classCode === ClassCode.road
              ? 1
              : 2
        ].push(
          Terrain.extractX(b.tile),
          Terrain.extractY(b.tile),
          Rotation.sizeX(d, b.rotation),
          Rotation.sizeY(d, b.rotation),
          c[0] / 255,
          c[1] / 255,
          c[2] / 255,
        );
      }
    });

  this.built = new Float32Array(out[0].concat(out[1], out[2]));
  this.count = this.built.length / FLOATS;

  return this.built;
};
