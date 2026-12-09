// The core's shaders (GLCore): a quad an instance of the sprite stream, the
// plain pass that draws one as it is painted, and the frame enlarged or
// shrunk onto the canvas (GLFrame present). Snippets a plug-in's own sprite
// shaders put in: FETCH, UNIT, MEAN. See engine/CLAUDE.md, WebGL.

//a quad of a picture, an instance each: rect (x, y, w, h on the frame, in
//the city's pixels), misc (alpha, then the plug-in's), src0..src2 (where
//on the pages each of its pictures is: page, x, y, and the plug-in's)
export var SPRITE_VS = `#version 300 es
precision highp float;

in vec2 corner;
//where on the screen, and how big
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
in vec4 src2;

uniform vec2 size;

flat out vec4 vRect;
flat out float vAlpha;
flat out float vElev;
flat out float vDither;
flat out float vOver;
flat out vec4 vSrc0;
flat out vec4 vSrc1;
flat out vec4 vSrc2;

void main() {
  vec2 at = rect.xy + corner * rect.zw;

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

//zoomed out on the page's pixels (engine Viewport screenPixels): unit of
//the city's pixels across one of the frame's, 1 otherwise. A pixel takes the
//one texel under its middle, NEAREST - no means (skill rendering, camera.md,
//Zoomed out)
export var UNIT = `
uniform float unit;
`;

//a picture's texel at, from the top left of where src says it is on the
//pages. Wants sampler2DArray pages before it
export var FETCH = `
vec4 fetch(vec4 src, ivec2 at) {
  return texelFetch(pages, ivec3(ivec2(src.yz) + at, int(src.x)), 0);
}
`;

//zoomed out by octaves (engine flag octaveFrames, unit 2 and up; Lighting
//begin): a pixel's colour the mean of the opaque texels of the unit by unit
//block it covers, within the picture's own rect (4 by 4 at most, spread
//over the block); what is there, which way it looks and how high it stands
//stay the texel at its middle, picked. Wants FETCH, UNIT, vRect (skill
//rendering, camera.md, Zoomed out). Means 0 (engine flag smoothOut): the
//GPU's bilinear of the texels round the pixel's middle, within the rect -
//the picked one where any of them isn't opaque. Wants size too
export var MEAN = `
uniform int means;
vec3 mean(vec4 src, ivec2 at, vec3 picked) {
  if (means == 0) {
    vec2 p = clamp(vec2(gl_FragCoord.x * unit, size.y - gl_FragCoord.y * unit) - vRect.xy,
      vec2(0.5), max(vRect.zw - 0.5, vec2(0.5)));
    vec4 b = texture(pages, vec3((src.yz + p) / vec2(textureSize(pages, 0).xy), src.x));
    return b.a > 0.996 ? b.rgb : picked;
  }
  if (means < 2) return picked;
  int u = int(unit), step = u / means;
  ivec2 from = at - ivec2(u >> 1) + ivec2(step >> 1), rect = ivec2(vRect.zw);
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int j = 0; j < 4; j++) {
    if (j >= means) break;
    for (int i = 0; i < 4; i++) {
      if (i >= means) break;
      ivec2 t = from + ivec2(i, j) * step;
      if (t.x < 0 || t.y < 0 || t.x >= rect.x || t.y >= rect.y) continue;
      vec4 c = fetch(src, t);
      if (c.a > 0.5) {
        sum += c.rgb;
        n += 1.0;
      }
    }
  }
  return n > 0.0 ? sum / n : picked;
}
`;

//a pass over the whole of what is drawn into (corner 0..1)
export var FULL_VS = `#version 300 es
precision highp float;
in vec2 corner;
void main() {
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

//the frame, size of its texels in the corner of a texture made by made,
//enlarged k of the canvas' pixels a texel from its top left (top: the
//canvas' height) by a fraction (engine Viewport enlarge a fraction; GLFrame
//present): sharp bilinear - as
//if NEAREST by the whole number n over k, then one linear step down to k - so a texel is
//flat inside and blends into the next over less than a device pixel
export var SHARP_FS = `#version 300 es
precision highp float;
uniform sampler2D frame;
uniform vec2 size;
uniform vec2 made;
uniform float top;
uniform float k;
uniform float n;
out vec4 colour;
void main() {
  vec2 t = vec2(gl_FragCoord.x / k, size.y - (top - gl_FragCoord.y) / k);
  vec2 f = fract(t) - 0.5;
  float r = 0.5 - 0.5 / n;
  vec2 s = floor(t) + 0.5 + (f - clamp(f, -r, r)) * n;
  colour = texture(frame, clamp(s, vec2(0.5), size - 0.5) / made);
}
`;

//the frame shrunk onto the canvas, k (0.5 to 1) of its pixels a texel from
//the top left (engine Viewport octaveFrames; GLFrame present): each pixel the
//mean of the texels under it, weighed by how much of each it covers - a box
//filter, taps by taps of them (1 / k + 1, at most 9), the same for the same frame and k
//(skill rendering, camera.md, Zoomed out)
export var SHRINK_FS = `#version 300 es
precision highp float;
uniform sampler2D frame;
uniform vec2 size;
uniform float top;
uniform float k;
uniform int taps;
out vec4 colour;
void main() {
  vec2 i = vec2(floor(gl_FragCoord.x), top - 1.0 - floor(gl_FragCoord.y));
  vec2 a = i / k;
  vec2 b = (i + 1.0) / k;
  vec2 f = floor(a);
  vec4 sum = vec4(0.0);
  for (int y = 0; y < 9; y++) {
    if (y >= taps) break;
    float ty = f.y + float(y);
    float wy = max(min(b.y, ty + 1.0) - max(a.y, ty), 0.0);
    int row = int(size.y - 1.0 - min(ty, size.y - 1.0));
    for (int x = 0; x < 9; x++) {
      if (x >= taps) break;
      float tx = f.x + float(x);
      float wx = max(min(b.x, tx + 1.0) - max(a.x, tx), 0.0);
      sum += texelFetch(frame, ivec2(int(min(tx, size.x - 1.0)), row), 0) * (wx * wy);
    }
  }
  colour = sum * (k * k);
}
`;

//over the lit city, the layers above it as they are painted
export var PLAIN_FS = `#version 300 es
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
${FETCH}${UNIT}${MEAN}
void main() {
  ivec2 at = ivec2(int(gl_FragCoord.x * unit), int(size.y - gl_FragCoord.y * unit)) - ivec2(vRect.xy);
  vec4 c = fetch(vSrc0, at);

  if (c.a * vAlpha <= 0.0) discard;
  color = vec4(mean(vSrc0, at, c.rgb), c.a * vAlpha);
}
`;
