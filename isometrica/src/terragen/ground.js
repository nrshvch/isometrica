/**
 * Terragen's ground for the game: the Earth's heights at the grid points as
 * they are, to the step, worked out a BLOCK of tiles at a time and kept (the
 * most recent KEEP blocks).
 *
 * `smoothing` on is a trial (view3d setSmooth): walls under MINWALL steps
 * and the steepest slopes relaxed into gentler ones, no needle or pit deeper than 3 (shape.js). That needs a
 * MARGIN round a block, so that it is the same whoever asks first: over twice
 * the heights, which are what a block costs.
 *
 * A block costs tens of ms: the 3D view's worker works them out
 * (view3d/world.worker.js, remote.js) and hands them in (put); one asked
 * for before it came is worked out here (counts tells which). A tile's own
 * corners (the slopes core/terrain MAX_SLOPE allows, a wall where two tiles
 * disagree) are shapeTile of its grid points: core/terrain's tileCorners.
 * See the root skill `terrain` and isometrica/terrain/ (round 06).
 */
import { relaxSmall, clampNeedles } from "./shape.js";

export var BLOCK = 64;
export var smoothing = { on: false };
var MAX = 3;
var MINWALL = 5,
  MARGIN = 16,
  KEEP = 1024,
  N = BLOCK + 2 * MARGIN,
  W = N + 1,
  g = new Float32Array(W * W),
  land = new Uint8Array(W * W);

/**
 * Block bx, by of the ground (its BLOCK x BLOCK grid points, row by row),
 * worked out from the Earth - the same on any thread.
 *
 * @returns {Int16Array}
 */
export function workBlock(earth, bx, by) {
  if (smoothing.on) return smoothBlock(earth, bx, by);

  var out = new Int16Array(BLOCK * BLOCK);

  for (var j = 0; j < BLOCK; j++)
    for (var i = 0; i < BLOCK; i++) {
      var h = earth.height(bx * BLOCK + i, by * BLOCK + j);

      //land stands a step over the sea at least
      out[j * BLOCK + i] = Math.round(h > 0 ? Math.max(1, h) : h);
    }

  return out;
}

function smoothBlock(earth, bx, by) {
  var x0 = bx * BLOCK - MARGIN,
    y0 = by * BLOCK - MARGIN,
    out = new Int16Array(BLOCK * BLOCK),
    i,
    j,
    q;

  for (j = 0; j <= N; j++)
    for (i = 0; i <= N; i++) {
      q = j * W + i;
      g[q] = earth.height(x0 + i, y0 + j);
      land[q] = g[q] > 0 ? 1 : 0;
    }

  relaxSmall(g, N, MAX - 0.8, MINWALL, 24);
  //the sea's edge stays where it was
  for (q = 0; q < g.length; q++)
    g[q] = Math.round(land[q] ? Math.max(1, g[q]) : Math.min(0, g[q]));
  clampNeedles(g, N, 3);

  for (j = 0; j < BLOCK; j++)
    for (i = 0; i < BLOCK; i++)
      out[j * BLOCK + i] = g[(j + MARGIN) * W + i + MARGIN];

  return out;
}

//a block's key: bx, by of a world 65536 tiles across
function keyOf(bx, by) {
  return by * 4096 + bx;
}

/**
 * @param earth {{height: function(number, number): number}} - makeEarth's
 * @returns {{pointHeight: function(number, number): number, blocks: Map}}
 */
export function makeGround(earth) {
  //the least recently used first; reordered only when the asking moves on
  //to another block, not on every point (the hot path: tileCorners)
  var blocks = new Map(),
    lastKey = -1,
    last = null,
    //blocks worked out here, on the asking thread, and handed in (put):
    //for the tests and the pan's measure (tools/pan3d)
    counts = { worked: 0, put: 0 };

  function keep(key, b) {
    if (blocks.size >= KEEP) blocks.delete(blocks.keys().next().value);
    blocks.set(key, b);
  }

  function pointHeight(x, y) {
    var bx = x >> 6,
      by = y >> 6,
      key = keyOf(bx, by);

    if (key !== lastKey) {
      var b = blocks.get(key);

      if (b === undefined) {
        b = workBlock(earth, bx, by);
        counts.worked++;
        keep(key, b);
      } else {
        blocks.delete(key);
        blocks.set(key, b);
      }
      lastKey = key;
      last = b;
    }

    return last[((y & 63) << 6) | (x & 63)];
  }

  return {
    //which world it is, and its heights as the Earth has them (worldmap/)
    seed: earth.seed,
    height: earth.height,
    pointHeight: pointHeight,
    //the Earth's height unshaped, to the step: cheap where no block is
    //worked out yet - for a quick look over a wide area (citygen's sites)
    roughHeight: function (x, y) {
      return Math.round(earth.height(x, y));
    },
    //whether block bx, by is kept, and one worked out elsewhere
    //(workBlock on a worker) handed in
    has: function (bx, by) {
      return blocks.has(keyOf(bx, by));
    },
    put: function (bx, by, b) {
      var key = keyOf(bx, by);

      if (!blocks.has(key)) {
        keep(key, b);
        counts.put++;
      }
    },
    //all of it to be worked out again: `smoothing` changed
    renew: function () {
      blocks.clear();
      lastKey = -1;
    },
    counts: counts,
    blocks: blocks,
    BLOCK: BLOCK,
  };
}
