import engine from "engine";

var Stats = engine.Stats,
  GLCore = engine.GLCore,
  GLCanvas = GLCore.Canvas,
  //the core's shaders and snippets (engine gl/shaders.js)
  SPRITE_VS = GLCore.shaders.SPRITE_VS,
  UNIT = GLCore.shaders.UNIT,
  FETCH = GLCore.shaders.FETCH,
  MEAN = GLCore.shaders.MEAN,
  FULL_VS = GLCore.shaders.FULL_VS,
  PLAIN_FS = GLCore.shaders.PLAIN_FS;

//for a debug panel (engine Stats): the draw calls made, the squares of
//pictures and the lamps drawn, the pixels read back off the GPU - each a
//wait for it - and, where the browser can time the GPU, how long it took
//over the lit city, its light, and what is drawn over it
var DRAWS = Stats.counter("draw calls"),
  SQUARES = Stats.counter("sprites batched"),
  LAMPS = Stats.counter("lamps"),
  READS = Stats.counter("pixels read back"),
  GPU = [
    Stats.counter("gpu: city ms", true),
    Stats.counter("gpu: light ms", true),
    Stats.counter("gpu: over ms", true),
  ];

/**
 * The city drawn in WebGL, and lit pixel by pixel as it is (client/lighting).
 *
 * Every picture there is lives on the pages of the canvas cache - here the
 * layers of one texture (pages): painted on a canvas once, handed over into
 * its slot (upload), drawn from there from then on.
 *
 * A layer of the city is drawn as one batch of squares, a picture each, in
 * the order the engine sorts them (sprites): from the pictures it is painted
 * as - its colours with no light on them, which way every pixel looks, and
 * at night how high every pixel stands and what shines of it (client/
 * cachedsprite glQuad) - into as many pictures of the
 * screen at once, the frame's (the G-buffer), each covering what was drawn
 * there before as a picture drawn over another does. What a layer draws as
 * lines, shapes and words instead - the lines round a city, the price over a
 * building - is drawn over the layer's pictures in WebGL too (engine
 * GLCanvas, overlay; its lit tail OVERLAY_LIT). The frame is drawn on the canvas shown on the page.
 *
 * Once the lit layers are in, they are lit (light): every lamp - a street
 * light, a headlight, a lit window or sign, a police car's flash - a square over
 * just the pixels it can reach, adding its light by how far each is from it
 * in the world - worked out from where it is on the screen and how high it
 * stands - and how squarely it faces it; then every pixel by the sun, the
 * lamps' light put in steps of a third, dithered by where the pixel is from
 * the world's origin, and what shines added in over the dark. The layers over the city
 * are drawn on top of that as they are painted.
 */

//what a square of a picture is to the shader, so many floats: where it is
//on the screen and how big; how see-through; and for each of the pictures
//of the screen it is drawn into - the colours, the ways things look, how
//high things stand, what shines - where it is drawn from: the page, x and y
//there, and how (SKIP, DARK, FROM, GLOW)
var FLOATS = 24;

//how a square is drawn into one of the pictures of the screen: not at all;
//in black where the picture is (looking up, on the ground, nothing
//shining); from a picture of its own; or, into how high things stand, as
//glowing where the picture is - as bright as its own colours whatever the
//light, by day or night (a police car's lamp, a cab's sign)
var SKIP = 0,
  DARK = 1,
  FROM = 2,
  GLOW = 3;

//what a lamp is to the shader, so many floats of it: where the spot under
//it is on the screen, how high it hangs and how far it reaches; its light
//and how much of it there is under it; which way it shines, how wide, and
//how high whatever it can reach stands
var LAMP_FLOATS = 16;

//how far round a thing a lamp lights it, past the side facing it, unless the
//lamp says otherwise
var WRAP = 0.25;

//the pictures of the screen: the colours, the ways things look, how high
//things stand - drawn together - and at night what shines, drawn after
//them; and the lamps' light
var ALBEDO = 0,
  NORMAL = 1,
  HEIGHT = 2,
  SHINE = 3;

//which way a pixel looks, and how high it stands, are not colours to be
//mixed: half of the way one looks and half of black is another way
//altogether, a see-through pixel - smoke, a shadow, a line over the grass -
//turning what is under it away from the sun. They are taken whole from
//what is drawn over them where it is mostly there, and left as they were
//where it is mostly not.
var WHOLE = `
vec4 whole(vec4 c) {
  return vec4(c.rgb, step(0.5, c.a));
}
`;

//how near the eye a pixel is, as the depth buffer has it: the camera looks
//down the same way at everything, so a pixel y down the screen (from its
//top) and z high in the world (a pixel a unit) is as near as 2y + 3z -
//down the screen and up nearer, along the way the eye looks (from screen
//down = -(x + y) / 2 - z) - or from straight above, as near as it is high
//(depthWeights, PROJECTIONS). 0 nearest, 1 furthest
var DEPTH_OF = `
uniform vec2 depthWeights;
float depthOf(float y, float z) {
  return clamp(0.5 - (depthWeights.x * y + depthWeights.y * z) / 16384.0, 0.0, 1.0);
}
`;

//where things are on the screen for the shaders, from the way the world is
//looked at (client/view top): from the side, a unit along x is a pixel
//across and half of one up, along y a pixel back and half of one up, and a
//unit up a pixel up - from straight above, x two pixels across, y two up and
//up nothing. In GLSL's order, column by column: the ground onto the screen
//(ground, the shaders' onScreen) and back (unground); how far up the screen a unit up goes (rise);
//depthOf's weights; the screen from above onto the screen from the side
//(toSide), for what is laid out over the ground as it is seen from the side
//- the clouds, the fog, the puddles - to look the same; and how far across
//and up the screen a circle on the ground a unit round reaches (reach)
var PROJECTIONS = {
  side: {
    ground: [1, -0.5, -1, -0.5],
    unground: [0.5, -0.5, -1, -1],
    rise: [0, -1],
    depthWeights: [2, 3],
    toSide: [1, 0, 0, 1],
    reach: [1.4143, 0.70715],
  },
  top: {
    ground: [2, 0, 0, -2],
    unground: [0.5, 0, 0, -0.5],
    rise: [0, 0],
    depthWeights: [0, 3],
    toSide: [0.5, -0.25, 0.5, 0.25],
    reach: [2, 2],
  },
};

//the projection's uniforms into program p - those of them it has
function project(core, p, proj) {
  var gl = core.gl,
    u;

  if ((u = core.uniform(p, "onScreen")) !== null)
    gl.uniformMatrix2fv(u, false, proj.ground);
  if ((u = core.uniform(p, "unground")) !== null)
    gl.uniformMatrix2fv(u, false, proj.unground);
  if ((u = core.uniform(p, "toSide")) !== null)
    gl.uniformMatrix2fv(u, false, proj.toSide);
  if ((u = core.uniform(p, "rise")) !== null) gl.uniform2fv(u, proj.rise);
  if ((u = core.uniform(p, "depthWeights")) !== null)
    gl.uniform2fv(u, proj.depthWeights);
  if ((u = core.uniform(p, "reach")) !== null) gl.uniform2fv(u, proj.reach);
}

var SPRITE_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray pages;
uniform vec2 size;
//where the world's origin is on the screen, for a dithered picture's
//pattern to stay put as the lamps' light does
uniform vec2 origin;

flat in vec4 vRect;
flat in float vAlpha;
//how high the ground it stands on is, a pixel a unit
flat in float vElev;
//whether how see-through it is is dithered rather than blended
flat in float vDither;
//how high over the ground it is, all of it, for a picture with no heights
//of its own - a puff of smoke up in the air
flat in float vOver;
//the colours, then the two other pictures this batch draws into
flat in vec4 vSrc0;
flat in vec4 vSrc1;
flat in vec4 vSrc2;

layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
${FETCH}${UNIT}${MEAN}
//which pixel of the square this is, from its top left
ivec2 local() {
  return ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
}

//one of its pictures, at, as it is drawn: not at all, in black where the
//colours are, from its own, or glowing where they are (the blue of how
//high things stand)
vec4 drawn(vec4 src, ivec2 at, float shape) {
  if (src.w < 0.5) return vec4(0.0);
  if (src.w < 1.5) return vec4(0.0, 0.0, 0.0, shape);
  if (src.w > 2.5) return vec4(0.0, 0.0, 1.0, shape);
  vec4 t = fetch(src, at);
  return vec4(t.rgb, t.a * vAlpha);
}

//how high it stands, as much there as its colours are: every pixel of
//that picture is there - what it stands over the ground under it carried
//in the green, and the foot of that in the blue (client/cachedsprite Layers
//finish), which is not its glowing
vec4 tall(vec4 src, ivec2 at, float shape) {
  vec3 t = drawn(src, at, shape).rgb;

  if (src.w > 1.5 && src.w < 2.5) t.b = 0.0;

  return vec4(t, src.w < 0.5 ? 0.0 : shape);
}

uniform bool colours;
uniform vec4 albedoSrc;
//a puff of smoke, drawn after what it is among (GLView particles): as near
//as its middle is, a little nearer by half its height, all of it - hidden
//where what is drawn before it stands nearer. One with heights of its own
//standing on the ground (over -1: an animal, client/herds) is as near as
//each pixel of it stands
uniform bool billboard;

const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
${WHOLE}${DEPTH_OF}
//how high the pixel stands in the world: over the ground it stands on as
//its picture of that says, nothing for one with none of its own
float height(ivec2 at) {
  return vElev + (vSrc2.w > 1.5 && vSrc2.w < 2.5 ? fetch(vSrc2, at).r * 255.0 : 0.0);
}

void main() {
  ivec2 at = local();
  vec4 c = fetch(vSrc0, at);
  float shape = c.a * vAlpha;

  //see-through the way pixel art is: there or not, a pixel at a time, by
  //where it is in a pattern laid from the world's origin - as many of them
  //there as it is solid
  //(zoomed out, a pattern of the frame's pixels: of the city's, every
  //pixel would take the same few of it)
  if (vDither > 0.5) {
    ivec2 g4 = ivec2(floor(vec2(gl_FragCoord.x, size.y / unit - gl_FragCoord.y) - origin / unit)) & 3;

    shape = shape > (BAYER[g4.y * 4 + g4.x] + 0.5) / 16.0 ? 1.0 : 0.0;
  }

  if (shape <= 0.0) discard;

  bool solid = billboard && vOver < 0.0;

  gl_FragDepth = solid
    ? depthOf(size.y - gl_FragCoord.y, height(at))
    : billboard
      ? depthOf(vRect.y + 0.5 * vRect.w, vElev + 0.5 * vRect.w)
      : gl_FragCoord.z;

  if (colours) {
    out0 = vec4(mean(vSrc0, at, c.rgb), shape);
    out1 = whole(drawn(vSrc1, at, shape));
    out2 = whole(
      vSrc2.w > 0.5 && vSrc2.w < 1.5 && vOver > 0.0
        ? vec4(min(vOver, 255.0) / 255.0, 0.0, 0.0, shape)
        : tall(vSrc2, at, shape));
    //how near it is, for what is drawn over the city to be hidden behind it
    //(the pictures are still drawn in the order the engine sorts them)
    if (!billboard) gl_FragDepth = depthOf(size.y - gl_FragCoord.y * unit, height(at));
  } else {
    out0 = drawn(vSrc1, at, shape);
    out1 = drawn(vSrc2, at, shape);
    out2 = vec4(0.0);
  }
}
`;

//what is kept in sight (client/lighting seeThrough) where something stands
//in front of it: in its own colour, every other pixel of it, glowing - drawn
//only where what is there is well nearer the eye than it is
var XRAY_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray pages;
uniform vec2 size;
uniform float unit;
uniform vec3 tint;

flat in vec4 vRect;
flat in float vAlpha;
flat in float vElev;
flat in vec4 vSrc0;
flat in vec4 vSrc1;
flat in vec4 vSrc2;

layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
${DEPTH_OF}${FETCH}
void main() {
  ivec2 at = ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
  //every other pixel of the frame
  ivec2 on = ivec2(floor(vec2(gl_FragCoord.x, size.y / unit - gl_FragCoord.y) - vRect.xy / unit));

  //every other pixel of it, the pattern going with it as it moves
  if (fetch(vSrc0, at).a < 0.5 || ((on.x + on.y) & 1) == 1) discard;

  float h = vElev + (vSrc2.w > 1.5 && vSrc2.w < 2.5 ? fetch(vSrc2, at).r * 255.0 : 0.0);

  //a little nearer than it is, so that only what stands well in front of
  //it hides it - not the road under it, nor its own lamp
  gl_FragDepth = depthOf(size.y - gl_FragCoord.y * unit, h + 4.0);
  out0 = vec4(tint, 1.0);
  out1 = vec4(0.0, 0.0, 0.0, 1.0);
  out2 = vec4(0.0, 0.0, 1.0, 1.0);
}
`;

//what a picture stands over the ground, as high as it stands over it, into
//the map of the ground on the screen (the ground spot under a pixel h high
//is h pixels lower down): the most of whatever stands on every bit of it in
//the red - and of what stands clear of it there, the most of its top in the
//green, the least of its foot in the blue, as 1 less it - drawn with the
//margin round the screen there is round the map
var STAMP_VS = `#version 300 es
precision highp float;

in vec2 corner;
in vec4 rect;
in vec4 misc;
in vec4 src2;

uniform vec2 size;
uniform float margin;

flat out vec4 vRect;
flat out vec4 vSrc;
flat out float vAlpha;

void main() {
  vec2 at = rect.xy + margin + corner * rect.zw;

  vRect = vec4(rect.xy + margin, rect.zw);
  vSrc = src2;
  vAlpha = misc.x;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}
`;

var STAMP_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray pages;
uniform vec2 size;
uniform float unit;

flat in vec4 vRect;
flat in vec4 vSrc;
flat in float vAlpha;

out vec4 out0;
${FETCH}
void main() {
  //drawn from a picture of how high it stands, or not at all - and not
  //while it is drawn see-through, faded out of the way: no shadow then
  if (vSrc.w < 1.5 || vSrc.w > 2.5 || vAlpha < 0.99) discard;

  ivec2 at = ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
  vec4 t = fetch(vSrc, at);
  float over = t.g, foot = t.b;

  if (over <= 0.0) discard;
  out0 = foot > 0.0 ? vec4(0.0, over, 1.0 - foot, 1.0) : vec4(over, 0.0, 0.0, 1.0);
}
`;

var LAMP_VS = `#version 300 es
precision highp float;

in vec2 corner;
in vec4 lamp;
in vec4 tint;
in vec4 aim;
in vec4 shape;

uniform vec2 size;
//how far across and up the screen a circle on the ground reaches, and how
//far up it a unit up goes (PROJECTIONS)
uniform vec2 reach;
uniform vec2 rise;

flat out vec4 vLamp;
flat out vec4 vTint;
flat out vec4 vAim;
flat out vec4 vShape;

void main() {
  //how far the light can reach across the screen and up it: a circle on
  //the ground is twice as wide as it is high, and what stands in it reaches
  //up the screen as high as it stands - from above, as wide as it is high,
  //and what stands in it no further
  vec2 r = lamp.w * reach;
  vec2 lo = lamp.xy - vec2(r.x, r.y - aim.w * rise.y);
  vec2 hi = lamp.xy + r;
  vec2 at = mix(lo, hi, corner);

  vLamp = lamp;
  vTint = tint;
  vAim = aim;
  vShape = shape;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}
`;

//the way a pixel looks, from its picture: black for straight up
var NORMAL_OF = `
vec3 normalOf(vec4 t) {
  if (t.r + t.g + t.b < 0.002) return vec3(0.0, 0.0, 1.0);
  return normalize(t.rgb * 2.0 - 1.0);
}
`;

var LAMP_FS = `#version 300 es
precision highp float;

uniform sampler2D normals;
uniform sampler2D heights;
uniform vec2 size;
uniform float unit;
//the screen back onto the ground, and how far up it a unit up goes
uniform mat2 unground;
uniform vec2 rise;

flat in vec4 vLamp;
flat in vec4 vTint;
flat in vec4 vAim;
flat in vec4 vShape;

out vec4 light;
${NORMAL_OF}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  float h = texelFetch(heights, px, 0).r * 255.0;
  vec3 n = normalOf(texelFetch(normals, px, 0));

  //from the lamp to the pixel in the world, as it is seen: across the
  //screen x - y, up it -(x + y) / 2 - z, a pixel a unit - or from above
  //as it is from there (PROJECTIONS)
  vec2 d = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - rise * h - vLamp.xy;
  vec3 p = vec3(unground * d, h - vLamp.z);
  float far = length(p);
  float reach = vLamp.w;

  if (far >= reach) discard;

  vec3 l = -p / max(far, 0.001);
  //how squarely it faces the lamp - wrapped round as far as the lamp's
  //shape says, so the lit side of a thing does not end in a hard line
  float wrap = vShape.x;
  float facing = clamp((dot(n, l) + wrap) / (1.0 + wrap), 0.0, 1.0);
  //falling off to nothing: as bright as it is under the lamp, there - or,
  //for a lamp with no foot, close by it
  float under = 1.0 - (vLamp.z * vLamp.z) / (reach * reach);
  float k = (1.0 - (far * far) / (reach * reach)) / mix(1.0, max(under, 0.05), vShape.y);

  //a lamp shining down, as a street light does under its shade: all of it
  //in a cone under it (vShape.z the cosine of half of it), and a little of
  //it out to the sides (vShape.w) - only below the lamp, none of it up - so
  //that a wall is lit from its foot up as far as the light reaches it, not
  //in a band of its own at the lamp's height
  if (vShape.z > 0.0) {
    float down = -p.z / max(far, 0.001);
    float cone = smoothstep(vShape.z, mix(vShape.z, 1.0, 0.3), down);
    float side = vShape.w * smoothstep(0.0, 0.6, down);

    k *= max(cone, side);
  }

  //a headlight's cone, along the ground the way it shines
  if (vAim.z > -1.0) {
    vec2 g = normalize(p.xy + vec2(0.0001));
    k *= smoothstep(vAim.z, mix(vAim.z, 1.0, 0.5), dot(g, vAim.xy));
  }

  //half as much stored, for twice as much to fit
  light = vec4(vTint.rgb * vTint.a * k * facing * 0.5, 1.0);
}
`;

//how many points a bolt of lightning has (client/weather bolt)
var BOLT = 12;

var LIT_FS = `#version 300 es
precision highp float;
#define BOLT ${BOLT}

uniform sampler2D albedo;
uniform sampler2D normals;
uniform sampler2D shine;
uniform sampler2D light;
uniform vec2 size;
//the city's pixels across one of the frame's (UNIT), and as many mip
//levels of the lamps' light as that is (log2)
uniform float unit;
uniform float lodShift;
//how much of the light map the frame takes: 1, or in the targets' corner
//less (GLView madeW)
uniform vec2 fit;
//where the world's origin is on the screen, for the dither to stay put
uniform vec2 origin;
//the light of the sky, of the sun and which way it is
uniform vec3 ambient;
uniform vec3 sunLight;
uniform vec3 sunDir;
//whether it is night, and there is anything more to it
uniform bool night;
//whether the sun casts shadows: how high every pixel stands, and the most
//that stands over every bit of the ground on the screen (stamp) - with a
//margin round it - and the way to the sun from a pixel, a step at a time:
//along the ground on the screen, and up
uniform bool shadows;
uniform sampler2D heights;
uniform sampler2D ground;
uniform float margin;
uniform vec3 sunStep;
//the way the world is looked at (PROJECTIONS): the ground onto the screen,
//how far up it a unit up goes, and the screen as it is seen from the side
uniform mat2 onScreen;
uniform vec2 rise;
uniform mat2 toSide;

//the weather (client/weather): how much of the sky is cloud - its shadows
//drifting over the city, how far they have drifted, and how grey the day
//is for it; the fog - how thick, and its colour; how much the lamps' light
//glows in the air, and how much the city's lights light the sky over it at
//night; how wet the ground is, and how hard it rains, the rain slanting by
//the wind; a flash of lightning, and the bolt of it; and the time, s, for
//the rain to fall by
uniform float cloud;
uniform vec2 cloudAt;
//where the shadows of the two layers of cloud are: as they have drifted,
//and as the sun puts them (client/lighting CLOUDS)
uniform vec4 clouds;
//the ground on the screen as it would be with the camera unturned, for what
//goes by the ground - the clouds, the fog, puddles - to stay on the same
//ground whichever way round it looks (client/lighting unturned)
uniform mat2 unturn;
uniform float grey;
uniform float fog;
uniform vec3 fogColor;
uniform float haze;
uniform float glowSky;
uniform float wet;
uniform float rain;
uniform float slant;
uniform float flash;
uniform vec2 bolt[BOLT];
uniform bool bolted;
uniform float time;

out vec4 color;
${NORMAL_OF}
//as many thirds of light as a pixel can take from the lamps, over its own
//colour: no more than a third over, for nothing to be lit white
const float MOST_STEPS = 4.0;
//how much of a lamp's light is lost in full daylight
const float DAY_DIM = 0.88;
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

//how far out from the middle of the screen to its edges the fog begins -
//clear inside that - and where it is as thick as it gets, past the edges
//towards the corners
const float FOG_CLEAR = 0.3;
const float FOG_THICK = 1.25;
//how much of it there is round where the eye is, of what there is further
//out; how high its layer lies at the thinnest of a bank, and how much
//higher at the thickest, a pixel a unit; and how quickly it thickens the
//deeper in it
const float FOG_NEAR = 0.3;
const float FOG_LOW = 12.0;
const float FOG_HIGH = 60.0;
const float FOG_DENSE = 0.045;

//how long the clouds take to change, s - the big of them, what is on them,
//and their edges - about as long as it takes for one to be another shape;
//and where in the noise they make the sky clears, with no cloud at all
const vec3 CLOUD_CHANGE = vec3(90.0, 40.0, 18.0);
const float CLOUD_EDGE = 0.83;
//how big the clouds are, as a share of the noise they are made of
const float CLOUD_SIZE = 1.2;

//how many steps towards the sun a pixel looks for what stands in its way,
//and how much higher than the way to the sun that has to be
const int SHADOW_STEPS = 32;
const float SHADOW_BIAS = 2.0;
//how far out from the side of anything, along the ground on the screen
const float SHADOW_OUT = 2.5;

//whether a pixel is in the shadow of anything: from the pixel, the way to
//the sun - over the ground under it on the screen, and up as it goes - and
//anything standing on the ground along it higher than that, or standing
//clear of it as high as that (stamp): the jib of a crane throws its shadow
//as far out as it is high, not all the way from under it. As high as that
//is a step of the way up at least, so that something thin is not stepped
//over. Each pixel starts a little further along than the next, dithered as
//the lamps' light is, so the end of a long shadow frays rather than
//stepping
float shadowed(ivec2 px, vec3 n, float b) {
  float h = texelFetch(heights, px, 0).r * 255.0;
  vec2 under = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - rise * h + margin;
  //from a little way out from a wall or the side of anything, the way it
  //looks - not from the ground at its foot, which it stands over itself
  vec2 side = onScreen * n.xy;

  if (dot(side, side) > 0.01) under += normalize(side) * SHADOW_OUT;

  float rows = size.y + 2.0 * margin,
    cols = size.x + 2.0 * margin;

  for (int i = 0; i < SHADOW_STEPS; i++) {
    float t = float(i) + 1.0 + b;
    vec2 q = under + sunStep.xy * t;

    if (q.x < 0.0 || q.y < 0.0 || q.x >= cols || q.y >= rows) return 0.0;

    //the map is of the frame's pixels
    vec2 m = q / unit;
    vec4 g = texelFetch(ground, ivec2(int(m.x), int(rows / unit - 1.0 - floor(m.y))), 0);
    float ray = h + sunStep.z * t + SHADOW_BIAS;

    if (g.r * 255.0 > ray) return 1.0;
    if (g.g * 255.0 > ray && (1.0 - g.b) * 255.0 <= ray + max(sunStep.z, 1.0)) return 1.0;
  }

  return 0.0;
}

//step(edge + (b - 0.5) * w, x), the edge dithered by b over w of it
float dstep(float edge, float w, float b, float x) {
  return step(edge + (b - 0.5) * w, x);
}

//a number 0..1 for a point - a whole one, every caller's is - always the
//same for it. Hashed as whole numbers, not by fract() of floats: a float
//hash gives the corner a cell of noise shares with the next a different
//number in each, wherever a GPU's compiler reorders the sums (as Intel's
//Xe2 does - Core Ultra 200V), and the clouds come apart in hard straight
//edges along the cells
uint hashu(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  return v.x ^ v.y ^ v.z;
}

float hash3(vec3 p) {
  return float(hashu(uvec3(ivec3(floor(p + 0.5)))) >> 8u) / 16777216.0;
}

float hash(vec2 p) {
  return hash3(vec3(p, 0.0));
}

//smooth noise 0..1 over p, a whole number apart a cell - and the same
//going on through a third (noise3), for something to change as it goes
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec2 e = vec2(1.0, 0.0);
  return mix(
    mix(mix(hash3(i), hash3(i + e.xyy), u.x),
      mix(hash3(i + e.yxy), hash3(i + e.xxy), u.x), u.y),
    mix(mix(hash3(i + e.yyx), hash3(i + e.xyx), u.x),
      mix(hash3(i + e.yxx), hash3(i + e.xxx), u.x), u.y), u.z);
}

//smooth noise 0..1 over p, a whole number apart a cell
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

//a streak of rain over the pixel at p (from the world's origin, down the
//screen), in a layer of drops cell across and down, len long, falling
//speed pixels a second: whether there is one
float drop(vec2 p, vec2 cell, float len, float speed, float seed) {
  p.y -= time * speed;
  p.x -= time * speed * slant;
  //slanting with the wind, a pixel across every so many down
  p.x -= floor(p.y * slant);
  vec2 k = floor(p / cell), f = p - k * cell;
  if (hash(k + seed) > rain * 0.75) return 0.0;
  float x = floor(hash(k + seed + 7.0) * cell.x),
    y = floor(hash(k + seed + 13.0) * (cell.y - len));
  return floor(f.x) == x && f.y >= y && f.y < y + len ? 1.0 : 0.0;
}

//how far p is from the bolt of lightning, in pixels
float fromBolt(vec2 p) {
  float best = 1e6;
  for (int i = 0; i + 1 < BOLT; i++) {
    vec2 a = bolt[i], ab = bolt[i + 1] - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.001), 0.0, 1.0);
    best = min(best, length(p - a - ab * t));
  }
  return best;
}

//whether a cloud is over at, on a layer of them its own size and that
//much sparser: 1 or 0, its edges dithered by b. The clouds change as they
//go, slowly - the big of them slowest, their edges quicker - so that over a
//while one is another shape, and some thin away to nothing while others
//come up out of a clear sky (CLOUD_CHANGE)
float clouded(vec2 at, float size, float sparser, float b, float seed) {
  vec2 p = at / size;
  float t = time + seed;
  float c = noise3(vec3(p / vec2(560.0, 280.0), t / CLOUD_CHANGE.x)) * 0.7 +
    noise3(vec3(p / vec2(150.0, 75.0), t / CLOUD_CHANGE.y)) * 0.22 +
    noise3(vec3(p / vec2(40.0, 20.0), t / CLOUD_CHANGE.z)) * 0.08;

  return dstep(CLOUD_EDGE - cloud * 0.95 + sparser, 0.06, b, c);
}

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec3 a = texelFetch(albedo, px, 0).rgb;
  vec3 n = normalOf(texelFetch(normals, px, 0));
  float sun = max(dot(n, sunDir), 0.0);
  vec2 from = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - origin;
  //the frame's pixels from the world's origin: the city's, but zoomed out
  //(unit), for the dither and the rain to be of pixels there are
  vec2 pixel = vec2(gl_FragCoord.x, size.y / unit - gl_FragCoord.y) - origin / unit;
  ivec2 g4 = ivec2(floor(pixel)) & 3;
  float b = (BAYER[g4.y * 4 + g4.x] + 0.5) / 16.0;
  vec2 uv = gl_FragCoord.xy * unit / size * fit;
  float h = texelFetch(heights, px, 0).r * 255.0;
  //the ground under the pixel, from the world's origin, down the screen -
  //where it would be seen from the side, from above too, for what is laid
  //out over the ground to look the same either way
  vec2 spot = toSide * (from - rise * h);
  //and where that is as it would be seen unturned
  vec2 ground = unturn * spot;
  //flat on the ground, and of stone, tarmac or concrete - grey - for the
  //rain to stand on in puddles
  bool level = n.z > 0.9 && h < 1.5;
  float sat = max(a.r, max(a.g, a.b)) - min(a.r, min(a.g, a.b));
  bool paved = level && sat < 0.1 && dot(a, vec3(0.3333)) < 0.7;
  float puddle = 0.0;

  //wet, everything is darker - the ground most, a road most of all - and
  //on a road, where the rain lies in puddles, darker again
  if (wet > 0.0) {
    if (paved)
      puddle = dstep(0.78 - 0.22 * wet, 0.04, b,
        noise(ground / vec2(26.0, 13.0)) * 0.7 + noise(ground / vec2(9.0, 4.5)) * 0.3);
    a *= 1.0 - wet * (paved ? 0.3 + 0.2 * puddle : level ? 0.18 : 0.1);
  }

  if (shadows && sun > 0.0)
    sun *= 1.0 - shadowed(px, n, b);

  //the shadows of the clouds going over, so much of the sky as is cloud,
  //in two layers: big ones, ragged at the edges, growing and closing up as
  //more of it is, till all of it is - as dark as the shadow of anything else
  if (cloud > 0.0 && sun > 0.0)
    sun *= 1.0 - max(clouded(ground + clouds.xy, CLOUD_SIZE, 0.0, b, 0.0),
      clouded(ground + clouds.zw + vec2(7919.0, 3571.0), CLOUD_SIZE * 1.15, 0.03,
        b, 5000.0));

  vec3 lit = clamp(ambient + sun * sunLight, 0.0, 1.0);
  //what glows is as bright as its own colours, whatever the light
  float glow = texelFetch(heights, px, 0).b;
  vec3 c = a * mix(lit, vec3(1.0), glow);

  //the lamps' light, at any hour - lost in the sun by day, much of it, as
  //a lamp is in daylight: only as much as the light there is not already
  vec3 l = texelFetch(light, px, 0).rgb * 2.0;
  float most = max(l.r, max(l.g, l.b));

  if (most > 0.0) {
    //in steps of a third, dithered between them by where the pixel is
    //from the world's origin, so the pattern stays put as the city
    //scrolls. Not by the ground under it: every pixel up a wall stands
    //over the same spot of ground, and the wall would be dithered a whole
    //column at a time, in stripes
    float s = min(floor(most * 3.0 + b), MOST_STEPS) / 3.0;

    l *= s / most;
    c += a * l * (1.0 - DAY_DIM * clamp(dot(lit, vec3(0.3333)), 0.0, 1.0));
  }

  //and what shines of a building, at night
  vec3 shone = night ? texelFetch(shine, px, 0).rgb : vec3(0.0);
  c += shone;

  //the lamps' light round about, blurred: near, for the glow of it in the
  //air, and wide, for how much of the city round is lit
  vec3 near = vec3(0.0), wide = vec3(0.0);

  if (haze > 0.0 || glowSky > 0.0 || wet > 0.0) {
    near = (textureLod(light, uv, max(3.0 - lodShift, 0.0)).rgb +
      textureLod(light, uv, max(4.5 - lodShift, 0.0)).rgb) * 1.6;
    wide = (textureLod(light, uv, max(6.0 - lodShift, 0.0)).rgb +
      textureLod(light, uv, max(8.0 - lodShift, 0.0)).rgb) * 1.6;
  }

  //at night, the city's lights light the sky over it, and the sky what is
  //under it: lighter in the city than out in the woods, more so under cloud
  c += a * wide * glowSky;

  //a wet road shines with the lamps over it, a puddle most - their light
  //drawn out up it, as a wet street's is
  if (paved && wet > 0.0) {
    vec3 r = textureLod(light, uv + vec2(0.0, 4.0 / size.y * fit.y), max(1.0 - lodShift, 0.0)).rgb +
      textureLod(light, uv + vec2(0.0, 10.0 / size.y * fit.y), max(2.0 - lodShift, 0.0)).rgb +
      textureLod(light, uv + vec2(0.0, 18.0 / size.y * fit.y), max(3.0 - lodShift, 0.0)).rgb;
    c += r * wet * (0.35 + 0.9 * puddle);
    //and a puddle has the grey of the sky in it - by night, all but black
    c = mix(c, fogColor * 1.1 + r * 0.3, puddle * wet * 0.5);
  }

  //an overcast day is a grey one
  c = mix(c, vec3(dot(c, vec3(0.3, 0.55, 0.15))), grey);

  //the fog: a layer of it lying over the ground, in banks drifting with
  //the wind - thicker here, thinner there, higher and lower. Looking down
  //into it, the eye sees through as much of it as lies over what it looks
  //at: the ground deep in it, a wall less of it the higher up, the tops of
  //tall buildings standing up out of it. What lights it shows through, a
  //glow in it - the lamps' light scattered in the air round them, and the
  //windows; by day it is lit by the sun, warm of a morning. Thinner round
  //where the eye is, for what is looked at not to be lost in it, coming in
  //from FOG_CLEAR of the way out to the edges of the screen
  if (fog > 0.0) {
    vec2 at = ground + cloudAt * 0.3;
    float bank = noise(at / vec2(200.0, 100.0)) * 0.65 + noise(at / vec2(64.0, 32.0)) * 0.35;
    float top = fog * (FOG_LOW + FOG_HIGH * bank);
    float deep = max(top - h, 0.0);
    vec2 off = (gl_FragCoord.xy * unit - size * 0.5) / (0.5 * size);
    float f = (1.0 - exp(-deep * FOG_DENSE * (0.5 + bank))) *
      mix(FOG_NEAR, 1.0, smoothstep(FOG_CLEAR, FOG_THICK, length(off)));
    //a thin veil over all of it, high up too
    f = max(f, fog * 0.12);
    f = min(floor(f * 12.0 + b) / 12.0, 0.88);

    if (f > 0.0) {
      vec3 air = fogColor + sunLight * 0.22;
      c = mix(c, air, f) + (near * haze * 1.3 + shone * 0.6) * f;
    }
  }

  //and in the air round a lamp, a glow, whatever the fog - in the rain
  c += near * haze * 0.25;

  //the rain: streaks of it falling, slanting in the wind - a near layer
  //and a further one - grey by day, lit by the lamps at night; and where
  //it hits the road, a drop splashing up
  if (rain > 0.0) {
    float s = drop(pixel, vec2(9.0, 26.0), 4.0, 210.0, 0.0) +
      0.6 * drop(pixel + vec2(4.0, 11.0), vec2(6.0, 17.0), 3.0, 150.0, 31.0);
    //by night, seen only where a lamp lights it
    vec3 rc = fogColor * 1.15 + near * 1.8 + 0.05;
    c = mix(c, rc, clamp(s, 0.0, 1.0) * 0.45);

    if (paved && hash(floor(pixel) + floor(time * 9.0) * 17.0) > 1.0 - 0.006 * rain)
      c = mix(c, rc, 0.6);
  }

  //lightning: everything lit up for a moment, and the bolt
  if (flash > 0.0) {
    c += flash * (a * vec3(0.45, 0.5, 0.65) + vec3(0.06, 0.07, 0.1));
    if (bolted) {
      //(a pixel of the frame wide at the least)
      float d = fromBolt(vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit));
      c = mix(c, vec3(0.92, 0.94, 1.0), d < unit ? 1.0 : d < 3.0 * unit ? 0.35 * flash : 0.0);
    }
  }

  color = vec4(min(c, vec3(1.0)), 1.0);
}
`;

//the lines, shapes and words drawn into the pictures of the lit city as a
//canvas laid over it was (engine GLCanvas, its lit tail): their colours,
//looking up and on the ground where they mostly are (WHOLE), as deep as
//where they stand (DEPTH_OF), glowing (GLOW) - three pictures at once
var OVERLAY_LIT = `
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
//glowing as bright as its colours, whatever the light (client/glview GLOW)
uniform float glow;
//how high in the world it stands, a pixel a unit, to be hidden behind
//whatever stands nearer the eye - or below -999 for over everything
uniform float standsAt;
uniform vec2 size;
//zoomed out, the city's pixels across one of the frame's (client/glview
//UNIT)
uniform float unit;
vec4 whole(vec4 c) {
  return vec4(c.rgb, step(0.5, c.a));
}
float depthOf(float y, float z) {
  return clamp(0.5 - (2.0 * y + 3.0 * z) / 16384.0, 0.0, 1.0);
}
void main() {
  vec4 c = colour();
  if (c.a <= 0.0) discard;
  gl_FragDepth = standsAt > -999.0
    ? depthOf(size.y - gl_FragCoord.y * unit, standsAt)
    : gl_FragCoord.z;
  out0 = c;
  out1 = whole(vec4(0.0, 0.0, 0.0, c.a));
  out2 = whole(vec4(0.0, 0.0, glow, c.a));
}
`;

/**
 * @param pageSize {number} how big a page of the canvas cache is
 * @param maxPages {number} and how many there can be
 */
function GLView(pageSize, maxPages) {
  //the engine's WebGL core (engine gl/glcore.js): the context and its
  //helpers, the pages, the streams, the frame and how it reaches the canvas
  this.core = new GLCore(
    GLCore.context(document.createElement("canvas"), {
      alpha: false,
      antialias: false,
      depth: false,
      //for what is drawn over the city as lines and shapes (engine GLCanvas)
      stencil: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }),
  );
  this.canvas = this.core.canvas;
  this.gl = this.core.gl;
  //how big the frame is, and the screen it is drawn into (engine GLFrame)
  this.frame = this.core.frame;

  this.pageSize = pageSize;
  this.maxPages = maxPages;
  this.setup();

  //whether the lamps' light was left black by the frame before, all of it
  //and every smaller copy of it - for the next with no lamps to leave it so
  this.lightBlack = false;

  //what is drawn over the city as lines, shapes and words
  this.overlay = new GLCanvas(this.core, OVERLAY_LIT, 3);

  //what the GPU takes is timed with, where the browser has it (gpuPhase)
  this.timer = this.core.timer();
}

//whether what is drawn as lines, shapes and words is drawn at all - for a
//debug panel to see what the GPU takes for it
GLView.prototype.overlayShown = true;

/**
 * Times what the GPU does from here on as phase (GPU) - 0 the lit city, 1
 * its light, 2 what goes over it - or stops timing, with -1; and takes in
 * what earlier frames' timings have come back. Only while a debug panel asks
 * (engine Stats), and where the browser can.
 */
GLView.prototype.gpuPhase = function (phase) {
  var timer = this.timer;

  if (timer.ext === null) return;

  timer.stop();

  if (!Stats.enabled()) return;

  if (phase < 0) timer.poll(gpuResult, null);
  else timer.start(phase);
};

//a timing come back: none when the GPU was interrupted meanwhile
function gpuResult(self, phase, ns, disjoint) {
  if (!disjoint) Stats.gauge(GPU[phase], ns / 1e6);
}

GLView.prototype.setup = function () {
  var core = this.core,
    gl = this.gl;

  this.spriteProgram = core.program(SPRITE_VS, SPRITE_FS);
  this.plainProgram = core.program(SPRITE_VS, PLAIN_FS);
  this.lampProgram = core.program(LAMP_VS, LAMP_FS);
  this.stampProgram = core.program(STAMP_VS, STAMP_FS);
  this.xrayProgram = core.program(SPRITE_VS, XRAY_FS);
  this.litProgram = core.program(FULL_VS, LIT_FS);

  //a square, two triangles, 0..1
  this.corners = core.quad();

  //the squares of the pictures, FLOATS a square (add); the squares of what
  //is kept in sight, handed in (xray); the lamps lighting the frame,
  //LAMP_FLOATS a lamp (lamp) - how many of them: lamps.count
  this.sprites = core.stream(FLOATS, 1024);
  this.xrays = core.stream(FLOATS, 0);
  this.lamps = core.stream(LAMP_FLOATS, 64);

  //the pages, as many as there are so far, and room for more (upload)
  this.pages = core.pages(this.pageSize, this.maxPages);
  this.pages.grow(4);

  //the pictures of the screen, and the lamps' light
  this.targets = [0, 1, 2, 3].map(function () {
    return core.texture2d(true);
  });
  this.lightTex = core.texture2d(true);
  //blurred by its smaller copies (light)
  gl.bindTexture(gl.TEXTURE_2D, this.lightTex);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  //the most that stands over every bit of the ground on the screen, and
  //round it (stamp)
  this.groundTex = core.texture2d(true);
  this.groundFrame = gl.createFramebuffer();
  this.first = gl.createFramebuffer();
  this.second = gl.createFramebuffer();
  this.lightFrame = gl.createFramebuffer();
  //a stencil for the lines and shapes drawn into the lit city
  this.stencil = gl.createRenderbuffer();
  //the texels a side a pixel's colour is the mean of (MEAN; Lighting begin)
  this.means = 1;
  //the frame drawn to be enlarged onto the canvas (engine GLFrame present)
  this.frame.makeScreen();

  //the squares of the pictures, each of the batches it is drawn in: the
  //colours, the ways things look and how high they stand; what shines
  var sprites = this.sprites;

  this.vaos = [0, 1].map(function (group) {
    return [this.spriteProgram, this.plainProgram].map(function (p) {
      return sprites.vao(
        p,
        [
          ["rect", 4, 0],
          ["misc", 4, 16],
          //the colours always, and then the two this batch draws into
          //besides
          ["src0", 4, 32],
          ["src1", 4, group === 0 ? 48 : 80],
          ["src2", 4, 64],
        ],
        0,
      );
    });
  }, this);

  //the squares of what is kept in sight, drawn again where it is hidden
  this.xrayVao = this.xrays.vao(
    this.xrayProgram,
    [
      ["rect", 4, 0],
      ["misc", 4, 16],
      ["src0", 4, 32],
      ["src2", 4, 64],
    ],
    0,
  );

  //the squares of the pictures again, for what they stand over (stamp)
  this.stampVao = sprites.vao(
    this.stampProgram,
    [
      ["misc", 4, 16],
      ["rect", 4, 0],
      ["src2", 4, 64],
    ],
    0,
  );

  this.lampVao = this.lamps.vao(
    this.lampProgram,
    [
      ["lamp", 4, 0],
      ["tint", 4, 16],
      ["aim", 4, 32],
      ["shape", 4, 48],
    ],
    0,
  );

  this.fullVao = gl.createVertexArray();
  gl.bindVertexArray(this.fullVao);
  core.attribute(this.litProgram, "corner", this.corners, 2, 0, 0, 0);
  gl.bindVertexArray(null);

  this.setPasses();
};

/* --- Pages ------------------------------------------------------------- */

/**
 * A picture painted, w by h, into its slot at x, y on page (client/
 * canvascache): its pixels, not premultiplied - the pages grown to take it
 * (engine GLCore pages).
 */
GLView.prototype.upload = function (page, x, y, w, h, pixels) {
  this.pages.upload(page, x, y, w, h, pixels);
};

/* --- A frame ----------------------------------------------------------- */

/**
 * Starts a frame as viewport has it (engine Viewport; its size the engine
 * GLFrame's fit) - at night with what shines drawn too; by day, with the
 * shadows the sun casts (shadows), from whatever is drawn as far as margin
 * off the screen. The targets made again when the frame says so.
 */
//the way the world is looked at, for the shaders: from the side, or from
//straight above (PROJECTIONS) - client/lighting sets it every frame
GLView.prototype.projection = PROJECTIONS.side;

GLView.prototype.begin = function (viewport, night, shadows, margin) {
  var gl = this.gl,
    f = this.frame;

  if (f.fit(viewport, margin)) this.make(f.madeW, f.madeH, f.madeMargin, f.any);

  var any = f.any,
    backW = f.backW,
    backH = f.backH,
    backMargin = f.clearMargin;

  this.night = night;
  this.shadows = shadows;
  if (shadows) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFrame);
    gl.viewport(0, 0, backW + 2 * backMargin, backH + 2 * backMargin);
    if (any) f.clip(backW + 2 * backMargin, backH + 2 * backMargin);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  this.overlay.begin();
  gl.viewport(0, 0, backW, backH);
  if (any) f.clip(backW, backH);
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.depthMask(true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.second);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f.screen);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (any) gl.disable(gl.SCISSOR_TEST);
  gl.enable(gl.BLEND);
  this.core.alphaBlend();
};

/**
 * The picture of how high every pixel of the frame just drawn stands, as it
 * is drawn (SPRITE_FS): red how high, a pixel a unit, alpha whether there is
 * anything there - its rows from the bottom up, w by h (client/turner).
 *
 * @returns {{data: Uint8Array, w: number, h: number}}
 */
//whether only the city is drawn - nothing over it, neither the layers
//over the lit ones nor the lines, shapes and words on any but the grid over
//the ground (client/lighting calm)
GLView.prototype.bare = false;

GLView.prototype.readHeights = function () {
  var gl = this.gl,
    f = this.frame,
    w = f.backW,
    h = f.backH,
    data = new Uint8Array(w * h * 4);

  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.first);
  gl.readBuffer(gl.COLOR_ATTACHMENT0 + HEIGHT);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
  Stats.count(READS, 1);
  gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);

  return f.unit === 1 ? { data: data, w: w, h: h } : upscale(f, data);
};

//zoomed out, the heights read at the frame's
//pixels as the city's: each of those the frame's pixel it falls in, rows
//from the bottom up still
function upscale(f, data) {
  var u = f.unit,
    bw = f.backW,
    bh = f.backH,
    w = Math.ceil(f.width),
    h = Math.ceil(f.height),
    out = new Uint8Array(w * h * 4),
    from = new Uint32Array(data.buffer),
    to = new Uint32Array(out.buffer),
    x,
    y,
    row;

  for (y = 0; y < h; y++) {
    //from the top, then back to rows from the bottom
    row = (bh - 1 - Math.min(bh - 1, Math.floor((h - 1 - y) / u))) * bw;
    for (x = 0; x < w; x++)
      to[y * w + x] = from[row + Math.min(bw - 1, Math.floor(x / u))];
  }

  return { data: out, w: w, h: h };
}

/**
 * The frame is done: on the device's pixels, enlarged onto the canvas
 * (client/lighting end; engine GLFrame present).
 */
GLView.prototype.present = function () {
  this.frame.present();
};

//the targets made w by h, the ground's map margin more all round - fixed,
//the screen's too (engine GLFrame sizeScreen)
GLView.prototype.make = function (w, h, margin, any) {
  var core = this.core,
    t = this.targets;

  core.size(this.groundTex, w + 2 * margin, h + 2 * margin);
  core.attach(this.groundFrame, [this.groundTex]);

  t.concat([this.lightTex]).forEach(function (tex) {
    core.size(tex, w, h);
  });

  core.attach(this.first, [t[ALBEDO], t[NORMAL], t[HEIGHT]]);
  core.depthStencil(this.stencil, w, h);
  core.attachDepthStencil(this.first, this.stencil);
  core.attach(this.second, [t[SHINE]]);
  //what shines is hidden behind what stands nearer too, for the particles
  //drawn into it after everything else of their layer (particles)
  core.attachDepthStencil(this.second, this.stencil);
  core.attach(this.lightFrame, [this.lightTex]);
  //made again, it is clear, not black
  this.lightBlack = false;

  //for the lines and shapes drawn over the city as they are (GLCanvas)
  if (any) this.frame.sizeScreen(w, h, this.stencil);
};

//where the world's origin is on the screen, this frame (client/lighting
//begin) - for the dither of what is drawn see-through to stay put
GLView.prototype.origin = [0, 0];

/**
 * A square of a picture to draw, at x, y on the screen, w by h, as see-
 * through as alpha: the floats for the rest of it (see FLOATS), from
 * offset on, to be filled in - by client/cachedsprite glQuad.
 *
 * @param [elev] {number} how high the ground under it is on the screen
 * @param [dither] {boolean} see-through a pixel at a time, dithered, rather
 *        than blended - the way pixel art is (smoke)
 * @param [over] {number} how high over the ground the whole of it is on the
 *        screen, for a picture with no heights of its own (smoke): lit, and
 *        in the shade, where it is up in the air - not as the ground behind
 *        it
 * @returns {Float32Array} where to fill them in
 */
GLView.prototype.add = function (x, y, w, h, alpha, elev, dither, over) {
  var o = this.sprites.next(),
    d = this.sprites.data;

  d[o] = x;
  d[o + 1] = y;
  d[o + 2] = w;
  d[o + 3] = h;
  d[o + 4] = alpha;
  d[o + 5] = elev || 0;
  d[o + 6] = dither ? 1 : 0;
  d[o + 7] = over || 0;
  this.offset = o + 8;

  return d;
};

//keeps the square just added, its floats filled in
GLView.prototype.keep = function () {
  this.sprites.keep();
};

//where the squares of the layer's particles start, -1 for none (particles)
GLView.prototype.particlesFrom = -1;

/**
 * The squares added from now until the layer is drawn are particles - puffs
 * of smoke (client/smoke): drawn after the rest of the layer, in one batch,
 * each as near as its middle (the shader's billboard) and hidden behind what
 * of the layer stands nearer, rather than sorted in among it.
 */
GLView.prototype.particles = function () {
  this.particlesFrom = this.sprites.count;
};

/**
 * Draws the squares added since, and over them what was drawn as lines,
 * shapes and words (engine GLCanvas) - into the pictures of the screen of
 * the lit city (lit), or over it as they are; and by day, what the lit ones
 * not on flat ground stand over into the map of the ground (stamp): the
 * layer kind's passes (setPasses), each as its when says.
 */
GLView.prototype.flush = function (lit, flat, sight) {
  var all = this.sprites.count,
    n = this.particlesFrom >= 0 ? this.particlesFrom : all;

  this.sprites.count = 0;
  this.particlesFrom = -1;

  if (n > 0) {
    Stats.count(SQUARES, n);
    this.sprites.upload(0, n);
    this.run(lit ? this.litPasses : this.plainPasses, flat, n);
  }

  //the particles, after the rest of the layer, in one batch each
  if (all > n) {
    Stats.count(SQUARES, all - n);
    this.sprites.upload(n, all - n);
    this.run(lit ? this.litParticles : this.plainPasses, flat, all - n);
  }

  //what is kept in sight, where anything stands in front of it: drawn again,
  //every other pixel of it in sight.tint, glowing
  if (lit && sight && sight.count > 0) {
    this.xrays.upload(0, sight.count, sight.floats);
    this.tint = sight.tint;
    this.core.draw(this.xrayPass, sight.count);
  }

  //(and of a city drawn bare, only the grid over its ground)
  if (!this.overlayShown) this.overlay.discard();
  else if (this.overlay.any() && (!this.bare || lit))
    this.overlay.draw(lit ? this.first : this.frame.screen, lit, this.bare);
  //every layer starts drawing as a canvas of its own would
  this.overlay.reset();
};

//passes, n squares each, those whose when holds (engine GLCore draw)
GLView.prototype.run = function (passes, flat, n) {
  for (var i = 0; i < passes.length; i++) {
    var when = passes[i].data.when;

    if (when === null || when(this, flat)) this.core.draw(passes[i], n);
  }
};

//the colour of what is kept in sight, this layer (flush, xray's uniforms)
GLView.prototype.tint = null;

/**
 * The passes a layer's squares are drawn in, by the kind of layer (engine
 * GLCore pass): lit - into the lit city's three pictures, each pixel as near
 * as it stands (ALWAYS: in their order); at night what shines into its own,
 * no test; by day what they stand over into the map of the ground, the most
 * of it (MAX), nothing on flat ground. The layer's particles the same, each
 * as near as its middle (the shader's billboard), only where nearer than
 * what is there (LEQUAL), how near kept in the lit city. Unlit, as they are
 * painted onto the screen (the engine's PLAIN_FS), but for a city drawn
 * bare. And what is kept in sight, drawn again where something nearer hides
 * it (GREATER).
 */
GLView.prototype.setPasses = function () {
  var gl = this.gl,
    pass = GLCore.pass,
    first = { framebuffer: this.first, margin: false },
    second = { framebuffer: this.second, margin: false },
    ground = { framebuffer: this.groundFrame, margin: true },
    screen = this.frame.target,
    sprite = this.spriteProgram,
    view = this;

  function sprites(target, vao, outputs, depth, colours, billboard, when) {
    return pass({
      target: target,
      program: target === screen ? view.plainProgram : sprite,
      vao: vao,
      outputs: outputs,
      depth: depth,
      uniforms: spriteUniforms,
      owner: view,
      data: { colours: colours, billboard: billboard, when: when },
    });
  }

  var stamp = pass({
      target: ground,
      program: this.stampProgram,
      vao: this.stampVao,
      blend: { equation: gl.MAX, src: gl.ONE, dst: gl.ONE },
      depth: false,
      unbind: true,
      uniforms: stampUniforms,
      owner: this,
      data: { when: stamped },
    }),
    all = { func: gl.ALWAYS, write: true },
    nearer = { func: gl.LEQUAL, write: true },
    behind = { func: gl.LEQUAL, write: false };

  this.litPasses = [
    sprites(first, this.vaos[0][0], 3, all, true, false, null),
    sprites(second, this.vaos[1][0], 1, null, false, false, atNight),
    stamp,
  ];
  this.litParticles = [
    sprites(first, this.vaos[0][0], 3, nearer, true, true, null),
    sprites(second, this.vaos[1][0], 1, behind, false, true, atNight),
    stamp,
  ];
  this.plainPasses = [
    sprites(screen, this.vaos[0][1], 0, null, true, false, unbare),
  ];
  this.xrayPass = pass({
    target: first,
    program: this.xrayProgram,
    vao: this.xrayVao,
    outputs: 3,
    depth: { func: gl.GREATER, write: false },
    unbind: true,
    uniforms: xrayUniforms,
    owner: this,
    data: { when: null },
  });
};

//when a pass is drawn: at night; by day, off flat ground, the shadows on;
//not of a city drawn bare
function atNight(view) {
  return view.night;
}

function stamped(view, flat) {
  return !flat && view.shadows;
}

function unbare(view) {
  return !view.bare;
}

//the uniforms of a batch of squares (SPRITE_FS, PLAIN_FS): the pages, the
//frame, and - those the program has - which of the pictures, the dither's
//origin, particles or not, the means
function spriteUniforms(view, pass) {
  var gl = view.gl,
    core = view.core,
    f = view.frame,
    p = pass.program,
    loc;

  project(core, p, view.projection);
  view.pages.use(core, p);
  gl.uniform2f(core.uniform(p, "size"), f.width, f.height);
  gl.uniform1f(core.uniform(p, "unit"), f.unit);
  loc = core.uniform(p, "colours");
  if (loc !== null) gl.uniform1i(loc, pass.data.colours ? 1 : 0);
  loc = core.uniform(p, "origin");
  if (loc !== null) gl.uniform2f(loc, view.origin[0], view.origin[1]);
  loc = core.uniform(p, "billboard");
  if (loc !== null) gl.uniform1i(loc, pass.data.billboard ? 1 : 0);
  loc = core.uniform(p, "means");
  if (loc !== null) gl.uniform1i(loc, view.means);
}

//the map of the ground's: the frame with the margin round it
function stampUniforms(view, pass) {
  var gl = view.gl,
    core = view.core,
    f = view.frame,
    p = pass.program,
    m = f.margin;

  project(core, p, view.projection);
  view.pages.use(core, p);
  gl.uniform2f(core.uniform(p, "size"), f.width + 2 * m, f.height + 2 * m);
  gl.uniform1f(core.uniform(p, "unit"), f.unit);
  gl.uniform1f(core.uniform(p, "margin"), m);
}

function xrayUniforms(view, pass) {
  var gl = view.gl,
    core = view.core,
    f = view.frame,
    p = pass.program,
    t = view.tint;

  project(core, p, view.projection);
  view.pages.use(core, p);
  gl.uniform2f(core.uniform(p, "size"), f.width, f.height);
  gl.uniform1f(core.uniform(p, "unit"), f.unit);
  gl.uniform3f(core.uniform(p, "tint"), t[0], t[1], t[2]);
}

/**
 * Lights the city drawn so far into the frame: by the sun, and at night by
 * every lamp.
 *
 * @param count {number} how many of the lamps put in this frame (lamp) to
 *        light it with - at night, every lamp on the screen
 * @param sky {{ambient, sun, dir, step}} the light of the sky and the sun,
 *        0..1, which way the sun is, and by day the way to it a step at a
 *        time, along the ground on the screen and up (see LIT_FS shadowed)
 * @param origin {number[]} where the world's origin is on the screen
 */
GLView.prototype.light = function (count, sky, origin) {
  var gl = this.gl,
    core = this.core,
    f = this.frame,
    t = this.targets,
    w = f.width,
    h = f.height;

  gl.disable(gl.BLEND);

  //the lamps' light, at any hour: by day there are fewer of them on - a
  //police car's, the cars' indicators and brake lights, the beacons
  //- by day mostly none, and black it is still from the frame before, if
  //that had none either: nothing to be done to it
  if (count > 0 || !this.lightBlack) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lightFrame);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (count > 0) {
      this.lamps.upload(0, count);
      gl.useProgram(this.lampProgram);
      project(core, this.lampProgram, this.projection);
      core.bind(this.lampProgram, "normals", t[NORMAL], 0);
      core.bind(this.lampProgram, "heights", t[HEIGHT], 1);
      gl.uniform2f(core.uniform(this.lampProgram, "size"), w, h);
      gl.uniform1f(core.uniform(this.lampProgram, "unit"), f.unit);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.lampVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      Stats.count(DRAWS, 1);
      Stats.count(LAMPS, count);
      gl.disable(gl.BLEND);
    }

    //smaller and smaller copies of it, for it blurred: the glow of the
    //lamps in the fog, how lit the city is round about
    gl.bindTexture(gl.TEXTURE_2D, this.lightTex);
    gl.generateMipmap(gl.TEXTURE_2D);
    this.lightBlack = count === 0;
  }

  var p = this.litProgram;

  gl.bindFramebuffer(gl.FRAMEBUFFER, f.screen);
  gl.useProgram(p);
  project(core, p, this.projection);
  core.bind(p, "albedo", t[ALBEDO], 0);
  core.bind(p, "normals", t[NORMAL], 1);
  core.bind(p, "shine", t[SHINE], 3);
  core.bind(p, "light", this.lightTex, 4);
  core.bind(p, "heights", t[HEIGHT], 5);
  core.bind(p, "ground", this.groundTex, 6);
  gl.uniform1i(core.uniform(p, "shadows"), this.shadows ? 1 : 0);
  gl.uniform1f(core.uniform(p, "margin"), f.margin);
  gl.uniform3fv(core.uniform(p, "sunStep"), sky.step || STRAIGHT_UP);
  gl.uniform2f(core.uniform(p, "size"), w, h);
  gl.uniform1f(core.uniform(p, "unit"), f.unit);
  gl.uniform1f(core.uniform(p, "lodShift"), Math.log2(f.unit));
  gl.uniform2f(core.uniform(p, "fit"), f.backW / f.madeW, f.backH / f.madeH);
  gl.uniform2f(core.uniform(p, "origin"), origin[0], origin[1]);
  gl.uniform3fv(core.uniform(p, "ambient"), sky.ambient);
  gl.uniform3fv(core.uniform(p, "sunLight"), sky.sun);
  gl.uniform3fv(core.uniform(p, "sunDir"), sky.dir);
  gl.uniform1i(core.uniform(p, "night"), this.night ? 1 : 0);
  weather(core, p, sky.weather || NO_WEATHER, h);
  gl.bindVertexArray(this.fullVao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);

  gl.enable(gl.BLEND);
  core.alphaBlend();
};

//the way to the sun with none: straight up
var STRAIGHT_UP = [0, 0, 1];

//no weather at all: a clear day, dry
var NO_WEATHER = {
  cloud: 0,
  cloudAt: [0, 0],
  clouds: [0, 0, 0, 0],
  unturn: [1, 0, 0, 1],
  grey: 0,
  fog: 0,
  fogColor: [0.7, 0.72, 0.75],
  haze: 0,
  glowSky: 0,
  wet: 0,
  rain: 0,
  slant: 0,
  flash: 0,
  bolt: null,
  time: 0,
};

var boltData = new Float32Array(BOLT * 2);

//the weather into the lighting's uniforms (LIT_FS)
function weather(core, p, w) {
  var gl = core.gl;

  gl.uniform1f(core.uniform(p, "cloud"), w.cloud);
  gl.uniform2fv(core.uniform(p, "cloudAt"), w.cloudAt);
  gl.uniform4fv(core.uniform(p, "clouds"), w.clouds);
  gl.uniformMatrix2fv(core.uniform(p, "unturn"), false, w.unturn);
  gl.uniform1f(core.uniform(p, "grey"), w.grey);
  gl.uniform1f(core.uniform(p, "fog"), w.fog);
  gl.uniform3fv(core.uniform(p, "fogColor"), w.fogColor);
  gl.uniform1f(core.uniform(p, "haze"), w.haze);
  gl.uniform1f(core.uniform(p, "glowSky"), w.glowSky);
  gl.uniform1f(core.uniform(p, "wet"), w.wet);
  gl.uniform1f(core.uniform(p, "rain"), w.rain);
  gl.uniform1f(core.uniform(p, "slant"), w.slant);
  gl.uniform1f(core.uniform(p, "flash"), w.flash);
  gl.uniform1f(core.uniform(p, "time"), w.time);
  gl.uniform1i(core.uniform(p, "bolted"), w.bolt ? 1 : 0);

  if (w.bolt) {
    for (var i = 0; i < BOLT; i++) {
      var q = w.bolt[Math.min(i, w.bolt.length - 1)];

      boltData[i * 2] = q[0];
      boltData[i * 2 + 1] = q[1];
    }
    gl.uniform2fv(core.uniform(p, "bolt"), boltData);
  }
}

GLView.BOLT = BOLT;
GLView.WRAP = WRAP;
GLView.PROJECTIONS = PROJECTIONS;

/**
 * A lamp to light the frame with (light), put in after the ones before it
 * since begin: at x, y on the screen, the spot on the ground under it, z
 * over that; how far it reaches; its colour r, g, b 0..1, and how bright it
 * is; for a lamp shining one way, that way along the ground on the screen
 * ax, ay and the cosine of half of how wide, cone - else 0, 0 and -1; how
 * tall what it lights is reached up; wrap, how far round what it lights it
 * reaches (WRAP); foot, 0 for its peak to be how bright it is close by
 * rather than on the ground under it, else 1; down, for a lamp shining down
 * in a cone, the cosine of half of it, else 0; and spill, how much of its
 * light still goes out to the sides of that cone, below the lamp.
 */
GLView.prototype.lamp = function (
  x,
  y,
  z,
  reach,
  r,
  g,
  b,
  peak,
  ax,
  ay,
  cone,
  tall,
  wrap,
  foot,
  down,
  spill,
) {
  var o = this.lamps.next(),
    d = this.lamps.data;

  d[o] = x;
  d[o + 1] = y;
  d[o + 2] = z;
  d[o + 3] = reach;
  d[o + 4] = r;
  d[o + 5] = g;
  d[o + 6] = b;
  d[o + 7] = peak;
  d[o + 8] = ax;
  d[o + 9] = ay;
  d[o + 10] = cone;
  d[o + 11] = tall;
  d[o + 12] = wrap;
  d[o + 13] = foot;
  d[o + 14] = down;
  d[o + 15] = spill;
  this.lamps.keep();
};

GLView.FLOATS = FLOATS;
GLView.SKIP = SKIP;
GLView.DARK = DARK;
GLView.FROM = FROM;
GLView.GLOW = GLOW;

export default GLView;
