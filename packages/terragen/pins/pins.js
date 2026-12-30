/**
 * What terragen gives, by hash: a seed's Earth over the whole world and in
 * places of every kind (pins.json), so that no change of the code moves a
 * height unseen. The same in every engine: no tolerance. When the world is
 * meant to change: make.mjs, and CLAUDE.md here.
 */
import { createHash } from "node:crypto";
import { carvedAt, cornerAt, leanAt, patchAt } from "../src/cliffs.js";
import { BLOCK, workBlock } from "../src/ground.js";

/** The seeds pinned; 1 is the map players have. */
export var SEEDS = [1, 2, 3, 7, 9, 14];

export function hash(array) {
  return createHash("sha256")
    .update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
    .digest("hex")
    .slice(0, 16);
}

/** The whole world, a point every 128 tiles: docs/restructure/BASELINE.md's
 * "coarse" and "land", the share of them over the sea, per cent. */
export function coarse(earth) {
  var heights = new Float64Array(512 * 512),
    land = 0,
    k = 0;

  for (var j = 0; j < 512; j++)
    for (var i = 0; i < 512; i++) {
      var h = earth.height(i * 128 + 64, j * 128 + 64);

      if (h > 0) land++;
      heights[k++] = h;
    }

  return { coarse: hash(heights), land: (land / 2621.44).toFixed(2) };
}

/** A block's heights as the ground has them. */
export function block(earth, at) {
  return hash(workBlock(earth, at[0], at[1]));
}

/** The same, and what the block is, for a test to say it is still what its
 * name says: its lowest and highest, the most two points side by side differ,
 * how many of its points (one in 16) are a river's, a mesa's. */
export function look(earth, at) {
  var x0 = at[0] * BLOCK,
    y0 = at[1] * BLOCK,
    b = workBlock(earth, at[0], at[1]),
    low = Infinity,
    high = -Infinity,
    wall = 0,
    river = 0,
    mesa = 0;

  b.forEach(function (h, k) {
    var x = k % BLOCK,
      y = (k - x) / BLOCK;

    low = Math.min(low, h);
    high = Math.max(high, h);
    if (x) wall = Math.max(wall, Math.abs(h - b[k - 1]));
    if (y) wall = Math.max(wall, Math.abs(h - b[k - BLOCK]));
    if ((x | y) % 4 === 0) {
      if (earth.water(x0 + x, y0 + y)) river++;
      if (earth.dry(x0 + x, y0 + y)) mesa++;
    }
  });

  return { hash: hash(b), low, high, wall, river, mesa };
}

/** The rest of what an Earth answers, every 8 tiles of the places: the water,
 * the streams' courses, the height unrounded, which landforms are there. */
export function answers(earth, places) {
  var out = [];

  places.forEach(function (at) {
    for (var y = at[1] * BLOCK; y < (at[1] + 1) * BLOCK; y += 8)
      for (var x = at[0] * BLOCK; x < (at[0] + 1) * BLOCK; x += 8) {
        var stream = earth.channel(x, y, 6),
          forms = earth.probe(x, y);

        out.push(
          earth.water(x, y) ? 1 : 0,
          earth.dry(x, y) ? 1 : 0,
          stream.d,
          stream.flow,
          earth.raw(x, y),
          forms.massif,
          forms.escarp,
          forms.mesa,
          forms.cliff,
        );
      }
  });

  return hash(Float64Array.from(out));
}

/** What is made of cliffs' noise (cliffs.js): how far a wall made by hand
 * leans, how deep a wall is carved, what is off a corner - by the seed of
 * the game's world, each over a stretch of it. */
export function carving() {
  var patches = [],
    raw = [],
    carved = [],
    corners = [];

  for (var y = 32800; y < 32928; y++)
    for (var x = 35088; x < 35216; x++) {
      patches.push(patchAt(true, x, y), patchAt(false, x, y));
      raw.push(patchAt(true, x, y, true), patchAt(false, x, y, true));
      corners.push(cornerAt(1, x, y));
      if (x % 4 === 0)
        for (var z = 0; z < 40; z++) carved.push(carvedAt(1, x, y, z / 4));
    }

  return {
    patches: hash(Int8Array.from(patches)),
    raw: hash(Float64Array.from(raw)),
    corners: hash(Int8Array.from(corners)),
    carved: hash(Int8Array.from(carved)),
  };
}

/** How the ground leans at steps of every height, both ways, over the sea
 * and by it: rows of steps of 1 to 40, two points apart to thirty. */
export function leans() {
  var w = 260,
    out = [];

  [-4, 0, 1, 9].forEach(function (foot) {
    var g = new Float32Array(w * w);

    for (var y = 0; y < w; y++)
      for (var x = 0; x < w; x++) {
        var step = 1 + (Math.floor(y / 6) % 40),
          wide = 2 + (Math.floor(x / 40) % 6) * 5;

        g[y * w + x] = Math.floor(x / wide) % 2 ? foot + step : foot;
      }
    for (y = 2; y < w - 2; y++)
      for (x = 2; x < w - 2; x++)
        out.push(leanAt(g, w, y * w + x, 35088 + x, 32800 + y));
  });

  return hash(Int8Array.from(out));
}
