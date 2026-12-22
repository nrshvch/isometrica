/**
 * The chunks' worker: the world as it was made - Terragen's Earth, its
 * ground, the climate, the woods, nothing built, nothing shaped - on a
 * thread of its own, meshing what the page asks for (remote.js): a chunk's
 * ground (chunkmesh.js), its trees at a level (treemesh.js), and the
 * blocks of Terragen's ground under it, which the page's own world needs
 * to stand on. Typed arrays, transferred. A chunk the player touched is
 * not asked of it (chunkmesh.js touched): the page meshes those itself.
 */
import { writer } from "shared/mesh";
import { makeEarth } from "../terragen/earth.js";
import { makeGround } from "../terragen/ground.js";
import Terrain from "../core/terrain";
import Ambient from "../core/ambient";
import { chunkOf, buffersOf, GROUND, TREES, BLOCKS } from "./chunkmesh";
import { treesOf } from "./treemesh";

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

self.onmessage = function (e) {
  var m = e.data,
    out = { id: m.id, kind: m.kind, key: m.key, blocks: [], data: null },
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
