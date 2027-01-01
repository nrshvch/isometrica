/**
 * What is held standing till a bulldozer gets to it, the trees going over
 * and the dust, drawn (view/fells and view/puffs, 2D's rules): the
 * standing ones one mesh made anew when one of them changes, at the level
 * their chunk shows there; those going over another, written every frame,
 * each over by as far as it is, dissolving a pixel at a time once it has
 * lain there (2D's dither); the puffs an InstancePool of soft ones
 * turned to the eye. See packages/isometrica/.claude/skills/buildings/going-up.md
 * (Clearing ground).
 */
import {
  BufferGeometry,
  BufferAttribute,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  PlaneGeometry,
  InstancedBufferAttribute,
  Mesh,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
} from "three";
import { InstancePool, geometryOf } from "engine/three";
import { writer, reset, finish } from "shared/mesh";
import Terrain from "isometrica/core/terrain";
import Fells, { GOING, WAYS, ALONG } from "../view/fells";
import Puffs, { KINDS } from "../view/puffs";
import { CHANGE } from "../view/contract";
import { CHUNK } from "./chunkmesh";
import { plantModel } from "./plantmodels";
import {
  dressed,
  felled,
  groundAt,
  lie,
  lies,
  nameOf,
  plant,
  rockOf,
  snowOn,
} from "./treemesh";
import { linear as toLinear } from "./sky";

// how far from the point looked at a tree still goes over and dust is let
// out, tiles: further off neither is more than a few pixels
var REACH = 90,
  // a frame's step at the most, ms
  STEP_MOST = 100,
  POSE = [0, 0, 0],
  AT = [0, 0, 0, 0, 0, 0, 0],
  LAID = [0, 0, 0];

// a plant that dissolves by its `gone`, a pixel of a 4 x 4 pattern at a
// time (cars.js); its shadow with it
function dissolving(material, name) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      "void main() {",
      "attribute float gone;\nvarying float vGone;\nvoid main() {\n\tvGone = gone;",
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "varying float vGone;\nvoid main() {\n" +
        "\tif ( vGone > 0.0 ) {\n" +
        "\t\tvec2 cell = mod( floor( gl_FragCoord.xy ), 4.0 );\n" +
        "\t\tfloat keep = fract( dot( cell, vec2( 0.3125, 0.6875 ) ) + cell.x * cell.y * 0.25 );\n" +
        "\t\tif ( keep < vGone ) discard;\n\t}",
    );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + name;
  };

  return material;
}

/**
 * @param core {Object} the world
 * @param trees {Trees} the chunks' plants: which draw what these do not
 * @param clothe {function(Material): Material} a plant's material made as
 *        the chunks' is (snow, hill, light)
 * @param light {function(Material): Material} the light and the fog alone
 */
export default function Felling(core, trees, clothe, light) {
  this.core = core;
  this.trees = trees;
  this.group = new Group();
  this.puffs = new Puffs();
  this.fells = new Fells(core, this.puffs, function (x, y) {
    return groundAt(core.terrain, x, y);
  });
  trees.except = this.fells;
  this.writer = writer(1 << 11, 1 << 12);
  this.material = clothe(
    dissolving(
      new MeshLambertMaterial({ vertexColors: true, shadowSide: DoubleSide }),
      "view3d-felling",
    ),
  );
  this.depth = dissolving(
    new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide }),
    "view3d-felling-depth",
  );
  // those standing, and those going over
  this.still = null;
  this.moving = null;
  this.dust = null;
  this.dustMaterial = light(thick(new MeshLambertMaterial()));
  this.stepped = 0;
  // the point looked at (update), and whether a tile is in reach of it: a
  // function made once, not a frame
  this.x = 0;
  this.y = 0;
  this.seen = seen.bind(null, this);
  // which level each cell of the trees had when the standing were drawn
  this.levels = "";
  this.count = 0;
}

// how much wider than its puff a puff's picture is, soft out to its rim, and
// how thick its middle is at 2D's thickest
var WIDE = 2.3,
  MIDDLE = 0.72;

// a puff: a square turned to the eye, thickest in the middle and nothing at
// its rim, torn by a noise that opens as it grows older (`thick`, `aged` and
// `seed` of its instance) - dust, not a ball in the air. Lit as the ground
// under it, at its middle; drawn a little nearer the eye than it is, so that
// what it is about cuts no line into it
function thick(material) {
  material.transparent = true;
  material.depthWrite = false;
  // in one pass: three's two would light it from under
  material.side = DoubleSide;
  material.forceSinglePass = true;
  material.onBeforeCompile = function (shader) {
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec3 thick;\nvarying vec3 vThick;\nvarying vec2 vPuff;\nvoid main() {\n\tvThick = thick;\n\tvPuff = position.xy * 2.0;",
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );",
      )
      .replace("#include <begin_vertex>", "vec3 transformed = vec3( 0.0 );")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\n" +
          "\tfloat puffWide = length( instanceMatrix[ 0 ].xyz );\n" +
          "\tmvPosition.xy += position.xy * puffWide;\n" +
          "\tmvPosition.xyz *= 1.0 - min( 0.3, 0.4 * puffWide / max( 0.001, - mvPosition.z ) );\n" +
          "\tgl_Position = projectionMatrix * mvPosition;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "varying vec3 vThick;\nvarying vec2 vPuff;\n" +
          "float puffHash( vec2 p ) {\n\tp = fract( p * vec2( 0.1031, 0.1137 ) + 0.07 );\n\tp += dot( p, p.yx + 33.33 );\n\treturn fract( ( p.x + p.y ) * p.x * 7.0 );\n}\n" +
          "float puffNoise( vec2 p ) {\n\tvec2 i = floor( p ), f = fract( p );\n\tf = f * f * ( 3.0 - 2.0 * f );\n" +
          "\treturn mix( mix( puffHash( i ), puffHash( i + vec2( 1.0, 0.0 ) ), f.x ),\n" +
          "\t\tmix( puffHash( i + vec2( 0.0, 1.0 ) ), puffHash( i + vec2( 1.0 ) ), f.x ), f.y );\n}\n" +
          "void main() {",
      )
      // (its two sides are lit alike: the world is mirrored)
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize( vNormal );\nvec3 nonPerturbedNormal = normal;",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n" +
          "\tvec2 puffAt = vPuff * 2.0 + vThick.z * 37.0;\n" +
          "\tfloat torn = 0.65 * puffNoise( puffAt ) + 0.35 * puffNoise( puffAt * 2.7 + 9.0 );\n" +
          "\tfloat full = max( 0.0, 1.0 - dot( vPuff, vPuff ) );\n" +
          "\tfull *= full * mix( 1.0, smoothstep( 0.2, 0.75, torn ) * 1.3, 0.55 + 0.4 * vThick.y );\n" +
          "\tdiffuseColor.a *= min( 1.0, vThick.x * full );\n" +
          "\tif ( diffuseColor.a < 0.004 ) discard;",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-puffs";
  };

  return material;
}

/** The Feed's rows: the ground under what is held moved. */
Felling.prototype.read = function (feed) {
  for (var r = 0; r < feed.count; r++)
    if (feed.kinds[r] === CHANGE.GROUND && this.fells.has(feed.tiles[r]))
      this.fells.still = true;
};

// whether tile is in reach of the point looked at, and its trees drawn
// @hot a tree going over, every frame
function seen(self, tile) {
  return (
    Math.abs(Terrain.extractX(tile) - self.x) < REACH &&
    Math.abs(Terrain.extractY(tile) - self.y) < REACH &&
    self.trees.levelAt(tile) >= 0
  );
}

// the levels the held ones' chunks show, as one string: another, and they
// are drawn again
function levelsOf(self) {
  var rows = self.fells.rows,
    out = "";

  for (var i = 0; i < rows.count; i++) {
    var s = rows.live[i];

    if (rows.cols.state[s] !== GOING)
      out += self.trees.levelAt(rows.cols.tile[s]) + ",";
  }

  return out;
}

// the plant of slot s into writer w: standing, or over as far as it is
function put(self, w, s, ox, oy, pose) {
  var c = self.fells.rows.cols,
    tile = c.tile[s],
    tx = Terrain.extractX(tile),
    ty = Terrain.extractY(tile),
    name = c.rock[s] ? rockOf(c.code[s]) : nameOf(c.code[s]),
    at = lie(self.core.terrain, tile, LAID),
    way = c.way[s],
    v0 = w.v,
    x = tx + 0.5 - ox,
    z = ty + 0.5 - oy;

  if (name === undefined) return;
  // over already (a tree that lay there), or going
  if (way < 4 && (pose !== null || !c.stays[s])) {
    var angle = pose === null ? Math.PI / 2 : pose[0],
      side = pose === null ? 0 : pose[1],
      d = ALONG[way];

    felled(
      w,
      name,
      c.turns[s],
      WAYS[way],
      angle,
      x - d[1] * side,
      at[0],
      z + d[0] * side,
      at[1],
      at[2],
    );
    dressed(w, v0, snowOn(name, tx, ty), at[1], at[2]);
    return;
  }

  plant(
    w,
    plantModel(name, Math.max(0, self.trees.levelAt(tile))),
    x,
    at[0],
    z,
    c.turns[s],
    snowOn(name, tx, ty),
    at[1],
    at[2],
    lies(name),
  );
}

// the chunk's corner the first of them is by: positions near nought
function originOf(self) {
  var rows = self.fells.rows,
    tile = rows.cols.tile[rows.live[0]];

  return [
    Math.floor(Terrain.extractX(tile) / CHUNK) * CHUNK,
    Math.floor(Terrain.extractY(tile) / CHUNK) * CHUNK,
  ];
}

function meshOf(self, geometry) {
  var mesh = new Mesh(geometry, self.material);

  mesh.castShadow = mesh.receiveShadow = true;
  mesh.customDepthMaterial = self.depth;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  self.group.add(mesh);

  return mesh;
}

function gone(self, mesh) {
  if (mesh === null) return null;
  self.group.remove(mesh);
  mesh.geometry.dispose();

  return null;
}

function drawStill(self) {
  var rows = self.fells.rows,
    w = self.writer,
    n = 0,
    at;

  self.still = gone(self, self.still);
  if (rows.count === 0) return;
  at = originOf(self);
  reset(w);
  for (var i = 0; i < rows.count; i++) {
    var s = rows.live[i];

    if (rows.cols.state[s] === GOING) continue;
    put(self, w, s, at[0], at[1], null);
    n++;
  }
  if (n === 0 || w.t === 0) return;

  var g = finish(w),
    geometry = geometryOf(g);

  geometry.setAttribute(
    "gone",
    new BufferAttribute(new Uint8Array(g.vertices), 1),
  );
  self.still = meshOf(self, geometry);
  self.still.position.set(at[0], 0, at[1]);
  self.still.updateMatrix();
}

// room for so many vertices and indices in the moving ones' mesh, made
// bigger as it has to be
function roomy(self, vertices, indices) {
  var had = self.moving === null ? null : self.moving.geometry;

  if (
    had !== null &&
    had.attributes.position.count >= vertices &&
    had.index.count >= indices
  )
    return had;

  var g = new BufferGeometry(),
    nv = Math.max(512, vertices * 2),
    ni = Math.max(1024, indices * 2);

  function attribute(array, size, normalized) {
    var a = new BufferAttribute(array, size, normalized);

    a.setUsage(DynamicDrawUsage);

    return a;
  }

  g.setAttribute("position", attribute(new Float32Array(nv * 3), 3));
  g.setAttribute("normal", attribute(new Int8Array(nv * 3), 3, true));
  g.setAttribute("color", attribute(new Uint8Array(nv * 3), 3, true));
  g.setAttribute("detail", attribute(new Int16Array(nv * 4), 4));
  g.setAttribute("gone", attribute(new Float32Array(nv), 1));
  g.setIndex(attribute(new Uint32Array(ni), 1));
  self.moving = gone(self, self.moving);
  self.moving = meshOf(self, g);

  return g;
}

function drawMoving(self) {
  var rows = self.fells.rows,
    w = self.writer,
    ends = [],
    n = 0,
    i;

  if (rows.count > 0) {
    var at = originOf(self);

    reset(w);
    for (i = 0; i < rows.count; i++) {
      var s = rows.live[i];

      if (rows.cols.state[s] !== GOING) continue;
      self.fells.pose(s, POSE);
      put(self, w, s, at[0], at[1], POSE);
      ends.push(w.v, POSE[2]);
      n++;
    }
  }
  if (n === 0) {
    if (self.moving !== null) self.moving.visible = false;
    return 0;
  }

  var g = roomy(self, w.v, w.t),
    a = g.attributes,
    v = 0;

  a.position.array.set(w.positions.subarray(0, w.v * 3));
  a.normal.array.set(w.normals.subarray(0, w.v * 3));
  a.color.array.set(w.colors.subarray(0, w.v * 3));
  a.detail.array.set(w.details.subarray(0, w.v * 4));
  for (i = 0; i < ends.length; i += 2) {
    a.gone.array.fill(ends[i + 1], v, ends[i]);
    v = ends[i];
  }
  g.index.array.set(w.indices.subarray(0, w.t));
  ["position", "normal", "color", "detail", "gone"].forEach(function (name) {
    a[name].needsUpdate = true;
  });
  g.index.needsUpdate = true;
  g.setDrawRange(0, w.t);
  self.moving.visible = true;
  self.moving.position.set(at[0], 0, at[1]);
  self.moving.updateMatrix();

  return n;
}

// the puffs as they are now, those in reach of the point looked at
function drawDust(self, now) {
  var n = self.puffs.pass(now),
    dust = self.dust;

  if (n === 0) {
    if (dust !== null) dust.pool.mesh.visible = false;
    return;
  }
  if (dust === null || dust.pool.capacity < n) {
    var capacity = Math.max(32, n * 2);

    if (dust === null) {
      dust = self.dust = {
        geometry: new PlaneGeometry(1, 1),
        pool: null,
        thick: null,
      };
      dust.pool = new InstancePool(dust.geometry, self.dustMaterial, capacity, {
        colours: true,
        receiveShadow: true,
      });
      // over the water and the ground, which are drawn first
      dust.pool.mesh.renderOrder = 1;
      self.group.add(dust.pool.mesh);
    } else dust.pool = dust.pool.grown(capacity);
    dust.thick = new InstancedBufferAttribute(
      new Float32Array(capacity * 3),
      3,
    );
    dust.thick.setUsage(DynamicDrawUsage);
    dust.geometry.setAttribute("thick", dust.thick);
  }
  for (var i = 0; i < n; i++) {
    self.puffs.at(i, now, AT);

    var kind = KINDS[0].colours,
      size = AT[3] * WIDE,
      u = AT[5];

    dust.pool.pose(
      i,
      AT[0] + 0.5,
      AT[2] + AT[3] * 0.5,
      AT[1] + 0.5,
      0,
      size,
      size,
      size,
    );
    dust.pool.colour(
      i,
      toLinear((kind[0][0] + (kind[1][0] - kind[0][0]) * u) / 255),
      toLinear((kind[0][1] + (kind[1][1] - kind[0][1]) * u) / 255),
      toLinear((kind[0][2] + (kind[1][2] - kind[0][2]) * u) / 255),
    );
    dust.thick.array[i * 3] = AT[4] * MIDDLE;
    dust.thick.array[i * 3 + 1] = u;
    dust.thick.array[i * 3 + 2] = AT[6];
  }
  dust.pool.commit(n);
  dust.thick.needsUpdate = true;
  dust.pool.mesh.visible = true;
}

/**
 * A frame at now (ms), the point looked at x, y (tiles): what is held, goes
 * over and blows about moved on by the time gone; before the trees' own
 * update, which draws what is let go of here. Whether anything drawn
 * changed.
 * @hot every frame
 */
Felling.prototype.update = function (now, x, y) {
  var fells = this.fells,
    trees = this.trees,
    dt = this.stepped > 0 ? Math.min(STEP_MOST, now - this.stepped) : 0,
    dusty = this.puffs.rows.count > 0,
    changed;

  this.stepped = now;
  this.x = x;
  this.y = y;
  changed = fells.step(now, dt, this.seen);
  for (var i = 0; i < fells.tiles.length; i++) trees.touch(fells.tiles[i]);
  fells.tiles.length = 0;

  // cold: while a tree is held or going over
  var levels = fells.on.size === 0 ? "" : levelsOf(this);

  // cold: a tree held, let go of, or its chunk at another level
  if (fells.still || levels !== this.levels) {
    this.levels = levels;
    fells.still = false;
    drawStill(this);
    changed = true;
  }
  // cold: while a tree goes over - its mesh written again
  if (changed) this.count = drawMoving(this);
  // cold: while dust blows
  if (dusty || this.puffs.rows.count > 0) {
    drawDust(this, now);
    changed = true;
  }

  return changed;
};

Felling.prototype.dispose = function () {
  this.fells.dispose();
  gone(this, this.still);
  gone(this, this.moving);
  if (this.dust !== null) {
    this.dust.pool.dispose();
    this.dust.geometry.dispose();
  }
  this.material.dispose();
  this.depth.dispose();
  this.dustMaterial.dispose();
};
