/**
 * The chunks' worker: the world as it was made - Terragen's Earth, its
 * ground, the climate, the woods, nothing built, nothing shaped - on a
 * thread of its own, meshing what the page asks for (remote.js): a chunk's
 * ground (chunkmesh.js), its trees at a level (treemesh.js), and the
 * blocks of Terragen's ground under it, which the page's own world needs
 * to stand on. Typed arrays, transferred. A chunk the player touched is
 * not asked of it (chunkmesh.js touched): the page meshes those itself.
 * And the relief's shadow over a rectangle for a light (shadefield.js),
 * from the heights as made.
 */
import { writer } from "shared/mesh";
import { makeEarth } from "../terragen/earth.js";
import { makeGround, smoothing } from "../terragen/ground.js";
import Terrain from "../core/terrain";
import Ambient from "../core/ambient";
import { chunkOf, buffersOf, GROUND, TREES, BLOCKS, STEP } from "./chunkmesh";
import { treesOf } from "./treemesh";
import { fieldInto } from "./shadefield";

var ground = makeGround(makeEarth()),
  // the world untouched: all a chunk's ground and trees read of one
  core = {
    terrain: null,
    envService: null,
    buildingService: {
      get: function () {
        return null;
      },
    },
  },
  trees = writer(1 << 14, 1 << 15),
  COUNT = [0];

Terrain.useGround(ground);
core.terrain = new Terrain(core);
core.envService = new Ambient(core);

// the corners' heights over x0..x1, z0..z1, tiles, the sea's bed as the
// sea: from the blocks worked out already (the view's own chunks' are),
// and where none is - past the view, towards the sun - the Earth's own
// height every ROUGH tiles, read between: no block is worked out for a
// shadow
var ROUGH = 8,
  heights = new Float32Array(0),
  lattice = new Float32Array((64 / ROUGH + 1) * (64 / ROUGH + 1)),
  // blocks the last heightsOf had only roughly
  roughs = 0;

function heightsOf(x0, z0, x1, z1) {
  var w = x1 - x0 + 1,
    h = z1 - z0 + 1,
    n = 64 / ROUGH + 1,
    x,
    z,
    v;

  if (heights.length < w * h) heights = new Float32Array(w * h);
  roughs = 0;
  for (var by = z0 >> 6; by <= z1 >> 6; by++)
    for (var bx = x0 >> 6; bx <= x1 >> 6; bx++) {
      var b = ground.blocks.get(by * 4096 + bx),
        ax = Math.max(x0, bx << 6),
        az = Math.max(z0, by << 6),
        ex = Math.min(x1, (bx << 6) + 63),
        ez = Math.min(z1, (by << 6) + 63);

      if (b === undefined) {
        roughs++;
        for (z = 0; z < n; z++)
          for (x = 0; x < n; x++)
            lattice[z * n + x] = ground.roughHeight(
              Math.min(65535, (bx << 6) + x * ROUGH),
              Math.min(65535, (by << 6) + z * ROUGH),
            );
      }
      for (z = az; z <= ez; z++)
        for (x = ax; x <= ex; x++) {
          if (b !== undefined) v = b[((z & 63) << 6) | (x & 63)];
          else {
            var fx = (x & 63) / ROUGH,
              fz = (z & 63) / ROUGH,
              ix = Math.floor(fx),
              iz = Math.floor(fz),
              o = iz * n + ix;

            fx -= ix;
            fz -= iz;
            v =
              (lattice[o] * (1 - fx) + lattice[o + 1] * fx) * (1 - fz) +
              (lattice[o + n] * (1 - fx) + lattice[o + n + 1] * fx) * fz;
          }
          heights[(z - z0) * w + x - x0] = v > 0 ? v * STEP : 0;
        }
    }

  return heights;
}

// how high each tile's top stands at its middle over x0..x1 - 1,
// z0..z1 - 1 (tiles, (w - 1) * (h - 1) of them, w and h the last
// heightsOf's): the mean of its corners - its own where it is too steep
// and shaped (core/terrain tileCorners: a cliff's top or its foot), read
// only where the ground is worked out: none is for a shadow
var tops = new Float32Array(0),
  CORNERS = [0, 0, 0, 0];

function topsOf(x0, z0, x1, z1) {
  var w = x1 - x0 + 1,
    tw = w - 1,
    th = z1 - z0,
    most = Terrain.MAX_SLOPE * STEP + 1e-6,
    blocks = ground.blocks;

  if (tops.length < tw * th) tops = new Float32Array(tw * th);
  for (var z = z0; z < z1; z++)
    for (var x = x0; x < x1; x++) {
      var k = (z - z0) * w + x - x0,
        a = heights[k],
        b = heights[k + 1],
        c = heights[k + w],
        d = heights[k + w + 1];

      if (
        (Math.abs(a - b) > most ||
          Math.abs(a - c) > most ||
          Math.abs(b - d) > most ||
          Math.abs(c - d) > most) &&
        blocks.has((z >> 6) * 4096 + (x >> 6)) &&
        blocks.has(((z + 1) >> 6) * 4096 + ((x + 1) >> 6)) &&
        blocks.has((z >> 6) * 4096 + ((x + 1) >> 6)) &&
        blocks.has(((z + 1) >> 6) * 4096 + (x >> 6))
      ) {
        core.terrain.tileCorners(Terrain.convertToIndex(x, z), CORNERS);
        a = Math.max(0, CORNERS[0] * STEP);
        b = Math.max(0, CORNERS[1] * STEP);
        c = Math.max(0, CORNERS[2] * STEP);
        d = Math.max(0, CORNERS[3] * STEP);
      }
      tops[(z - z0) * tw + x - x0] = (a + b + c + d) / 4;
    }

  return tops;
}

self.onmessage = function (e) {
  var m = e.data;

  Terrain.MAX_SLOPE = m.slope;
  if (m.smooth !== smoothing.on) {
    smoothing.on = m.smooth;
    ground.renew();
  }
  if (m.shade) {
    var box = m.box;

    heightsOf(box[0], box[1], box[2], box[3]);
    fieldInto(
      m.bytes,
      topsOf(box[0], box[1], box[2], box[3]),
      box[0],
      box[1],
      box[2] - box[0],
      box[3] - box[1],
      m.dir,
    );
    m.rough = roughs;
    self.postMessage(m, [m.bytes.buffer]);
    return;
  }

  var out = {
      id: m.id,
      kind: m.kind,
      key: m.key,
      slope: m.slope,
      smooth: m.smooth,
      blocks: [],
      data: null,
    },
    list = [];

  if (m.kind === GROUND) {
    out.data = chunkOf(core, m.key);
    buffersOf(out.data.ground, list);
    buffersOf(out.data.water, list);
    list.push(out.data.texels.buffer);
  } else if (m.kind !== BLOCKS) {
    var g = treesOf(core, m.key, m.kind - TREES, trees, COUNT);

    out.data = { key: m.key, trees: g, count: COUNT[0], bytes: 0 };
    buffersOf(g, list);
  }
  // the blocks the page has not got: copies, the worker keeps its own
  for (var i = 0; i < m.need.length; i += 2) {
    var bx = m.need[i],
      by = m.need[i + 1];

    ground.pointHeight(bx * ground.BLOCK, by * ground.BLOCK);

    var b = ground.blocks.get(by * 4096 + bx).slice();

    out.blocks.push({ bx: bx, by: by, b: b });
    list.push(b.buffer);
  }
  self.postMessage(out, list);
};

self.postMessage({ ready: true });
