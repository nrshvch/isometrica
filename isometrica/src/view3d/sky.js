/**
 * The 3D view's sky, by 2D's numbers (origin/main client/lighting.js, the
 * engine's lit pass): the sun and the sky's light by the hour and how far
 * north, the weather over them, the clouds' shadows drifting with the wind
 * - and `lit`, the patch every lit material takes: 2D's way of lighting a
 * painted colour, the fog and the clouds' shadows in its shader.
 * go3d/knowledge/threejs.md (The ground and the light).
 */
import Weather from "../view/weather";
import Wind from "../view/wind";
import {
  Color,
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  ShaderChunk,
  SRGBColorSpace,
  UnsignedByteType,
} from "three";

// 2D's day: up at 5, down at 21.30; with no day and night going by the
// world is drawn at ten in the morning
export var SUNRISE = 5,
  SUNSET = 21.5,
  STILL = 10;

// the north's day (2D: weather.md, The north)
var POLAR_NOON = -0.25,
  TWILIGHT = 0.5,
  OVERCAST_BY = 0.4,
  OVERCAST_SUN = 0.9;

// the clouds (the lit pass's LOOK): where in their noise the sky clears,
// how wide a cloud's edge, how much of the sun comes down under one
var CLOUD_EDGE = 0.83,
  CLOUD_SOFT = 0.1,
  CLOUD_LIGHT = 0.3,
  // how long the big, the middle and the small of them take to change, s
  CLOUD_CHANGE = [90, 40, 18],
  // how long they take to come round to the wind, s; a frame's longest
  // drift, s; how fast their edges go as they change, pixels a second
  CLOUD_STEADY = 20,
  CLOUD_GAP = 2,
  CLOUD_MORPH = 1,
  // tiles a second the shadows go for the wind's every unit: 2D's 2.5
  // pixels, a tile 32 of them along an axis
  DRIFT = 2.5 / 32,
  // the lower layer's speed is 1, the higher's
  SLOWER = 0.85;

// the noise wraps every WRAP tiles, so a float holds a place in it; a
// layer's cells: how many across WRAP, the big, middle and small (2D's
// 560, 150 and 40 pixels at CLOUD_SIZE 1.2, and 1.15 times that)
export var WRAP = 4096;
// (whole multiples of the noise map's NOISE cells, for the noise to come
// round with the world: 2D's 1.15 is 1 for the big, 1.33 and 1.23)
var CELLS = [
  [256, 1024, 4096],
  [256, 768, 3328],
];

// the noise map: NOISE texels a side, wrapped, four channels each a noise
// of its own - whole-number hashes worked out once, here, where the
// shaders worked out fifty a fragment (go3d step 10)
var NOISE = 256,
  noiseMap = { value: null };

function noise() {
  if (noiseMap.value === null) {
    var data = new Uint8Array(NOISE * NOISE * 4);

    for (var i = 0; i < data.length; i++) {
      var h = Math.imul(i + 1, 0x9e3779b1);

      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
      data[i] = (h ^ (h >>> 16)) >>> 24;
    }

    var t = new DataTexture(data, NOISE, NOISE, RGBAFormat, UnsignedByteType);

    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = t.minFilter = LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    noiseMap.value = t;
  }

  return noiseMap;
}

function mix(a, b, k) {
  k = Math.max(0, Math.min(1, k));

  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function lum(c) {
  return (c[0] + c[1] + c[2]) / 3;
}

function smooth(k) {
  k = Math.max(0, Math.min(1, k));

  return k * k * (3 - 2 * k);
}

/**
 * 2D's sun(h, north): the sky's light, the sun's, and the way to the sun
 * in the 3D world ([x, up, z]: 2D's y is z) - a face looking along n is
 * lit ambient + max(0, n.dir) * sun, on its painted (sRGB) colour.
 */
export function sun(h, north) {
  var day = (h - SUNRISE) / (SUNSET - SUNRISE),
    n = north || 0,
    el = Math.sin(Math.PI * day) - n * (1 - POLAR_NOON),
    phi = Math.PI * (0.75 + day),
    up = Math.max(0, el) * 0.9,
    flat = Math.sqrt(1 - up * up),
    color = mix([1, 0.62, 0.38], [1, 0.97, 0.9], el * 2),
    strength = 0.75 * Math.max(0, Math.min(1, el * 4));

  return {
    ambient: mix(
      [0.085, 0.1, 0.19],
      [0.36, 0.39, 0.46],
      Math.max(el * 2.5 + 0.55, n * TWILIGHT * Math.max(0, el + 0.6)),
    ),
    sun: [color[0] * strength, color[1] * strength, color[2] * strength],
    dir: [Math.cos(phi) * flat, up, Math.sin(phi) * flat],
  };
}

// the night's moon (3D's own: 2D lit its nights by lamps): its light as a
// light's colour where the sun is MOON_BY under the horizon or lower,
// coming in from the horizon down; where it stands ([x, up, z]); the
// sky's own light by night, coming in with it (2D's was for nights lit by
// lamps: a forest far out was one black); and the sky and the fog at
// night against by day's (view3d SKY), a colour
var MOON = [0.2, 0.26, 0.4],
  MOON_BY = 0.25,
  MOON_DIR = [0.52, 0.64, 0.56],
  NIGHT_AMBIENT = [0.15, 0.19, 0.31],
  NIGHT_SKY = [0.09, 0.13, 0.25];

/**
 * The light at hour h: sun()'s by day, and by night the moon's in the
 * sun's place - dim, blue, from where the moon stands - with `dark`, how
 * far the sky itself is the night's, 0..1.
 */
export function daylight(h, north) {
  var sky = sun(h, north),
    day = (h - SUNRISE) / (SUNSET - SUNRISE),
    el = Math.sin(Math.PI * day) - (north || 0) * (1 - POLAR_NOON),
    by = Math.max(0, Math.min(1, -el / MOON_BY));

  sky.dark = 1 - smooth(el * 2.5 + 0.55);
  if (by > 0) {
    sky.sun = [MOON[0] * by, MOON[1] * by, MOON[2] * by];
    for (var k = 0; k < 3; k++)
      sky.ambient[k] = Math.max(sky.ambient[k], NIGHT_AMBIENT[k] * by);
    sky.dir = MOON_DIR.slice();
  }

  return sky;
}

/** Whether hour h is the night's: the sun down (2D's lighting night). */
export function isNight(h) {
  h = ((h % 24) + 24) % 24;

  return h < SUNRISE || h >= SUNSET;
}

/** The sky's colour as dark as `dark` says: [r, g, b] times by day's. */
export function skyTint(dark, out) {
  for (var k = 0; k < 3; k++) out[k] = 1 + (NIGHT_SKY[k] - 1) * dark;

  return out;
}

/** 2D's northern(): the weather w as it is that far north - overcast. */
export function northern(w, north) {
  var over = smooth(north / OVERCAST_BY);

  w.cloud += (1 - w.cloud) * over;
  w.overcast = over;
  // the wind up where the snow starts lying (2D's NORTH_WIND)
  if (north > 0) w.wind = Math.max(w.wind, 1);
  return w;
}

/**
 * 2D's weatherSky, the light's part: sky (sun()'s) greyed and dimmed by
 * the weather w. Returns how much of the sky is cloud for the shadows, 0..1.
 */
export function weathered(sky, w) {
  var dim = w.fog * 0.08,
    grey = lum(sky.ambient) + lum(sky.sun) * 0.5,
    over = smooth((w.cloud - 0.1) / 0.8) * 0.9,
    dark = 1 - 0.3 * w.storm - 0.1 * w.rain;

  for (var k = 0; k < 3; k++) {
    sky.ambient[k] =
      (sky.ambient[k] + (grey * [0.97, 1, 1.04][k] - sky.ambient[k]) * over) *
      dark;
    sky.sun[k] *= (1 - dim) * (1 - OVERCAST_SUN * (w.overcast || 0));
  }

  return Math.min(1, Math.max(0, (w.cloud - 0.02) / 0.78));
}

var COLOUR = new Color();

/**
 * A painted (sRGB) value 0..1 in the linear light three works in, by
 * three's own conversion - the inverse of what the renderer puts out.
 */
export function linear(v) {
  return COLOUR.setRGB(Math.max(0, Math.min(1, v)), 0, 0, SRGBColorSpace).r;
}

/**
 * sky as a lit material's lights (lit): ambient, sun and shade (the sun's
 * under a cloud), each [r, g, b] - 2D's own numbers, which multiply a
 * painted colour as 2D's lit pass did: `colour * (ambient + n.l * sun)`.
 */
export function lights(sky) {
  var out = { ambient: [0, 0, 0], sun: [0, 0, 0], shade: [0, 0, 0] };

  for (var k = 0; k < 3; k++) {
    out.ambient[k] = sky.ambient[k];
    out.sun[k] = sky.sun[k];
    out.shade[k] = CLOUD_LIGHT * sky.sun[k];
  }

  return out;
}

/**
 * The sun's light on a face under a cloud covering `dim` of it (0..1):
 * direct what it gets with no cloud (nothing where a shadow is cast), shade
 * the cloud's share of the sun (lights().shade), up how far the face looks
 * up (its normal's y). Never more than direct: at a low sun the cloud's
 * share all round is more than flat ground gets from the sun itself, and a
 * cloud's shadow was a pale blotch. The shader's own sum (lit).
 */
export function clouded(direct, shade, up, dim) {
  var under = Math.min(direct, shade * (0.75 + 0.25 * Math.max(up, 0)));

  return direct + (under - direct) * Math.max(0, Math.min(1, dim));
}

// the sun's shadow let go towards its box's edge (view3d shine): whole to
// SHADOW_WHOLE of the way out from the middle, none at the edge, round -
// so where the box ends (far out, tilted low) no line shows. Three's chunk
// with every directional light's shadow taken through skyFade
export var SHADOW_WHOLE = 0.7;

export var LIGHTS_FADED = ShaderChunk.lights_fragment_begin.replace(
  /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/,
  "skyFade( $&, vDirectionalShadowCoord[ i ] )",
);

/** How much of a cast shadow is left at e, 0 the box's middle, 1 its edge. */
export function shadowLeft(e) {
  return 1 - smooth((e - SHADOW_WHOLE) / (1 - SHADOW_WHOLE));
}

var BLOWN = [0, 0];

/**
 * The sky over a view: its light now (`light`: lights(), `dir`), and the
 * uniforms the materials' shaders read (lit). set(north) where the view
 * looks; step(now, wall) moves the clouds on.
 */
export default function Sky() {
  this.north = -1;
  // the hour the light is of (null: 2D's still light, ten in the morning)
  this.hour = null;
  // how far the sky and the fog are the night's, 0..1 (skyTint)
  this.dark = 0;
  this.wind = 1;
  this.light = null;
  this.dir = [0, 1, 0];
  // how much of the sky is cloud; none while still's shots are taken
  this.cover = 0;
  // the clouds held where they are (a test's golden, a thumbnail)
  this.still = false;
  // where the layers' shadows have drifted to, tiles (wrapped), how fast
  // they go, and the page's clock when they last moved
  this.at = [0, 0];
  this.going = [0, 0];
  this.wall = -1;
  this.time = 0;
  // screen pixels the shadows moved since the last frame drawn for them
  this.moved = 0;
  this.uniforms = {
    // the two layers' places, tiles
    skyClouds: { value: new Float32Array(4) },
    // how much of the sky is cloud (0: no shadows), and the time, s
    skyCloud: { value: new Float32Array(2) },
    // the sun's light under a cloud, as a light's colour
    skyShade: { value: new Float32Array(3) },
    // the way to the sun (or the moon), in the world
    skySun: { value: new Float32Array(3) },
  };
  this.set(0, 0);
}

/**
 * The light where the view looks: north (core/climate northAt) there, at
 * the world's clock now (ms), at hour of the day (null or left out: held
 * at 2D's still light, ten in the morning). Whether it changed.
 */
Sky.prototype.set = function (north, now, hour) {
  // a step of north too small to see is no new light; nor a second of the
  // game's (whoever runs the day says how fine it steps: view3d)
  north = Math.round(north * 200) / 200;
  hour =
    hour === undefined || hour === null ? null : Math.round(hour * 3600) / 3600;
  if (north === this.north && hour === this.hour) return false;
  this.north = north;
  this.hour = hour;

  var sky = hour === null ? sun(STILL, north) : daylight(hour, north),
    w = northern(Weather.at(now), north),
    cover = weathered(sky, w);

  this.wind = w.wind;

  this.light = lights(sky);
  this.dir = sky.dir;
  this.dark = sky.dark || 0;
  this.cover =
    this.light.sun[0] + this.light.sun[1] + this.light.sun[2] > 0.02
      ? cover
      : 0;
  this.uniforms.skyCloud.value[0] = this.cover;
  for (var k = 0; k < 3; k++) {
    this.uniforms.skyShade.value[k] = this.light.shade[k] * Math.PI;
    this.uniforms.skySun.value[k] = sky.dir[k];
  }

  return true;
};

/**
 * The clouds moved on with the wind: now the world's clock, ms (the
 * wind's), wall the page's, ms; scale the view's pixels a tile. Whether a
 * frame is due for them: they moved a pixel since the last one.
 */
Sky.prototype.step = function (now, wall, scale) {
  var gap = this.wall < 0 ? 0 : (wall - this.wall) / 1000,
    dt = Math.min(CLOUD_GAP, Math.max(0, gap)),
    u = this.uniforms;

  this.wall = wall;
  if (this.still) {
    u.skyClouds.value.fill(0);
    u.skyCloud.value[1] = 0;
    return false;
  }

  // how hard the weather has it blow, for whatever goes by the wind
  // (2D's lighting set it a frame at a time)
  Wind.factor = this.wind;

  var w = Wind(now, BLOWN),
    steady = gap === 0 ? 1 : 1 - Math.exp(-dt / CLOUD_STEADY);

  this.going[0] += (w[0] * DRIFT - this.going[0]) * steady;
  this.going[1] += (w[1] * DRIFT - this.going[1]) * steady;
  this.at[0] = wrap(this.at[0] - this.going[0] * dt);
  this.at[1] = wrap(this.at[1] - this.going[1] * dt);
  this.time += dt;
  if (this.cover <= 0) return false;

  this.moved +=
    (Math.hypot(this.going[0], this.going[1]) * scale + CLOUD_MORPH) * dt;
  if (this.moved < 1) return false;
  this.moved = 0;
  u.skyClouds.value[0] = this.at[0];
  u.skyClouds.value[1] = this.at[1];
  u.skyClouds.value[2] = wrap(this.at[0] * SLOWER);
  u.skyClouds.value[3] = wrap(this.at[1] * SLOWER);
  u.skyCloud.value[1] = this.time;

  return true;
};

function wrap(v) {
  return ((v % WRAP) + WRAP) % WRAP;
}

function f(v) {
  return v.toFixed(4);
}

// GLSL every lit material gets: a place in the world that a float holds
// (vSkyAt: x and z wrapped every WRAP tiles, a chunk's own corner taken
// off first), a whole-number hash (2D's hashu: the same on every GPU),
// value noise that wraps with the world (the noise map), and the clouds
// over a place
var PARS =
  "varying vec3 vSkyAt;\n" +
  "uniform vec4 skyClouds;\nuniform vec2 skyCloud;\nuniform vec3 skyShade;\n" +
  "uint skyHashU(uvec3 v) {\n" +
  "\tv = v * 1664525u + 1013904223u;\n" +
  "\tv.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;\n" +
  "\tv ^= v >> 16u;\n" +
  "\tv.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;\n" +
  "\treturn v.x ^ v.y ^ v.z;\n}\n" +
  // value noise from the noise map, 0..1 over p, a cell a whole number,
  // the same every NOISE cells: four noises at once, a channel each
  "uniform sampler2D skyNoiseMap;\n" +
  "vec4 skyNoise4(vec2 p) {\n" +
  "\tvec2 i = floor(p), f = p - i;\n" +
  "\treturn textureLod(skyNoiseMap, (i + f * f * (3.0 - 2.0 * f) + 0.5) / " +
  NOISE.toFixed(1) +
  ", 0.0);\n}\n" +
  // and changing along z: two places in the map, mixed
  "vec4 skyNoise4(vec3 p) {\n" +
  "\tfloat z = floor(p.z), u = p.z - z;\n" +
  "\tvec2 o = mod(z * vec2(37.0, 17.0), " +
  NOISE.toFixed(1) +
  ");\n" +
  "\treturn mix(skyNoise4(p.xy + o), skyNoise4(p.xy + o + vec2(37.0, 17.0)), u * u * (3.0 - 2.0 * u));\n}\n" +
  // how much of the sun a cloud over `at` keeps off, 0..1, on a layer
  // (k: which of the map's noises are its own)
  "float skyClouded(vec2 at, vec3 cells, float sparser, float seed, int k) {\n" +
  "\tfloat t = skyCloud.y + seed;\n" +
  "\tfloat c = skyNoise4(vec3(at * cells.x / " +
  f(WRAP) +
  ", t / " +
  f(CLOUD_CHANGE[0]) +
  "))[k] * 0.7 +\n" +
  "\t\tskyNoise4(vec3(at * cells.y / " +
  f(WRAP) +
  ", t / " +
  f(CLOUD_CHANGE[1]) +
  "))[k + 1] * 0.22 +\n" +
  "\t\tskyNoise4(at * cells.z / " +
  f(WRAP) +
  ")[k + 2] * 0.08;\n" +
  "\tfloat edge = " +
  f(CLOUD_EDGE) +
  " - skyCloud.x * 0.95 + sparser;\n" +
  "\treturn smoothstep(edge - " +
  f(CLOUD_SOFT / 2) +
  ", edge + " +
  f(CLOUD_SOFT / 2) +
  ", c);\n}\n" +
  "float skyFade(float shadow, vec4 at) {\n" +
  "\tvec2 e = abs(at.xy / at.w - 0.5) * 2.0;\n" +
  "\treturn mix(shadow, 1.0, smoothstep(" +
  f(SHADOW_WHOLE) +
  ", 1.0, length(e)));\n}\n" +
  "float skyUnder(vec2 at) {\n" +
  "\tif (skyCloud.x <= 0.0) return 0.0;\n" +
  "\treturn max(skyClouded(at + skyClouds.xy, vec3(" +
  CELLS[0].map(f).join(", ") +
  "), 0.0, 0.0, 0),\n" +
  "\t\tskyClouded(at + skyClouds.zw + vec2(1237.0, 557.0), vec3(" +
  CELLS[1].map(f).join(", ") +
  "), 0.03, 5000.0, 1));\n}\n";

// the fog a fragment is in: its distance from the eye rather than the
// depth along the view, so nothing past FOG_FAR shows at the screen's edges
// either - or, where that is further, as far as its ray would run to flat
// ground from the lowest tilt (fogFloor: the eye's height there). So a ray
// near level is closed whatever it meets: high ground ahead never shows
// over the fog (the owner: the tilt cap fixed, fog always on the horizon)
var FOG_FRAGMENT =
  "#ifdef USE_FOG\n" +
  "\tfloat fogLen = length( vFogRay );\n" +
  "\tfloat fogDepth = max( fogLen, fogFloor * fogLen / max( - vFogRay.y, 1e-4 * fogLen ) );\n" +
  "\tgl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, fogDepth ) );\n" +
  "#endif";

/**
 * A lit (Lambert) material in the view's air: lit as 2D lit (its colour
 * as painted times the lights' sum), the fog radial from the eye
 * (floor: the view's { value }), and sky's clouds keeping the sun off -
 * under one no more than a share of it comes down, more on what looks up
 * (2D's lit pass, but never brighter than with no cloud: clouded) - and
 * the sun's cast shadow fading out towards its box's edge (skyFade). Whatever onBeforeCompile the
 * material had runs first; over: GLSL put before the fog (the ground's
 * grid).
 */
export function lit(material, sky, floor, over) {
  var before = material.onBeforeCompile,
    key = material.customProgramCacheKey;

  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    shader.uniforms.fogFloor = floor;
    shader.uniforms.skyClouds = sky.uniforms.skyClouds;
    shader.uniforms.skyCloud = sky.uniforms.skyCloud;
    shader.uniforms.skyShade = sky.uniforms.skyShade;
    shader.uniforms.skyNoiseMap = noise();
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vFogRay;\nvarying vec3 vSkyAt;",
      )
      .replace(
        "#include <fog_vertex>",
        // the ray from the eye in the world's axes (the view's rotation
        // undone), and the place in the world
        "vFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;\n" +
          "\tvec4 skyP = vec4( transformed, 1.0 );\n" +
          "#ifdef USE_INSTANCING\n\tskyP = instanceMatrix * skyP;\n#endif\n" +
          "\tvSkyAt = skyP.xyz + vec3( mod( modelMatrix[3].x, " +
          f(WRAP) +
          " ), modelMatrix[3].y, mod( modelMatrix[3].z, " +
          f(WRAP) +
          " ) );",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float fogFloor;\nvarying vec3 vFogRay;\n" +
          PARS,
      )
      // 2D lit a painted colour by multiplying it as painted (sRGB), not
      // in linear light: the lights here sum to that multiplier (on a
      // white surface), and the colour takes it as 2D's did, through
      // three's own transfer both ways - the same picture, dark colours
      // in shadow too
      .replace(
        "#include <lights_lambert_fragment>",
        "#include <lights_lambert_fragment>\n" +
          "\tvec3 skyAlbedo = material.diffuseColor;\n" +
          "\tmaterial.diffuseColor = vec3( 1.0 );",
      )
      .replace(
        "vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;",
        "vec3 skyLit = min( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3( 1.0 ) );\n" +
          "\tvec3 outgoingLight = sRGBTransferEOTF( vec4( sRGBTransferOETF( vec4( skyAlbedo, 1.0 ) ).rgb * skyLit, 1.0 ) ).rgb + totalEmissiveRadiance;",
      )
      .replace("#include <lights_fragment_begin>", LIGHTS_FADED)
      .replace(
        "#include <lights_fragment_end>",
        "#include <lights_fragment_end>\n" +
          "\tfloat skyDim = skyUnder( vSkyAt.xz );\n" +
          // clouded(): never more than with no cloud
          "\tif ( skyDim > 0.0 ) reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse,\n" +
          "\t\tmin( reflectedLight.directDiffuse, skyShade * ( 0.75 + 0.25 * max( inverseTransformDirection( normal, viewMatrix ).y, 0.0 ) ) *\n" +
          "\t\tBRDF_Lambert( material.diffuseColor ) ), skyDim );",
      )
      .replace("#include <fog_fragment>", (over || "") + FOG_FRAGMENT);
  };
  material.customProgramCacheKey = function () {
    return (key ? key.call(this) : "") + "view3d-lit" + (over ? "-over" : "");
  };
}
