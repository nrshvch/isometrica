import engine from "engine";
import Pixels from "shared/pixels";
import GLCanvas from "./glcanvas";

var Stats = engine.Stats,
  Flags = engine.Flags;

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
 * building - is drawn over the layer's pictures in WebGL too (client/
 * glcanvas, overlay). The frame is drawn on the canvas shown on the page.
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

//zoomed out on the page's pixels (engine Viewport screenPixels): unit of
//the city's pixels across one of the frame's, 1 otherwise. A pixel's colour
//is the mean of the texels of its picture it covers that are there - unless
//none are; whether it is there, which way it looks and how high it stands
//stay the one texel under its middle (skill rendering, camera.md, Zoomed
//out). Wants fetch(src, at) before it
var COVERED = `
uniform float unit;
vec3 covered(vec4 src, vec2 mid, vec2 extent, vec3 own) {
  if (unit <= 1.0) return own;
  ivec2 lo = max(ivec2(ceil(mid - 0.5 * unit - 0.5)), ivec2(0));
  ivec2 hi = min(ivec2(ceil(mid + 0.5 * unit - 0.5)), ivec2(extent));
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int y = 0; y < 4; y++) {
    if (lo.y + y >= hi.y) break;
    for (int x = 0; x < 4; x++) {
      if (lo.x + x >= hi.x) break;
      vec4 t = fetch(src, lo + ivec2(x, y));
      if (t.a >= 0.5) {
        sum += t.rgb;
        n += 1.0;
      }
    }
  }
  return n > 0.0 ? sum / n : own;
}
`;

//the pages' mip levels besides the first, with the engine's flag mipSprites
//(canvascache levels): a pixel zoomed out shows its texels' average (skill
//rendering, camera.md, Zoomed out)
var LEVELS = 2;

//a row down a picture as much nearer the eye as this much of a unit up (as
//depthOf has it from the side, 2y + 3z): a mip level's texel of how high it
//stands is the nearest of its four (shared/pixels halve NEAREST)
var DEPTH_ROW = 2 / 3;

//zoomed out with the levels: lod the level a pixel's texels come to (log2
//unit), < 0 without. mean - a picture over the pixel's texels, trilinear
//from the levels, premultiplied: alpha how much of it covers the pixel;
//nearest - the texel of the level under the pixel's middle, a pick. mid:
//the pixel's middle in the picture, in its texels from the top left. Wants
//sampler2DArray pages before it
var MIPS = `
uniform float lod;
uniform float pageSize;
vec4 mean(vec4 src, vec2 mid) {
  return textureLod(pages, vec3((src.yz + mid) / pageSize, src.x), lod);
}
//the ways a pixel looks: never from the first level - its black is up, a
//level's is up as a direction (shared/pixels halve), and mixed the two are
//neither (a zoom no 1 / 2^n, 0.667, tilted every flat pixel)
vec4 meanWay(vec4 src, vec2 mid) {
  return textureLod(pages, vec3((src.yz + mid) / pageSize, src.x), max(lod, 1.0));
}
vec4 nearest(vec4 src, vec2 mid) {
  float l = min(floor(lod), ${LEVELS}.0);
  return texelFetch(pages, ivec3(ivec2(floor((src.yz + mid) / exp2(l))), int(src.x)), int(l));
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

//where uniform name of program p is: asked of GL the first time, and kept
//(uniforms, by program and by name) - asked every frame, it was forty
//lookups a frame and a location made for each
var uniforms = new Map();

function uniform(gl, p, name) {
  var of = uniforms.get(p),
    at;

  if (of === undefined) uniforms.set(p, (of = new Map()));

  at = of.get(name);
  if (at === undefined) {
    at = gl.getUniformLocation(p, name);
    of.set(name, at);
  }

  return at;
}

//the projection's uniforms into program p - those of them it has
function project(gl, p, proj) {
  var u;

  if ((u = uniform(gl, p, "onScreen")) !== null)
    gl.uniformMatrix2fv(u, false, proj.ground);
  if ((u = uniform(gl, p, "unground")) !== null)
    gl.uniformMatrix2fv(u, false, proj.unground);
  if ((u = uniform(gl, p, "toSide")) !== null)
    gl.uniformMatrix2fv(u, false, proj.toSide);
  if ((u = uniform(gl, p, "rise")) !== null) gl.uniform2fv(u, proj.rise);
  if ((u = uniform(gl, p, "depthWeights")) !== null)
    gl.uniform2fv(u, proj.depthWeights);
  if ((u = uniform(gl, p, "reach")) !== null) gl.uniform2fv(u, proj.reach);
}

var SPRITE_VS = `#version 300 es
precision highp float;

in vec2 corner;
//where on the screen, and how big
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
in vec4 src2;

uniform vec2 size;
//zoomed out with mip levels, half a pixel of the frame all round: a pixel
//any of the picture covers is drawn (MIPS)
uniform float pad;

flat out vec4 vRect;
flat out float vAlpha;
flat out float vElev;
flat out float vDither;
flat out float vOver;
flat out vec4 vSrc0;
flat out vec4 vSrc1;
flat out vec4 vSrc2;

void main() {
  vec2 at = rect.xy - pad + corner * (rect.zw + 2.0 * pad);

  vRect = rect;
  vAlpha = misc.x;
  vElev = misc.y;
  vDither = misc.z;
  vOver = misc.w;
  vSrc0 = src0;
  vSrc1 = src1;
  vSrc2 = src2;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}
`;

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

vec4 fetch(vec4 src, ivec2 at) {
  return texelFetch(pages, ivec3(ivec2(src.yz) + at, int(src.x)), 0);
}
${COVERED}${MIPS}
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

//zoomed out with mip levels (MIPS): one of its pictures as drawn, averaged
//over the pixel's texels - its colours as they are, as much there as they
//cover it
vec4 meanDrawn(vec4 src, vec2 mid, float shape) {
  if (src.w < 0.5) return vec4(0.0);
  if (src.w < 1.5) return vec4(0.0, 0.0, 0.0, shape);
  if (src.w > 2.5) return vec4(0.0, 0.0, 1.0, shape);
  vec4 t = mean(src, mid);
  return t.a > 0.0 ? vec4(t.rgb / t.a, t.a * vAlpha) : vec4(0.0);
}

//and the way it looks: the mean of its texels' ways, a way again - up for
//one drawn in black - as much there as the colours are, mixed with what is
//under it as they are (camera.md, Zoomed out)
vec4 meanFacing(vec4 src, vec2 mid, float shape) {
  if (src.w < 0.5) return vec4(0.0);
  vec3 n = vec3(0.0, 0.0, 1.0);
  if (src.w > 1.5) {
    vec4 t = meanWay(src, mid);
    if (t.a > 0.0 && t.r + t.g + t.b > 0.002 * t.a) n = normalize(t.rgb / t.a * 2.0 - 1.0);
  }
  return vec4(n * 0.5 + 0.5, shape);
}

//zoomed out with mip levels: colours and the ways they look by how much of
//the picture covers the pixel - a see-through fade too, the mean of its
//dither - how high it stands the nearest of its texels', there or not by
//whether it covers half of the pixel; how near, for the depth buffer, from
//that, wherever it covers any of it
void minified() {
  vec2 mid = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - vRect.xy;
  vec4 c = mean(vSrc0, mid);
  float shape = c.a * vAlpha;

  if (shape <= 0.0) discard;

  gl_FragDepth = billboard
    ? depthOf(vRect.y + 0.5 * vRect.w, vElev + 0.5 * vRect.w)
    : gl_FragCoord.z;

  if (colours) {
    out0 = vec4(c.rgb / c.a, shape);
    out1 = meanFacing(vSrc1, mid, shape);
    vec4 t = vSrc2.w > 1.5 && vSrc2.w < 2.5 ? nearest(vSrc2, mid) : vec4(0.0);
    out2 = whole(
      vSrc2.w > 0.5 && vSrc2.w < 1.5 && vOver > 0.0
        ? vec4(min(vOver, 255.0) / 255.0, 0.0, 0.0, shape)
        : vSrc2.w < 0.5 ? vec4(0.0)
        : vec4(t.r, t.g, vSrc2.w > 2.5 ? 1.0 : 0.0, shape));
    if (!billboard) gl_FragDepth = depthOf(size.y - gl_FragCoord.y * unit, vElev + t.r * 255.0);
  } else {
    out0 = meanDrawn(vSrc1, mid, shape);
    out1 = meanDrawn(vSrc2, mid, shape);
    out2 = vec4(0.0);
  }
}

void main() {
  if (lod >= 0.0) {
    minified();
    return;
  }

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
    out0 = vec4(covered(vSrc0, vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - vRect.xy, vRect.zw, c.rgb), shape);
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
${DEPTH_OF}
vec4 fetch(vec4 src, ivec2 at) {
  return texelFetch(pages, ivec3(ivec2(src.yz) + at, int(src.x)), 0);
}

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

var FULL_VS = `#version 300 es
precision highp float;
in vec2 corner;
void main() {
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

//the frame, size of its texels in the corner of a texture made by made,
//enlarged k of the canvas' pixels a texel from its top left by a fraction
//(devicePixels; GLView present): sharp bilinear - as if NEAREST by the
//whole number n over k, then one linear step down to k - so a texel is
//flat inside and blends into the next over less than a device pixel
var SHARP_FS = `#version 300 es
precision highp float;
uniform sampler2D frame;
uniform vec2 size;
uniform vec2 made;
uniform float k;
uniform float n;
out vec4 colour;
void main() {
  vec2 t = vec2(gl_FragCoord.x / k, size.y - (made.y - gl_FragCoord.y) / k);
  vec2 f = fract(t) - 0.5;
  float r = 0.5 - 0.5 / n;
  vec2 s = floor(t) + 0.5 + (f - clamp(f, -r, r)) * n;
  colour = texture(frame, clamp(s, vec2(0.5), size - 0.5) / made);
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

void main() {
  //drawn from a picture of how high it stands, or not at all - and not
  //while it is drawn see-through, faded out of the way: no shadow then
  if (vSrc.w < 1.5 || vSrc.w > 2.5 || vAlpha < 0.99) discard;

  ivec2 at = ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
  vec4 t = texelFetch(pages, ivec3(ivec2(vSrc.yz) + at, int(vSrc.x)), 0);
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

//the way a pixel looks, from its picture: black for straight up. Zoomed
//out with mip levels (averaged), the colours and ways of the pictures of
//the screen are mixed by how much of a picture covers each pixel, over
//nothing at first: premultiplied, unmixed for what they are
var NORMAL_OF = `
uniform bool averaged;
vec4 unmixed(vec4 t) {
  return averaged && t.a > 0.0 ? vec4(t.rgb / t.a, 1.0) : t;
}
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
  vec3 n = normalOf(unmixed(texelFetch(normals, px, 0)));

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
//zoomed out, the city's pixels across one of the frame's (COVERED), and
//as many mip levels as that is (log2)
uniform float unit;
uniform float lodShift;
//how much of the light map the frame takes: 1, or with any zoom zoomed in
//less (GLView madeW)
uniform vec2 fit;
//zoomed out with texelLight: the dither at its expected value over the
//pixel's texels, the shadow from taps across them (texelled)
uniform bool spread;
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
//how much of the sun a cloud keeps off: white clouds on a sunny day, the
//shadows of what stands under one still showing in its
const float CLOUD_SHADE = 0.5;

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

//zoomed out with texelLight: how much of the pixel's texels are in shadow,
//from four of them across it, each from where it is and dithered as its own
//texel (from: the pixel's middle from the world's origin) - marched
//together, a fetch of the map a step but where they part across its texels
float texelled(ivec2 px, vec3 n, vec2 from) {
  float h = texelFetch(heights, px, 0).r * 255.0;
  vec2 under = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - rise * h + margin;
  vec2 side = onScreen * n.xy;

  if (dot(side, side) > 0.01) under += normalize(side) * SHADOW_OUT;

  float rows = size.y + 2.0 * margin,
    cols = size.x + 2.0 * margin;
  vec2 off[4];
  vec4 b, hit = vec4(0.0), done = vec4(0.0);

  for (int k = 0; k < 4; k++) {
    off[k] = (vec2(float(k & 1), float(k >> 1)) - 0.5) * 0.5 * unit;
    ivec2 g4 = ivec2(floor(from + off[k])) & 3;
    b[k] = (BAYER[g4.y * 4 + g4.x] + 0.5) / 16.0;
  }

  for (int i = 0; i < SHADOW_STEPS; i++) {
    ivec2 last = ivec2(-1);
    vec4 g = vec4(0.0);

    for (int k = 0; k < 4; k++) {
      if (done[k] > 0.5) continue;

      float t = float(i) + 1.0 + b[k];
      vec2 q = under + off[k] + sunStep.xy * t;

      if (q.x < 0.0 || q.y < 0.0 || q.x >= cols || q.y >= rows) {
        done[k] = 1.0;
        continue;
      }

      vec2 m = q / unit;
      ivec2 at = ivec2(int(m.x), int(rows / unit - 1.0 - floor(m.y)));

      if (at != last) {
        g = texelFetch(ground, at, 0);
        last = at;
      }

      float ray = h + sunStep.z * t + SHADOW_BIAS;

      if (g.r * 255.0 > ray || (g.g * 255.0 > ray && (1.0 - g.b) * 255.0 <= ray + max(sunStep.z, 1.0))) {
        hit[k] = 1.0;
        done[k] = 1.0;
      }
    }

    if (done.x + done.y + done.z + done.w > 3.5) break;
  }

  return dot(hit, vec4(0.25));
}

//step(edge + (b - 0.5) * w, x), the edge dithered by b over w of it - or
//zoomed out with texelLight, its expected value: how much of the dither's
//thresholds x is past
float dstep(float edge, float w, float b, float x) {
  return spread ? clamp((x - edge) / w + 0.5, 0.0, 1.0) : step(edge + (b - 0.5) * w, x);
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
  vec3 a = unmixed(texelFetch(albedo, px, 0)).rgb;
  vec3 n = normalOf(unmixed(texelFetch(normals, px, 0)));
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
    sun *= 1.0 - (spread ? texelled(px, n, from) : shadowed(px, n, b));

  //the shadows of the clouds going over, so much of the sky as is cloud,
  //in two layers: big ones, ragged at the edges, growing and closing up as
  //more of it is, till all of it is - half as dark as the shadow of
  //anything else (CLOUD_SHADE), so that the shadows of what stands under
  //one still show in it
  if (cloud > 0.0 && sun > 0.0)
    sun *= 1.0 - CLOUD_SHADE * max(clouded(ground + clouds.xy, CLOUD_SIZE, 0.0, b, 0.0),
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
    //(zoomed out with texelLight, their expected value over its texels)
    float s = min(spread ? most * 3.0 : floor(most * 3.0 + b), MOST_STEPS) / 3.0;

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
    f = min(spread ? f : floor(f * 12.0 + b) / 12.0, 0.88);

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

//over the lit city, the layers above it as they are painted
var PLAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

uniform sampler2DArray pages;
uniform vec2 size;

flat in vec4 vRect;
flat in float vAlpha;
flat in vec4 vSrc0;
flat in vec4 vSrc1;
flat in vec4 vSrc2;

out vec4 color;

vec4 fetch(vec4 src, ivec2 at) {
  return texelFetch(pages, ivec3(ivec2(src.yz) + at, int(src.x)), 0);
}
${COVERED}${MIPS}
void main() {
  vec2 mid = vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - vRect.xy;

  //zoomed out with mip levels, the mean of its texels over the pixel
  if (lod >= 0.0) {
    vec4 m = mean(vSrc0, mid);

    if (m.a * vAlpha <= 0.0) discard;
    color = vec4(m.rgb / m.a, m.a * vAlpha);
    return;
  }

  ivec2 at = ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
  vec4 c = fetch(vSrc0, at);

  if (c.a * vAlpha <= 0.0) discard;
  color = vec4(covered(vSrc0, mid, vRect.zw, c.rgb), c.a * vAlpha);
}
`;

/**
 * @param pageSize {number} how big a page of the canvas cache is
 * @param maxPages {number} and how many there can be
 */
function GLView(pageSize, maxPages, levels) {
  this.canvas = document.createElement("canvas");
  this.gl = this.canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    //for what is drawn over the city as lines and shapes (client/glcanvas)
    stencil: true,
    premultipliedAlpha: false,
    preserveDrawingBuffer: false,
  });

  if (this.gl === null) throw new Error("WebGL2 is needed to draw the city");

  this.pageSize = pageSize;
  this.maxPages = maxPages;
  //the pages' mip levels besides the first (canvascache levels, LEVELS),
  //and what they are made in as a picture is uploaded
  this.levels = levels || 0;
  this.levelPixels = [null, null, null];
  this.setup();

  this.sprites = new Float32Array(FLOATS * 1024);
  this.count = 0;
  //the lamps lighting the frame, LAMP_FLOATS a lamp (lamp), and how many
  this.lampData = new Float32Array(LAMP_FLOATS * 64);
  this.lampCount = 0;
  //whether the lamps' light was left black by the frame before, all of it
  //and every smaller copy of it - for the next with no lamps to leave it so
  this.lightBlack = false;

  //what is drawn over the city as lines, shapes and words
  this.overlay = new GLCanvas(this);

  //what the GPU takes is timed with, where the browser has it (gpuPhase):
  //the queries waiting to come back, with the phase each timed, and the ones
  //come back, to be used again
  this.timer = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
  this.phase = -1;
  this.pending = [];
  this.pendingPhase = [];
  this.spareQueries = [];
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
  var gl = this.gl,
    timer = this.timer,
    q;

  if (timer === null) return;

  if (this.phase >= 0) gl.endQuery(timer.TIME_ELAPSED_EXT);
  this.phase = -1;

  if (!Stats.enabled()) return;

  if (phase < 0) {
    gpuResults(this);
    return;
  }

  q = this.spareQueries.length > 0 ? this.spareQueries.pop() : gl.createQuery();
  gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
  this.pending.push(q);
  this.pendingPhase.push(phase);
  this.phase = phase;
};

//the timings come back, in the order they were asked for - a few frames
//later; none of them when the GPU was interrupted meanwhile
function gpuResults(self) {
  var gl = self.gl,
    timer = self.timer,
    done = 0,
    disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT),
    q;

  while (done < self.pending.length) {
    q = self.pending[done];

    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;

    if (!disjoint)
      Stats.gauge(
        GPU[self.pendingPhase[done]],
        gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6,
      );

    self.spareQueries.push(q);
    done++;
  }

  if (done > 0) {
    self.pending.splice(0, done);
    self.pendingPhase.splice(0, done);
  }
}

GLView.prototype.setup = function () {
  var gl = this.gl;

  this.spriteProgram = program(gl, SPRITE_VS, SPRITE_FS);
  this.plainProgram = program(gl, SPRITE_VS, PLAIN_FS);
  this.lampProgram = program(gl, LAMP_VS, LAMP_FS);
  this.stampProgram = program(gl, STAMP_VS, STAMP_FS);
  this.xrayProgram = program(gl, SPRITE_VS, XRAY_FS);
  this.litProgram = program(gl, FULL_VS, LIT_FS);

  //a square, two triangles, 0..1
  this.corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
    gl.STATIC_DRAW,
  );

  this.spriteBuffer = gl.createBuffer();
  this.xrayBuffer = gl.createBuffer();
  this.lampBuffer = gl.createBuffer();

  //the pages, as many as there are so far, and room for more (grow)
  this.pages = null;
  this.depth = 0;
  this.grow(4);

  //the pictures of the screen, and the lamps' light
  this.targets = [0, 1, 2, 3].map(function () {
    return texture2d(gl);
  });
  this.lightTex = texture2d(gl);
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
  this.groundTex = texture2d(gl);
  this.groundFrame = gl.createFramebuffer();
  this.margin = 0;
  this.first = gl.createFramebuffer();
  this.second = gl.createFramebuffer();
  this.lightFrame = gl.createFramebuffer();
  //a stencil for the lines and shapes drawn into the lit city
  this.stencil = gl.createRenderbuffer();
  //how much of the city the frame takes in, its pixels: the frame's own
  //times unit - its pixels, w by h, and the margin round the ground's map
  this.width = this.height = 0;
  this.unit = 1;
  this.backW = this.backH = 0;
  this.backMargin = 0;
  //what the targets are made for: the frame, or with any zoom (engine
  //Viewport anyZoom) the canvas, once - the frame in their corner, and
  //zoomed in drawn into `screen` and enlarged onto the canvas (present;
  //skill rendering, camera.md, Fingers)
  this.madeW = this.madeH = this.madeMargin = 0;
  this.screenTex = texture2d(gl);
  this.screenFrame = gl.createFramebuffer();
  this.screen = null;
  //the device's pixels across one of the frame's, to enlarge it by
  //(devicePixels; engine Viewport enlarge) - 0: stretched over the canvas -
  //and sharp bilinear's program for a fraction, made the first time
  this.enlarge = 0;
  this.sharp = null;

  //the squares of the pictures, each of the batches it is drawn in: the
  //colours, the ways things look and how high they stand; what shines
  var self = this;

  this.vaos = [0, 1].map(function (group) {
    return [self.spriteProgram, self.plainProgram].map(function (p) {
      var vao = gl.createVertexArray();

      gl.bindVertexArray(vao);
      attribute(gl, p, "corner", self.corners, 2, 0, 0, 0);
      attribute(gl, p, "rect", self.spriteBuffer, 4, FLOATS * 4, 0, 1);
      attribute(gl, p, "misc", self.spriteBuffer, 4, FLOATS * 4, 16, 1);
      //the colours always, and then the two this batch draws into besides
      attribute(gl, p, "src0", self.spriteBuffer, 4, FLOATS * 4, 32, 1);
      attribute(
        gl,
        p,
        "src1",
        self.spriteBuffer,
        4,
        FLOATS * 4,
        group === 0 ? 48 : 80,
        1,
      );
      attribute(gl, p, "src2", self.spriteBuffer, 4, FLOATS * 4, 64, 1);

      return vao;
    });
  });

  //the squares of what is kept in sight, drawn again where it is hidden
  this.xrayVao = gl.createVertexArray();
  gl.bindVertexArray(this.xrayVao);
  attribute(gl, this.xrayProgram, "corner", this.corners, 2, 0, 0, 0);
  attribute(gl, this.xrayProgram, "rect", this.xrayBuffer, 4, FLOATS * 4, 0, 1);
  attribute(
    gl,
    this.xrayProgram,
    "misc",
    this.xrayBuffer,
    4,
    FLOATS * 4,
    16,
    1,
  );
  attribute(
    gl,
    this.xrayProgram,
    "src0",
    this.xrayBuffer,
    4,
    FLOATS * 4,
    32,
    1,
  );
  attribute(
    gl,
    this.xrayProgram,
    "src2",
    this.xrayBuffer,
    4,
    FLOATS * 4,
    64,
    1,
  );

  //the squares of the pictures again, for what they stand over (stamp)
  this.stampVao = gl.createVertexArray();
  gl.bindVertexArray(this.stampVao);
  attribute(gl, this.stampProgram, "corner", this.corners, 2, 0, 0, 0);
  attribute(
    gl,
    this.stampProgram,
    "misc",
    this.spriteBuffer,
    4,
    FLOATS * 4,
    16,
    1,
  );
  attribute(
    gl,
    this.stampProgram,
    "rect",
    this.spriteBuffer,
    4,
    FLOATS * 4,
    0,
    1,
  );
  attribute(
    gl,
    this.stampProgram,
    "src2",
    this.spriteBuffer,
    4,
    FLOATS * 4,
    64,
    1,
  );

  this.lampVao = gl.createVertexArray();
  gl.bindVertexArray(this.lampVao);
  attribute(gl, this.lampProgram, "corner", this.corners, 2, 0, 0, 0);
  attribute(
    gl,
    this.lampProgram,
    "lamp",
    this.lampBuffer,
    4,
    LAMP_FLOATS * 4,
    0,
    1,
  );
  attribute(
    gl,
    this.lampProgram,
    "tint",
    this.lampBuffer,
    4,
    LAMP_FLOATS * 4,
    16,
    1,
  );
  attribute(
    gl,
    this.lampProgram,
    "aim",
    this.lampBuffer,
    4,
    LAMP_FLOATS * 4,
    32,
    1,
  );
  attribute(
    gl,
    this.lampProgram,
    "shape",
    this.lampBuffer,
    4,
    LAMP_FLOATS * 4,
    48,
    1,
  );

  this.fullVao = gl.createVertexArray();
  gl.bindVertexArray(this.fullVao);
  attribute(gl, this.litProgram, "corner", self.corners, 2, 0, 0, 0);
  gl.bindVertexArray(null);
};

/* --- Pages ------------------------------------------------------------- */

/**
 * Makes room for at least n pages, keeping what is on those there are.
 */
GLView.prototype.grow = function (n) {
  var gl = this.gl,
    size = this.pageSize,
    depth = Math.min(this.maxPages, Math.max(n, this.depth * 2, 4)),
    old = this.pages,
    pages = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, pages);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  //with mip levels, read trilinear zoomed out (MIPS) - the first texelFetched
  //as ever
  if (this.levels > 0) {
    gl.texParameteri(
      gl.TEXTURE_2D_ARRAY,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.texStorage3D(
    gl.TEXTURE_2D_ARRAY,
    1 + this.levels,
    gl.RGBA8,
    size,
    size,
    depth,
  );

  //what was on the old pages, onto the new ones, page by page - each by way
  //of a picture of its own, not a layer (held): copied straight from one
  //layer to another, some phones' GPUs (Adreno: glCopyTexSubImage3D reads
  //the first layer, whichever is asked for) put the first page onto every
  //other, and what was on those was drawn as pieces of whatever is on the
  //first. Blitted into it from its layer, copied out of it onto the new
  //one - the way round that WebRender found to work there
  if (old !== null) {
    var read = gl.createFramebuffer(),
      through = gl.createFramebuffer(),
      held = gl.createRenderbuffer(),
      drawing = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);

    gl.bindRenderbuffer(gl.RENDERBUFFER, held);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, size, size);
    gl.bindFramebuffer(gl.FRAMEBUFFER, through);
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.RENDERBUFFER,
      held,
    );

    //(and each of its mip levels, as big as that is)
    for (var i = 0; i < this.depth; i++)
      for (var l = 0, s = size; l <= this.levels; l++, s >>= 1) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
        gl.framebufferTextureLayer(
          gl.READ_FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          old,
          l,
          i,
        );
        gl.blitFramebuffer(
          0,
          0,
          s,
          s,
          0,
          0,
          s,
          s,
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST,
        );
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, through);
        gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, i, 0, 0, s, s);
      }

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, drawing);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.deleteFramebuffer(read);
    gl.deleteFramebuffer(through);
    gl.deleteRenderbuffer(held);
    gl.deleteTexture(old);
  }

  this.pages = pages;
  this.depth = depth;
};

/**
 * A picture painted, w by h, into its slot at x, y on page (client/
 * canvascache): its pixels, not premultiplied - and with mip levels, those
 * made of them (uploadLevels) as the entry's kinds say.
 */
GLView.prototype.upload = function (page, x, y, w, h, pixels, entry) {
  var gl = this.gl;

  if (page >= this.depth) this.grow(page + 1);

  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texSubImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    x,
    y,
    page,
    w,
    h,
    1,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    pixels,
  );
  if (this.levels > 0) uploadLevels(this, page, x, y, w, h, pixels, entry);
};

//the slot's mip levels, of its pixels only - never the whole page's: each
//level half the last, each picture in it (entry.kinds, entry.pitch apart;
//one picture of colours without) halved as its kind says (shared/pixels
//halve) - the slot, x, y, w and h, a whole texel of the last level
//(canvascache align)
function uploadLevels(self, page, x, y, w, h, pixels, entry) {
  var gl = self.gl,
    kinds = entry && entry.kinds ? entry.kinds : null,
    pitch = kinds !== null ? entry.pitch : w,
    n = kinds !== null ? kinds.length : 1,
    src = pixels,
    sw = w,
    sh = h,
    l,
    k,
    lw,
    lh,
    from,
    to,
    dst;

  for (l = 1; l <= self.levels; l++) {
    lw = Math.ceil(sw / 2);
    lh = Math.ceil(sh / 2);
    dst = self.levelPixels[l];
    if (dst === null || dst.length < lw * lh * 4)
      dst = self.levelPixels[l] = new Uint8Array(
        Math.max(lw * lh * 4, 128 * 128 * 4),
      );

    for (k = 0; k < n; k++) {
      from = (k * pitch) >> (l - 1);
      //the last to the slot's end
      to = k === n - 1 ? sw : ((k + 1) * pitch) >> (l - 1);
      Pixels.halve(
        src,
        sw,
        from,
        0,
        to - from,
        sh,
        dst,
        lw,
        from >> 1,
        0,
        kinds !== null ? kinds[k] : Pixels.MEAN,
        l === 1,
        DEPTH_ROW,
      );
    }
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      l,
      x >> l,
      y >> l,
      page,
      lw,
      lh,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      dst.subarray(0, lw * lh * 4),
    );
    src = dst;
    sw = lw;
    sh = lh;
  }
}

/* --- A frame ----------------------------------------------------------- */

/**
 * Starts a frame w by h - at night with what shines drawn too; by day, with
 * the shadows the sun casts (shadows), from whatever is drawn as far as
 * margin off the screen.
 */
//the way the world is looked at, for the shaders: from the side, or from
//straight above (PROJECTIONS) - client/lighting sets it every frame
GLView.prototype.projection = PROJECTIONS.side;

GLView.prototype.begin = function (
  w,
  h,
  night,
  shadows,
  margin,
  backW,
  backH,
  unit,
  any,
  enlarge,
) {
  var gl = this.gl,
    //the canvas (engine Viewport backingWidth)
    canvasW = backW === undefined ? w : backW,
    canvasH = backH === undefined ? h : backH;

  //zoomed out on the page's pixels (engine Viewport screenPixels): drawn
  //backW by backH, unit of the city's pixels across each - else w by h
  if (unit === undefined || unit === 1) {
    unit = 1;
    backW = w;
    backH = h;
  }
  var backMargin = Math.ceil(margin / unit);

  //any zoom (pinchZoom) or the device's pixels (devicePixels): the targets
  //made the canvas' size and the margin's, only when they change - the
  //frame in their corner, enlarged by enlarge (present)
  this.enlarge = enlarge || 0;
  if (any) {
    if (
      this.madeW !== canvasW ||
      this.madeH !== canvasH ||
      this.madeMargin !== margin
    )
      this.make(canvasW, canvasH, margin, true);
    this.frame(backW, backH, backMargin, unit);
    this.screen =
      backW !== canvasW || backH !== canvasH ? this.screenFrame : null;
  } else if (
    this.backW !== backW ||
    this.backH !== backH ||
    this.unit !== unit ||
    this.backMargin !== backMargin ||
    this.madeW !== backW
  ) {
    this.resize(backW, backH, backMargin, unit);
    this.screen = null;
  }

  this.night = night;
  this.shadows = shadows;
  if (shadows) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFrame);
    gl.viewport(0, 0, backW + 2 * backMargin, backH + 2 * backMargin);
    if (any) clip(gl, backW + 2 * backMargin, backH + 2 * backMargin);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  this.overlay.begin();
  gl.viewport(0, 0, backW, backH);
  if (any) clip(gl, backW, backH);
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.depthMask(true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.second);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screen);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (any) gl.disable(gl.SCISSOR_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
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
    w = this.backW,
    h = this.backH,
    data = new Uint8Array(w * h * 4);

  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.first);
  gl.readBuffer(gl.COLOR_ATTACHMENT0 + HEIGHT);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
  Stats.count(READS, 1);
  gl.readBuffer(gl.COLOR_ATTACHMENT0);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);

  return this.unit === 1 ? { data: data, w: w, h: h } : upscale(this, data);
};

//zoomed out, the heights read at the frame's pixels as the city's: each
//of those the frame's pixel it falls in, rows from the bottom up still
function upscale(self, data) {
  var u = self.unit,
    bw = self.backW,
    bh = self.backH,
    w = Math.ceil(self.width),
    h = Math.ceil(self.height),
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
 * The frame is done: with any zoom zoomed in, the frame in the corner of
 * `screen` enlarged onto the whole canvas (client/lighting end) - NEAREST
 * over all of it, what the page's own stretching of a canvas the camera's
 * size does without; with devicePixels by enlarge exactly, from the
 * canvas' top left: NEAREST by a whole number where that covers it, else
 * sharp bilinear (SHARP_FS).
 */
GLView.prototype.present = function () {
  if (this.screen === null) return;

  var gl = this.gl,
    k = this.enlarge,
    w = this.backW,
    h = this.backH;

  if (
    k === 0 ||
    (k === Math.round(k) && w * k >= this.madeW && h * k >= this.madeH)
  ) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.screen);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(
      0,
      0,
      w,
      h,
      0,
      k === 0 ? 0 : this.madeH - h * k,
      k === 0 ? this.madeW : w * k,
      this.madeH,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST,
    );
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return;
  }

  if (this.sharp === null) {
    var sp = program(gl, FULL_VS, SHARP_FS);

    this.sharp = { program: sp, vao: gl.createVertexArray() };
    gl.bindVertexArray(this.sharp.vao);
    attribute(gl, sp, "corner", this.corners, 2, 0, 0, 0);
    gl.bindVertexArray(null);
    //sampled LINEAR (nothing else samples it)
    gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  var p = this.sharp.program;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, this.madeW, this.madeH);
  gl.disable(gl.BLEND);
  gl.useProgram(p);
  bind(gl, p, "frame", this.screenTex, 0);
  gl.uniform2f(uniform(gl, p, "size"), w, h);
  gl.uniform2f(uniform(gl, p, "made"), this.madeW, this.madeH);
  gl.uniform1f(uniform(gl, p, "k"), k);
  gl.uniform1f(uniform(gl, p, "n"), Math.ceil(k));
  gl.bindVertexArray(this.sharp.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
};

//clears within w by h from the corner (any zoom: the frame's part of the
//targets), until SCISSOR_TEST is turned off again
function clip(gl, w, h) {
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, w, h);
}

//w by h of the frame's pixels, margin of them round the ground's map, unit
//of the city's pixels across each (begin): the targets made that size
GLView.prototype.resize = function (w, h, margin, unit) {
  this.canvas.width = w;
  this.canvas.height = h;
  this.frame(w, h, margin, unit);
  this.make(w, h, margin, false);
};

//the frame's size within the targets (resize)
GLView.prototype.frame = function (w, h, margin, unit) {
  this.backW = w;
  this.backH = h;
  this.backMargin = margin;
  this.unit = unit;
  //what the shaders go by: as much of the city as that takes in
  this.width = w * unit;
  this.height = h * unit;
  this.margin = margin * unit;
};

//the targets made w by h, the ground's map margin more all round - with
//any zoom, the screen's too
GLView.prototype.make = function (w, h, margin, any) {
  var gl = this.gl,
    t = this.targets;

  this.madeW = w;
  this.madeH = h;
  this.madeMargin = margin;
  gl.bindTexture(gl.TEXTURE_2D, this.groundTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    w + 2 * margin,
    h + 2 * margin,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  attach(gl, this.groundFrame, [this.groundTex]);

  t.concat([this.lightTex]).forEach(function (tex) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      w,
      h,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
  });

  attach(gl, this.first, [t[ALBEDO], t[NORMAL], t[HEIGHT]]);
  gl.bindRenderbuffer(gl.RENDERBUFFER, this.stencil);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_STENCIL_ATTACHMENT,
    gl.RENDERBUFFER,
    this.stencil,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  attach(gl, this.second, [t[SHINE]]);
  //what shines is hidden behind what stands nearer too, for the particles
  //drawn into it after everything else of their layer (particles)
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.second);
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_STENCIL_ATTACHMENT,
    gl.RENDERBUFFER,
    this.stencil,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  attach(gl, this.lightFrame, [this.lightTex]);
  //made again, it is clear, not black
  this.lightBlack = false;

  if (!any) return;

  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    w,
    h,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  attach(gl, this.screenFrame, [this.screenTex]);
  //for the lines and shapes drawn over the city as they are (glcanvas)
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenFrame);
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_STENCIL_ATTACHMENT,
    gl.RENDERBUFFER,
    this.stencil,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
  if ((this.count + 1) * FLOATS > this.sprites.length) {
    var more = new Float32Array(this.sprites.length * 2);

    more.set(this.sprites);
    this.sprites = more;
  }

  var d = this.sprites,
    o = this.count * FLOATS;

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
  this.count++;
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
  this.particlesFrom = this.count;
};

/**
 * Draws the squares added since, and over them what was drawn as lines,
 * shapes and words (client/glcanvas) - into the pictures of the screen of
 * the lit city (lit), or over it as they are; and by day, what the lit ones
 * not on flat ground stand over into the map of the ground (stamp).
 */
GLView.prototype.flush = function (lit, flat, sight) {
  var gl = this.gl,
    all = this.count,
    n = this.particlesFrom >= 0 ? this.particlesFrom : all;

  this.count = 0;
  this.particlesFrom = -1;

  if (n > 0) {
    Stats.count(SQUARES, n);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.sprites, gl.STREAM_DRAW, 0, n * FLOATS);

    if (lit) {
      this.batch(this.first, this.spriteProgram, this.vaos[0][0], true, n, 3);
      if (this.night)
        this.batch(
          this.second,
          this.spriteProgram,
          this.vaos[1][0],
          false,
          n,
          1,
        );
    } else if (!this.bare)
      this.batch(this.screen, this.plainProgram, this.vaos[0][1], true, n, 1);

    //and by day, what they stand over - nothing on flat ground
    if (lit && !flat && this.shadows) this.stamp(n);
  }

  if (all > n) this.drawParticles(lit, flat, n, all - n);

  //what is kept in sight, where anything stands in front of it
  if (lit && sight && sight.count > 0) this.xray(sight);

  //(and of a city drawn bare, only the grid over its ground)
  if (!this.overlayShown) this.overlay.discard();
  else if (this.overlay.any() && (!this.bare || lit))
    this.overlay.draw(lit ? this.first : this.screen, lit, this.bare);
  //every layer starts drawing as a canvas of its own would
  this.overlay.reset();
};

/**
 * What is kept in sight - its squares, sight.floats, sight.count of them -
 * drawn again over the lit city where something nearer the eye hides it:
 * every other pixel of it in sight.tint, glowing.
 */
GLView.prototype.xray = function (sight) {
  var gl = this.gl,
    p = this.xrayProgram,
    t = sight.tint;

  gl.bindBuffer(gl.ARRAY_BUFFER, this.xrayBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    sight.floats,
    gl.STREAM_DRAW,
    0,
    sight.count * FLOATS,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  drawBuffers(gl, 3);
  gl.useProgram(p);
  project(gl, p, this.projection);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(uniform(gl, p, "pages"), 0);
  gl.uniform2f(uniform(gl, p, "size"), this.width, this.height);
  gl.uniform1f(uniform(gl, p, "unit"), this.unit);
  gl.uniform3f(uniform(gl, p, "tint"), t[0], t[1], t[2]);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.GREATER);
  gl.depthMask(false);
  gl.bindVertexArray(this.xrayVao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, sight.count);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.disable(gl.DEPTH_TEST);
};

/**
 * What the n squares just drawn stand over, as high as they stand over it,
 * into the map of the ground: the most of everything over every bit of it.
 */
GLView.prototype.stamp = function (n) {
  var gl = this.gl,
    p = this.stampProgram,
    m = this.margin;

  gl.bindFramebuffer(gl.FRAMEBUFFER, this.groundFrame);
  gl.viewport(
    0,
    0,
    this.backW + 2 * this.backMargin,
    this.backH + 2 * this.backMargin,
  );
  gl.useProgram(p);
  project(gl, p, this.projection);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(uniform(gl, p, "pages"), 0);
  gl.uniform2f(uniform(gl, p, "size"), this.width + 2 * m, this.height + 2 * m);
  gl.uniform1f(uniform(gl, p, "unit"), this.unit);
  gl.uniform1f(uniform(gl, p, "margin"), m);
  gl.blendEquation(gl.MAX);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.bindVertexArray(this.stampVao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.blendEquation(gl.FUNC_ADD);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  gl.viewport(0, 0, this.backW, this.backH);
};

/**
 * The layer's particles, n squares from from (particles): one batch into
 * each picture of the screen, nearer than what is there already or not drawn
 * at all; and by day, as the rest, what they stand over.
 */
GLView.prototype.drawParticles = function (lit, flat, from, n) {
  var gl = this.gl;

  Stats.count(SQUARES, n);
  gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    this.sprites,
    gl.STREAM_DRAW,
    from * FLOATS,
    n * FLOATS,
  );

  if (lit) {
    this.billboard = true;
    this.batch(this.first, this.spriteProgram, this.vaos[0][0], true, n, 3);
    if (this.night)
      this.batch(this.second, this.spriteProgram, this.vaos[1][0], false, n, 1);
    this.billboard = false;
  } else if (!this.bare)
    this.batch(this.screen, this.plainProgram, this.vaos[0][1], true, n, 1);

  if (lit && !flat && this.shadows) this.stamp(n);
};

//whether the batch drawn is of particles (drawParticles)
GLView.prototype.billboard = false;

GLView.prototype.batch = function (frame, p, vao, colours, n, outputs) {
  var gl = this.gl;

  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  if (frame !== this.screen) drawBuffers(gl, outputs);
  gl.useProgram(p);
  project(gl, p, this.projection);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(uniform(gl, p, "pages"), 0);
  gl.uniform2f(uniform(gl, p, "size"), this.width, this.height);
  gl.uniform1f(uniform(gl, p, "unit"), this.unit);
  var loc = uniform(gl, p, "colours");

  if (loc !== null) gl.uniform1i(loc, colours ? 1 : 0);
  loc = uniform(gl, p, "origin");
  if (loc !== null) gl.uniform2f(loc, this.origin[0], this.origin[1]);
  loc = uniform(gl, p, "billboard");
  if (loc !== null) gl.uniform1i(loc, this.billboard ? 1 : 0);
  //zoomed out with mip levels (MIPS), the level and half a pixel round
  var mips = this.levels > 0 && Flags.on.mipSprites && this.unit > 1;

  gl.uniform1f(uniform(gl, p, "lod"), mips ? Math.log2(this.unit) : -1);
  gl.uniform1f(uniform(gl, p, "pageSize"), this.pageSize);
  gl.uniform1f(uniform(gl, p, "pad"), mips ? 0.5 * this.unit : 0);
  gl.bindVertexArray(vao);

  //particles: only where they are nearer than what is there, and how near
  //they are kept where they are drawn into the lit city
  if (this.billboard && frame !== this.screen) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(frame === this.first);
  }
  //into the lit city, how near every pixel drawn is too: the nearest of
  //what is seen, the pictures drawn over each other in their order
  else if (frame === this.first) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.depthMask(true);
  }

  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  Stats.count(DRAWS, 1);
  gl.disable(gl.DEPTH_TEST);
};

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
    t = this.targets,
    w = this.width,
    h = this.height,
    //zoomed out: the pictures of the screen mixed by coverage (MIPS), the
    //dither at its expected value (texelLight)
    mips = this.levels > 0 && Flags.on.mipSprites && this.unit > 1,
    spread = Flags.on.texelLight && this.unit > 1;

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
      this.uploadLamps(count);
      gl.useProgram(this.lampProgram);
      project(gl, this.lampProgram, this.projection);
      bind(gl, this.lampProgram, "normals", t[NORMAL], 0);
      bind(gl, this.lampProgram, "heights", t[HEIGHT], 1);
      gl.uniform2f(uniform(gl, this.lampProgram, "size"), w, h);
      gl.uniform1f(uniform(gl, this.lampProgram, "unit"), this.unit);
      gl.uniform1i(uniform(gl, this.lampProgram, "averaged"), mips ? 1 : 0);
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

  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screen);
  gl.useProgram(p);
  project(gl, p, this.projection);
  bind(gl, p, "albedo", t[ALBEDO], 0);
  bind(gl, p, "normals", t[NORMAL], 1);
  bind(gl, p, "shine", t[SHINE], 3);
  bind(gl, p, "light", this.lightTex, 4);
  bind(gl, p, "heights", t[HEIGHT], 5);
  bind(gl, p, "ground", this.groundTex, 6);
  gl.uniform1i(uniform(gl, p, "shadows"), this.shadows ? 1 : 0);
  gl.uniform1f(uniform(gl, p, "margin"), this.margin);
  gl.uniform3fv(uniform(gl, p, "sunStep"), sky.step || STRAIGHT_UP);
  gl.uniform2f(uniform(gl, p, "size"), w, h);
  gl.uniform1f(uniform(gl, p, "unit"), this.unit);
  gl.uniform1f(uniform(gl, p, "lodShift"), Math.log2(this.unit));
  gl.uniform2f(
    uniform(gl, p, "fit"),
    this.backW / this.madeW,
    this.backH / this.madeH,
  );
  gl.uniform1i(uniform(gl, p, "averaged"), mips ? 1 : 0);
  gl.uniform1i(uniform(gl, p, "spread"), spread ? 1 : 0);
  gl.uniform2f(uniform(gl, p, "origin"), origin[0], origin[1]);
  gl.uniform3fv(uniform(gl, p, "ambient"), sky.ambient);
  gl.uniform3fv(uniform(gl, p, "sunLight"), sky.sun);
  gl.uniform3fv(uniform(gl, p, "sunDir"), sky.dir);
  gl.uniform1i(uniform(gl, p, "night"), this.night ? 1 : 0);
  weather(gl, p, sky.weather || NO_WEATHER, h);
  gl.bindVertexArray(this.fullVao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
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
function weather(gl, p, w) {
  gl.uniform1f(uniform(gl, p, "cloud"), w.cloud);
  gl.uniform2fv(uniform(gl, p, "cloudAt"), w.cloudAt);
  gl.uniform4fv(uniform(gl, p, "clouds"), w.clouds);
  gl.uniformMatrix2fv(uniform(gl, p, "unturn"), false, w.unturn);
  gl.uniform1f(uniform(gl, p, "grey"), w.grey);
  gl.uniform1f(uniform(gl, p, "fog"), w.fog);
  gl.uniform3fv(uniform(gl, p, "fogColor"), w.fogColor);
  gl.uniform1f(uniform(gl, p, "haze"), w.haze);
  gl.uniform1f(uniform(gl, p, "glowSky"), w.glowSky);
  gl.uniform1f(uniform(gl, p, "wet"), w.wet);
  gl.uniform1f(uniform(gl, p, "rain"), w.rain);
  gl.uniform1f(uniform(gl, p, "slant"), w.slant);
  gl.uniform1f(uniform(gl, p, "flash"), w.flash);
  gl.uniform1f(uniform(gl, p, "time"), w.time);
  gl.uniform1i(uniform(gl, p, "bolted"), w.bolt ? 1 : 0);

  if (w.bolt) {
    for (var i = 0; i < BOLT; i++) {
      var q = w.bolt[Math.min(i, w.bolt.length - 1)];

      boltData[i * 2] = q[0];
      boltData[i * 2 + 1] = q[1];
    }
    gl.uniform2fv(uniform(gl, p, "bolt"), boltData);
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
  var o = this.lampCount * LAMP_FLOATS,
    d = this.lampData;

  if (o + LAMP_FLOATS > d.length) {
    d = new Float32Array(d.length * 2);
    d.set(this.lampData);
    this.lampData = d;
  }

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
  this.lampCount++;
};

//the first count of the lamps into their buffer, LAMP_FLOATS a lamp
GLView.prototype.uploadLamps = function (count) {
  var gl = this.gl;

  gl.bindBuffer(gl.ARRAY_BUFFER, this.lampBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    this.lampData,
    gl.STREAM_DRAW,
    0,
    count * LAMP_FLOATS,
  );
};

/* --- WebGL ------------------------------------------------------------ */

function program(gl, vs, fs) {
  var p = gl.createProgram();

  [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ].forEach(function (s) {
    var sh = gl.createShader(s[0]);

    gl.shaderSource(sh, s[1]);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  });

  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p));

  return p;
}

function texture2d(gl) {
  var t = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(4),
  );

  return t;
}

function attach(gl, frame, textures) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  textures.forEach(function (t, i) {
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + i,
      gl.TEXTURE_2D,
      t,
      0,
    );
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

//draws into the first n pictures of the framebuffer bound
function drawBuffers(gl, n) {
  if (attachments === null)
    attachments = [
      null,
      [gl.COLOR_ATTACHMENT0],
      [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1],
      [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2],
    ];

  gl.drawBuffers(attachments[n]);
}

//the first n pictures of a framebuffer, by n (drawBuffers)
var attachments = null;

function attribute(gl, p, name, buffer, size, stride, offset, divisor) {
  var at = gl.getAttribLocation(p, name);

  if (at < 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
  gl.vertexAttribDivisor(at, divisor);
}

function bind(gl, p, name, tex, unit) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(uniform(gl, p, name), unit);
}

GLView.FLOATS = FLOATS;
GLView.SKIP = SKIP;
GLView.DARK = DARK;
GLView.FROM = FROM;
GLView.GLOW = GLOW;

export default GLView;
