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

// how many brinks of a kind are kept
var BRINKS = 16;

/** Where a river's water and dry ground are side by side, found: four kinds,
 * each what one of the water's bounds decides - how far into a range (probe's
 * massif) the low rivers go and from where the ranges' own run, and how wide
 * either is. Spread over the world; x of the water, y, x of the dry tile. */
export function brinks(earth) {
  var STEP = 32,
    N = 65536 / STEP,
    out = { foot: [], head: [], low: [], high: [] },
    range = (x, y) => earth.probe(x, y).massif;

  // the last tile between a and b, in y's row, for which is() is as at a
  function last(a, b, is) {
    while (Math.abs(b - a) > 1) {
      var mid = (a + b) >> 1;

      if (is(mid)) a = mid;
      else b = mid;
    }
    return [a, b];
  }

  for (var j = 0; j < N; j++) {
    var y = j * STEP + 7,
      was = range(0, y);

    for (var i = 1; i < N; i++) {
      var x = i * STEP,
        m = range(x, y);

      [
        ["foot", 0.3],
        ["head", 0.25],
      ].forEach(function (at) {
        var up = m > at[1];

        if (up === was > at[1]) return;

        var side = last(x - STEP, x, (u) => range(u, y) > at[1] !== up),
          wet = side.filter((u) => earth.water(u, y));

        // (the water below the one bound, above the other)
        if (wet.length === 1 && range(wet[0], y) > at[1] === (at[0] === "head"))
          out[at[0]].push(wet[0], y, side[0] + side[1] - wet[0]);
      });

      // a river's bank, on every hundredth of the tiles or so
      if ((i * 7 + j * 13) % 101 === 0 && earth.water(x, y)) {
        var kind = m > 0.35 ? "high" : m < 0.2 ? "low" : null,
          bank = last(x, x + 128, (u) => earth.water(u, y));

        if (kind && !earth.water(x + 128, y))
          out[kind].push(bank[0], y, bank[1]);
      }
      was = m;
    }
  }

  Object.keys(out).forEach(function (kind) {
    var all = out[kind],
      n = all.length / 3,
      some = [];

    for (var k = 0; k < Math.min(n, BRINKS); k++) {
      var o = Math.floor((k * n) / Math.min(n, BRINKS)) * 3;

      some.push(all[o], all[o + 1], all[o + 2]);
    }
    out[kind] = some;
  });

  return out;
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

  // (and of another seed's, which is not this one's)
  var other = [];

  for (y = 32800; y < 32864; y++)
    for (x = 35088; x < 35152; x++)
      other.push(cornerAt(9, x, y), carvedAt(9, x, y, (x + y) % 10));

  return {
    patches: hash(Int8Array.from(patches)),
    raw: hash(Float64Array.from(raw)),
    corners: hash(Int8Array.from(corners)),
    carved: hash(Int8Array.from(carved)),
    other: hash(Int8Array.from(other)),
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
