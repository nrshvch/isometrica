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
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Frustum,
  Matrix4,
  MeshLambertMaterial,
  NearestFilter,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { ChunkBatch } from "engine-three";
import { ground, writer, reset, finish, addQuad, bytesOf } from "shared/mesh";
import Terrain from "../core/terrain";
import Climate from "../core/climate";
import { rockOf } from "../shared/gen/slopes";
import { swatch } from "../shared/gen/terrain";
import BuildingClassCode from "../data/classcode";
import { CHANGE } from "../view/contract";
import { linear } from "./sky";

// tiles a chunk a side (go3d/knowledge/threejs.md: ground and buildings on
// one grid); a step of height in tiles (city-data.md, Units)
export var CHUNK = 48,
  STEP = 0.25;

// chunks across the world (65536 tiles)
var ACROSS = Math.ceil(65536 / CHUNK),
  // a chunk's corners and colours with a tile's margin round it, so walls
  // and normals on its edges see the neighbours (shared/mesh ground)
  SIDE = CHUNK + 2,
  // how high a chunk not yet meshed may reach, steps: its box for the
  // frustum test until its own is known
  LOW = -64,
  HIGH = 400,
  // what one update may mesh at most, chunks and ms
  BUILDS = 6,
  BUILD_MS = 12;

// state a chunk: wanted, meshed (its mesh up), stale (the world changed it)
var WANTED = 1,
  MESHED = 2,
  STALE = 4;

// the map: tiles a side (a power of two, over twice the view's reach, so
// no two tiles drawn share a texel), a texel a tile at (x, y) & MAP - 1:
// r the land's kind (LAND, 3 bits), a road on it (ROAD), the water's kind
// (from bit 4); g how much snow lies (core/climate snowAt); b the height
// of the tile's grid point over the sea (HIGH_SCALE)
var MAP = 1024,
  ROAD = 8;

// what a road's vertices have over their details' period (buildings.js)
export var ROAD_PERIOD = 1024;

// the kinds of land in the map's order (their surfaces: SKINS), and the
// water's: the shallows, deep water, ice
var GRASS = 0,
  SNOW = 3,
  ROCK = 4,
  BED = 5,
  EARTH = 6,
  SANDROCK = 7,
  KIND = { grass: GRASS, savannah: 1, sand_dunes: 2, snow: SNOW },
  DEEP = 1,
  ICE = 2;

// a shore (2D's SHORE, steps over the sea): how high the water comes, the
// wet sand, the sand; how far noise moves the lines; how soft they are
var SHORE_WATER = 0.3,
  SHORE_WET = 0.42,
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

// the grid (2D's components/terraingridrenderer): black at this much over
// every tile's edges, two pixels wide - and this much more while a tool
// is up; gone where a tile is under GRID_FAR pixels, whole from
// GRID_NEAR; GRID_WIDE of a tile wide (two pixels at most, one at least)
var GRID = 0.14,
  GRID_TOOL = 0.16,
  GRID_WIDE = 0.05,
  GRID_NEAR = 8,
  GRID_FAR = 4;

// the last of the shallows (2D's paintShore): this colour mixed in this
// much, to this deep, steps
var SHALLOWS = [120, 176, 196],
  // ground this many steps over the sea and higher is no shore: not read
  SHORE_NEAR = 4,
  SHALLOWS_MIX = 0.3,
  SHALLOWS_DEEP = 0.16,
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
  ];

// the map's b: a grid point's height over the sea, steps, from
// -HIGH_UNDER, HIGH_SCALE to a step
var HIGH_SCALE = 8,
  HIGH_UNDER = 4;

// the water's level in steps (2D draws it flat, and up a shore to
// SHORE_WATER of a step)
var SEA = 0,
  LIFT = SHORE_WATER * STEP;

var CORNERS = [0, 0, 0, 0],
  BOX = new Box3(),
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
// (n.x, n.y) and an eighth (n.z, n.w) - 2D's patches; px tiles a pixel,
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
    "\tvec4 gN = vec4(skyNoise(gW * 2.0, 8192u), skyNoise(gW * 2.0 + 31.7, 8192u),\n" +
    "\t\tskyNoise(gW * 8.0, 32768u), skyNoise(gW * 8.0 + 17.3, 32768u));\n" +
    "\tgN = mix(vec4(0.5), gN, gNear);\n" +
    // and cells of two tiles, to bend a line between kinds off the tiles
    "\tfloat gFar = 1.0 - smoothstep(0.5, 1.5, gPx);\n" +
    "\tvec2 gBend = mix(vec2(0.5), vec2(skyNoise(gW * 0.5 + 7.3, 2048u), skyNoise(gW * 0.5 + 91.1, 2048u)), gFar);\n"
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
    " + (gBend - 0.5) * 0.7 + (gN.xy - 0.5) * 0.4 + (gN.zw - 0.5) * 0.16 - 0.5;\n" +
    "\tivec2 gT = ivec2(floor(gQ)) + ivec2(modelMatrix[3].xz);\n" +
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

// GLSL: the grid over a fragment's finished colour, by its tile place: a
// line GRID_WIDE of a tile wide but no wider than two pixels nor thinner
// than one, fading out as the tiles get small
function grid(at) {
  return (
    "\tvec2 gridW = max(fwidth(" +
    at +
    "), vec2(1e-6));\n" +
    "\tvec2 gridH = clamp(" +
    (GRID_WIDE / 2).toFixed(3) +
    " / gridW, 0.5, 1.0);\n" +
    "\tvec2 gridL = (1.0 - smoothstep(gridH - 0.5, gridH + 0.5, abs(fract(" +
    at +
    " + 0.5) - 0.5) / gridW)) *\n" +
    "\t\t(1.0 - smoothstep(" +
    (1 / GRID_NEAR).toFixed(3) +
    ", " +
    (1 / GRID_FAR).toFixed(3) +
    ", gridW));\n" +
    "\tgl_FragColor.rgb *= 1.0 - (" +
    GRID.toFixed(2) +
    " + " +
    GRID_TOOL.toFixed(2) +
    " * gridOn) * max(gridL.x, gridL.y) * gridShown;\n"
  );
}

/** GLSL for sky.js lit's `over`: the grid on the ground, and on the water. */
export var GRID_OVER = {
  ground: "\tfloat gridShown = 1.0 - vGround.w;\n" + grid("vTile"),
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
  // b), no higher than a beach cares about; and between the four points
  // round `at` (a chunk's tiles, its corner o) eased from one to the
  // next: level at every point, so a waterline bends round them - a pool
  // at one low point is round - and a channel a tile wide stays water,
  // along the tiles or corner to corner
  "float groundHigh(ivec2 t) {",
  "\treturn min(groundTile(t).b * " +
    (255 / HIGH_SCALE).toFixed(4) +
    " - " +
    HIGH_UNDER.toFixed(1) +
    ", 4.0);",
  "}",
  "float shoreHigh(vec2 at, ivec2 o) {",
  "\tvec2 n = floor(at), f = at - n, e = f * f * (3.0 - 2.0 * f);",
  "\tivec2 t = ivec2(n) + o;",
  "\tfloat a = groundHigh(t), b = groundHigh(t + ivec2(1, 0)),",
  "\t\tc = groundHigh(t + ivec2(0, 1)), d = groundHigh(t + ivec2(1, 1));",
  "\tfloat h = mix(mix(a, b, e.x), mix(c, d, e.x), e.y);",
  // two low points corner to corner: a channel between them, not two pools
  "\treturn min(h, min(max(a, d) + 2.0 * abs(f.x - f.y), max(b, c) + 2.0 * abs(f.x + f.y - 1.0)));",
  "}",
  "",
].join("\n");

// GLSL: where the water's edge is at a fragment (after noises and round):
// gShore the ground's height over the water's level there, steps, ragged
// (2D's SHORE.ragged), under 0 in the water; gUv, gDx, gDy, gVar for the
// skins
function shore(at) {
  return [
    "\tvec2 gUv = " + at + ", gDx = dFdx(gUv), gDy = dFdy(gUv);",
    "\tint gVar = int(skyHashU(uvec3(uvec2(ivec2(floor(gUv)) + ivec2(modelMatrix[3].xz)), 7u)) & " +
      (VARIANTS - 1) +
      "u);",
    "\tfloat gRag = (gN.x - 0.5) * " +
      (SHORE_RAGGED * 2).toFixed(2) +
      " + (gN.z - 0.5) * 0.08 + (gBend.x - 0.5) * 0.16;",
    "",
  ].join("\n");
}

// GLSL: the water at a fragment gDeep steps deep (after round and shore):
// gSea its colour - shallow, deep or ice by the map, lighter in the last
// of the shallows (2D's paintShore), snow lying on the ice
var SEA_COLOUR = [
  "\tivec4 gWl = min(gK >> 4, ivec4(2));",
  "\tvec4 gWm = groundMix(gWl, gB4, gS);",
  "\tvec3 gSea = skinMix((gWl + " +
    WATER_AT +
    ") * " +
    VARIANTS +
    " + gVar, gWm, gUv, gDx, gDy);",
  "\tfloat gIce = dot(gWm, vec4(equal(gWl, ivec4(" + ICE + "))));",
  // a swell's lighter and darker
  "\tgSea *= 0.92 + 0.16 * mix(0.5, 0.6 * skyNoise(gW * 0.5, 2048u) + 0.4 * gN.y, gFar);",
  "\tgSea = mix(gSea, " +
    glsl(SHALLOWS) +
    ", " +
    SHALLOWS_MIX.toFixed(2) +
    " * (1.0 - gIce) * (1.0 - smoothstep(0.0, " +
    SHALLOWS_DEEP.toFixed(2) +
    ", gDeep + (gN.w - 0.5) * 0.08)));",
  "\tfloat gIced = groundTile(gT).g * snowCover * gIce;",
  "\tif (gIced > 0.0) {",
  "\t\tfloat gSnowy = gIced, gUp = 1.0;",
  "\t" + LIES.trim(),
  "\t\tgSea = mix(gSea, " +
    glsl(SNOW_COLOR, false) +
    ", 0.8 * " +
    white("gLies") +
    ");",
  "\t}",
  "",
].join("\n");

// the ground's own shader: what a fragment's ground is, in place of a
// colour a vertex. A vertex carries (as its colour) the snow there, how
// much of a wood's floor and whether the land is dry; a wall is known by
// its level normal. Under the water's ragged line it draws the water
// itself, level, so the line is not where the mesh happens to cut it
function grounded(material, self) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.groundMap = self.map;
    shader.uniforms.groundSkin = self.skin;
    shader.uniforms.snowCover = self.snow;
    shader.uniforms.gridOn = self.grid;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec3 color;\nvarying vec4 vGround;\nvarying vec2 vTile;\nvarying float vUp;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n\tvGround = vec4(color.rgb, step(normal.y, 0.001));\n" +
          "\tvTile = position.xz;\n\tvUp = normal.y;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        MAP_PARS +
          SKIN_PARS +
          "uniform float gridOn;\nvarying vec4 vGround;\nvarying vec2 vTile;\nvarying float vUp;\n" +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        noises("vTile") +
          shore("vTile") +
          "\tvec3 gCol;\n\tfloat gWet = 0.0;\n" +
          "\tif (vGround.w > 0.5) {\n" +
          // a wall: bare rock, in courses
          "\t\tgCol = skinOf((vGround.z > 0.5 ? " +
          SANDROCK +
          " : " +
          ROCK +
          ") * " +
          VARIANTS +
          " + gVar, vec2(gUv.x + gUv.y, vSkyAt.y * 2.0), gDx + gDy, vec2(0.0, 2.0 * dFdy(vSkyAt.y)))" +
          " * (0.86 + 0.28 * skyNoise(vec2((gW.x + gW.y) * 1.5, vSkyAt.y * 6.0), 8192u));\n" +
          "\t} else {\n" +
          round("vTile") +
          "\t\tivec4 gL = gK & 7;\n\t\tvec4 gM = groundMix(gL, gB4, gS);\n" +
          "\t\tgCol = skinMix(gL * " +
          VARIANTS +
          " + gVar, gM, gUv, gDx, gDy);\n" +
          // lighter and darker over a few tiles, so no tile repeats
          "\t\tgCol *= 0.92 + 0.16 * mix(0.5, 0.6 * skyNoise(gW * 0.5, 2048u) + 0.4 * gN.x, gFar);\n" +
          "\t\tgCol = mix(gCol, " +
          glsl(FLOOR) +
          ", " +
          UNDER.toFixed(2) +
          " * smoothstep(0.3, 0.7, vGround.y + (gN.x - 0.5) * 0.5));\n" +
          "\t\tfloat gSnowy = vGround.x * snowCover;\n" +
          // near the water's level: the beach by the height over it -
          // sand, wet sand - then the water
          "\t\tfloat gShore = 9.0, gEdge = 0.004;\n" +
          "\t\tif (vSkyAt.y < " +
          (SHORE_NEAR * STEP).toFixed(2) +
          ") {\n" +
          "\t\tgShore = shoreHigh(gUv, ivec2(modelMatrix[3].xz)) + gRag - " +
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
          "\t\tif (gShore < gEdge) {\n" +
          "\t\t\tfloat gDeep = -gShore;\n" +
          SEA_COLOUR +
          "\t\t\tgWet = 1.0 - smoothstep(-gEdge, gEdge, gShore);\n" +
          "\t\t\tgCol = mix(gCol, gSea, gWet);\n" +
          "\t\t}\n" +
          "\t}\n" +
          "\tdiffuseColor.rgb = gCol;",
      )
      .replace(
        "#include <normal_fragment_maps>",
        "#include <normal_fragment_maps>\n" +
          // the water it draws lies level
          "\tnormal = normalize(mix(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, gWet));",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-ground";
  };
}

// the water's: shallow, deep or ice by the map, snow lying on the ice -
// and none of it past the ragged line the ground draws its beach to (its
// alpha there, for alpha to coverage: a soft edge, nothing blended)
function watered(material, self) {
  material.onBeforeCompile = function (shader) {
    shader.uniforms.groundMap = self.map;
    shader.uniforms.groundSkin = self.skin;
    shader.uniforms.snowCover = self.snow;
    shader.uniforms.gridOn = self.grid;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec2 vTile;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n\tvTile = position.xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        MAP_PARS +
          SKIN_PARS +
          "uniform float gridOn;\nvarying vec2 vTile;\n" +
          "void main() {",
      )
      .replace(
        "#include <color_fragment>",
        noises("vTile") +
          shore("vTile") +
          round("vTile") +
          "\tfloat gShore = shoreHigh(gUv, ivec2(modelMatrix[3].xz)) + gRag - " +
          SHORE_WATER +
          ";\n" +
          "\tfloat gEdge = max(fwidth(gShore), 0.004);\n" +
          "\tdiffuseColor.a = 1.0 - smoothstep(-gEdge, gEdge, gShore);\n" +
          "\tif (diffuseColor.a <= 0.0) discard;\n" +
          "\tfloat gDeep = -gShore;\n" +
          SEA_COLOUR +
          "\tdiffuseColor.rgb = gSea;",
      );
  };
  material.customProgramCacheKey = function () {
    return "view3d-water";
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
          "\t\tivec2 sO = ivec2(modelMatrix[3].xz);\n" +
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
  // every kind's painted surface (SKINS)
  this.skins = skins();
  this.skin = { value: this.skins };
  // how much of the climate's snow lies now, 0..1 (the weather's, in time)
  this.snow = { value: 1 };
  // the grid stronger: 1 while a tool wants it (the view's setGrid)
  this.grid = { value: 0 };
  this.material = new MeshLambertMaterial();
  grounded(this.material, this);
  this.batch = new ChunkBatch(this.material, { receiveShadow: true });
  this.group = this.batch.group;
  // the sea and lakes: a flat surface at the water's level, a chunk a mesh
  this.waterMaterial = new MeshLambertMaterial();
  // its edge is its alpha (watered), by coverage: soft, nothing blended
  this.waterMaterial.alphaToCoverage = true;
  watered(this.waterMaterial, this);
  this.water = new ChunkBatch(this.waterMaterial, { receiveShadow: true });
  this.group.add(this.water.group);
  this.waterWriter = writer(1024, 1536);
  this.state = new Uint8Array(ACROSS * ACROSS);
  // the chunks wanted now, nearest the point looked at first
  this.wanted = new Int32Array(256);
  this.order = new Float64Array(256);
  this.count = 0;
  // the chunks meshed (keys), for letting go of what is no longer wanted
  this.meshed = new Int32Array(256);
  this.meshedCount = 0;
  // the corners of one chunk with its margin, and what the mesher shares
  // out to its vertices as a colour (snow, a wood's floor), reused
  this.corners = new Float32Array(SIDE * SIDE * 4);
  this.colours = new Uint8Array(SIDE * SIDE * 3);
  // the tile box of what is wanted: x0, y0, x1, y1
  this.box = new Float64Array(4);
  this.builds = 0;
  // the last chunk meshed: its vertices and bytes, for tests and counts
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
 * What tile x, y is, corners c: its map texel into out at o (r: land,
 * road, water; g: snow), and what its vertices share into colours at p.
 */
function tileOf(core, x, y, c, out, o, colours, p) {
  var a = c[0],
    b = c[1],
    d = c[2],
    e = c[3],
    top = Math.max(a, b, d, e),
    zone = Climate.zoneAt(x, y),
    snow = Math.round(Climate.snowAt(x, y) * 255),
    tile = Terrain.convertToIndex(x, y),
    built = core.buildingService.get(tile),
    dry = zone.id === "desert" || zone.id === "savannah",
    land,
    wood = 0;

  if (top <= SEA) land = BED;
  else {
    land = KIND[zone.ground];
    if (land === undefined) land = GRASS;
    // cleared down to the earth, not yet grown over (2D's BARE)
    if (bare(core.terrain, tile, x, y)) land = EARTH;
    else if (
      // the steepest ground bare rock (2D's steepRock), an edge of the
      // tile rising over a step
      (Math.abs(a - b) > 1 ||
        Math.abs(b - e) > 1 ||
        Math.abs(e - d) > 1 ||
        Math.abs(d - a) > 1) &&
      rocky(core.terrain, x, y, zone)
    )
      land = dry ? SANDROCK : ROCK;
    else if (
      land === GRASS &&
      built === null &&
      core.envService.getTree(tile) !== null
    )
      wood = 255;
  }
  if (built !== null && built.data.classCode === BuildingClassCode.road)
    land |= ROAD;

  out[o] =
    land | ((zone.water === "ice" ? ICE : top <= SEA - 1 ? DEEP : 0) << 4);
  out[o + 1] = snow;
  out[o + 2] = highOf(a);
  colours[p] = snow;
  colours[p + 1] = wood;
  colours[p + 2] = dry ? 255 : 0;
}

// a grid point's height as the map's b
function highOf(h) {
  return Math.max(
    0,
    Math.min(255, Math.round((h - SEA + HIGH_UNDER) * HIGH_SCALE)),
  );
}

/**
 * Whether steep tile x, y is bare rock (2D's client/terrain steepRock): by
 * how steep the ground is round it - its rise a tile over five tiles each
 * way - eased in and dithered (shared/gen/slopes rockOf); snow lies on all
 * but the steepest.
 */
function rocky(t, x, y, zone) {
  var p = Terrain.convertToIndex(x, y),
    dy = Terrain.convertToIndex(x, y + 1) - p,
    gx =
      (t.getGridPointHeight(p + 3) +
        t.getGridPointHeight(p + 3 + dy) -
        t.getGridPointHeight(p - 2) -
        t.getGridPointHeight(p - 2 + dy)) /
      10,
    gy =
      (t.getGridPointHeight(p + 3 * dy) +
        t.getGridPointHeight(p + 1 + 3 * dy) -
        t.getGridPointHeight(p - 2 * dy) -
        t.getGridPointHeight(p + 1 - 2 * dy)) /
      10,
    s = Math.sqrt(gx * gx + gy * gy) - (zone.ground === "snow" ? 0.5 : 0),
    k = rockOf(s, hash(x >> 2, y >> 2));

  return k > 0 && k >= hash(x, y);
}

// 2D's tileHash: 0..1 for a tile, always the same for it
function hash(x, y) {
  var h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ 0x6a09e667;

  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);

  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// 2D's share of the while the grass takes to grow back that the earth
// lies bare (client/terrain BARE_SHARE, BARE_JITTER)
var BARE_SHARE = 0.4,
  BARE_JITTER = 0.25;

function bare(terrain, tile, x, y) {
  if (typeof terrain.bareFor !== "function") return false;

  var t = terrain.bareFor(tile);

  return (
    t >= 0 &&
    t < Terrain.REGROWS * (BARE_SHARE + BARE_JITTER * (hash(x, y) - 0.5))
  );
}

/** Chunk key's ground meshed now, into the batch. */
Ground.prototype.mesh = function (key) {
  var terrain = this.core.terrain,
    cx = key % ACROSS,
    cy = (key / ACROSS) | 0,
    x0 = cx * CHUNK - 1,
    y0 = cy * CHUNK - 1,
    corners = this.corners,
    colours = this.colours,
    kinds = this.kinds,
    i,
    j;

  for (j = 0; j < SIDE; j++) {
    for (i = 0; i < SIDE; i++) {
      var x = x0 + i,
        y = y0 + j,
        k = j * SIDE + i;

      if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) {
        corners[k * 4] = corners[k * 4 + 1] = LOW;
        corners[k * 4 + 2] = corners[k * 4 + 3] = LOW;
        colours[k * 3] = colours[k * 3 + 1] = colours[k * 3 + 2] = 0;
        continue;
      }
      terrain.tileCorners(Terrain.convertToIndex(x, y), CORNERS);
      corners[k * 4] = CORNERS[0];
      corners[k * 4 + 1] = CORNERS[1];
      corners[k * 4 + 2] = CORNERS[2];
      corners[k * 4 + 3] = CORNERS[3];
      tileOf(
        this.core,
        x,
        y,
        CORNERS,
        kinds,
        ((y & (MAP - 1)) * MAP + (x & (MAP - 1))) * 4,
        colours,
        k * 3,
      );
    }
    // the grid point past the row's end, for the waterline's curve there
    high(terrain, kinds, x0 + SIDE, y0 + j);
    // the row's texels go up: one run, or two where it wraps
    if (y0 + j >= 0 && y0 + j <= 0xffff) rowUp(this.texture, x0, y0 + j);
  }
  // and the row of them past the last
  for (i = 0; i <= SIDE; i++) high(terrain, kinds, x0 + i, y0 + SIDE);
  if (y0 + SIDE <= 0xffff) rowUp(this.texture, x0, y0 + SIDE);

  var w = Math.min(CHUNK, 65536 - cx * CHUNK),
    h = Math.min(CHUNK, 65536 - cy * CHUNK),
    g = ground({
      corners: corners,
      colours: colours,
      cols: SIDE,
      rows: SIDE,
      x: 1,
      y: 1,
      w: w,
      h: h,
      scale: STEP,
      smooth: true,
    });

  this.last.vertices = g.vertices;
  this.last.tops = g.tops;
  this.last.triangles = g.triangles;
  this.last.bytes = bytesOf(g);
  this.batch.set(key, g, cx * CHUNK, 0, cy * CHUNK);
  meshWater(this, key, w, h);
  this.builds++;
};

// the height of grid point x, y alone into its texel of the map (the
// tile's there is another chunk's to say)
function high(terrain, kinds, x, y) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return;
  terrain.tileCorners(Terrain.convertToIndex(x, y), CORNERS);
  kinds[((y & (MAP - 1)) * MAP + (x & (MAP - 1))) * 4 + 2] = highOf(CORNERS[0]);
}

// row y of a chunk's SIDE + 1 texels from x0 marked to go up to the GPU
function rowUp(texture, x0, y) {
  var a = Math.max(0, x0) & (MAP - 1),
    n = Math.min(SIDE + 1, MAP - a),
    row = (y & (MAP - 1)) * MAP;

  texture.addUpdateRange((row + a) * 4, n * 4);
  if (n < SIDE + 1) texture.addUpdateRange(row * 4, (SIDE + 1 - n) * 4);
  texture.needsUpdate = true;
}

// the water over chunk key: per row, runs of tiles with ground under its
// level as one quad each
function meshWater(self, key, w, h) {
  var corners = self.corners,
    out = self.waterWriter,
    // a little over the bed lying at its level, so the two never fight
    level = SEA * STEP + LIFT,
    i,
    j;

  reset(out);
  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      if (!under(corners, (j + 1) * SIDE + i + 1)) continue;

      var i0 = i;

      while (i + 1 < w && under(corners, (j + 1) * SIDE + i + 2)) i++;
      addQuad(
        out,
        i0,
        level,
        j,
        i0,
        level,
        j + 1,
        i + 1,
        level,
        j + 1,
        i + 1,
        level,
        j,
        58,
        96,
        140,
      );
    }
  if (out.t > 0) {
    var cx = key % ACROSS,
      cy = (key / ACROSS) | 0;

    self.water.set(key, finish(out), cx * CHUNK, 0, cy * CHUNK);
  } else self.water.remove(key);
}

// whether the tile at k of a chunk's corners is water or a shore the
// water comes up (a corner at its level or under)
function under(corners, k) {
  var a = corners[k * 4],
    b = corners[k * 4 + 1],
    c = corners[k * 4 + 2],
    d = corners[k * 4 + 3];

  return Math.min(a, b, c, d) <= SEA;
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

  for (i = 0; i < this.count; i++) state[this.wanted[i]] &= ~WANTED;
  this.count = 0;

  camera.updateMatrixWorld();
  M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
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

      var key = cy * ACROSS + cx,
        mesh = state[key] & MESHED ? this.batch.meshes.get(key) : null;

      if (mesh && mesh.geometry.boundingBox) {
        BOX.copy(mesh.geometry.boundingBox);
        BOX.min.x += x0;
        BOX.max.x += x0;
        BOX.min.z += y0;
        BOX.max.z += y0;
      } else {
        BOX.min.set(x0, LOW * STEP, y0);
        BOX.max.set(x1, HIGH * STEP, y1);
      }
      if (!FRUSTUM.intersectsBox(BOX)) continue;

      var mx = Math.max(x0 - tx, 0, tx - x1),
        my = Math.max(y0 - ty, 0, ty - y1);

      state[key] |= WANTED;
      push(this, key, mx * mx + my * my);
      if (x0 < box[0]) box[0] = x0;
      if (y0 < box[1]) box[1] = y0;
      if (x1 > box[2]) box[2] = x1;
      if (y1 > box[3]) box[3] = y1;
    }

  sort(this);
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
    start = performance.now(),
    i,
    n;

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

  for (i = 0; i < this.count; i++) {
    var key = this.wanted[i],
      s = state[key];

    if (s & MESHED && !(s & STALE)) continue;
    if (built >= BUILDS || performance.now() - start > BUILD_MS) break;
    this.mesh(key);
    built++;
    changed = true;
    if (!(s & MESHED)) {
      if (this.meshedCount === this.meshed.length) {
        var more = new Int32Array(this.meshedCount * 2);

        more.set(this.meshed);
        this.meshed = more;
      }
      this.meshed[this.meshedCount++] = key;
    }
    state[key] = WANTED | MESHED;
  }

  return changed;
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

function stale(self, x, y) {
  if (x < 0 || y < 0 || x > 0xffff || y > 0xffff) return;

  var key = ((y / CHUNK) | 0) * ACROSS + ((x / CHUNK) | 0);

  if (self.state[key] & MESHED) self.state[key] |= STALE;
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

    // a tree gone or built over: the wood's floor under it too
    if (kind === CHANGE.SCENERY || kind === CHANGE.BUILDING) {
      stale(this, x, y);
      any = true;
    }
    if (kind !== CHANGE.GROUND) continue;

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
    any = true;
  }

  return any;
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
