// The deferred renderer's shaders (DeferredRenderer): the sprites into the
// G-buffer (SPRITE_FS), what is kept in sight (XRAY_FS), what stands over the
// ground into its map (STAMP), the lamps' light (LAMP), the lit pass with the
// sun, the shadow march, clouds, fog, rain and lightning (litFS) and the
// lit tail of the lines drawn into the G-buffer (OVERLAY_LIT). The numbers
// a world tunes the look by are parameters (LOOK, the defaults). See the
// engine's skill rendering.
import { FETCH, UNIT, MEAN } from "../gl/shaders.js";

/**
 * The numbers of the lighting model a world may hand in (DeferredRenderer
 * look), each by default as here - put into the shaders' text as they are
 * made, as constants: no uniform, no call of a frame more.
 */
export var LOOK = {
  //as many thirds of light as a pixel can take from the lamps, over its own
  //colour: no more than a third over, for nothing to be lit white
  mostSteps: 4,
  //how much of a lamp's light is lost in full daylight
  dayDim: 0.88,
  //how far out from the middle of the screen to its edges the fog begins -
  //clear inside that - and where it is as thick as it gets, past the edges
  //towards the corners
  fogClear: 0.3,
  fogThick: 1.25,
  //how much of it there is round where the eye is, of what there is further
  //out; how high its layer lies at the thinnest of a bank, and how much
  //higher at the thickest, a pixel a unit; and how quickly it thickens the
  //deeper in it
  fogNear: 0.3,
  fogLow: 12,
  fogHigh: 60,
  fogDense: 0.045,
  //the haze by height (begin's level; lit.md, Haze by height), a pixel a
  //unit up: clear within heightClear of the camera's ground; below it, up
  //to heightBelow of the haze heightDeep down; above, up to heightAbove of
  //it heightHigh up
  heightClear: 32,
  heightBelow: 0.6,
  heightDeep: 560,
  heightAbove: 0.3,
  heightHigh: 360,
  //how long the clouds take to change, s - the big of them, what is on them,
  //and their edges - about as long as it takes for one to be another shape;
  //and where in the noise they make the sky clears, with no cloud at all
  cloudChange: [90, 40, 18],
  cloudEdge: 0.83,
  //how big the clouds are, as a share of the noise they are made of
  cloudSize: 1.2,
  //how wide a cloud's edge is dithered over, in its noise: what it shades
  //fading out across it, not cut along a line
  cloudSoft: 0.1,
  //how much of the sun's light a cloud lets down all round under it, none
  //of it from the sun's way: lighter than the shadow of anything, flat
  cloudLight: 0.3,
  //how many steps towards the sun a pixel looks for what stands in its way,
  //and how much higher than the way to the sun that has to be
  shadowSteps: 32,
  shadowBias: 2,
  //how far out from the side of anything, along the ground on the screen
  shadowOut: 2.5,
  //how far along the ground on the screen a pixel looks towards the sun at
  //each step (render/cameras sunStep)
  shadowStep: 2,
  //snow (sky.weather snow): how much a face has to look up for any to lie
  //on it, and from how flat on all of it there is; its colour, and the
  //packed snow on a road
  snowUp: 0.4,
  snowFlat: 0.85,
  snowColor: [0.93, 0.95, 0.98],
  snowPacked: [0.78, 0.8, 0.84],
  //how far out from a road's side the snow next to it drifts over it,
  //pixels of the city; and how much the drifts over snow tilt it
  snowBank: 9,
  snowBump: 0.2,
  //how much of the snow there is a tree's leaves take, at the most
  snowLeaves: 0.7,
  //snow falling (sky.weather falling, blizzard): in so many layers of
  //flakes, each a sheet of them at its own height, from the ground up to
  //fallTop pixels (over the tallest building); how fast they come down,
  //pixels a second; a flake a cell of the ground so many of the city's
  //pixels across at the most, and how many cells have one of a layer as it
  //snows its hardest; how far a flake tumbles either way, the city's
  //pixels; for how long a flake's going is drawn as a streak, s (only the
  //blizzard's are long enough to show)
  fallLayers: 16,
  fallTop: 180,
  fallSpeed: 24,
  fallCell: 14,
  fallDense: 0.07,
  fallSway: 1.2,
  fallExposure: 0.05,
  //in a blizzard the snow blown along the ground, up to so many pixels
  //high
  driftHigh: 7,
};

//how high a step of the haze's level is, a pixel a unit: as high as a
//step of a world's ground, about (lit.md, Haze by height)
var LEVEL_STEP = 8;

//a number as GLSL has a float: 12 as 12.0
function f(x) {
  return Number.isInteger(x) ? x + ".0" : String(x);
}

//which way a pixel looks, and how high it stands, are not colours to be
//mixed: half of the way one looks and half of black is another way
//altogether, a see-through pixel - smoke, a shadow, a line over the grass -
//turning what is under it away from the sun. They are taken whole from
//what is drawn over them where it is mostly there, and left as they were
//where it is mostly not.
export var WHOLE = `
vec4 whole(vec4 c) {
  return vec4(c.rgb, step(0.5, c.a));
}
`;

//how near the eye a pixel is, as the depth buffer has it: the camera looks
//down the same way at everything, so a pixel y down the screen (from its
//top) and z high in the world (a pixel a unit) is as near as 2y + 3z -
//down the screen and up nearer, along the way the eye looks (from screen
//down = -(x + y) / 2 - z) - or from straight above, as near as it is high
//(depthWeights, PROJECTIONS). 0 nearest, 1 furthest; over 65536 so ground
//~1000 steps high (Terragen's peaks) still has room before the clamp
export var DEPTH_OF = `
uniform vec2 depthWeights;
float depthOf(float y, float z) {
  return clamp(0.5 - (depthWeights.x * y + depthWeights.y * z) / 65536.0, 0.0, 1.0);
}
`;

export var SPRITE_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray pages;
uniform vec2 size;
//where the world's origin is on the screen, for a dithered picture's
//pattern to stay put as the lamps' light does
uniform vec2 origin;
//the haze by height: on or not, and how high the camera's ground is, a
//pixel a unit (begin's level)
uniform vec2 heightFog;
const float LEVEL_STEP = ${f(LEVEL_STEP)};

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
//what is drawn over the city under it, and how much of it, cleared where
//it is - or a puff laid in it (OVERLAY_LIT)
layout(location = 3) out vec4 out3;
layout(location = 4) out vec4 out4;
${FETCH}${UNIT}${MEAN}
//which pixel of the square this is, from its top left
ivec2 local() {
  return ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
}

//how high the ground it stands on is from the camera's, in LEVEL_STEPs
//round 128, in the green of covered (lit.md, Haze by height) - 0 for none
float levelCode() {
  if (heightFog.x < 0.5) return 0.0;
  return (1.0 + clamp(floor((vElev - heightFog.y) / LEVEL_STEP + 127.5), 0.0, 254.0)) / 255.0;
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
//in the green, and the foot of that in the blue (the world's Layers
//finish), which is not its glowing
vec4 tall(vec4 src, ivec2 at, float shape) {
  vec3 t = drawn(src, at, shape).rgb;

  if (src.w > 1.5 && src.w < 2.5) t.b = 0.0;

  return vec4(t, src.w < 0.5 ? 0.0 : shape);
}

uniform bool colours;
uniform vec4 albedoSrc;
//a puff of smoke, drawn after what it is among (DeferredRenderer particles): as near
//as its middle is, a little nearer by half its height, all of it - hidden
//where what is drawn before it stands nearer. One with heights of its own
//standing on the ground (over -1: an animal) is as near as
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
    //a picture clears what was drawn over the city under it; a puff is laid
    //over the snow as the lines are; an animal leaves it
    out3 = !billboard
      ? vec4(0.0, 0.0, 0.0, step(0.5, shape))
      : solid
        ? vec4(0.0)
        : vec4(out0.rgb, shape);
    out4 = !billboard
      ? vec4(0.0, levelCode(), 0.0, step(0.5, shape))
      : solid
        ? vec4(0.0)
        : vec4(1.0, levelCode(), 0.0, shape);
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

//what is kept in sight (the world's xray squares) where something stands
//in front of it: in its own colour, every other pixel of it, glowing - drawn
//only where what is there is well nearer the eye than it is
export var XRAY_FS = `#version 300 es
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
export var STAMP_VS = `#version 300 es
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

export var STAMP_FS = `#version 300 es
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

export var LAMP_VS = `#version 300 es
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

export var LAMP_FS = `#version 300 es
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

//how many points a bolt of lightning has (the weather's bolt)
export var BOLT = 12;

/**
 * The lit pass, its numbers as look has them (LOOK).
 */
export function litFS(look) {
  return `#version 300 es
precision highp float;
#define BOLT ${BOLT}

uniform sampler2D albedo;
uniform sampler2D normals;
uniform sampler2D shine;
//what is drawn over the city, on its own (OVERLAY_LIT): premultiplied, and
//how much of it there is in the red of covered - if the GPU has them (overs)
uniform sampler2D overlaid;
uniform sampler2D covered;
uniform bool overs;
uniform sampler2D light;
uniform vec2 size;
//the city's pixels across one of the frame's (UNIT), and as many mip
//levels of the lamps' light as that is (log2)
uniform float unit;
uniform float lodShift;
//how much of the light map the frame takes: 1, or in the targets' corner
//less (GLFrame madeW)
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

//the weather (sky.weather): how much of the sky is cloud - its shadows
//drifting over the city, how far they have drifted, and how grey the day
//is for it; the fog - how thick, and its colour; how much the lamps' light
//glows in the air, and how much the city's lights light the sky over it at
//night; how wet the ground is, and how hard it rains, the rain slanting by
//the wind; a flash of lightning, and the bolt of it; and the time, s, for
//the rain to fall by
uniform float cloud;
uniform vec2 cloudAt;
//where the shadows of the two layers of cloud are: as they have drifted,
//and as the sun puts them (the world's clouds)
uniform vec4 clouds;
//the ground on the screen as it would be with the camera unturned, for what
//goes by the ground - the clouds, the fog, puddles - to stay on the same
//ground whichever way round it looks (the world's unturned)
uniform mat2 unturn;
uniform float grey;
uniform float fog;
uniform vec3 fogColor;
uniform float haze;
uniform float glowSky;
uniform float wet;
//how much snow lies, 0..1, at the middle of the frame - and how much more
//of it a pixel further across and down the screen, at zoom 1 (sky.weather)
uniform vec3 snow;
//snow falling: how hard, 0..1 of where it lies (snow) - and in a blizzard,
//0..1, how hard it blows; how far the flakes have drifted with the wind,
//over the ground as it is unturned (as the clouds, cloudAt), and how fast
//the wind goes on the screen, the city's pixels a second
uniform float falling;
uniform float blizzard;
uniform vec2 fallAt;
uniform vec2 fallWind;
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
const float MOST_STEPS = ${f(look.mostSteps)};
//how much of a lamp's light is lost in full daylight
const float DAY_DIM = ${f(look.dayDim)};
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0,
  3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

//how far out from the middle of the screen to its edges the fog begins -
//clear inside that - and where it is as thick as it gets, past the edges
//towards the corners
const float FOG_CLEAR = ${f(look.fogClear)};
const float FOG_THICK = ${f(look.fogThick)};
//how much of it there is round where the eye is, of what there is further
//out; how high its layer lies at the thinnest of a bank, and how much
//higher at the thickest, a pixel a unit; and how quickly it thickens the
//deeper in it
const float FOG_NEAR = ${f(look.fogNear)};
const float FOG_LOW = ${f(look.fogLow)};
const float FOG_HIGH = ${f(look.fogHigh)};
const float FOG_DENSE = ${f(look.fogDense)};
//the haze by height: clear within HEIGHT_CLEAR of the camera's ground, as
//much as HEIGHT_BELOW of it HEIGHT_DEEP below, HEIGHT_ABOVE HEIGHT_HIGH
//above; the level in steps (levelCode)
const float HEIGHT_CLEAR = ${f(look.heightClear)};
const float HEIGHT_BELOW = ${f(look.heightBelow)};
const float HEIGHT_DEEP = ${f(look.heightDeep)};
const float HEIGHT_ABOVE = ${f(look.heightAbove)};
const float HEIGHT_HIGH = ${f(look.heightHigh)};
const float LEVEL_STEP = ${f(LEVEL_STEP)};
//snow: how much a face has to look up for any to lie on it, from how flat on
//all of it there is; its colour, and on a road packed
const float SNOW_UP = ${f(look.snowUp)};
//straight up as a picture lit as it was painted has it (isometrica's
//isobox), not a picture's black: none lies on it
const vec3 LIT_UP = vec3(128.0 / 255.0, 128.0 / 255.0, 1.0);
const float SNOW_FLAT = ${f(look.snowFlat)};
const vec3 SNOW_COLOR = vec3(${look.snowColor.map(f).join(", ")});
const vec3 SNOW_PACKED = vec3(${look.snowPacked.map(f).join(", ")});
//how far out from a road's side the snow next to it drifts over it, pixels
//of the city; and how much the drifts over snow tilt it
const float SNOW_BANK = ${f(look.snowBank)};
const float SNOW_BUMP = ${f(look.snowBump)};
//how much of the snow there is a tree's leaves take, at the most
const float SNOW_LEAVES = ${f(look.snowLeaves)};
//snow falling: its layers, how high the top one is, how fast they come
//down, a cell, how many have a flake, the sway, a streak's time; the snow
//blown along the ground in a blizzard, how high
const int FALL_LAYERS = ${Math.round(look.fallLayers)};
const float FALL_TOP = ${f(look.fallTop)};
const float FALL_SPEED = ${f(look.fallSpeed)};
const float FALL_CELL = ${f(look.fallCell)};
const float FALL_DENSE = ${f(look.fallDense)};
const float FALL_SWAY = ${f(look.fallSway)};
const float FALL_EXPOSURE = ${f(look.fallExposure)};
const float DRIFT_HIGH = ${f(look.driftHigh)};

//how long the clouds take to change, s - the big of them, what is on them,
//and their edges - about as long as it takes for one to be another shape;
//and where in the noise they make the sky clears, with no cloud at all
const vec3 CLOUD_CHANGE = vec3(${look.cloudChange.map(f).join(", ")});
const float CLOUD_EDGE = ${f(look.cloudEdge)};
//how big the clouds are, as a share of the noise they are made of
const float CLOUD_SIZE = ${f(look.cloudSize)};
//how wide a cloud's edge is dithered over, in its noise
const float CLOUD_SOFT = ${f(look.cloudSoft)};
//how much of the sun's light comes down all round under a cloud
const float CLOUD_LIGHT = ${f(look.cloudLight)};

//how many steps towards the sun a pixel looks for what stands in its way,
//and how much higher than the way to the sun that has to be
const int SHADOW_STEPS = ${look.shadowSteps};
const float SHADOW_BIAS = ${f(look.shadowBias)};
//how far out from the side of anything, along the ground on the screen
const float SHADOW_OUT = ${f(look.shadowOut)};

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

//the snow falling over the pixel at from (the city's pixels from the
//world's origin) that shows what stands h high: flakes in the air in
//FALL_LAYERS layers, each a sheet of them at its own height coming down at
//its own speed, round to the top again at the ground (other flakes each
//time round), each drifting with the wind at its own pace (fallAt) - so the
//layers cross. Where a layer is, the pixel sees the sheet over the ground
//under it at that height, from - rise * z, laid out on the ground as it is
//unturned (the flakes stay where they are as the camera turns): a flake
//there, in a cell FALL_CELL of the city's pixels across, a pixel of the
//city or now and then two (smaller than the frame's zoomed out: a share of
//one), tumbling, drawn along its going as a streak when that is fast (a
//blizzard's) - seen only standing higher than what the pixel shows, in
//front of it; the higher, the nearer the eye and the brighter. dense: how
//many cells have one, 0..1; b: the dither. How much of the flake's colour
//the pixel takes, in thirds
float flakes(vec2 from, float h, float dense, float b) {
  //how a flake goes on the screen, the city's pixels: with the wind, and down
  vec2 going = fallWind + vec2(0.0, FALL_SPEED);
  float len = min(length(going) * FALL_EXPOSURE, 6.0);
  vec2 dir = length(going) > 0.0 ? normalize(going) : vec2(0.0, 1.0);
  //the ground under a point on the screen, unturned, and back
  mat2 toGround = unturn * toSide;
  mat2 back = inverse(toGround);
  float room = FALL_SWAY + len + 2.0;
  float hit = 0.0;
  for (int k = 0; k < FALL_LAYERS; k++) {
    float fk = float(k);
    float speed = FALL_SPEED * (0.55 + 0.9 * hash(vec2(fk, 3.0)));
    float y = fk * FALL_TOP / float(FALL_LAYERS) - time * speed;
    float turn = floor(y / FALL_TOP);
    float z = y - turn * FALL_TOP;
    if (z <= h) continue;
    vec2 g = toGround * (from - rise * z) - fallAt * (0.6 + 0.8 * hash(vec2(fk, 5.0)));
    vec2 cell = floor(g / FALL_CELL);
    vec2 seed = cell + vec2(fk * 131.0, turn * 17.0);
    if (hash(seed) > dense) continue;
    vec2 c = room + vec2(hash(seed + 7.0), hash(seed + 13.0)) * (FALL_CELL - 2.0 * room);
    //(on the screen from here, the city's pixels)
    vec2 d = back * (g - cell * FALL_CELL - c);
    float ph = hash(seed + 21.0) * 6.283, fr = 0.7 + 1.1 * hash(seed + 23.0);
    d -= vec2(sin(time * fr + ph), 0.5 * cos(time * fr * 1.37 + ph)) * FALL_SWAY;
    vec2 e = d + dir * clamp(dot(d, -dir), 0.0, len);
    float big = hash(seed + 29.0) > 0.85 ? 2.0 : 1.0;
    if (max(abs(e.x), abs(e.y)) < 0.5 * max(big, unit)) {
      float cover = min(1.0, big * big / (unit * unit));
      hit = max(hit, cover * (0.35 + 0.65 * z / FALL_TOP) * (big > 1.5 ? 1.0 : 0.8));
    }
  }
  return floor(hit * 3.0 + b) / 3.0;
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
//much sparser: 1 or 0, its edges dithered by b (CLOUD_SOFT). The clouds change as they
//go, slowly - the big of them slowest, their edges quicker - so that over a
//while one is another shape, and some thin away to nothing while others
//come up out of a clear sky (CLOUD_CHANGE)
float clouded(vec2 at, float size, float sparser, float b, float seed) {
  vec2 p = at / size;
  float t = time + seed;
  float c = noise3(vec3(p / vec2(560.0, 280.0), t / CLOUD_CHANGE.x)) * 0.7 +
    noise3(vec3(p / vec2(150.0, 75.0), t / CLOUD_CHANGE.y)) * 0.22 +
    noise3(vec3(p / vec2(40.0, 20.0), t / CLOUD_CHANGE.z)) * 0.08;

  return dstep(CLOUD_EDGE - cloud * 0.95 + sparser, CLOUD_SOFT, b, c);
}

//whether ground that holds snow - flat, and green or white, not a road - is
//drawn at q (snow's drifts along a road)
bool holdsSnow(ivec2 q) {
  q = clamp(q, ivec2(0), textureSize(albedo, 0) - 1);
  vec4 c = texelFetch(albedo, q, 0);
  float sat = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  return texelFetch(heights, q, 0).r * 255.0 < 1.5 &&
    ((dot(c.rgb, vec3(0.3333)) >= 0.75 && sat < 0.12) ||
      (c.g > c.r + 0.02 && c.g > c.b));
}

//how near ground that holds snow is to px, looking out along the ground's
//four ways (a road runs along one of them): 1 next to it, 0 none within
//SNOW_BANK pixels of the city. Two looks running, for a line painted on
//the road not to count
float banked(ivec2 px) {
  const vec2 WAYS[4] = vec2[4](vec2(2.0, 1.0), vec2(-2.0, -1.0), vec2(2.0, -1.0),
    vec2(-2.0, 1.0));
  float step = SNOW_BANK / 4.0 / unit / 2.236;
  for (int k = 1; k <= 4; k++)
    for (int i = 0; i < 4; i++)
      if (holdsSnow(px + ivec2(round(WAYS[i] * step * float(k)))) &&
        holdsSnow(px + ivec2(round(WAYS[i] * step * float(k + 1)))))
        return 1.0 - float(k - 1) / 4.0;
  return 0.0;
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

  //snow lying on whatever looks up enough, in patches by the ground under
  //it (so it stays put as the camera scrolls and turns) - more of it, and
  //on steeper roofs, the more snow there is where the pixel is; walls bare.
  //On flat ground that is neither green nor white already - a road, a
  //path, a yard - it is trodden: packed, greyer, the ground showing through
  //(rendering lit.md, Snow)
  float snowy = snow.x + dot(snow.yz, from + origin - size * 0.5);
  //(nothing drawn there: no snow on nothing - nor on what was lit as it was
  //painted, looking up only to be lit as a top is: LIT_UP)
  if (snowy > 0.0 && any(greaterThan(a, vec3(0.0))) &&
    any(greaterThan(abs(texelFetch(normals, px, 0).rgb - LIT_UP), vec3(0.002)))) {
    snowy = min(snowy, 1.0);
    //what is drawn over the city here - the grid, a selection - laid back
    //over the snow
    vec4 o = overs
      ? vec4(texelFetch(overlaid, px, 0).rgb, texelFetch(covered, px, 0).r)
      : vec4(0.0);
    float patches = noise(ground / vec2(22.0, 11.0)) * 0.6 +
      noise(ground / vec2(6.0, 3.0)) * 0.4;
    bool trodden = level && dot(a, vec3(0.3333)) < 0.7 &&
      !(a.g > a.r + 0.02 && a.g > a.b);
    float lies = smoothstep(SNOW_UP, SNOW_FLAT, n.z) * (0.45 + 0.55 * patches);
    if (trodden) lies *= 0.85;
    //a road's sides drifted over from the snow next to them, raggedly
    float bank = trodden
      ? banked(px) * (0.5 + 0.5 * noise(ground / vec2(5.0, 2.5)))
      : 0.0;
    //leaves - green, clear of the ground: in clumps a few pixels across -
    //by height too, for a column of a crown over the same ground not to be
    //all one - and never all of a crown, for the green to show between them
    bool leafy = h >= 1.5 && a.g > a.r + 0.02 && a.g > a.b;
    if (leafy)
      lies = smoothstep(SNOW_UP, SNOW_FLAT, n.z) *
        noise3(vec3(ground / vec2(4.0, 2.0), h / 2.5));
    bool white = false;
    if (trodden && dstep(1.15 - 0.6 * snowy, 0.15, b, bank) > 0.0) white = true;
    else if (lies > 0.02 &&
      dstep(1.0 - snowy * (leafy ? SNOW_LEAVES : 1.0), 0.12, b, lies) > 0.0) {
      if (trodden) {
        float packed = noise(ground / vec2(4.0, 2.0));
        a = mix(a, SNOW_PACKED * (1.0 - o.a) + o.rgb,
          clamp(0.25 + 0.5 * snowy + 0.4 * (packed - 0.5) + 0.3 * bank, 0.0, 0.9));
      } else white = true;
    }
    //and snow is not flat: soft drifts over it, the sun on them in steps
    if (white) {
      a = SNOW_COLOR * (1.0 - o.a) + o.rgb;
      //small bumps a few pixels across, two layers turned against each
      //other so no grid shows; the sun's change on them a step each way at
      //most, so most of the snow stays as it is
      vec2 g = ground / vec2(7.0, 3.5), e = vec2(0.5, 0.0),
        h2 = mat2(0.8, -0.6, 0.6, 0.8) * g * 2.3 + 17.0;
      vec2 slope = vec2(noise(g + e) - noise(g - e), noise(g + e.yx) - noise(g - e.yx)) +
        0.6 * vec2(noise(h2 + e) - noise(h2 - e), noise(h2 + e.yx) - noise(h2 - e.yx));
      vec3 bumped = normalize(n + vec3(slope * SNOW_BUMP, 0.0));
      float lift = dot(bumped, sunDir) - dot(n, sunDir);
      sun = max(sun + clamp(floor(lift * 24.0 + 0.5) / 24.0, -0.042, 0.042), 0.0);
    }
  }

  //wet, everything is darker - the ground most, a road most of all - and
  //on a road, where the rain lies in puddles, darker again
  if (wet > 0.0) {
    if (paved)
      puddle = dstep(0.78 - 0.22 * wet, 0.04, b,
        noise(ground / vec2(26.0, 13.0)) * 0.7 + noise(ground / vec2(9.0, 4.5)) * 0.3);
    a *= 1.0 - wet * (paved ? 0.3 + 0.2 * puddle : level ? 0.18 : 0.1);
  }

  //the clouds going over, so much of the sky as is cloud, in two layers:
  //big ones, ragged at the edges, growing and closing up as more of it is,
  //till all of it is. Under one no sun comes through - nothing casts a
  //shadow there, no face is lit more for facing the sun - but the cloud
  //lets a share of its light down all round (CLOUD_LIGHT), more on what
  //looks up than on a wall
  float under = 0.0;
  if (cloud > 0.0 && dot(sunLight, vec3(1.0)) > 0.0)
    under = max(clouded(ground + clouds.xy, CLOUD_SIZE, 0.0, b, 0.0),
      clouded(ground + clouds.zw + vec2(7919.0, 3571.0), CLOUD_SIZE * 1.15, 0.03,
        b, 5000.0));

  if (shadows && sun > 0.0 && under < 1.0)
    sun *= 1.0 - shadowed(px, n, b);
  sun = mix(sun, CLOUD_LIGHT * (0.75 + 0.25 * max(n.z, 0.0)), under);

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

  //the haze by height: with no perspective, the valley far below a cliff
  //top looks as near as the cliff, and a cliff top over the eye as near as
  //the ground at its foot - what stands well below the camera's ground
  //fades into the air, as a valley seen from a height does, and what stands
  //well above it a little. The air is the sky's light (the fog's colour in
  //a fog), grey on a grey day, dark at night, the lights below showing
  //through. By how high the ground a picture stands on is (levelCode), in
  //24ths, dithered (lit.md, Haze by height)
  if (overs) {
    float code = texelFetch(covered, px, 0).g * 255.0;

    if (code > 0.5) {
      float d = (floor(code + 0.5) - 128.0) * LEVEL_STEP;
      float f = HEIGHT_BELOW * smoothstep(HEIGHT_CLEAR, HEIGHT_DEEP, -d) +
        HEIGHT_ABOVE * smoothstep(HEIGHT_CLEAR, HEIGHT_HIGH, d);

      f = floor(f * 24.0 + b) / 24.0;

      if (f > 0.0) {
        vec3 air = mix(vec3(0.72, 0.8, 0.92) * (ambient + sunLight * 0.55),
          fogColor + sunLight * 0.22, min(fog * 2.0, 1.0));

        air = mix(air, vec3(dot(air, vec3(0.3, 0.55, 0.15))), grey);
        c = mix(c, air, f) + shone * f * 0.5;
      }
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

  //snow falling, flakes in the air (flakes) - as much as lies where the
  //pixel is, and all of it in a blizzard - lit by the sky and the sun, at
  //night seen where a lamp lights it; and in a blizzard the snow blown
  //along the ground, in streaks going with the wind, up to DRIFT_HIGH
  if (falling > 0.0 || blizzard > 0.0) {
    float lying = clamp(snow.x + dot(snow.yz, from + origin - size * 0.5), 0.0, 1.0);
    float dense = FALL_DENSE * (falling * lying + 2.5 * blizzard);
    vec3 fc = SNOW_COLOR * clamp(ambient * 1.25 + sunLight * 0.6, 0.0, 1.0) + near * 1.6;
    if (blizzard > 0.0 && h < DRIFT_HIGH) {
      vec2 wd = length(fallWind) > 0.0 ? normalize(fallWind) : vec2(1.0, 0.0);
      vec2 q = from - rise * h;
      float along = dot(q, wd) - time * length(fallWind) * 1.3,
        across = dot(q, vec2(-wd.y, wd.x));
      float s = noise(vec2(along / 36.0, across / 2.2)) * 0.7 +
        noise(vec2(along / 11.0, across / 1.1)) * 0.3;
      float k = smoothstep(1.0 - 0.55 * blizzard, 1.15 - 0.55 * blizzard, s) *
        (1.0 - h / DRIFT_HIGH);
      if (k > b) c = mix(c, fc, 0.75);
    }
    float flake = dense > 0.0 ? flakes(from, h, dense, b) : 0.0;
    if (flake > 0.0) c = mix(c, fc, flake);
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
}

//the lines, shapes and words drawn into the pictures of the lit city as a
//canvas laid over it was (engine GLCanvas, its lit tail): their colours,
//looking up and on the ground where they mostly are (WHOLE), as deep as
//where they stand (DEPTH_OF), glowing (GLOW) - three pictures at once
export var OVERLAY_LIT = `
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
layout(location = 3) out vec4 out3;
layout(location = 4) out vec4 out4;
//glowing as bright as its colours, whatever the light (DeferredRenderer GLOW)
uniform float glow;
//how high in the world it stands, a pixel a unit, to be hidden behind
//whatever stands nearer the eye - or below -999 for over everything
uniform float standsAt;
uniform vec2 size;
//zoomed out, the city's pixels across one of the frame's (GLFrame
//unit)
uniform float unit;
vec4 whole(vec4 c) {
  return vec4(c.rgb, step(0.5, c.a));
}
float depthOf(float y, float z) {
  return clamp(0.5 - (2.0 * y + 3.0 * z) / 65536.0, 0.0, 1.0);
}
void main() {
  vec4 c = colour();
  if (c.a <= 0.0) discard;
  gl_FragDepth = standsAt > -999.0
    ? depthOf(size.y - gl_FragCoord.y * unit, standsAt)
    : gl_FragCoord.z;
  out0 = c;
  out1 = whole(vec4(0.0, 0.0, 0.0, c.a));
  //and on its own, over nothing, for the lit pass to lay it back over the
  //snow (premultiplied; a picture drawn over it later clears it)
  out3 = c;
  out4 = vec4(1.0, 0.0, 0.0, c.a);
  out2 = whole(vec4(0.0, 0.0, glow, c.a));
}
`;
