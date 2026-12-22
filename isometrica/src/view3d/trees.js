/**
 * The world's trees on 3D (go3d steps 09, 09c; the owner's notes in
 * STYLE.md): where core/ambient getTree says, each kind by 2D's own
 * (shared/gen/trees KINDS: its size, its leaves' and bark's colours) -
 * conifers as the fir, two or three three-sided pyramids stacked and
 * overlapping on one tall three-sided trunk, every tier turned the same;
 * broadleaves as the oak, one low-poly crown on a trunk; dead ones a grey
 * trunk broken off aslant with its branches' stubs (the shapes:
 * treemesh.js). Merged per chunk of 48 through ChunkLod at three levels: 0
 * the trees, 1 each one pyramid or a plainer crown, 2 each one open
 * pyramid of three triangles, to the fog. A chunk nobody touched has its
 * trees made on the worker (remote.js), the rest here. Snow lies on them by the climate (core/climate
 * snowAt, as 2D's lit pass laid it) in the material's shader. Gone where
 * something was built or cleared (the Feed's rows).
 */
import { DoubleSide, MeshLambertMaterial } from "three";
import { ChunkLod, WAIT, levelFor } from "engine-three";
import { writer } from "shared/mesh";
import { CHANGE } from "../view/contract";
import { CHUNK, STEP, TREES, BLOCKS } from "./chunkmesh";
import { linear as toLinear } from "./sky";
import { FLIP_GLSL } from "./space";
import { treesOf, SLOPE } from "./treemesh";

export { tree, turnsOf, KINDS } from "./treemesh";

var ACROSS = Math.ceil(65536 / CHUNK),
  // where each level ends, world units from the eye
  // (a tree far off, level 2, is a few pixels: under 6 a tile's side on a
  // screen 625 high)
  LIMITS = [30, 160],
  // chunks' trees an update may make on this thread, with a worker
  HERE = 1,
  // asks ahead come after every wanted one's (ground.js)
  AHEAD = 1000,
  COUNT = [0];

// 2D's snow (engine lit pass, shaders.js look): its colour, and how much of
// what lies a tree's leaves take at the most
var SNOW_COLOUR = [0.93, 0.95, 0.98].map(function (v) {
    return toLinear(v).toFixed(4);
  }),
  SNOW_LEAVES = 0.7;

/**
 * Snow on a tree material: each vertex's detail (snow: how much lies, how
 * open to the sky) laid white where the leaves are open enough for what
 * lies there, in clumps by where it is in the world - before it is lit, so
 * it is lit and shadowed as the tree is. cover: {value} 0..1, all of it 1.
 */
export function snowy(material, cover) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.snowCover = cover;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec4 detail;\nvarying vec2 vSnow;\nvarying vec3 vSnowAt;\nvoid main() {",
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n\tvSnow = detail.xy / 255.0;\n" +
          "\tvSnowAt = (modelMatrix * vec4(transformed, 1.0)).xyz * " +
          FLIP_GLSL +
          ";",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float snowCover;\nvarying vec2 vSnow;\nvarying vec3 vSnowAt;\n" +
          "float snowHash(vec3 p) {\n" +
          "\tp = fract(p * 0.3183099 + 0.1);\n\tp *= 17.0;\n" +
          "\treturn fract(p.x * p.y * p.z * (p.x + p.y + p.z));\n}\n" +
          "float snowNoise(vec3 p) {\n" +
          "\tvec3 i = floor(p), f = fract(p);\n\tf = f * f * (3.0 - 2.0 * f);\n" +
          "\treturn mix(mix(mix(snowHash(i), snowHash(i + vec3(1, 0, 0)), f.x),\n" +
          "\t\tmix(snowHash(i + vec3(0, 1, 0)), snowHash(i + vec3(1, 1, 0)), f.x), f.y),\n" +
          "\t\tmix(mix(snowHash(i + vec3(0, 0, 1)), snowHash(i + vec3(1, 0, 1)), f.x),\n" +
          "\t\tmix(snowHash(i + vec3(0, 1, 1)), snowHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);\n}\n" +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          "\tfloat snowLies = vSnow.x * snowCover * " +
          SNOW_LEAVES.toFixed(2) +
          ";\n" +
          "\tif (snowLies > 0.0) {\n" +
          "\t\tfloat snowOpen = 0.6 * vSnow.y + 0.4 * snowNoise(vSnowAt * 7.0);\n" +
          "\t\tif (snowOpen > 1.0 - snowLies) diffuseColor.rgb = vec3(" +
          SNOW_COLOUR.join(", ") +
          ");\n\t}",
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "view3d-tree-snow";
  };
}

/**
 * A tree material shaded by the hill it stands on: the sun's light on it
 * times how much of flat ground's light the slope under it gets (each
 * vertex's detail: treemesh SLOPE) - none on a side turned from the sun,
 * where the ground is dark too and, with no shadow cast by the relief, the
 * trees stood lit bright at a low sun. After snowy (its `detail`); sky:
 * view3d/sky's (skySun, the way to the sun).
 */
export function hillShaded(material, sky) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.skySun = sky.uniforms.skySun;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "uniform vec3 skySun;\nvarying float vHill;\nvoid main() {",
      )
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n" +
          "\tvec3 hillUp = normalize(vec3(-detail.z, " +
          SLOPE.toFixed(1) +
          ", -detail.w));\n" +
          "\tvHill = smoothstep(0.0, 1.0, dot(hillUp, skySun) / max(skySun.y, 0.05));",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "varying float vHill;\nvoid main() {")
      .replace(
        "#include <lights_fragment_maps>",
        "reflectedLight.directDiffuse *= vHill;\n\tskyHill = vHill;\n#include <lights_fragment_maps>",
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "view3d-tree-hill";
  };
}

/**
 * @param core {Object} the world (core/logic Logic): its ambient's trees
 * @param ground {Object} the view's ground (ground.js): its worker, and
 *        which chunks the player touched
 */
export default function Trees(core, ground) {
  this.core = core;
  this.ground = ground;
  this.remote = ground.remote;
  // made on this thread this update; `must`: whatever it takes (a chunk
  // the world changed is shown as it is now, not later)
  this.here = 0;
  this.must = false;
  this.material = new MeshLambertMaterial({ vertexColors: true });
  // a tree casts by all of its faces: by the far ones alone (three's way
  // for a one-sided material) a pyramid's shadow is a sliver of it
  this.material.shadowSide = DoubleSide;
  // how much of the climate's snow lies now, 0..1 (the weather's, in time)
  this.snow = { value: 1 };
  snowy(this.material, this.snow);
  this.writer = writer(1 << 14, 1 << 15);
  this.lod = new ChunkLod({
    material: this.material,
    limits: LIMITS,
    hysteresis: 0.1,
    budget: 64 * 1048576,
    maxBuilds: 3,
    castShadow: true,
    // both levels that are trees cast: a wood's shadows do not stop where
    // its trees get plainer
    shadowLevels: 2,
    receiveShadow: true,
    build: this.build.bind(this),
  });
  this.group = this.lod.group;
  this.slots = new Map();
  this.keys = new Int32Array(64);
  this.counts = new Int32Array(64);
  // how near the point looked at a slot's chunk is among those wanted
  this.rank = new Float64Array(64);
  this.stale = new Set();
}

/**
 * Chunk slot i's level k: its trees, or null with none - the worker's
 * where the player has not touched the chunk (WAIT until they come), made
 * here otherwise, a chunk an update.
 */
Trees.prototype.build = function (i, k) {
  var key = this.keys[i],
    far = this.remote,
    g;

  if (far !== null && !this.must) {
    if (!this.ground.touched(key)) {
      var data = far.get(TREES + k, key);

      if (data === undefined) {
        far.ask(TREES + k, key, this.rank[i] + 0.5);

        return WAIT;
      }
      this.counts[i] = data.count;

      return data.trees;
    }
    if (!far.grounded(key)) {
      far.ask(BLOCKS, key, this.rank[i]);

      return WAIT;
    }
    if (this.here >= HERE) return WAIT;
  }
  this.here++;
  g = treesOf(this.core, key, k, this.writer, COUNT);
  this.counts[i] = COUNT[0];

  return g;
};

function slotOf(self, key) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    i = self.lod.add(
      cx,
      0,
      cy,
      cx,
      -16 * STEP,
      cy,
      cx + CHUNK,
      400 * STEP,
      cy + CHUNK,
    );

  if (i >= self.keys.length) {
    var keys = new Int32Array(self.keys.length * 2),
      counts = new Int32Array(self.keys.length * 2),
      rank = new Float64Array(self.keys.length * 2);

    keys.set(self.keys);
    counts.set(self.counts);
    rank.set(self.rank);
    self.keys = keys;
    self.counts = counts;
    self.rank = rank;
  }
  self.keys[i] = key;
  self.counts[i] = 0;
  self.slots.set(key, i);
  return i;
}

/** The chunks the ground wants taken on, those it let go of let go. */
Trees.prototype.follow = function (ground) {
  var self = this;

  this.slots.forEach(function (i, key) {
    if (!ground.isWanted(key)) {
      self.lod.remove(i);
      self.slots.delete(key);
      self.stale.delete(i);
    }
  });
  for (var n = 0; n < ground.count; n++) {
    var key = ground.wanted[n],
      i = this.slots.get(key);

    if (i === undefined) i = slotOf(this, key);
    this.rank[i] = n;
  }
};

// asked of the worker ahead, for the eye at x, z: the trees of the chunks
// a turn of the camera would bring into sight (ground.js ahead), at the
// level they would show
function ahead(self, x, z) {
  var far = self.remote,
    ground = self.ground;

  for (var n = 0; n < ground.aheadCount; n++) {
    var key = ground.ahead[n],
      x0 = (key % ACROSS) * CHUNK,
      z0 = ((key / ACROSS) | 0) * CHUNK,
      dx = Math.max(x0 - x, 0, x - x0 - CHUNK),
      dz = Math.max(z0 - z, 0, z - z0 - CHUNK),
      k = levelFor(Math.sqrt(dx * dx + dz * dz), -1, LIMITS, 0);

    far.ask(TREES + k, key, AHEAD + ground.aheadOrder[n] + 0.5);
  }
}

/** The Feed's rows: a chunk where scenery, a building or ground changed. */
Trees.prototype.read = function (feed) {
  for (var r = 0; r < feed.count; r++) {
    var kind = feed.kinds[r];

    if (
      kind !== CHANGE.SCENERY &&
      kind !== CHANGE.BUILDING &&
      kind !== CHANGE.GROUND
    )
      continue;
    var t = feed.tiles[r],
      i = this.slots.get(
        (((t >>> 16) / CHUNK) | 0) * ACROSS + (((t & 0xffff) / CHUNK) | 0),
      );

    if (i !== undefined) this.stale.add(i);
  }
};

/** Levels for the eye at (x, y, z), changed chunks rebuilt: whether drawn changed. */
Trees.prototype.update = function (x, y, z) {
  var changed = false,
    lod = this.lod;

  this.here = 0;
  if (this.stale.size > 0) {
    this.must = true;
    this.stale.forEach(function (i) {
      lod.invalidate(i);
    });
    this.must = false;
    this.stale.clear();
    changed = true;
  }
  if (lod.update(x, y, z) > 0) changed = true;
  if (this.remote !== null) ahead(this, x, z);

  return changed;
};

/** Trees in the chunks shown now. */
Trees.prototype.total = function () {
  var t = 0,
    self = this;

  this.slots.forEach(function (i) {
    if (self.lod.shown[i] >= 0) t += self.counts[i];
  });
  return t;
};

Trees.prototype.dispose = function () {
  this.lod.dispose();
  this.material.dispose();
  this.slots.clear();
};
