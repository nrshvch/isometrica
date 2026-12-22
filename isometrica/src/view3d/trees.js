/**
 * The world's trees on 3D (go3d steps 09, 09c; the owner's notes in
 * STYLE.md): where core/ambient getTree says, each kind by 2D's own
 * (shared/gen/trees KINDS: its size, its leaves' and bark's colours) -
 * conifers as the fir, two or three three-sided pyramids stacked and
 * overlapping on one tall three-sided trunk, every tier turned the same;
 * broadleaves as the oak, one low-poly crown on a trunk; dead ones a grey
 * trunk broken off aslant with its branches' stubs. Merged per chunk of 48 through ChunkLod at three levels: 0 the
 * trees, 1 each one pyramid or a plainer crown, 2 a patch of wood colour on
 * the ground (ground.js). Snow lies on them by the climate (core/climate
 * snowAt, as 2D's lit pass laid it) in the material's shader. Gone where
 * something was built or cleared (the Feed's rows).
 */
import { DoubleSide, MeshLambertMaterial } from "three";
import { ChunkLod } from "engine-three";
import { writer, reset, finish, addTriangle } from "shared/mesh";
import Terrain from "../core/terrain";
import Climate from "../core/climate";
import TREES from "../data/trees";
import { CHANGE } from "../view/contract";
import { CHUNK, STEP } from "./ground";
import { linear as toLinear } from "./sky";

var ACROSS = Math.ceil(65536 / CHUNK),
  CORNERS = [0, 0, 0, 0],
  // where each level ends, world units from the eye
  LIMITS = [30, 80],
  // units a tile (shared/gen/trees: a tree's sizes are in them)
  TILE = 32;

function linear(c) {
  return c.map(function (v) {
    return Math.round(toLinear(v / 255) * 255);
  });
}

// the shapes: a fir of so many tiers, one crown, a bare trunk
var FIR = 1,
  CROWN = 2,
  BARE = 3;

// each kind as 2D grew it (shared/gen/trees KINDS, units): how tall, how
// wide its leaves reach from the trunk, where they start up it, the trunk
// at its foot; its leaves (the middle tones) and bark; snow: what a kind
// of the cold has on it whatever the climate says
function kind(shape, tall, reach, from, foot, leaves, bark, more) {
  return Object.assign(
    {
      shape: shape,
      tall: tall / TILE,
      reach: reach / TILE,
      from: from / TILE,
      foot: foot / TILE,
      leaves: linear(leaves),
      bark: linear(bark),
      tiers: 3,
      snow: 0,
    },
    more,
  );
}

var SPRUCE = kind(FIR, 54, 13, 7, 1.8, [44, 93, 62], [82, 66, 54]),
  PINE = kind(FIR, 48, 12, 17, 2, [51, 92, 61], [156, 96, 60], { tiers: 2 }),
  // a dead trunk broken off aslant, the stubs of its branches (gen/trees
  // snag: 18-26 tall, 2.2 at the foot, 1.5 at the top, its bark in the light)
  SNAG = kind(BARE, 22, 7, 0, 2.2, [0, 0, 0], [146, 138, 126], {
    top: 1.5 / TILE,
    stubs: 3,
  });

export var KINDS = {
  oak: kind(CROWN, 38, 16, 14, 2.6, [69, 107, 39], [78, 64, 50]),
  beech: kind(CROWN, 35, 14, 11, 2, [82, 129, 46], [128, 130, 126]),
  ash: kind(CROWN, 40, 12, 14, 1.9, [95, 126, 64], [104, 104, 96]),
  alder: kind(CROWN, 47, 9, 12, 1.6, [62, 105, 49], [74, 66, 58]),
  birch: kind(CROWN, 47, 9, 14, 1.5, [118, 158, 56], [218, 214, 202]),
  pine: PINE,
  spruce: SPRUCE,
  snag: SNAG,
  snowspruce: Object.assign({}, SPRUCE, { snow: 0.85 }),
  snowpine: Object.assign({}, PINE, { snow: 0.85 }),
  snowsnag: Object.assign({}, SNAG, { snow: 0.1 }),
  // the tall one of gen/trees DEADTREE: thinner, four longer branches
  deadtree: kind(BARE, 26, 8, 0, 1.7, [0, 0, 0], [148, 134, 114], {
    top: 0.9 / TILE,
    stubs: 4,
  }),
};

// a tree's kind by its code (data/trees); what lies or is low (stumps,
// logs, cactus) is not drawn yet
var KIND = new Map();

TREES.TREES.forEach(function (t) {
  if (KINDS[t.kind] !== undefined) KIND.set(t.code, KINDS[t.kind]);
});

function hash(x, y, k) {
  var h =
    Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(k, 83492791);

  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// the last triangle's vertices' snow: how much lies there (0..1; none on
// bark) and how open to the sky each vertex is (0 under the leaves, 1 their
// top) - the detail the shader reads (snowy)
function snow(w, amount, e0, e1, e2) {
  var d = w.details,
    o = (w.v - 3) * 4,
    a = Math.round(amount * 255);

  d[o] = d[o + 4] = d[o + 8] = a;
  d[o + 1] = Math.round(e0 * 255);
  d[o + 5] = Math.round(e1 * 255);
  d[o + 9] = Math.round(e2 * 255);
  w.detailed = true;
}

// a three-sided pyramid on (x, y, z), radius r, height h, turned a, its
// base closed (seen from under, and it casts as a whole); lies: snow
function pyramid(w, x, y, z, r, h, a, rgb, base, lies) {
  var p = PTS;

  for (var i = 0; i < 3; i++) {
    var t = a + (i * Math.PI * 2) / 3;

    p[i * 2] = x + Math.cos(t) * r;
    p[i * 2 + 1] = z + Math.sin(t) * r;
  }
  for (i = 0; i < 3; i++) {
    var j = (i + 1) % 3;

    // counter-clockwise from outside: round the base the other way
    addTriangle(
      w,
      p[j * 2],
      y,
      p[j * 2 + 1],
      p[i * 2],
      y,
      p[i * 2 + 1],
      x,
      y + h,
      z,
      rgb[0],
      rgb[1],
      rgb[2],
    );
    snow(w, lies, 0, 0, 1);
  }
  if (!base) return;
  addTriangle(
    w,
    p[0],
    y,
    p[1],
    p[2],
    y,
    p[3],
    p[4],
    y,
    p[5],
    rgb[0] * 0.8,
    rgb[1] * 0.8,
    rgb[2] * 0.8,
  );
  snow(w, 0, 0, 0, 0);
}

var PTS = new Float64Array(16),
  RING = new Float64Array(24);

// one crown: n-sided, a low point under it, a wide ring a third of the way
// up, a smaller ring turned half a side over it, a point on top - 4n
// triangles; plain (level 1): the wide ring and the two points, 2n. Its
// rings pulled in and out a little by the tree's own numbers (tx, ty).
function crown(w, x, y, z, r, h, a, n, plain, rgb, lies, tx, ty) {
  var y1 = y + h * 0.36,
    y2 = y + h * 0.78,
    top = y + h,
    i,
    j;

  for (i = 0; i < n; i++) {
    var t = a + (i * Math.PI * 2) / n,
      r1 = r * (0.88 + 0.24 * hash(tx, ty, 10 + i)),
      r2 = r * 0.6 * (0.85 + 0.3 * hash(tx, ty, 20 + i)),
      t2 = t + Math.PI / n;

    RING[i * 4] = x + Math.cos(t) * r1;
    RING[i * 4 + 1] = z + Math.sin(t) * r1;
    RING[i * 4 + 2] = x + Math.cos(t2) * r2;
    RING[i * 4 + 3] = z + Math.sin(t2) * r2;
  }
  for (i = 0; i < n; i++) {
    j = (i + 1) % n;

    var ax = RING[i * 4],
      az = RING[i * 4 + 1],
      bx = RING[j * 4],
      bz = RING[j * 4 + 1],
      cx = RING[i * 4 + 2],
      cz = RING[i * 4 + 3],
      dx = RING[j * 4 + 2],
      dz = RING[j * 4 + 3];

    // under the wide ring, in the shade
    addTriangle(
      w,
      ax,
      y1,
      az,
      bx,
      y1,
      bz,
      x,
      y,
      z,
      rgb[0] * 0.72,
      rgb[1] * 0.72,
      rgb[2] * 0.72,
    );
    snow(w, 0, 0, 0, 0);
    if (plain) {
      addTriangle(w, bx, y1, bz, ax, y1, az, x, top, z, rgb[0], rgb[1], rgb[2]);
      snow(w, lies, 0.25, 0.25, 1);
      continue;
    }
    // the band between the rings: a triangle up, a triangle down
    addTriangle(w, bx, y1, bz, ax, y1, az, cx, y2, cz, rgb[0], rgb[1], rgb[2]);
    snow(w, lies, 0.25, 0.25, 0.8);
    addTriangle(w, bx, y1, bz, cx, y2, cz, dx, y2, dz, rgb[0], rgb[1], rgb[2]);
    snow(w, lies, 0.25, 0.8, 0.8);
    // the top, a shade lighter
    addTriangle(
      w,
      dx,
      y2,
      dz,
      cx,
      y2,
      cz,
      x,
      top,
      z,
      Math.min(255, rgb[0] * 1.12),
      Math.min(255, rgb[1] * 1.12),
      Math.min(255, rgb[2] * 1.12),
    );
    snow(w, lies, 0.8, 0.8, 1);
  }
}

function shade(rgb, k, out) {
  out[0] = Math.min(255, Math.round(rgb[0] * k));
  out[1] = Math.min(255, Math.round(rgb[1] * k));
  out[2] = Math.min(255, Math.round(rgb[2] * k));
  return out;
}

var TINT = [0, 0, 0],
  TIER = [0, 0, 0];

// a fir's tiers, of its height from the foot: [base, radius of its reach,
// height] each, the lowest first - each starting inside the one under it
var TIERS = {
  3: [
    [0, 1, 0.42],
    [0.3, 0.74, 0.36],
    [0.56, 0.48, 0.44],
  ],
  2: [
    [0, 1, 0.56],
    [0.4, 0.66, 0.6],
  ],
};

/**
 * Every tier of a fir of `tiers` (2 or 3) turned `a`: [turn, ...] - one
 * rotation a tree (the owner: tiers at different turns look weird).
 */
export function turnsOf(tiers, a) {
  return TIERS[tiers].map(function () {
    return a;
  });
}

// a triangle facing away from the point (ox, oy, oz), no snow on it
function away(w, c, i, j, k, ox, oy, oz, rgb) {
  var ax = c[i],
    ay = c[i + 1],
    az = c[i + 2],
    ux = c[j] - ax,
    uy = c[j + 1] - ay,
    uz = c[j + 2] - az,
    vx = c[k] - ax,
    vy = c[k + 1] - ay,
    vz = c[k + 2] - az,
    out =
      (uy * vz - uz * vy) * (ax - ox) +
      (uz * vx - ux * vz) * (ay - oy) +
      (ux * vy - uy * vx) * (az - oz);

  if (out < 0) {
    var t = j;

    j = k;
    k = t;
  }
  addTriangle(
    w,
    ax,
    ay,
    az,
    c[j],
    c[j + 1],
    c[j + 2],
    c[k],
    c[k + 1],
    c[k + 2],
    rgb[0],
    rgb[1],
    rgb[2],
  );
  snow(w, 0, 0, 0, 0);
}

var STEM = new Float32Array(21);

// A dead tree: a three-sided trunk leaning a little, narrower at the top
// and broken off there aslant (a flat top, the snow's), and at level 0 the
// stubs of its branches, a spike each. 7 triangles and 3 a stub.
function bare(w, k, q, x, y, z, tall, foot, reach, size, a, lies, tx, ty) {
  var c = STEM,
    lx = (hash(tx, ty, 30) - 0.5) * 0.12 * size,
    lz = (hash(tx, ty, 31) - 0.5) * 0.12 * size,
    top = q.top * size,
    i,
    t;

  for (i = 0; i < 3; i++) {
    t = a + (i * Math.PI * 2) / 3;
    c[i * 3] = x + Math.cos(t) * foot;
    c[i * 3 + 1] = y;
    c[i * 3 + 2] = z + Math.sin(t) * foot;
    c[9 + i * 3] = x + lx + Math.cos(t) * top;
    // broken off aslant: each corner at its own height
    c[10 + i * 3] = y + tall * (0.84 + 0.16 * hash(tx, ty, 32 + i));
    c[11 + i * 3] = z + lz + Math.sin(t) * top;
  }
  // judged from the middle of its six corners: inside the trunk however it
  // leans and tapers (the axis over the foot is not, near a leaning top)
  var mx = 0,
    my = 0,
    mz = 0;

  for (i = 0; i < 6; i++) {
    mx += c[i * 3] / 6;
    my += c[i * 3 + 1] / 6;
    mz += c[i * 3 + 2] / 6;
  }
  for (i = 0; i < 3; i++) {
    var j = (i + 1) % 3;

    away(w, c, i * 3, j * 3, 9 + j * 3, mx, my, mz, q.bark);
    away(w, c, i * 3, 9 + j * 3, 9 + i * 3, mx, my, mz, q.bark);
  }
  away(w, c, 9, 12, 15, mx, my, mz, q.bark);
  snow(w, lies, 1, 1, 1);
  if (k > 0) return;

  for (var b = 0; b < q.stubs; b++) {
    var at = 0.4 + 0.42 * hash(tx, ty, 40 + b),
      turn = a + Math.PI * 2 * (b / q.stubs + 0.3 * hash(tx, ty, 50 + b)),
      d = reach * (0.7 + 0.6 * hash(tx, ty, 60 + b)) * (1 - at / 2),
      r = 1.2 * (foot / 2.2),
      cx = x + lx * at,
      cy = y + tall * at,
      cz = z + lz * at,
      dx = Math.cos(turn),
      dz = Math.sin(turn);

    // its root inside the trunk: a triangle standing across the way it goes
    c[0] = cx;
    c[1] = cy + r;
    c[2] = cz;
    c[3] = cx - dz * r;
    c[4] = cy - r * 0.6;
    c[5] = cz + dx * r;
    c[6] = cx + dz * r;
    c[7] = cy - r * 0.6;
    c[8] = cz - dx * r;
    c[9] = cx + dx * d;
    c[10] = cy + d * (0.4 + 0.6 * hash(tx, ty, 70 + b));
    c[11] = cz + dz * d;
    for (i = 0; i < 3; i++)
      away(w, c, i * 3, ((i + 1) % 3) * 3, 9, cx, cy, cz, q.bark);
  }
}

/**
 * A tree of kind q (KINDS) at level k (0, 1), its foot at (x, y, z), sized
 * `size` (1: 2D's), turned `a` as a whole, `t` 0..1 for its tint, `lies`
 * how much snow the climate has there (0..1); tx, ty its tile, for the
 * numbers that are its own. Level 0: a fir 4 triangles a tier and 3 its
 * trunk (11 or 15), a crown 20 and 3, a dead one 7 and 3 a stub; level 1:
 * 4, 10, and 7.
 */
export function tree(w, k, q, x, y, z, size, a, t, lies, tx, ty) {
  var tall = q.tall * size,
    reach = q.reach * size,
    from = q.from * size,
    foot = q.foot * size,
    leaves = shade(q.leaves, 0.9 + t * 0.2, TINT);

  lies = Math.max(lies, q.snow);
  // into the ground a little: a foot on a slope shows no gap
  if (q.shape === BARE) {
    bare(w, k, q, x, y - 0.05, z, tall, foot, reach, size, a, lies, tx, ty);
    return;
  }
  if (q.shape === CROWN) {
    if (k === 0)
      pyramid(
        w,
        x,
        y - 0.05,
        z,
        foot,
        from + (tall - from) * 0.5,
        a,
        q.bark,
        false,
        0,
      );
    crown(
      w,
      x,
      y + from,
      z,
      reach,
      tall - from,
      a,
      5,
      k > 0,
      leaves,
      lies,
      tx,
      ty,
    );
    return;
  }
  if (k > 0) {
    pyramid(w, x, y + from, z, reach, tall - from, a, leaves, true, lies);
    return;
  }

  // the fir: one tall trunk, its tiers each inside the one under it, all
  // turned the same
  var tiers = TIERS[q.tiers],
    turns = turnsOf(q.tiers, a),
    span = tall - from;

  pyramid(w, x, y - 0.05, z, foot, from + span * 0.6, a, q.bark, false, 0);
  for (var i = 0; i < tiers.length; i++)
    pyramid(
      w,
      x,
      y + from + tiers[i][0] * span,
      z,
      reach * tiers[i][1],
      // the top one ends at the tree's top
      i === tiers.length - 1 ? span * (1 - tiers[i][0]) : span * tiers[i][2],
      turns[i],
      shade(leaves, 0.94 + i * 0.07, TIER),
      true,
      lies,
    );
}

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
          "\tvSnowAt = (modelMatrix * vec4(transformed, 1.0)).xyz;",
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
 * @param core {Object} the world (core/logic Logic): its ambient's trees
 */
export default function Trees(core) {
  this.core = core;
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
  this.stale = new Set();
}

/** Chunk slot i's level k: its trees, or null with none. */
Trees.prototype.build = function (i, k) {
  var key = this.keys[i],
    cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    core = this.core,
    ambient = core.envService,
    terrain = core.terrain,
    w = this.writer,
    n = 0;

  // far off, a tree is its wood's floor on the ground (view3d/ground)
  if (k >= 2) return null;
  reset(w);
  for (var j = 0; j < CHUNK; j++)
    for (var i2 = 0; i2 < CHUNK; i2++) {
      var tx = cx + i2,
        ty = cy + j,
        tile = Terrain.convertToIndex(tx, ty);

      if (core.buildingService.get(tile) !== null) continue;
      var code = ambient.getTree(tile);

      if (code === null) continue;
      var q = KIND.get(code);

      if (q === undefined) continue;
      var c = terrain.tileCorners(tile, CORNERS),
        h0 = hash(tx, ty, 1),
        h1 = hash(tx, ty, 2),
        ox = 0.5 + (h0 - 0.5) * 0.2,
        oz = 0.5 + (h1 - 0.5) * 0.2,
        y =
          (c[0] * (1 - ox) * (1 - oz) +
            c[1] * ox * (1 - oz) +
            c[2] * (1 - ox) * oz +
            c[3] * ox * oz) *
          STEP;

      tree(
        w,
        k,
        q,
        i2 + ox,
        y,
        j + oz,
        0.88 + hash(tx, ty, 3) * 0.24,
        h0 * 6.283,
        h1,
        Climate.snowAt(tx, ty),
        tx,
        ty,
      );
      n++;
    }
  this.counts[i] = n;
  return w.t > 0 ? finish(w) : null;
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
      counts = new Int32Array(self.keys.length * 2);

    keys.set(self.keys);
    counts.set(self.counts);
    self.keys = keys;
    self.counts = counts;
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
    var key = ground.wanted[n];

    if (!this.slots.has(key)) slotOf(this, key);
  }
};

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

  if (this.stale.size > 0) {
    this.stale.forEach(function (i) {
      lod.invalidate(i);
    });
    this.stale.clear();
    changed = true;
  }
  return lod.update(x, y, z) > 0 || changed;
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
