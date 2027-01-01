/**
 * What grows and lies on the land, on 3D (go3d step 12): trees, plants, dead
 * wood and stones where the core says, planted and knocked down ones too
 * (treemesh.js), each kind 2D's own (plantmodels.js), merged per chunk of
 * 48 through ChunkLod - a draw call a chunk, whatever grows there - at four
 * levels to the fog. A chunk near the eye holds the first two, and draws
 * each of its nine cells at the one it is near enough for, so the first
 * level reaches no further than it can be told from the second; past that
 * a plant casts as a simpler one (treemesh castOf). A chunk
 * nobody touched has its plants made on the worker (remote.js), the rest
 * here. Snow lies on them by the climate (core/climate snowAt, as 2D's lit
 * pass laid it) in the material's shader. Gone where something was built or
 * cleared (the Feed's rows). See packages/isometrica/.claude/skills/generators/
 * models.md (Nature).
 */
import {
  CustomBlending,
  DoubleSide,
  MeshLambertMaterial,
  OneFactor,
  ZeroFactor,
} from "three";
import { ChunkLod, WAIT, levelFor } from "engine/three";
import { writer } from "shared/mesh";
import { CHANGE } from "../view/contract";
import { CHUNK, TREES, BLOCKS } from "./chunkmesh";
import { linear as toLinear } from "./sky";
import { MATERIAL, TIERS, TRUNK, ENVELOPE, tierColour } from "./plantmodels";
import { treesOf, SLOPE, SPLIT, UNIT } from "./treemesh";

var ACROSS = Math.ceil(65536 / CHUNK),
  // where the first level of a cell and the second and third of a chunk
  // end, tiles from the eye on a canvas TALL CSS px high: there a pixel is a
  // unit of the generators' (1/32 of a tile: 2D's own pixel), over two, and
  // near three - a tree some twelve pixels tall.
  // Further on a higher canvas, whose pixels are smaller
  NEAR = 26,
  FAR = 36,
  FURTHEST = 68,
  TALL = 625,
  // how far off a chunk's plants still cast shadows, tiles (the shadow's
  // own box is no wider: view3d SHADOW_MAX)
  CAST = 160,
  // how much nearer or further a level comes back than it went
  STAY = 0.1,
  // how far over and under the ground looked at a chunk's plants may stand
  // and still be as near as they look, tiles
  SPREAD = 6,
  // chunks' trees an update may make on this thread, with a worker
  HERE = 1,
  // asks ahead come after every wanted one's (ground.js)
  AHEAD = 1000,
  COUNT = [0];

// 2D's colours (engine lit pass, shaders.js look; gen/trees), linear: the
// snow, a birch's flecks, the grooves of a cactus, the moss on a log
function glsl(r, g, b) {
  return (
    "vec3(" +
    [r, g, b]
      .map(function (v) {
        return toLinear(v / 255).toFixed(4);
      })
      .join(", ") +
    ")"
  );
}

// a far spruce (MATERIAL.TIERS) is one pyramid its three tiers and their
// trunk are in (plantmodels ENVELOPE). What a pixel of it shows is found in
// there: which of the four the look through it meets first - each three
// sides and a floor, in the axes of the pyramid's face: out from the trunk,
// up, across, units - or none, and it is cut away
var PARTS = TIERS.concat([TRUNK]),
  F = (n) => n.toFixed(4),
  TIERED = `
#ifdef ALPHA_TO_COVERAGE
varying float vSide;
varying vec3 vLook;
// each one's foot, point and width, how high it is seen to; its colour
const vec4 parts[4] = vec4[4](${PARTS.map((t) => `vec4(${t.map(F).join(", ")})`).join(", ")});
const vec3 tints[4] = vec3[4](${PARTS.map((t, i) => `vec3(${tierColour(i).map(F).join(", ")})`).join(", ")});
const vec2 sides[3] = vec2[3](vec2(1.0, 0.0), vec2(-0.5, 0.8660), vec2(-0.5, -0.8660));
// how far up its tier (its snow's height) and how much of that a pixel is,
// how much of the pixel is tree; its colour, which way its face looks and
// how far from here it is met. wide: a pixel, units
vec3 tiered(float up, float wide, out vec3 tint, out vec3 looks, out vec3 off) {
	const float foot = ${F(ENVELOPE[2])};
	vec3 at = vec3((1.0 - up) * foot * 0.5, ${F(ENVELOPE[0])} + up * ${F(ENVELOPE[1] - ENVELOPE[0])}, vSide * foot * 0.8660);
	float best = 1e9, most = 0.0;
	vec3 on = vec3(0.0, 1.0, 0.0);
	tint = tints[0];
	looks = vec3(1.0, 0.25, 0.0);
	off = vec3(0.0);
	for (int i = 0; i < 4; i++) {
		vec4 t = parts[i];
		float lean = t.z * 0.5 / (t.y - t.x), down = min(vLook.y, -1e-4);
		// in by the last of the sides that look this way, out by the first of
		// the others or the floor; each side over how fast it is neared
		float into = -1e6, from = (t.x - at.y) / down;
		vec3 a = vec3(0.0), b = vec3(0.0, 1.0 / down, 0.0);
		for (int k = 0; k < 3; k++) {
			vec3 n = vec3(sides[k].x, lean, sides[k].y);
			float d = dot(n, at) - t.y * lean, f = dot(n, vLook);
			f = f < 0.0 ? min(f, -1e-5) : max(f, 1e-5);
			d /= -f;
			if (f < 0.0 && d > into) { into = d; a = n / f; }
			if (f > 0.0 && d < from) { from = d; b = n / f; }
		}
		float c = clamp((from - into) / (length(a - b) * wide) + 0.5, 0.0, 1.0);
		// the first one met; at the outline, only just missed, the nearest by
		bool met = c >= 0.5 ? into < best : best > 1e8 && c > most;
		most = max(most, c);
		if (!met) continue;
		if (c >= 0.5) best = into;
		else into = (into + from) * 0.5;
		looks = a * -1.0;
		off = vLook * into;
		float high = clamp(at.y + off.y - t.x, 0.0, t.y - t.x);
		// (as dark in under the next tier as its corners' tones make it)
		float point = pow(max(0.1, 1.12 - 0.5 * (t.y - t.x) / (t.w - t.x)), 2.2);
		on.x = i < 3 ? high / (t.w - t.x) : 0.0;
		on.y = length(vec3(0.0, 1.0, 0.0) - a * vLook.y) * wide / (t.w - t.x);
		tint = tints[i] * (i < 2 ? mix(1.283, point, high / (t.y - t.x)) : 1.0);
	}
	on.z = most;
	return on;
}
#endif
`;

var SNOW_COLOUR = glsl(237, 242, 250),
  FLECK = glsl(44, 42, 40),
  GROOVE = glsl(72, 104, 68),
  MOSS = glsl(98, 122, 52),
  // how much of what lies a tree's leaves take at the most
  SNOW_LEAVES = 0.7;

/**
 * What lies and grows on a plant's faces (plantmodels MATERIAL, a vertex's
 * detail): a birch's flecks, a cactus's grooves, a log's moss, and 2D's
 * snow - white where what looks up is open enough for how much lies there,
 * in clumps - before it is lit, so it is lit and shadowed as the plant is.
 * Each runs out into its mean where a clump of it is less than a pixel.
 * cover: {value} 0..1, the snow, all of it 1.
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
        "attribute vec4 detail;\nvarying vec3 vPlant;\nvarying float vSide;\nvarying vec3 vLook;\nvarying vec3 vPlantAt;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n" +
          "\tvPlant = vec3(floor(detail.x / 256.0), mod(detail.x, 256.0) / 255.0, mod(detail.y, 512.0) / 255.0);\n" +
          // a far spruce's face: which way across it is (its lower corners'
          // SIDE, plantmodels), and the look through it in the face's axes
          "\tvSide = 0.0;\n\tvLook = vec3(0.0);\n" +
          `\tif (floor(detail.x / 256.0) == ${MATERIAL.TIERS}.0) {\n` +
          "\t\tvec3 eye = (modelViewMatrix * vec4(position, 1.0)).xyz;\n" +
          "\t\tvSide = detail.y < 512.0 ? 0.0 : detail.y < 1024.0 ? -1.0 : 1.0;\n" +
          "\t\tvec3 out_ = normalize(vec3(normal.x, 0.0, normal.z));\n" +
          "\t\tvLook = eye * mat3(modelViewMatrix) * mat3(out_, vec3(0.0, 1.0, 0.0), vec3(-out_.z, 0.0, out_.x));\n" +
          "\t}\n" +
          // (in tiles, whatever a unit of the positions is: treemesh UNIT)
          "\tvPlantAt = position * length(modelMatrix[0].xyz);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float snowCover;\nvarying vec3 vPlant;\nvarying vec3 vPlantAt;\n" +
          "float snowHash(vec3 p) {\n" +
          "\tp = fract(p * 0.3183099 + 0.1);\n\tp *= 17.0;\n" +
          "\treturn fract(p.x * p.y * p.z * (p.x + p.y + p.z));\n}\n" +
          "float snowNoise(vec3 p) {\n" +
          "\tvec3 i = floor(p), f = fract(p);\n\tf = f * f * (3.0 - 2.0 * f);\n" +
          "\treturn mix(mix(mix(snowHash(i), snowHash(i + vec3(1, 0, 0)), f.x),\n" +
          "\t\tmix(snowHash(i + vec3(0, 1, 0)), snowHash(i + vec3(1, 1, 0)), f.x), f.y),\n" +
          "\t\tmix(mix(snowHash(i + vec3(0, 0, 1)), snowHash(i + vec3(1, 0, 1)), f.x),\n" +
          "\t\tmix(snowHash(i + vec3(0, 1, 1)), snowHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);\n}\n" +
          TIERED +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
	// (a corner's colour run on past an edge is no less than black)
	diffuseColor.rgb = max(diffuseColor.rgb, 0.0);
	vec3 facing = vec3(0.0);
	{
		int plant = int(vPlant.x + 0.5);
		float height = vPlant.z, each = fwidth(vPlant.z);
		// how wide a pixel is here, tiles
		float px = length(fwidth(vPlantAt));
		vec3 at = vPlantAt;
		if (plant == ${MATERIAL.BIRCH}) {
			float up = vPlant.z * 40.0;
			float gone = smoothstep(0.02, 0.045, px);
			float foot = clamp(1.0 - up / 6.0, 0.0, 1.0);
			float fleck = smoothstep(-0.03, 0.03, snowNoise(vPlantAt * vec3(26.0, 45.0, 26.0)) - 0.56 + 0.16 * foot);
			diffuseColor.rgb = mix(diffuseColor.rgb, ${FLECK}, mix(fleck, 0.36 + 0.28 * foot, gone));
		} else if (plant == ${MATERIAL.RIBS}) {
			float rib = min(vPlant.z, 1.0 - vPlant.z), wide = fwidth(vPlant.z);
			float groove = 1.0 - smoothstep(0.085 - wide * 0.5, 0.085 + wide * 0.5 + 0.001, rib);
			diffuseColor.rgb = mix(diffuseColor.rgb, ${GROOVE}, mix(groove, 0.17, smoothstep(0.25, 0.6, wide)));
		} else {
			if (plant == ${MATERIAL.MOSS}) {
				float moss = snowNoise(vPlantAt * 14.4 + 7.0) - 0.56, soft = 0.03 + min(0.3, px * 4.0);
				diffuseColor.rgb = mix(diffuseColor.rgb, ${MOSS}, step(0.6, vPlant.z) * smoothstep(-soft, soft, moss));
			}
			bool tiers = plant == ${MATERIAL.TIERS};
			#ifdef ALPHA_TO_COVERAGE
			if (tiers) {
				vec3 tint, off, up = vec3(0.0, 1.0, 0.0);
				vec2 one = dFdx(vViewPosition.xy / vViewPosition.z);
				vec3 on = tiered(vPlant.z, length(one) * vViewPosition.z * 32.0, tint, facing, off);
				// (all of it where the canvas has no samples to cover)
				if (on.z <= 0.0) discard;
				vec3 way = inverseTransformDirection(normalize(vNormal), viewMatrix);
				way = normalize(vec3(way.x, 0.0, way.z));
				mat3 axes = mat3(way, up, cross(way, up));
				facing = normalize(axes * facing);
				at += axes * off / 32.0;
				height = on.x;
				each = on.y * 1.27;
				diffuseColor = vec4(tint, on.z);
			}
			#endif
			bool leafy = tiers || plant == ${MATERIAL.LEAVES};
			float snow = vPlant.y * snowCover * (leafy ? ${SNOW_LEAVES.toFixed(2)} : 1.0);
			if (snow > 0.0) {
				// down from the top of what it lies on to a ragged edge, lower
				// the more there is (measured: as much of it as 2D's share)
				float far = smoothstep(0.03, 0.12, px);
				float rag = (snowNoise(at * vec3(9.0, 3.0, 9.0)) - 0.5) * 0.5 +
					(snowNoise(at * vec3(26.0, 11.0, 26.0) + 5.0) - 0.5) * 0.28 * (1.0 - far);
				float deep = height + rag * mix(1.0, 0.5, far) * smoothstep(0.0, 0.12, height) - (0.95 - (leafy ? 0.95 : 0.7) * sqrt(snow));
				float soft = max(0.03, (tiers ? each : fwidth(deep)) * 0.7);
				// thin at its edge, in the shade under the tier above
				vec3 white = ${SNOW_COLOUR} * (0.84 + 0.16 * smoothstep(0.0, 0.3, deep)) *
					(1.0 - 0.45 * smoothstep(0.95, 1.25, height));
				diffuseColor.rgb = mix(diffuseColor.rgb, white, smoothstep(-soft, soft, deep) * smoothstep(0.0, 0.04, height));
			}
		}
	}`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
	#ifdef ALPHA_TO_COVERAGE
	if (facing.y > 0.0) normal = normalize((viewMatrix * vec4(facing, 0.0)).xyz);
	#endif`,
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "view3d-plant";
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
        "reflectedLight.directDiffuse *= vHill;\n#include <lights_fragment_maps>",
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
 * @param [height] {number} the canvas's, CSS px
 */
export default function Trees(core, ground, height) {
  var k = Math.max(1, Math.min(1.6, (height || TALL) / TALL));

  this.core = core;
  // {has(tile)} the plants drawn apart (felling.js), or null
  this.except = null;
  // where a cell's first level ends, and a chunk's second
  this.near = NEAR * k;
  this.limits = [NEAR * k, FAR * k, FURTHEST * k];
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
  // the last level's, whose spruces are cut out of a pyramid: by the
  // samples of a pixel, and only there (what cuts is slower to draw)
  this.far = new MeshLambertMaterial({
    vertexColors: true,
    alphaToCoverage: true,
    // (what it cuts by is no see-through: the canvas's own alpha stays)
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: ZeroFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
  });
  this.far.shadowSide = DoubleSide;
  snowy(this.far, this.snow);
  this.writer = writer(1 << 14, 1 << 15);
  this.lod = new ChunkLod({
    material: this.material,
    limits: this.limits,
    hysteresis: STAY,
    // (the worker's meshes are kept beside: a level dropped here is only put
    // up again, not made)
    budget: 36 * 1048576,
    maxBuilds: 3,
    castShadow: true,
    unit: UNIT,
    // every level casts: a wood's shadows do not stop where its trees get
    // plainer
    receiveShadow: true,
    build: this.build.bind(this),
    onShow: this.show.bind(this),
  });
  this.group = this.lod.group;
  this.slots = new Map();
  // slot * 4 + level -> a near chunk's cells or a further one's: {cells,
  // all (its indices), at (the level of each cell shown), mesh, shown (how
  // many indices are drawn), from and casts (those that cast)}
  this.cells = new Map();
  this.keys = new Int32Array(64);
  this.counts = new Int32Array(64);
  // how near the point looked at a slot's chunk is among those wanted
  this.rank = new Float64Array(64);
  this.stale = new Set();
  // where the eye is, y over the ground looked at
  this.eye = new Float64Array(3);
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
        if (far.wants(TREES + k, key))
          far.ask(TREES + k, key, this.rank[i] + 0.5);

        return WAIT;
      }
      this.counts[i] = data.count;

      return celled(this, i, k, data.trees);
    }
    if (!far.grounded(key)) {
      far.ask(BLOCKS, key, this.rank[i]);

      return WAIT;
    }
    if (this.here >= HERE) return WAIT;
  }
  this.here++;
  g = treesOf(this.core, key, k, this.writer, COUNT, this.except);
  this.counts[i] = COUNT[0];

  return celled(this, i, k, g);
};

// a near chunk's geometry g to draw (its indices its own to rewrite: what
// is kept of the worker's stays as it came), its cells remembered - or a
// further level's, where what it casts starts
function celled(self, i, k, g) {
  self.cells.delete(i * 4 + k);
  if (g === null) return g;
  self.cells.set(i * 4 + k, {
    cells: k === 0 ? g.cells : null,
    all: g.indices,
    at: k === 0 ? new Int8Array(SPLIT * SPLIT).fill(-1) : null,
    mesh: null,
    // how many indices are drawn; where those that cast start, how many
    shown: k === 0 ? 0 : g.cast,
    from: k === 0 ? 0 : g.cast,
    casts: k === 0 ? 0 : g.indices.length - g.cast,
  });

  return k === 0 ? Object.assign({}, g, { indices: g.indices.slice() }) : g;
}

// a mesh's own indices drawn, or what casts for them (three's own hooks
// round the shadow map's draw of it)
function shaded() {
  var d = this.userData;

  if (d.from + d.casts > 0) this.geometry.setDrawRange(d.from, d.casts);
}

function unshaded() {
  var d = this.userData;

  if (d.from + d.casts > 0) this.geometry.setDrawRange(0, d.shown);
}

// @hot a chunk's cells changing level
function ranged(mesh, c) {
  var d = mesh.userData;

  mesh.onBeforeShadow = shaded;
  mesh.onAfterShadow = unshaded;
  d.shown = c === null ? 0 : c.shown;
  d.from = c === null ? 0 : c.from;
  d.casts = c === null ? 0 : c.casts;
  if (c !== null) mesh.geometry.setDrawRange(0, d.shown);
}

// ChunkLod's: slot i shows level k now
Trees.prototype.show = function (i, k) {
  var c = this.cells.get(i * 4 + k),
    mesh = this.lod.meshes[i];

  mesh.material = k === this.limits.length ? this.far : this.material;
  if (c === undefined) return ranged(mesh, null);
  c.mesh = mesh;
  if (k > 0) return ranged(mesh, c);
  c.at.fill(-1);
  this.cut(i, c);
};

// the indices of c's cells that show level `at`, their lot m of its cells,
// into index from t on: where the next go
// @hot a near chunk's cells changing level
function lot(c, index, at, m, t) {
  var n = SPLIT * SPLIT,
    all = c.all,
    cells = c.cells;

  for (var j = 0; j < n; j++) {
    if (c.at[j] !== at) continue;

    var from = cells[m * n + j],
      to = cells[m * n + j + 1];

    for (var q = from; q < to; q++) index[t++] = all[q];
  }
  return t;
}

// which level each cell of near chunk i shows from the eye: its indices
// put together of them; whether any changed
// @hot every near chunk, every frame
Trees.prototype.cut = function (i, c) {
  var size = CHUNK / SPLIT,
    n = SPLIT * SPLIT,
    x0 = (this.keys[i] % ACROSS) * CHUNK - this.eye[0],
    z0 = ((this.keys[i] / ACROSS) | 0) * CHUNK - this.eye[2],
    up = Math.max(0, Math.abs(this.eye[1]) - SPREAD),
    changed = false,
    j;

  for (j = 0; j < n; j++) {
    var x = x0 + (j % SPLIT) * size,
      z = z0 + ((j / SPLIT) | 0) * size,
      dx = Math.max(x, 0, -x - size),
      dz = Math.max(z, 0, -z - size),
      d = Math.sqrt(dx * dx + dz * dz + up * up),
      was = c.at[j],
      k =
        d < this.near * (was < 0 ? 1 : was === 0 ? 1 + STAY : 1 - STAY) ? 0 : 1;

    if (k !== was) {
      c.at[j] = k;
      changed = true;
    }
  }
  if (!changed) return false;

  var g = c.mesh.geometry,
    index = g.index,
    t;

  // the second level's, the first's, then what casts for the second: the
  // first casts itself, so what is drawn and what casts are a run each
  t = lot(c, index.array, 1, 1, 0);
  c.from = t;
  t = lot(c, index.array, 0, 0, t);
  c.shown = t;
  t = lot(c, index.array, 1, 2, t);
  c.casts = t - c.from;
  index.needsUpdate = true;
  ranged(c.mesh, c);

  return true;
};

function slotOf(self, key) {
  var cx = (key % ACROSS) * CHUNK,
    cy = ((key / ACROSS) | 0) * CHUNK,
    i = self.lod.add(
      cx,
      0,
      cy,
      cx,
      -SPREAD,
      cy,
      cx + CHUNK,
      SPREAD,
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

// follow's: the ground followed, and a slot of a chunk it no longer wants
// let go (this: the Trees)
var followed = null;

// @hot every chunk held, every frame the camera moved
function unwanted(i, key) {
  if (!followed.isWanted(key)) {
    this.lod.remove(i);
    this.slots.delete(key);
    this.stale.delete(i);
    for (var k = 0; k <= this.limits.length; k++) this.cells.delete(i * 4 + k);
  }
}

/** The chunks the ground wants taken on, those it let go of let go. */
// @hot every frame the camera moved
Trees.prototype.follow = function (ground) {
  followed = ground;
  // alloc: none (a Map's own forEach, what it calls made once)
  this.slots.forEach(unwanted, this);
  followed = null;
  for (var n = 0; n < ground.count; n++) {
    var key = ground.wanted[n],
      i = this.slots.get(key);

    // cold: a chunk wanted for the first time gets its slot
    if (i === undefined) i = slotOf(this, key);
    this.rank[i] = n;
  }
};

// asked of the worker ahead, for the eye at x, z: the trees of the chunks
// a turn of the camera would bring into sight (ground.js ahead), at the
// level they would show
// @hot every frame
function ahead(self, x, y, z) {
  var far = self.remote,
    ground = self.ground;

  for (var n = 0; n < ground.aheadCount; n++) {
    var key = ground.ahead[n],
      x0 = (key % ACROSS) * CHUNK,
      z0 = ((key / ACROSS) | 0) * CHUNK,
      dx = Math.max(x0 - x, 0, x - x0 - CHUNK),
      dz = Math.max(z0 - z, 0, z - z0 - CHUNK),
      dy = Math.max(0, Math.abs(y) - SPREAD),
      k = levelFor(Math.sqrt(dx * dx + dy * dy + dz * dz), -1, self.limits, 0);

    if (far.wants(TREES + k, key))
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
    this.touch(feed.tiles[r]);
  }
};

function chunkOf(tile) {
  return (
    (((tile >>> 16) / CHUNK) | 0) * ACROSS + (((tile & 0xffff) / CHUNK) | 0)
  );
}

/** A tile's plant is drawn here again, or no more: its chunk anew. */
Trees.prototype.touch = function (tile) {
  var i = this.slots.get(chunkOf(tile));

  if (i !== undefined) this.stale.add(i);
};

/** The level tile's plants show now: 0 to 3, or -1 for none. */
Trees.prototype.levelAt = function (tile) {
  var i = this.slots.get(chunkOf(tile));

  if (i === undefined) return -1;

  var k = this.lod.shown[i],
    c = this.cells.get(i * 4),
    size = CHUNK / SPLIT;

  if (k !== 0 || c === undefined) return k;

  return c.at[
    ((((tile >>> 16) % CHUNK) / size) | 0) * SPLIT +
      ((((tile & 0xffff) % CHUNK) / size) | 0)
  ];
};

// whether chunk key is near enough the eye at x, z to cast
// @hot every chunk held, every frame
function casts(key, x, z) {
  var x0 = (key % ACROSS) * CHUNK - x,
    z0 = ((key / ACROSS) | 0) * CHUNK - z,
    dx = Math.max(x0, 0, -x0 - CHUNK),
    dz = Math.max(z0, 0, -z0 - CHUNK);

  return dx * dx + dz * dz < CAST * CAST;
}

// update's, made once (this: the Trees): a changed chunk's slot made anew,
// a near chunk's cells cut by the eye (whether any was: cutAny), a further
// chunk casting or not by it
function renew(i) {
  this.lod.invalidate(i);
}

var cutAny = false;

// @hot every level of every chunk held, every frame
function recut(c, e) {
  if (e % 4 === 0 && this.lod.shown[e / 4] === 0 && c.mesh !== null)
    if (this.cut(e / 4, c)) cutAny = true;
}

// @hot every chunk held, every frame
function shadowed(i, key) {
  var lod = this.lod;

  if (lod.shown[i] > 1)
    lod.meshes[i].castShadow = casts(key, this.eye[0], this.eye[2]);
}

/**
 * Levels for the eye at (x, z), y over the ground looked at, changed chunks
 * rebuilt: whether drawn changed.
 */
// @hot every frame
Trees.prototype.update = function (x, y, z) {
  var changed = false,
    lod = this.lod;

  this.here = 0;
  this.eye[0] = x;
  this.eye[1] = y;
  this.eye[2] = z;
  if (this.stale.size > 0) {
    this.must = true;
    // alloc: none (a Set's own forEach, what it calls made once; as below)
    this.stale.forEach(renew, this);
    this.must = false;
    this.stale.clear();
    changed = true;
  }
  if (lod.update(x, y, z) > 0) changed = true;
  cutAny = false;
  this.cells.forEach(recut, this); // alloc: none
  if (cutAny) changed = true;
  this.slots.forEach(shadowed, this); // alloc: none
  if (this.remote !== null) ahead(this, x, y, z);

  return changed;
};

// total's (this: the Trees)
var counted = 0;

function count(i) {
  if (this.lod.shown[i] >= 0) counted += this.counts[i];
}

/** Trees in the chunks shown now. */
Trees.prototype.total = function () {
  counted = 0;
  this.slots.forEach(count, this);

  return counted;
};

Trees.prototype.dispose = function () {
  this.lod.dispose();
  this.material.dispose();
  this.far.dispose();
  this.slots.clear();
};
