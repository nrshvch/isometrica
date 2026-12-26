/**
 * The 3D view's ground: the world's own tiles (core/terrain tileCorners,
 * Terragen's where it is used) meshed smooth by shared/mesh ground() in
 * chunks of CHUNK tiles, streamed by what the camera sees up to full fog,
 * re-meshed when the world's Feed says a tile changed. What a tile is -
 * its land, its water, a road on it, its snow, how high it lies - is a
 * texel of one map wrapped round the world, which the shaders here read:
 * the ground's kinds mixed along ragged lines, each 2D's painted surface
 * (skins), the water's edge and the beach up from it, snow by the
 * climate, the grid; the water shallow, deep or ice; snow on what is
 * built. go3d/knowledge/threejs.md (The ground and the light).
 * See isometrica/docs/view.md (Ground).
 */
import {
  Box3,
  DataArrayTexture,
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  Frustum,
  Matrix4,
  MeshLambertMaterial,
  NearestFilter,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { ChunkBatch } from "engine-three";
import { bytesOf } from "shared/mesh";
import Climate from "../core/climate";
import Terrain from "../core/terrain";
import { swatch } from "../shared/gen/terrain";
import { CHANGE } from "../view/contract";
import { linear } from "./sky";
import { MIRROR, ORIGIN_GLSL } from "./space";
import { GRID_COVER, GRID_FAR, GRID_NEAR } from "../view/grid";
import {
  CHUNK,
  STEP,
  ACROSS,
  TEXELS,
  LOW,
  ROAD,
  TILE,
  SNOW,
  ROCK,
  BED,
  SANDROCK,
  ICE,
  EARTH,
  GROWING,
  earthOf,
  HIGH_SCALE,
  HIGH_UNDER,
  SHORE_WATER,
  GROUND,
  BLOCKS,
  chunkOf,
  roughOf,
  touched,
} from "./chunkmesh";
import { remote } from "./remote";
import { WOOD, BARE } from "./solidmesh";
import { CAST_LAYER } from "./castmap";

export { CHUNK, STEP };

// how high a chunk not yet meshed may reach, steps: its box for the
// frustum test until its own is known
var HIGH = 400,
  // how often the earth drawn is looked over for the grass coming back, ms
  // (2D's REGROWTH_EVERY); what of a texel says which earth it is
  REGROWN_EVERY = 2000,
  LAND = 7 | GROWING,
  // what one update may mesh on this thread at most, chunks and ms, where
  // there is no worker; with one, the chunks the player touched, one an
  // update, and what it may put up of what the worker sent, ms
  BUILDS = 6,
  BUILD_MS = 12,
  HERE = 1,
  APPLY_MS = 3,
  // stand-ins an update puts up whatever the time, the time for more, ms,
  // and at most this share of the time since the update before (2 ms
  // each: a fast pan on a slow device wants many a frame, and its frames
  // are long)
  STANDS = 4,
  STAND_MS = 8,
  STAND_SHARE = 0.25,
  STAND_MOST = 100,
  // how many chunks an update may look over for the player's touch
  LOOKS = 12,
  // how far round a changed tile a chunk reads it, tiles (chunkmesh.js
  // touched)
  REACH = 4,
  // chunks whose height is remembered (want), at the most
  SPANS = 8192,
  // asks ahead come after every wanted one's
  AHEAD = 1000;

// state a chunk: wanted, meshed (its mesh up), stale (the world changed
// it); known whether the player touched it, and touched; asked of the
// worker since it was wanted
var WANTED = 1,
  MESHED = 2,
  STALE = 4,
  // meshed as its stand-in (chunkmesh roughOf), its ground still to come
  ROUGH = 64,
  KNOWN = 8,
  TOUCHED = 16,
  ASKED = 32;

// the map: tiles a side (a power of two, over twice the view's reach, so
// no two tiles drawn share a texel), a texel a tile at (x, y) & MAP - 1
// (chunkmesh.js: a texel)
var MAP = 1024;

// what a road's vertices have over their details' period (buildings.js)
export var ROAD_PERIOD = 1024;

// a shore (2D's SHORE, steps over the sea; how high the water comes:
// chunkmesh.js SHORE_WATER): the wet sand, the sand; how far noise moves
// the lines; how soft they are
var SHORE_WET = 0.42,
  SHORE_SAND = 0.74,
  SHORE_RAGGED = 0.12,
  SHORE_SOFT = 0.035,
  // dry and wet sand, and a frozen shore's beach under frost
  SAND = [214, 192, 140],
  WET_SAND = [150, 130, 92],
  FROST = [226, 233, 243],
  WET_FROST = [190, 202, 218];

// 2D's snow (the lit pass's LOOK): how much a face has to look up for any
// to lie and for all of it, its colour, and packed on a road; how far a
// drift reaches over a road from the open ground beside it, tiles
var SNOW_UP = 0.4,
  SNOW_FLAT = 0.85,
  SNOW_COLOR = [0.93, 0.95, 0.98],
  SNOW_PACKED = [0.78, 0.8, 0.84],
  SNOW_BANK = 0.25;

// a wood's floor, where a tree stands on grass: the trees' far level, on
// the ground
var FLOOR = [40, 70, 38],
  UNDER = 0.35;

// the grid's numbers are view/grid.js's: a line GRID_PX wide at the
// nearest zoom, scaling with the ground, blackish and half see-through

var // ground this many steps over the sea and higher is no shore: not read
  SHORE_NEAR = 4,
  // wet sand as a share of the dry sand's colour
  WET_OF_SAND = WET_SAND.map(function (v, k) {
    return (linear(v / 255) / linear(SAND[k] / 255)).toFixed(4);
  });

// the skins: the painted surface of every kind (shared/gen/terrain's
// tilesets from straight above), SKIN texels a tile's side (2D's tile is
// 45 across), VARIANTS of each, a layer each of one array texture: the
// land's kinds in the map's order, then the water's from WATER_AT. A kind
// 2D had no tileset for is another's brought to its colour
var SKIN = 48,
  VARIANTS = 4,
  WATER_AT = 8,
  SKINS = [
    ["grass"],
    ["savannah"],
    ["sand_dunes"],
    ["snow"],
    ["rock_dolomite", [128, 121, 112], 0.4],
    ["sand_dunes", [214, 192, 140]],
    ["earth"],
    ["rock_kopje", [176, 128, 86], 0.4],
    ["water_shallow"],
    ["water_deep"],
    ["ice"],
    ["earth_regrowing"],
  ],
  // earth the grass is coming up over: its layer
  GROWING_AT = 11;

var BOX = new Box3(),
  FRUSTUM = new Frustum(),
  M = new Matrix4();

// a colour of bytes as GLSL, in linear light
function glsl(c, bytes) {
  return (
    "vec3(" +
    c
      .map(function (v) {
        return linear(bytes === false ? v : v / 255).toFixed(5);
      })
      .join(", ") +
    ")"
  );
}

// GLSL: the map read at a tile; a chunk's corner in the world, tiles
var MAP_PARS =
  "uniform sampler2D groundMap;\nuniform mat4 modelMatrix;\nuniform float snowCover;\n" +
  "vec4 groundTile(ivec2 t) {\n" +
  "\treturn texelFetch(groundMap, t & " +
  (MAP - 1) +
  ", 0);\n}\n" +
  "int groundKind(ivec2 t) {\n\treturn int(groundTile(t).r * 255.0 + 0.5);\n}\n" +
  // four tiles' kinds k weighing w (bilinear, a fragment between their
  // centres): each one's share, the kind with the most of the weight
  // taking all of it but a line n sharp - a tile's corners come out round
  "vec4 groundMix(ivec4 k, vec4 w, float n) {\n" +
  "\tvec4 s = vec4(dot(w, vec4(equal(k, ivec4(k.x)))), dot(w, vec4(equal(k, ivec4(k.y)))),\n" +
  "\t\tdot(w, vec4(equal(k, ivec4(k.z)))), dot(w, vec4(equal(k, ivec4(k.w)))));\n" +
  "\tvec4 p = w * pow(s / max(max(s.x, s.y), max(s.z, s.w)), vec4(n));\n" +
  "\treturn p / (p.x + p.y + p.z + p.w);\n}\n";

// GLSL: the noises fixed to the ground at W (tiles), cells of half a tile
// (n.x, n.y) and an eighth (n.z, n.w) - 2D's patches, of three tiles and one
// and a half (gBend, what takes the lines off the tiles); px tiles a pixel,
// near 1 where they are wider than a few pixels, 0 where they would alias
function noises(at) {
  return (
    "\tvec2 gW = vSkyAt.xz;\n" +
    "\tfloat gPx = max(fwidth(" +
    at +
    ".x), fwidth(" +
    at +
    ".y));\n" +
    "\tfloat gNear = 1.0 - smoothstep(0.12, 0.4, gPx);\n" +
    "\tvec4 gN = vec4(skyNoise4(gW * 2.0).xy, skyNoise4(gW * 8.0).zw);\n" +
    "\tgN = mix(vec4(0.5), gN, gNear);\n" +
    // and cells of two tiles, to bend a line between kinds off the tiles
    "\tfloat gFar = 1.0 - smoothstep(0.5, 1.5, gPx);\n" +
    "\tvec4 gWide = skyNoise4(gW * 0.5);\n" +
    "\tvec2 gBend = mix(vec2(0.5), 0.65 * skyNoise4(gW * 0.3).xy + 0.35 * gWide.xy, gFar);\n"
  );
}

// GLSL: the four tiles round a fragment at `at` (a chunk's tiles), bent by
// the noise so the line between two kinds runs ragged: gT the first's
// tile, gB how far over to the next each way - sharp close, a plain blend
// where a tile is a few pixels
function round(at) {
  return (
    "\tvec2 gQ = " +
    at +
    " + (gBend - 0.5) * 3.2 + (gN.xy - 0.5) * 0.5 + (gN.zw - 0.5) * 0.16 - 0.5;\n" +
    "\tivec2 gT = ivec2(floor(gQ)) + ivec2(" +
    ORIGIN_GLSL +
    ".xz);\n" +
    "\tvec2 gB = fract(gQ);\n" +
    "\tvec4 gB4 = vec4((1.0 - gB.x) * (1.0 - gB.y), gB.x * (1.0 - gB.y), (1.0 - gB.x) * gB.y, gB.x * gB.y);\n" +
    "\tfloat gS = clamp(0.5 / gPx, 1.0, 48.0);\n" +
    "\tint g00 = groundKind(gT), g10 = groundKind(gT + ivec2(1, 0)),\n" +
    "\t\tg01 = groundKind(gT + ivec2(0, 1)), g11 = groundKind(gT + ivec2(1, 1));\n" +
    "\tivec4 gK = ivec4(g00, g10, g01, g11);\n"
  );
}

// GLSL: snow lying on a face looking up by gUp, gSnowy of it there (2D's
// rule: in patches, all of it where it is deep): how white, 0..1
var LIES =
  "\tfloat gLies = smoothstep(" +
  SNOW_UP.toFixed(2) +
  ", " +
  SNOW_FLAT.toFixed(2) +
  ", gUp) * (0.45 + 0.55 * (gN.x * 0.6 + gN.z * 0.4));\n";

function white(lies) {
  return (
    "smoothstep(-0.06, 0.06, " +
    lies +
    " - (1.0 - gSnowy)) * step(0.02, " +
    lies +
    ")"
  );
}

// GLSL: the grid over a fragment's finished colour (as put out: sRGB), by
// its tile place: a line gridWide of a tile wide (view/grid.js wide), a
// pixel taking the share of it the line covers (coverage: never widened
// to a pixel, so far off it is fainter, not thicker), fading out as the
// tiles get small (shown)
function grid(at) {
  return (
    "\tvec2 gridW = max(fwidth(" +
    at +
    "), vec2(1e-6));\n" +
    "\tvec2 gridD = abs(fract(" +
    at +
    " + 0.5) - 0.5);\n" +
    "\tvec2 gridL = clamp((min(gridD + 0.5 * gridW, vec2(0.5 * gridWide)) -\n" +
    "\t\tmax(gridD - 0.5 * gridW, vec2(-0.5 * gridWide))) / gridW, 0.0, 1.0) *\n" +
    "\t\t(1.0 - smoothstep(" +
    (1 / GRID_NEAR).toFixed(4) +
    ", " +
    (1 / GRID_FAR).toFixed(4) +
    ", gridW));\n" +
    "\tgl_FragColor.rgb = mix(gl_FragColor.rgb, gridInk, " +
    GRID_COVER.toFixed(2) +
    " * gridOn * max(gridL.x, gridL.y) * gridShown);\n"
  );
}

/** GLSL for sky.js lit's `over`: the grid on the ground, and on the water. */
export var GRID_OVER = {
  ground: "\tfloat gridShown = 1.0 - gRock;\n" + grid("vTile"),
  water: "\tfloat gridShown = 1.0;\n" + grid("vTile"),
};

// GLSL: the painted surface (skins) of kind k's layer at a fragment, its
// tile's own variant of it; gUv, gDx, gDy the place and its derivatives
var SKIN_PARS = [
  "uniform highp sampler2DArray groundSkin;",
  // (its level of detail worked out once, by hand: a skin is read in
  // branches, where the GPU's own would be undefined)
  "vec3 skinOf(int layer, vec2 uv, vec2 dx, vec2 dy) {",
  // between the axes' two: sharper than the longer one's on ground seen
  // from low, where that alone would wash the surface out
  "\tfloat lod = 0.25 * log2(dot(dx, dx) * dot(dy, dy) * " +
    Math.pow(SKIN, 4).toFixed(1) +
    ");",
  "\treturn textureLod(groundSkin, vec3(uv, float(layer)), lod).rgb;",
  "}",
  "vec3 skinMix(ivec4 l, vec4 m, vec2 uv, vec2 dx, vec2 dy) {",
  "\tvec3 c = skinOf(l.x, uv, dx, dy) * m.x;",
  "\tif (m.y > 0.002) c += skinOf(l.y, uv, dx, dy) * m.y;",
  "\tif (m.z > 0.002) c += skinOf(l.z, uv, dx, dy) * m.z;",
  "\tif (m.w > 0.002) c += skinOf(l.w, uv, dx, dy) * m.w;",
  "\treturn c;",
  "}",
  // the ground's height over the sea at a grid point, steps (the map's
  // b), no higher than a beach cares about; and the nine points round `at`
  // (a chunk's tiles, its corner o) smoothed into one another (a quadratic
  // B-spline): a waterline is a curve, with no corner of a tile in it
  "float groundHigh(ivec2 t) {",
  "\treturn min(groundTile(t).b * " +
    (255 / HIGH_SCALE).toFixed(4) +
    " - " +
    HIGH_UNDER.toFixed(1) +
    ", 4.0);",
  "}",
  // and whether it is a cliff over the water, which is not of the beach
  "float groundCliff(ivec2 t) {",
  "\treturn step(groundTile(t).b * " +
    (255 / HIGH_SCALE).toFixed(4) +
    " - " +
    HIGH_UNDER.toFixed(1) +
    ", 4.5);",
  "}",
  "float shoreHigh(vec2 at, ivec2 o) {",
  "\tvec2 n = floor(at + 0.5), f = at - n;",
  "\tvec3 x = vec3(0.5 * (0.5 - f.x) * (0.5 - f.x), 0.75 - f.x * f.x, 0.5 * (0.5 + f.x) * (0.5 + f.x)),",
  "\t\ty = vec3(0.5 * (0.5 - f.y) * (0.5 - f.y), 0.75 - f.y * f.y, 0.5 * (0.5 + f.y) * (0.5 + f.y));",
  "\tivec2 t = ivec2(n) + o;",
  "\tfloat h = 0.0, all = 0.0;",
  "\tfor (int j = 0; j < 3; j++) {",
  "\t\tvec3 w = y[j] * x * vec3(groundCliff(t + ivec2(-1, j - 1)), groundCliff(t + ivec2(0, j - 1)), groundCliff(t + ivec2(1, j - 1)));",
  "\t\th += dot(w, vec3(groundHigh(t + ivec2(-1, j - 1)), groundHigh(t + ivec2(0, j - 1)), groundHigh(t + ivec2(1, j - 1))));",
  "\t\tall += w.x + w.y + w.z;",
  "\t}",
  "\treturn all > 0.001 ? h / all : 4.0;",
  "}",
  "",
].join("\n");

// rock cut through (setCut)
export var CUT_ROCK = [44, 38, 36];

// GLSL: bare rock on a face looking any way, its painted surface laid from
// the three sides and mixed by which it looks to; in a cave darker, earth on
// its floor; courses along a wall
var CAVE_PARS =
  "varying vec3 vOut;\nuniform float caveLamp;\n" +
  "vec3 rockFace(vec3 p, vec2 w, int v, bool dry, float cave) {\n" +
  "\tvec3 n = normalize(vOut), k = abs(n);\n" +
  "\tk = pow(k, vec3(4.0));\n\tk /= k.x + k.y + k.z;\n" +
  "\tint l = (dry ? " +
  SANDROCK +
  " : " +
  ROCK +
  ") * " +
  VARIANTS +
  " + v;\n" +
  "\tvec3 dx = dFdx(p), dy = dFdy(p), c = vec3(0.0);\n" +
  "\tif (k.y > 0.01) c += k.y * mix(skinOf(l, p.xz, dx.xz, dy.xz),\n" +
  "\t\tskinOf(" +
  EARTH * VARIANTS +
  " + v, p.xz, dx.xz, dy.xz) * 0.8, cave * smoothstep(0.5, 0.8, n.y));\n" +
  "\tif (k.x > 0.01) c += k.x * skinOf(l, p.zy, dx.zy, dy.zy);\n" +
  "\tif (k.z > 0.01) c += k.z * skinOf(l, p.xy, dx.xy, dy.xy);\n" +
  "\tfloat course = skyNoise4(vec2((w.x + w.y) * 0.35, p.y * 3.0)).w;\n" +
  "\treturn c * mix(1.0, 0.8 + 0.4 * course, 1.0 - k.y);\n}\n";

// GLSL: where the water's edge is at a fragment (after noises and round):
// gShore the ground's height over the water's level there, steps, ragged
// (2D's SHORE.ragged), under 0 in the water; gUv, gDx, gDy, gVar for the
// skins
function shore(at) {
  return [
    "\tvec2 gUv = " + at + ", gDx = dFdx(gUv), gDy = dFdy(gUv);",
    "\tint gVar = int(skyHashU(uvec3(uvec2(ivec2(floor(gUv)) + ivec2(" +
      ORIGIN_GLSL +
      ".xz)), 7u)) & " +
      (VARIANTS - 1) +
      "u);",
    "\tfloat gRag = (gN.x - 0.5) * " +
      (SHORE_RAGGED * 2).toFixed(2) +
      " + (gN.z - 0.5) * 0.08 + (gBend.x - 0.5) * 0.16;",
    "",
  ].join("\n");
}

// GLSL: water over a bed: gDeep steps deep, seen along vFogRay, running
// gRun tiles a second. gSea its colour and gClear how much of the bed it
// hides: light is lost by how far it goes through the water, so a shoal
// shows its bed and the deep closes over it as a fog would; the sky in it
// by how low it is looked at, foam where it thins out on the land. gLean
// the way its ripples lean
var WATER_PARS = [
  "uniform float waterTime;",
  "vec4 waterOver(float deep, vec2 at, vec2 run, float px, out vec2 lean) {",
  "\tfloat up = clamp(-vFogRay.y / length(vFogRay), 0.15, 1.0);",
  "\tfloat near = 1.0 - smoothstep(0.15, 0.9, px);",
  "\tvec2 p = at;",
  "\tvec4 a = skyNoise4(vec3(p * vec2(0.9, 1.5) + vec2(0.11, 0.07) * waterTime, waterTime * 0.35)),",
  "\t\tb = skyNoise4(vec3(p * 3.1 - vec2(0.13, -0.19) * waterTime, waterTime * 0.6));",
  // a run's own ripples, drawn along it: two turns of them, one fading in
  // as the other goes, so none is ever carried far
  "\tfloat fast = min(length(run), 3.0);",
  "\tif (fast > 0.05) {",
  "\t\tfloat u = fract(waterTime * 0.5), v = fract(waterTime * 0.5 + 0.5);",
  "\t\tvec4 c = mix(skyNoise4((at - run * u * 1.2) * 4.0), skyNoise4((at - run * v * 1.2) * 4.0 + 13.0), abs(u * 2.0 - 1.0));",
  "\t\tb = mix(b, c, min(1.0, fast));",
  "\t}",
  "\tlean = ((a.xy - 0.5) * 0.5 + (b.xy - 0.5) * 0.5) * near;",
  "\tfloat path = max(deep, 0.0) * " + STEP.toFixed(2) + " * (0.5 + 0.6 / up);",
  "\tfloat hides = 1.0 - exp(-path * 1.7);",
  "\tvec3 c = mix(" +
    glsl([92, 176, 178]) +
    ", " +
    glsl([22, 74, 112]) +
    ", 1.0 - exp(-path * 1.3));",
  "\tfloat low = pow(1.0 - clamp(up + (lean.x + lean.y) * 0.35, 0.0, 1.0), 3.0);",
  "\tfloat sky = 0.05 + 0.6 * low;",
  "\tc = mix(c, " + glsl([190, 214, 230]) + ", sky);",
  "\thides = 1.0 - (1.0 - hides) * (1.0 - sky);",
  // light caught on the ripples
  "\tc *= 0.9 + 0.2 * mix(0.5, a.z * 0.6 + b.w * 0.4, near);",
  "\tc += 0.12 * near * (0.25 + low) * smoothstep(0.55, 0.95, a.z * 0.4 + b.w * 0.6);",
  // foam: a line in and out along the land, and white where it runs fast
  "\tfloat edge = 0.16 + 0.1 * sin(waterTime * 0.9 + a.w * 6.0);",
  "\tfloat foam = (1.0 - smoothstep(edge * 0.4, edge, deep)) * smoothstep(0.35, 0.6, b.z) * near * step(fast, 0.05);",
  "\tfoam = max(foam, smoothstep(0.7, 2.4, fast) * smoothstep(0.45, 0.7, b.z) * 0.8);",
  "\tc = mix(c, vec3(0.85), foam * 0.7);",
  "\treturn vec4(c, max(hides, foam * 0.7) * smoothstep(0.0, 0.05, deep));",
  "}",
  "",
].join("\n");

// GLSL: the sea at a fragment gDeep steps deep (after round and shore) -
// or, by the map, the ice on it, snow lying on that
var SEA_COLOUR = [
  "\tvec2 gLean;",
  "\tvec4 gOver = waterOver(gDeep, gW, vec2(0.0), gPx, gLean);",
  "\tvec3 gSea = gOver.rgb;",
  "\tfloat gClear = gOver.a;",
  "\tivec4 gWl = min((gK >> 4) & 3, ivec4(2));",
  "\tfloat gIce = dot(groundMix(gWl, gB4, gS), vec4(equal(gWl, ivec4(" +
    ICE +
    "))));",
  "\tif (gIce > 0.0) {",
  "\t\tvec3 gFloe = skinOf(" +
    (ICE + WATER_AT) * VARIANTS +
    " + gVar, gUv, gDx, gDy);",
  "\t\tfloat gSnowy = groundTile(gT).g * snowCover * gIce, gUp = 1.0;",
  "\t" + LIES.trim(),
  "\t\tgFloe = mix(gFloe, " +
    glsl(SNOW_COLOR, false) +
    ", 0.8 * " +
    white("gLies") +
    ");",
  "\t\tgSea = mix(gSea, gFloe, gIce);",
  "\t\tgClear = mix(gClear, smoothstep(0.0, 0.05, gDeep), gIce);",
  "\t\tgLean *= 1.0 - gIce;",
  "\t}",
  "",
].join("\n");

// the ground's own shader: what a fragment's ground is, in place of a
// colour a vertex. A vertex carries (as its colour) the snow there, how
// much of a wood's floor and whether the land is dry; a wall is known by
// its level normal. Under the water's line but over its sheet it draws the
// water itself, level, so the line is not where the mesh happens to cut it
function grounded(material, self) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.groundMap = self.map;
    shader.uniforms.groundSkin = self.skin;
    shader.uniforms.snowCover = self.snow;
    shader.uniforms.gridOn = self.grid;
    shader.uniforms.gridWide = self.gridWide;
    shader.uniforms.gridInk = self.gridInk;
    shader.uniforms.caveLamp = self.lamp;
    shader.uniforms.waterTime = self.time;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec3 color;\nvarying vec4 vGround;\nvarying vec2 vTile;\nvarying float vUp;\nvarying vec3 vOut;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n\tvGround = vec4(color.rgb, step(normal.y, 0.001));\n" +
          "\tvTile = position.xz;\n\tvUp = normal.y;\n\tvOut = normal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        MAP_PARS +
          SKIN_PARS +
          CAVE_PARS +
          WATER_PARS +
          "uniform float gridOn;\nuniform float gridWide;\nuniform vec3 gridInk;\nvarying vec4 vGround;\nvarying vec2 vTile;\nvarying float vUp;\n" +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        noises("vTile") +
          shore("vTile") +
          "\tvec3 gCol;\n\tfloat gWet = 0.0;\n\tvec2 gTilt = vec2(0.0);\n" +
          // how dark it is, and whether it is a cave's or a rock face's:
          // rock, whichever way it looks (solidmesh.js)
          "\tfloat gDark = clamp((vGround.y - " +
          (BARE / 255).toFixed(4) +
          ") * " +
          (255 / (255 - BARE)).toFixed(4) +
          ", 0.0, 1.0);\n" +
          "\tfloat gIn = smoothstep(0.52, 0.64, vGround.y + (gN.x - 0.5) * 0.08);\n" +
          "\tfloat gRock = max(gIn, 1.0 - smoothstep(0.5, 0.68, vUp + (gN.x - 0.5) * 0.2 + (gN.z - 0.5) * 0.1));\n" +
          "\tfloat gGlow = vGround.z * smoothstep(0.45, 0.7, gDark);\n" +
          "\tvec3 gFace = vec3(0.0);\n" +
          "\tif (gRock > 0.0) gFace = rockFace(vec3(gUv.x, vSkyAt.y, gUv.y), gW, gVar, vGround.z > 0.5 && gDark < 0.4, gIn);\n" +
          "\tif (gRock >= 1.0) gCol = gFace;\n" +
          "\telse {\n" +
          round("vTile") +
          // the sea's bed is not mixed into the ground on a cliff over it
          "\t\tif (vSkyAt.y > " +
          (SHORE_NEAR * STEP).toFixed(2) +
          ") {\n\t\t\tint own = groundKind(ivec2(floor(vTile)) + ivec2(" +
          ORIGIN_GLSL +
          ".xz));\n" +
          "\t\t\tgK = ivec4(mix(vec4(gK), vec4(own), vec4(equal(gK & 7, ivec4(" +
          BED +
          ")))));\n\t\t}\n" +
          "\t\tivec4 gL = (gK & 7) + " +
          (GROWING_AT - EARTH) +
          " * ((gK & " +
          GROWING +
          ") / " +
          GROWING +
          ");\n\t\tvec4 gM = groundMix(gL, gB4, gS);\n" +
          "\t\tgCol = skinMix(gL * " +
          VARIANTS +
          " + gVar, gM, gUv, gDx, gDy);\n" +
          // lighter and darker over a few tiles, so no tile repeats
          "\t\tgCol *= 0.92 + 0.16 * mix(0.5, 0.6 * gWide.z + 0.4 * gN.x, gFar);\n" +
          "\t\tgCol = mix(gCol, " +
          glsl(FLOOR) +
          ", " +
          UNDER.toFixed(2) +
          " * smoothstep(0.3, 0.7, (vGround.y > 0.5 ? 0.0 : vGround.y) * " +
          (255 / WOOD).toFixed(3) +
          " + (gN.x - 0.5) * 0.5));\n" +
          "\t\tfloat gSnowy = vGround.x * snowCover;\n" +
          // near the water's level: the beach by the height over it -
          // sand, wet sand - then the water
          "\t\tfloat gShore = 9.0, gEdge = 0.004;\n" +
          "\t\tif (vSkyAt.y < " +
          (SHORE_NEAR * STEP).toFixed(2) +
          ") {\n" +
          "\t\tgShore = shoreHigh(gUv, ivec2(" +
          ORIGIN_GLSL +
          ".xz)) + gRag - " +
          SHORE_WATER +
          ";\n" +
          "\t\tgEdge = clamp(fwidth(gShore), 0.004, 0.5);\n" +
          "\t\t}\n" +
          "\t\tif (gShore < 1.0) {\n" +
          "\t\tfloat gSoft = max(" +
          SHORE_SOFT.toFixed(2) +
          ", gEdge);\n" +
          "\t\tfloat gFrost = smoothstep(0.15, 0.35, gSnowy);\n" +
          "\t\tvec3 gSand = skinOf(" +
          BED +
          " * " +
          VARIANTS +
          " + gVar, gUv, gDx, gDy);\n" +
          "\t\tgCol = mix(gCol, mix(gSand, " +
          glsl(FROST) +
          ", gFrost), 1.0 - smoothstep(" +
          (SHORE_SAND - SHORE_WATER).toFixed(2) +
          " - gSoft, " +
          (SHORE_SAND - SHORE_WATER).toFixed(2) +
          " + gSoft, gShore + (gN.y - 0.5) * 0.1));\n" +
          "\t\tgCol = mix(gCol, mix(gSand * vec3(" +
          WET_OF_SAND.join(", ") +
          ")" +
          ", " +
          glsl(WET_FROST) +
          ", gFrost), 1.0 - smoothstep(" +
          (SHORE_WET - SHORE_WATER).toFixed(2) +
          " - gSoft, " +
          (SHORE_WET - SHORE_WATER).toFixed(2) +
          " + gSoft, gShore));\n" +
          "\t\t}\n" +
          "\t\tif (gSnowy > 0.0) {\n" +
          "\t\t\tfloat gUp = vUp;\n\t" +
          LIES +
          "\t\t\tgCol = mix(gCol, skinOf(" +
          SNOW +
          " * " +
          VARIANTS +
          " + gVar, gUv, gDx, gDy), " +
          white("gLies") +
          ");\n" +
          "\t\t}\n" +
          "\t\tgCol = mix(gCol, gFace, gRock);\n" +
          "\t\tif (gShore < 0.0 && vSkyAt.y > " +
          (SHORE_WATER * STEP - 0.004).toFixed(4) +
          " && gDark < 0.01) {\n" +
          "\t\t\tfloat gDeep = -gShore;\n" +
          SEA_COLOUR +
          "\t\t\tgWet = gClear;\n\t\t\tgTilt = gLean;\n" +
          "\t\t\tgCol = mix(gCol, gSea, gWet);\n" +
          "\t\t}\n" +
          "\t}\n" +
          // a mushroom: its hat, and its stalk
          "\tif (vGround.y > 0.998 && vGround.z > 0.77) gCol = mix(vec3(0.55, 0.6, 0.5), vec3(0.1, 0.75, 0.62), smoothstep(0.8, 0.95, vGround.z));\n" +
          "\tdiffuseColor.rgb = gCol;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n" +
          // the water it draws lies level
          "\tnormal = normalize(mix(normal, (viewMatrix * vec4(gTilt.x, 1.0, gTilt.y, 0.0)).xyz, gWet));",
      )
      .replace(
        "#include <lights_fragment_end>",
        // (after the sky's own: sky.js lit) daylight as far as it comes in,
        // the mushrooms' glow, and the lamp of a ground cut open
        "#include <lights_fragment_end>\n" +
          "\tfloat gDay = (1.0 - gDark) * (1.0 - gDark);\n" +
          "\treflectedLight.directDiffuse *= gDay;\n" +
          "\treflectedLight.indirectDiffuse *= max(gDay, 0.05);\n" +
          "\treflectedLight.indirectDiffuse += vec3(0.12, 0.85, 0.7) * gGlow * gGlow * 0.9;\n" +
          "\treflectedLight.indirectDiffuse += caveLamp * gIn * vec3(0.55, 0.47, 0.38) * (0.65 + 0.35 * vUp);",
      )
      .replace(
        "#include <opaque_fragment>",
        // rock cut through, seen from inside
        "#ifdef DOUBLE_SIDED\n\tif (!gl_FrontFacing) outgoingLight = " +
          glsl(CUT_ROCK) +
          ";\n#endif\n#include <opaque_fragment>",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-ground";
  };
}

// the water's: the sea's by the map (its depth, its ice), or, flowing, what
// runs and stands on the land (flow.js): its depth and its run a vertex's.
// The bed shows through it by its alpha
function watered(material, self, flowing) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.groundMap = self.map;
    shader.uniforms.groundSkin = self.skin;
    shader.uniforms.snowCover = self.snow;
    shader.uniforms.gridOn = self.grid;
    shader.uniforms.gridWide = self.gridWide;
    shader.uniforms.gridInk = self.gridInk;
    shader.uniforms.waterTime = self.time;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "varying vec2 vTile;\n" +
          (flowing ? "attribute vec3 flow;\nvarying vec3 vFlow;\n" : "") +
          "void main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n\tvTile = position.xz;" +
          (flowing ? "\n\tvFlow = flow;" : ""),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        MAP_PARS +
          SKIN_PARS +
          WATER_PARS +
          "uniform float gridOn;\nuniform float gridWide;\nuniform vec3 gridInk;\nvarying vec2 vTile;\n" +
          (flowing ? "varying vec3 vFlow;\n" : "") +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        flowing
          ? "\tvec2 gLean;\n" +
              "\tfloat gPx = max(fwidth(vTile.x), fwidth(vTile.y));\n" +
              "\tvec4 gOver = waterOver(vFlow.x, vSkyAt.xz, vFlow.yz, gPx, gLean);\n" +
              "\tdiffuseColor = gOver;\n"
          : noises("vTile") +
              shore("vTile") +
              round("vTile") +
              "\tfloat gDeep = " +
              SHORE_WATER +
              " - gRag - shoreHigh(gUv, ivec2(" +
              ORIGIN_GLSL +
              ".xz));\n" +
              "\tif (gDeep <= 0.0) discard;\n" +
              SEA_COLOUR +
              "\tdiffuseColor = vec4(gSea, gClear);",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n" +
          "\tnormal = normalize((viewMatrix * vec4(gLean.x, 1.0, gLean.y, 0.0)).xyz);",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-water" + (flowing ? "-flow" : "");
  };
}

/**
 * Snow on what is built (a material with view3d/detail's details, lit by
 * sky.js after): by the ground map's snow where it stands, white on what
 * looks up; on a road (its details' period over 1024: buildings.js)
 * packed and grey, drifted over from the open ground beside it.
 */
export function snowed(material, self) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.groundMap = self.map;
    shader.uniforms.snowCover = self.snow;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "varying vec2 vTile;\nvarying float vUp;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n\tvTile = position.xz;\n\tvUp = normal.y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        MAP_PARS +
          "varying vec2 vTile;\nvarying float vUp;\n" +
          "float snowOf(ivec2 t) {\n\treturn groundTile(t).g;\n}\n" +
          "float openBy(ivec2 t) {\n\treturn (groundKind(t) & " +
          ROAD +
          ") == 0 ? 1.0 : 0.0;\n}\n" +
          "void main() {",
      )
      .replace(
        "#include <alphamap_fragment>",
        "\tif (vUp > " +
          SNOW_UP.toFixed(2) +
          ") {\n" +
          "\t\tivec2 sO = ivec2(" +
          ORIGIN_GLSL +
          ".xz);\n" +
          "\t\tvec2 sQ = vTile - 0.5, sF = fract(sQ);\n" +
          "\t\tivec2 sT = ivec2(floor(sQ)) + sO;\n" +
          "\t\tfloat gSnowy = snowCover * mix(mix(snowOf(sT), snowOf(sT + ivec2(1, 0)), sF.x),\n" +
          "\t\t\tmix(snowOf(sT + ivec2(0, 1)), snowOf(sT + ivec2(1, 1)), sF.x), sF.y);\n" +
          "\t\tif (gSnowy > 0.0) {\n" +
          noises("vTile") +
          "\t\t\tfloat gUp = vUp;\n" +
          LIES +
          "\t\t\tif (vDetail.w > 512.0) {\n" +
          "\t\t\t\tivec2 rT = ivec2(floor(vTile)) + sO;\n" +
          "\t\t\t\tvec2 rF = fract(vTile);\n" +
          "\t\t\t\tfloat rBank = max(max(openBy(rT - ivec2(1, 0)) * (1.0 - rF.x / " +
          SNOW_BANK.toFixed(2) +
          "), openBy(rT + ivec2(1, 0)) * (1.0 - (1.0 - rF.x) / " +
          SNOW_BANK.toFixed(2) +
          ")),\n" +
          "\t\t\t\t\tmax(openBy(rT - ivec2(0, 1)) * (1.0 - rF.y / " +
          SNOW_BANK.toFixed(2) +
          "), openBy(rT + ivec2(0, 1)) * (1.0 - (1.0 - rF.y) / " +
          SNOW_BANK.toFixed(2) +
          ")));\n" +
          "\t\t\t\trBank = clamp(rBank, 0.0, 1.0) * (0.5 + 0.5 * gN.w);\n" +
          "\t\t\t\tgLies *= 0.85;\n" +
          "\t\t\t\tdiffuseColor.rgb = mix(diffuseColor.rgb, " +
          glsl(SNOW_PACKED, false) +
          ", " +
          white("gLies") +
          " *\n\t\t\t\t\tclamp(0.25 + 0.5 * gSnowy + 0.4 * (gN.z - 0.5) + 0.3 * rBank, 0.0, 0.9));\n" +
          "\t\t\t\tdiffuseColor.rgb = mix(diffuseColor.rgb, " +
          glsl(SNOW_COLOR, false) +
          ", smoothstep(-0.075, 0.075, rBank - (1.15 - 0.6 * gSnowy)));\n" +
          "\t\t\t} else diffuseColor.rgb = mix(diffuseColor.rgb, " +
          glsl(SNOW_COLOR, false) +
          ", " +
          white("gLies") +
          ");\n" +
          "\t\t}\n" +
          "\t}\n" +
          "#include <alphamap_fragment>",
      );
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "view3d-snowed";
  };
}

/**
 * @param core {Object} the world (core/logic Logic): its terrain is read
 */
export default function Ground(core) {
  this.core = core;
  // what every tile near is (MAP), for the shaders
  this.kinds = new Uint8Array(MAP * MAP * 4);
  this.texture = new DataTexture(
    this.kinds,
    MAP,
    MAP,
    RGBAFormat,
    UnsignedByteType,
  );
  this.texture.magFilter = this.texture.minFilter = NearestFilter;
  this.texture.generateMipmaps = false;
  this.texture.needsUpdate = true;
  this.map = { value: this.texture };
  // the water's clock, seconds (view3d.js frame)
  this.time = { value: 0 };
  // every kind's painted surface (SKINS)
  this.skins = skins();
  this.skin = { value: this.skins };
  // how much of the climate's snow lies now, 0..1 (the weather's, in time)
  this.snow = { value: 1 };
  // the grid: 1 shown (the view's setGrid), and its line's width, tiles
  // (view/grid.js wide, by the view's nearest zoom)
  this.grid = { value: 0 };
  this.gridWide = { value: 0.05 };
  // its colour: blackish by day, pale by night (view/grid.js ink)
  this.gridInk = { value: new Vector3(0.05, 0.06, 0.07) };
  // the height the ground is cut open at, or null (setCut); and a lamp in
  // the caves then, to see them by
  this.cut = null;
  this.lamp = { value: 0 };
  this.material = new MeshLambertMaterial();
  grounded(this.material, this);
  this.batch = new ChunkBatch(this.material, { receiveShadow: true });
  this.group = this.batch.group;
  // the sea and lakes: a flat surface at the water's level, a chunk a mesh
  this.waterMaterial = new MeshLambertMaterial();
  // the bed seen through it (watered)
  this.waterMaterial.transparent = true;
  this.waterMaterial.depthWrite = false;
  watered(this.waterMaterial, this, false);
  // the water that runs (flow.js): its own depth, over the sea's
  this.flowMaterial = this.waterMaterial.clone();
  this.flowMaterial.side = DoubleSide;
  watered(this.flowMaterial, this, true);
  this.water = new ChunkBatch(this.waterMaterial, { receiveShadow: true });
  this.group.add(this.water.group);
  this.state = new Uint8Array(ACROSS * ACROSS);
  // the chunks wanted now, nearest the point looked at first
  this.wanted = new Int32Array(256);
  this.was = new Int32Array(256);
  // the chunks within reach and out of sight (want), asked of the worker
  // ahead of a turn; and how high each chunk ever meshed reaches
  this.ahead = new Int32Array(256);
  this.aheadOrder = new Float64Array(256);
  this.aheadCount = 0;
  this.spans = new Map();
  this.order = new Float64Array(256);
  this.count = 0;
  // the chunks meshed (keys), for letting go of what is no longer wanted
  this.meshed = new Int32Array(256);
  this.meshedCount = 0;
  // the world as made, on a worker (remote.js): untouched chunks come
  // from it; null: every chunk is meshed here
  this.remote = remote();
  // the tile box of what is wanted: x0, y0, x1, y1
  this.box = new Float64Array(4);
  // chunks put up; of them meshed on this thread, and come back from
  // what the worker's were kept (no ask)
  this.builds = 0;
  this.here = 0;
  this.hits = 0;
  // stand-ins put up, in all and this update
  this.roughs = 0;
  this.stood = 0;
  this.standFor = STAND_MS;
  this.updated = 0;
  // the last chunk meshed: its vertices and bytes, for tests and counts
  // the tiles drawn as earth: how (their texels' LAND), and when they were
  // last looked over (regrown)
  this.earth = new Map();
  this.looked = 0;
  this.last = { vertices: 0, tops: 0, triangles: 0, bytes: 0 };
}

// SKINS painted into one array texture, a layer a kind's variant, with
// its mipmaps: far away a kind is its mean colour, nothing shimmers
function skins() {
  var layers = SKINS.length * VARIANTS,
    data = new Uint8Array(SKIN * SKIN * 4 * layers),
    n = SKIN * SKIN;

  SKINS.forEach(function (skin, k) {
    for (var v = 0; v < VARIANTS; v++) {
      var px = swatch(skin[0], SKIN, v),
        to = skin[1],
        i,
        c;

      if (to) {
        // another kind's surface, brought to this one's colour
        var mean = [0, 0, 0];

        for (i = 0; i < n; i++)
          for (c = 0; c < 3; c++) mean[c] += px[i * 4 + c] / n;
        // and to less contrast (skin[2] of its own), where 2D had a tone
        var k2 = skin[2] === undefined ? 1 : skin[2];

        for (i = 0; i < n; i++)
          for (c = 0; c < 3; c++)
            px[i * 4 + c] =
              to[c] * (1 + (k2 * (px[i * 4 + c] - mean[c])) / mean[c]);
      }
      data.set(px, (k * VARIANTS + v) * n * 4);
    }
  });

  var t = new DataArrayTexture(data, SKIN, SKIN, layers);

  t.format = RGBAFormat;
  t.type = UnsignedByteType;
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = NearestFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 1;
  t.needsUpdate = true;

  return t;
}

/**
 * Chunk key's ground put up from data (chunkmesh.js chunkOf: the page's
 * own or the worker's): its mesh, the water's, its texels into the map.
 */
// the ground's shadow map (castmap.js: the one camera that is not the
// eye's) is drawn a chunk's ground without its skirt
function unskirted(renderer, scene, camera, geometry) {
  if (camera.isOrthographicCamera)
    geometry.setDrawRange(0, this.userData.drawn);
}

// how much of a chunk's ground is drawn
function show(self, mesh) {
  mesh.userData.shown = self.cut === null ? mesh.userData.seen : Infinity;
  mesh.geometry.setDrawRange(0, mesh.userData.shown);
}

/**
 * The ground cut open at a height, tiles: the caves under it drawn, and the
 * rock cut through dark (its faces seen from inside); null: whole again.
 * What cuts everything there is the view's (view3d setCut).
 */
Ground.prototype.setCut = function (h) {
  var self = this,
    was = this.cut;

  this.cut = h;
  this.lamp.value = h === null ? 0 : 1;
  if ((was === null) === (h === null)) return;
  this.material.side = h === null ? FrontSide : DoubleSide;
  this.material.needsUpdate = true;
  this.batch.meshes.forEach(function (mesh) {
    show(self, mesh);
  });
};

function whole(renderer, scene, camera, geometry) {
  if (camera.isOrthographicCamera)
    geometry.setDrawRange(0, this.userData.shown);
}

function apply(self, key, data, rough) {
  var cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    x0 = cx * CHUNK - 1,
    y0 = cy * CHUNK - 1,
    kinds = self.kinds,
    texels = data.texels,
    g = data.ground,
    i,
    j;

  for (j = 0; j < TEXELS; j++) {
    var y = y0 + j;

    if (y < 0 || y > 0xffff) continue;

    var row = (y & (MAP - 1)) * MAP;

    for (i = 0; i < TEXELS; i++) {
      var o = (j * TEXELS + i) * 4,
        what = texels[o + 3];

      if (what === 0) continue;

      var k = (row + ((x0 + i) & (MAP - 1))) * 4;

      if (what === TILE) {
        kinds[k] = texels[o];
        kinds[k + 1] = texels[o + 1];
        if ((texels[o] & 7) === EARTH)
          self.earth.set(Terrain.convertToIndex(x0 + i, y), texels[o] & LAND);
      }
      kinds[k + 2] = texels[o + 2];
    }
    // the row's texels go up: one run, or two where it wraps
    rowUp(self.texture, x0, y);
  }

  self.last.vertices = g.vertices;
  self.last.tops = g.tops;
  self.last.triangles = g.triangles;
  self.last.bytes = bytesOf(g);
  var mesh = self.batch.set(key, g, cx * CHUNK, 0, cy * CHUNK),
    box = mesh.geometry.boundingBox;

  // a chunk with walls casts into the ground's own shadow map (castmap.js),
  // tops and walls without the skirt: a cliff's own shadow, exact where a
  // field by tile is not. Ground with no wall is the field's alone
  if (g.walled > 0) mesh.layers.enable(CAST_LAYER);
  else mesh.layers.disable(CAST_LAYER);
  mesh.userData.drawn = g.walls + g.walled;
  // what no day comes to, only when the ground is cut open (setCut)
  mesh.userData.seen = g.seen === undefined ? Infinity : g.seen;
  show(self, mesh);
  mesh.onBeforeRender = unskirted;
  mesh.onAfterRender = whole;

  if (self.spans.size > SPANS) self.spans.clear();
  self.spans.set(key, [box.min.y, box.max.y]);
  if (data.water !== null)
    self.water.set(key, data.water, cx * CHUNK, 0, cy * CHUNK);
  else self.water.remove(key);
  if (!rough) self.builds++;
}

/** Chunk key's ground meshed now, on this thread, into the batch. */
Ground.prototype.mesh = function (key) {
  apply(this, key, chunkOf(this.core, key));
  this.here++;
};

// row y of a chunk's texels from x0 marked to go up to the GPU
function rowUp(texture, x0, y) {
  var a = Math.max(0, x0) & (MAP - 1),
    n = Math.min(TEXELS, MAP - a),
    row = (y & (MAP - 1)) * MAP;

  texture.addUpdateRange((row + a) * 4, n * 4);
  if (n < TEXELS) texture.addUpdateRange(row * 4, (TEXELS - n) * 4);
  texture.needsUpdate = true;
}

function push(self, key, d) {
  if (self.count === self.wanted.length) {
    var w = new Int32Array(self.count * 2),
      o = new Float64Array(self.count * 2);

    w.set(self.wanted);
    o.set(self.order);
    self.wanted = w;
    self.order = o;
  }
  self.wanted[self.count] = key;
  self.order[self.count] = d;
  self.count++;
}

// the wanted list sorted nearest first (insertion sort: a few hundred)
function sort(self) {
  var w = self.wanted,
    o = self.order;

  for (var i = 1; i < self.count; i++) {
    var k = w[i],
      d = o[i],
      j = i - 1;

    for (; j >= 0 && o[j] > d; j--) {
      w[j + 1] = w[j];
      o[j + 1] = o[j];
    }
    w[j + 1] = k;
    o[j + 1] = d;
  }
}

/**
 * The chunks the camera sees up to full fog: within `reach` tiles of the
 * eye along the ground (nothing nearer than that is fogged out, whatever
 * its height) and inside camera's frustum. tx, ty the point looked at.
 */
Ground.prototype.want = function (camera, ex, ey, reach, tx, ty) {
  var state = this.state,
    c0x = Math.max(0, Math.floor((ex - reach) / CHUNK)),
    c0y = Math.max(0, Math.floor((ey - reach) / CHUNK)),
    c1x = Math.min(ACROSS - 1, Math.floor((ex + reach) / CHUNK)),
    c1y = Math.min(ACROSS - 1, Math.floor((ey + reach) / CHUNK)),
    box = this.box,
    cx,
    cy,
    i;

  // what was wanted, to forget what of it is neither wanted nor meshed
  var was = this.was,
    wasCount = this.count;

  if (was.length < wasCount)
    was = this.was = new Int32Array(this.wanted.length);
  was.set(this.wanted.subarray(0, wasCount));
  for (i = 0; i < wasCount; i++) state[was[i]] &= ~WANTED;
  this.count = 0;
  this.aheadCount = 0;

  camera.updateMatrixWorld();
  // the frustum in the world's own axes, as the chunks' boxes are (space.js)
  M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  M.multiply(MIRROR);
  FRUSTUM.setFromProjectionMatrix(M);
  box[0] = box[1] = Infinity;
  box[2] = box[3] = -Infinity;

  for (cy = c0y; cy <= c1y; cy++)
    for (cx = c0x; cx <= c1x; cx++) {
      var x0 = cx * CHUNK,
        y0 = cy * CHUNK,
        x1 = x0 + CHUNK,
        y1 = y0 + CHUNK,
        nx = Math.max(x0 - ex, 0, ex - x1),
        ny = Math.max(y0 - ey, 0, ey - y1);

      if (nx * nx + ny * ny > reach * reach) continue;

      // how high it reaches: as last meshed, if it ever was - else a
      // chunk in sight by the guess and out of it by its own box would
      // come and go, frame after frame
      var key = cy * ACROSS + cx,
        span = this.spans.get(key);

      if (span !== undefined) {
        BOX.min.set(x0, span[0], y0);
        BOX.max.set(x1, span[1], y1);
      } else {
        BOX.min.set(x0, LOW * STEP, y0);
        BOX.max.set(x1, HIGH * STEP, y1);
      }

      var mx = Math.max(x0 - tx, 0, tx - x1),
        my = Math.max(y0 - ty, 0, ty - y1);

      if (!FRUSTUM.intersectsBox(BOX)) {
        // out of sight but within reach: a turn of the camera away
        if (this.aheadCount < this.ahead.length) {
          this.ahead[this.aheadCount] = key;
          this.aheadOrder[this.aheadCount++] = mx * mx + my * my;
        }
        continue;
      }

      state[key] |= WANTED;
      push(this, key, mx * mx + my * my);
      if (x0 < box[0]) box[0] = x0;
      if (y0 < box[1]) box[1] = y0;
      if (x1 > box[2]) box[2] = x1;
      if (y1 > box[3]) box[3] = y1;
    }

  sort(this);
  for (i = 0; i < wasCount; i++)
    if (!(state[was[i]] & (WANTED | MESHED))) state[was[i]] = 0;
  if (this.count === 0) box[0] = box[1] = box[2] = box[3] = 0;
};

/**
 * Meshes what is wanted and not meshed, or stale, nearest first (a few an
 * update), and lets go of what is no longer wanted. Whether it changed
 * anything drawn.
 */
Ground.prototype.update = function () {
  var state = this.state,
    changed = false,
    built = 0,
    applied = 0,
    start = performance.now(),
    i,
    n;

  if (start - this.looked > REGROWN_EVERY) {
    this.looked = start;
    regrown(this);
  }

  // let go of what is meshed and no longer wanted
  for (i = 0, n = 0; i < this.meshedCount; i++) {
    var m = this.meshed[i];

    if (state[m] & WANTED) this.meshed[n++] = m;
    else {
      this.batch.remove(m);
      this.water.remove(m);
      state[m] = 0;
      changed = true;
    }
  }
  this.meshedCount = n;

  var far = this.remote,
    looks = 0;

  this.stood = 0;
  this.standFor = Math.max(
    STAND_MS,
    Math.min(STAND_MOST, STAND_SHARE * (start - this.updated)),
  );
  this.updated = start;

  for (i = 0; i < this.count; i++) {
    var key = this.wanted[i],
      s = state[key];

    if (s & MESHED && !(s & STALE)) continue;
    if (far === null) {
      if (built >= BUILDS || performance.now() - start > BUILD_MS) break;
      this.mesh(key);
      built++;
    } else {
      if (!(s & KNOWN)) {
        if (looks++ >= LOOKS) {
          if (stand(this, key, start)) changed = true;
          continue;
        }
        s = state[key] |= KNOWN | (touched(this.core, key) ? TOUCHED : 0);
      }
      if (s & TOUCHED) {
        // the player's: meshed here, once the ground under it is here
        if (!far.grounded(key)) {
          far.ask(BLOCKS, key, i);
          if (stand(this, key, start)) changed = true;
          continue;
        }
        // one a frame, and in a frame that took none from the worker
        if (built >= HERE || applied > 0) {
          if (stand(this, key, start)) changed = true;
          continue;
        }
        this.mesh(key);
        built++;
      } else {
        var data = far.get(GROUND, key);

        if (data === undefined) {
          far.ask(GROUND, key, i);
          state[key] |= ASKED;
          if (stand(this, key, start)) changed = true;
          continue;
        }
        if (!far.grounded(key)) {
          far.ask(BLOCKS, key, i);
          if (stand(this, key, start)) changed = true;
          continue;
        }
        // none in a frame that meshed one here: that one took its time
        // (one at least: stand-ins before it took the time on a fast pan)
        if (
          built > 0 ||
          (applied > 0 && performance.now() - start > APPLY_MS)
        ) {
          // with nothing to show yet, the ground itself in a stand-in's
          // place and time: it is here, and costs no more to put up
          if (
            s & MESHED ||
            (this.stood >= STANDS && performance.now() - start > this.standFor)
          )
            continue;
          this.stood++;
        }
        apply(this, key, data);
        applied++;
        if (!(s & (ASKED | ROUGH))) this.hits++;
      }
    }
    changed = true;
    if (!(s & MESHED)) {
      if (this.meshedCount === this.meshed.length) {
        var more = new Int32Array(this.meshedCount * 2);

        more.set(this.meshed);
        this.meshed = more;
      }
      this.meshed[this.meshedCount++] = key;
    }
    state[key] = (state[key] & (KNOWN | TOUCHED)) | WANTED | MESHED;
  }

  // and what a turn of the camera would bring into sight, ahead of it
  if (far !== null)
    for (i = 0; i < this.aheadCount; i++) {
      key = this.ahead[i];
      if (far.get(GROUND, key) === undefined)
        far.ask(GROUND, key, AHEAD + this.aheadOrder[i]);
      else if (!far.grounded(key))
        far.ask(BLOCKS, key, AHEAD + this.aheadOrder[i]);
    }

  return changed;
};

// Chunk key, wanted and with no ground to show yet, put up as its
// stand-in (chunkmesh roughOf) while the update has the time: never a
// hole where the ground has not come. Whether it was.
function stand(self, key, start) {
  var s = self.state[key];

  if (s & MESHED) return false;
  if (self.stood >= STANDS && performance.now() - start > self.standFor)
    return false;
  self.stood++;
  apply(self, key, roughOf(self.core, key), true);
  self.roughs++;
  if (self.meshedCount === self.meshed.length) {
    var more = new Int32Array(self.meshedCount * 2);

    more.set(self.meshed);
    self.meshed = more;
  }
  self.meshed[self.meshedCount++] = key;
  self.state[key] = s | MESHED | STALE | ROUGH;

  return true;
}

/**
 * 0..1: the chunks wanted that have something to show, a stand-in or
 * the ground - under 1, there is a hole in the view.
 */
Ground.prototype.covered = function () {
  if (this.count === 0) return 0;

  var done = 0;

  for (var i = 0; i < this.count; i++)
    if (this.state[this.wanted[i]] & MESHED) done++;

  return done / this.count;
};

/** 0..1: the chunks wanted that are meshed as the world is now. */
Ground.prototype.progress = function () {
  if (this.count === 0) return 0;

  var done = 0;

  for (var i = 0; i < this.count; i++)
    if ((this.state[this.wanted[i]] & (MESHED | STALE)) === MESHED) done++;

  return done / this.count;
};

/** Whether chunk key is wanted now. */
Ground.prototype.isWanted = function (key) {
  return (this.state[key] & WANTED) !== 0;
};

/** Whether tile's chunk is meshed. */
Ground.prototype.shows = function (tile) {
  var key =
    (((tile >>> 16) / CHUNK) | 0) * ACROSS + (((tile & 0xffff) / CHUNK) | 0);

  return (this.state[key] & MESHED) !== 0;
};

// the chunk of tile x, y is no longer as the world made it (update)
function touch(self, x, y) {
  x = Math.max(0, Math.min(0xffff, x));
  y = Math.max(0, Math.min(0xffff, y));

  var key = ((y / CHUNK) | 0) * ACROSS + ((x / CHUNK) | 0);

  if (self.state[key] !== 0) self.state[key] |= KNOWN | TOUCHED;
}

/**
 * Whether the player touched chunk key (a wanted one), so that it is this
 * thread's to mesh - looked up the first time it is asked.
 */
Ground.prototype.touched = function (key) {
  var s = this.state[key];

  if (!(s & KNOWN))
    s = this.state[key] |= KNOWN | (touched(this.core, key) ? TOUCHED : 0);

  return (s & TOUCHED) !== 0;
};

function stale(self, x, y) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return;

  var key = ((y / CHUNK) | 0) * ACROSS + ((x / CHUNK) | 0);

  if (self.state[key] & MESHED) self.state[key] |= STALE;
}

// the grass grows back by the clock, nobody tells of it: the earth drawn
// looked over, a chunk with a tile no longer as drawn stale (2D's Regrowth)
function regrown(self) {
  self.earth.forEach(function (drawn, tile) {
    var x = tile & 0xffff,
      y = tile >>> 16,
      s = self.state[((y / CHUNK) | 0) * ACROSS + ((x / CHUNK) | 0)];

    if (!(s & MESHED)) self.earth.delete(tile);
    else if (
      earthOf(
        self.core.terrain,
        tile,
        x,
        y,
        Climate.groundAt(x, y) === "grass",
      ) !== drawn
    ) {
      // (what it is meshed as says it again)
      self.earth.delete(tile);
      stale(self, x, y);
    }
  });
}

/**
 * The Feed's rows read: chunks whose ground changed marked stale, and the
 * neighbours across an edge or a corner (their walls and normals read
 * this tile's corners).
 */
Ground.prototype.read = function (feed) {
  var any = false;

  for (var i = 0; i < feed.count; i++) {
    var kind = feed.kinds[i],
      t = feed.tiles[i],
      x = t & 0xffff,
      y = t >>> 16;

    // the chunks that read this tile are the player's from now on
    touch(this, x - REACH, y - REACH);
    touch(this, x + REACH, y - REACH);
    touch(this, x - REACH, y + REACH);
    touch(this, x + REACH, y + REACH);
    // a tree gone or built over: the wood's floor under it too
    if (kind === CHANGE.SCENERY || kind === CHANGE.BUILDING) {
      stale(this, x, y);
      any = true;
    }
    // (the ground meets what is built at its corners: solidmesh)
    if (kind !== CHANGE.GROUND && kind !== CHANGE.BUILDING) continue;

    stale(this, x, y);
    stale(this, x - 1, y);
    stale(this, x + 1, y);
    stale(this, x, y - 1);
    stale(this, x, y + 1);
    // a corner's normal is the four tiles' round it
    stale(this, x - 1, y - 1);
    stale(this, x + 1, y - 1);
    stale(this, x - 1, y + 1);
    stale(this, x + 1, y + 1);
    // what is built may be two tiles long
    if (kind === CHANGE.BUILDING) {
      stale(this, x + 2, y);
      stale(this, x, y + 2);
      stale(this, x + 2, y + 2);
    }
    any = true;
  }

  return any;
};

/** All of it to be meshed again (view3d setCliffs); shown till then. */
Ground.prototype.renew = function () {
  if (this.remote !== null) this.remote.sloped();
  for (var i = 0; i < this.meshedCount; i++)
    this.state[this.meshed[i]] |= STALE;
};

Ground.prototype.dispose = function () {
  this.batch.dispose();
  this.water.dispose();
  this.material.dispose();
  this.waterMaterial.dispose();
  this.texture.dispose();
  this.skins.dispose();
  this.state.fill(0);
  this.count = this.meshedCount = 0;
};
