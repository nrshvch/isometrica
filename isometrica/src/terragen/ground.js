/**
 * Terragen's ground for the game: the Earth's heights at the grid points,
 * shaped by the height model's rules (shape.js) - walls under MINWALL
 * steps relaxed into slopes, no needle or pit deeper than 3 - worked out a
 * BLOCK of tiles at a time with a MARGIN round it, so every block is the
 * same whoever asks first, and kept (the most recent KEEP blocks).
 *
 * A tile's own corners (the slopes up to MAX steps an edge, a wall where
 * two tiles disagree) are shapeTile of its grid points: core/terrain's
 * tileCorners. See the root skill `terrain` and isometrica/terrain/
 * (round 06).
 */
import { relaxSmall, clampNeedles } from "./shape.js";

export var MAX = 3;
var MINWALL = 5,
  BLOCK = 64,
  MARGIN = 16,
  KEEP = 1024;

/**
 * @param earth {{height: function(number, number): number}} - makeEarth's
 * @returns {{pointHeight: function(number, number): number, blocks: Map}}
 */
export function makeGround(earth) {
  var blocks = new Map(),
    n = BLOCK + 2 * MARGIN,
    w = n + 1,
    g = new Float32Array(w * w),
    land = new Uint8Array(w * w);

  function block(bx, by) {
    var x0 = bx * BLOCK - MARGIN,
      y0 = by * BLOCK - MARGIN,
      out = new Int16Array(BLOCK * BLOCK),
      i,
      j,
      q;

    for (j = 0; j <= n; j++)
      for (i = 0; i <= n; i++) {
        q = j * w + i;
        g[q] = earth.height(x0 + i, y0 + j);
        land[q] = g[q] > 0 ? 1 : 0;
      }

    relaxSmall(g, n, MAX - 0.8, MINWALL, 24);
    //the sea's edge stays where it was
    for (q = 0; q < g.length; q++)
      g[q] = Math.round(land[q] ? Math.max(1, g[q]) : Math.min(0, g[q]));
    clampNeedles(g, n, 3);

    for (j = 0; j < BLOCK; j++)
      for (i = 0; i < BLOCK; i++)
        out[j * BLOCK + i] = g[(j + MARGIN) * w + i + MARGIN];

    return out;
  }

  function pointHeight(x, y) {
    var bx = Math.floor(x / BLOCK),
      by = Math.floor(y / BLOCK),
      key = by * 4096 + bx,
      b = blocks.get(key);

    if (b === undefined) {
      b = block(bx, by);
      if (blocks.size >= KEEP) blocks.delete(blocks.keys().next().value);
    } else blocks.delete(key);
    //the most recently used last: the first is the one to let go
    blocks.set(key, b);

    return b[(y - by * BLOCK) * BLOCK + (x - bx * BLOCK)];
  }

  return {
    pointHeight: pointHeight,
    //the Earth's height unshaped, to the step: cheap where no block is
    //worked out yet - for a quick look over a wide area (citygen's sites)
    roughHeight: function (x, y) {
      return Math.round(earth.height(x, y));
    },
    blocks: blocks,
    BLOCK: BLOCK,
  };
}
