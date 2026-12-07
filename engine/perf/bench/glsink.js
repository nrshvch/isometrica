/**
 * The bench's Config.gl (engine/engine/config.js): what the engine's
 * renderGL hands a frame to - begin(viewport, M), context, layer(lit,
 * flat), collect(renderer, sprite, x0, y0, height), flush(), light(),
 * end(ctx, viewport) - drawn on any WebGL2 context: the counting one in
 * Node (countinggl.js), a real one in a browser (step 03).
 *
 * Shaped like isometrica's GLView (isometrica/src/client/glview.js: begin
 * ~1383, add ~1528, flush ~1576, batch ~1724, light ~1775) so that its
 * counts stand for that path's: the G-buffer and the screen cleared at
 * begin; 24 floats an instance, the layer's whole array re-specified with
 * one bufferData(STREAM_DRAW) and drawn with one drawArraysInstanced a
 * layer - lit layers into three targets, the rest onto the screen; one
 * full-screen lit pass after the last lit layer. Left out: the ground map
 * and its stamp passes, the night's shine target, lamps, particles, xray
 * and the overlay. The shaders only stand in for glview's.
 *
 * An instance: rect (x, y, w, h on the screen), misc (alpha, height, sort
 * depth - the camera's depthAxes times where it stands, as the engine
 * sorts by - and 0), src0 (u, v, w, h on its page), src1 (page, 0, 0, 0),
 * src2 (0s): 96 bytes, as glview's.
 *
 * Zoomed out with screenPixels (engine viewport scale < 1): the G-buffer
 * and the screen at the backing store's size, rects in its pixels (the
 * engine's times scale), and the sprites through MINI_FS - colour averaged
 * over the texels a pixel covers, normal and height picked (isometrica's
 * glview, skill rendering camera.md). Compiled at the first such frame, so
 * the base config's calls stay as they were.
 *
 * Zoomed out with mipSprites too (step 05b, B14): the pages' two mip
 * levels made of every picture (shared/pixels halve - its own pixels only,
 * as glview makes them as each is uploaded; their bytes in levelBytes), at
 * the first frame with the flag; the sprites through MIP_FS - one
 * trilinear sample by coverage, alpha its mean, and the level's texel
 * under the middle picked - their quads half a pixel bigger all round
 * (glview pad). With texelLight, the lit pass stands in for what glview's
 * four shadow taps marched together add (texelled: a second fetch of the
 * map a step, at the most): one 32-step march over the heights.
 * Programs say what a fragment fetches (program.fetches, countinggl).
 *
 * Any zoom (pinchZoom, step 05c, B16; engine Viewport anyZoom): the targets
 * and the canvas the page's size, made again only when that changes; the
 * frame drawn into their corner - zoomed in, the camera's pixels, cleared
 * within a scissor - and, zoomed in, the lit pass and what is drawn over
 * it into `screen`, enlarged onto the canvas at end by one NEAREST blit, as
 * the page's own stretching does without the flag (glview present). The
 * device's pixels (devicePixels, step 05d, B17; Viewport fixed, enlarge):
 * the same on the device's pixels; enlarged by enlarge from the top left,
 * a NEAREST blit by a whole number that covers the canvas, else a full
 * pass of SHARP_FS (its calls left out of countinggl's picture).
 *
 * GPU time (a real context only - npm run perf:gpu, engine/perf/gpu): given
 * options.timer, and while timing is on, one TIME_ELAPSED query
 * (EXT_disjoint_timer_query_webgl2, where the browser has it) around the
 * clears, each sprite pass and the lit pass; gpuPoll() takes in what has
 * come back, a frame counted only once all its queries are in and none was
 * disjoint (glview's gpuPhase, ~1000). Without the option nothing of it is
 * called: the counting context's calls stay as they were.
 */
import Flags from "../../engine/flags.js";
import Pixels from "shared/pixels";

var FLOATS = 24,
  //G-buffer targets: albedo, normal, height
  TARGETS = 3,
  //what a GPU query times: the clears, the sprite passes, the lit pass
  CLEAR = 0,
  SPRITES = 1,
  LIT = 2;

var SPRITE_VS = `#version 300 es
in vec2 corner;
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
uniform vec2 size;
out vec3 vUv;
out float vAlpha;
void main() {
  vec2 px = rect.xy + corner * rect.zw;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.5, 1.0);
  vUv = vec3(src0.xy + corner * src0.zw, src1.x);
  vAlpha = misc.x;
}`;

var SPRITE_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
in vec3 vUv;
in float vAlpha;
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
void main() {
  vec4 c = texelFetch(pages, ivec3(vUv), 0);
  if (c.a < 0.5) discard;
  out0 = vec4(c.rgb, c.a * vAlpha);
  out1 = vec4(0.5, 0.5, 1.0, 1.0);
  out2 = vec4(c.a, 0.0, 0.0, 1.0);
}`;

var PLAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
in vec3 vUv;
in float vAlpha;
out vec4 colour;
void main() {
  vec4 c = texelFetch(pages, ivec3(vUv), 0);
  if (c.a < 0.5) discard;
  colour = vec4(c.rgb, c.a * vAlpha);
}`;

//zoomed out (screenPixels): the texels a pixel covers, unit of them
//across, their colours averaged where they are there - there if most of
//them are - and the normal and height of the one at its middle picked
var MINI_VS = `#version 300 es
in vec2 corner;
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
uniform vec2 size;
out vec2 vUv;
flat out vec4 vSrc;
flat out float vPage;
flat out float vAlpha;
void main() {
  vec2 px = rect.xy + corner * rect.zw;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.5, 1.0);
  vUv = corner * src0.zw;
  vSrc = src0;
  vPage = src1.x;
  vAlpha = misc.x;
}`;

var MINI_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
uniform float unit;
in vec2 vUv;
flat in vec4 vSrc;
flat in float vPage;
flat in float vAlpha;
#ifdef LIT
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
#else
out vec4 out0;
#endif
void main() {
  ivec2 lo = max(ivec2(ceil(vUv - 0.5 * unit - 0.5)), ivec2(0));
  ivec2 hi = min(ivec2(ceil(vUv + 0.5 * unit - 0.5)), ivec2(vSrc.zw));
  vec3 sum = vec3(0.0);
  float there = 0.0, all = 0.0;
  for (int y = lo.y; y < hi.y; y++)
    for (int x = lo.x; x < hi.x; x++) {
      vec4 c = texelFetch(pages, ivec3(ivec2(vSrc.xy) + ivec2(x, y), int(vPage)), 0);
      all += 1.0;
      if (c.a >= 0.5) { sum += c.rgb; there += 1.0; }
    }
  if (there * 2.0 < max(all, 1.0)) discard;
  out0 = vec4(sum / there, vAlpha);
#ifdef LIT
  vec4 c = texelFetch(pages, ivec3(ivec2(vSrc.xy) + ivec2(vUv), int(vPage)), 0);
  out1 = vec4(0.5, 0.5, 1.0, 1.0);
  out2 = vec4(c.a, 0.0, 0.0, 1.0);
#endif
}`;

//zoomed out with mip levels (mipSprites): the pages read trilinear at lod,
//premultiplied - alpha how much of the picture covers the pixel - and the
//level's texel under the middle picked (glview MIPS); vUv in texels
var MIP_VS = `#version 300 es
in vec2 corner;
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
uniform vec2 size;
uniform float unit;
out vec2 vUv;
flat out vec4 vSrc;
flat out float vPage;
flat out float vAlpha;
void main() {
  vec2 px = rect.xy + corner * rect.zw;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.5, 1.0);
  vUv = (corner * rect.zw - 0.5) * unit;
  vSrc = src0;
  vPage = src1.x;
  vAlpha = misc.x;
}`;

var MIP_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
uniform float lod;
in vec2 vUv;
flat in vec4 vSrc;
flat in float vPage;
flat in float vAlpha;
#ifdef LIT
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
#else
out vec4 out0;
#endif
void main() {
  vec2 at = vSrc.xy + vUv;
  vec4 c = textureLod(pages, vec3(at / vec2(textureSize(pages, 0).xy), vPage), lod);
  if (c.a * vAlpha <= 0.0) discard;
  out0 = vec4(c.rgb / c.a, c.a * vAlpha);
#ifdef LIT
  float l = min(floor(lod), 2.0);
  vec4 t = texelFetch(pages, ivec3(ivec2(floor(at / exp2(l))), int(vPage)), int(l));
  out1 = vec4(0.5, 0.5, 1.0, c.a);
  out2 = vec4(t.a, 0.0, 0.0, step(0.5, c.a));
#endif
}`;

var LIT_VS = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

//the frame enlarged by a fraction (devicePixels; glview SHARP_FS): sharp
//bilinear, one filtered sample a pixel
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
}`;

var LIT_FS = `#version 300 es
precision highp float;
uniform sampler2D albedo;
uniform sampler2D normals;
uniform sampler2D heights;
uniform vec2 size;
out vec4 colour;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(albedo, at, 0);
  vec3 n = texelFetch(normals, at, 0).xyz * 2.0 - 1.0;
  float h = texelFetch(heights, at, 0).r;
  float sun = max(dot(n, normalize(vec3(0.3, 0.5, 0.8))), 0.0);
  colour = vec4(a.rgb * (0.35 + 0.65 * sun) * (0.9 + 0.1 * h), 1.0);
}`;

//zoomed out with texelLight: the lit pass, and a 32-step march over the
//heights a pixel - the most glview's taps add (texelled)
var TEXEL_FS = LIT_FS.replace(
  "  colour = vec4(",
  `  float s = 0.0;
  ivec2 last = ivec2(size) - 1;
  for (int i = 0; i < 32; i++)
    s += texelFetch(heights, clamp(at + ivec2(2 * i + 1, i), ivec2(0), last), 0).r > h + float(i) * 0.01 ? 1.0 : 0.0;
  sun *= 1.0 - s / 32.0;
  colour = vec4(`,
);

function compile(gl, vs, fs) {
  var p = gl.createProgram();

  [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ].forEach(function (pair) {
    var s = gl.createShader(pair[0]);

    gl.shaderSource(s, pair[1]);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error("glsink: " + gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error("glsink: " + gl.getProgramInfoLog(p));

  return p;
}

//an attribute of program from buffer: size floats at offset, every stride
//bytes, divisor 1 a step per instance; one the shader left out is skipped
function attribute(gl, p, name, buffer, size, stride, offset, divisor) {
  var loc = gl.getAttribLocation(p, name);

  if (loc < 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  gl.vertexAttribDivisor(loc, divisor);
}

function texture2D(gl) {
  var t = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  return t;
}

/**
 * @param gl a WebGL2 context drawing on canvas
 * @param canvas what is shown (Config.gl.canvas)
 * @param atlas {page, pages, entries: [{u, v, width, height, page, rgba}]}:
 *        the pictures, painted into a TEXTURE_2D_ARRAY once, here
 * @param options {timer: true} to time the GPU (see the top)
 */
export default function GLSink(gl, canvas, atlas, options) {
  var self = this;

  this.gl = gl;
  this.canvas = canvas;
  this.width = 0;
  this.height = 0;
  //what the targets are made for: the frame's size, or with any zoom the
  //canvas' (pinchZoom); the framebuffer drawn as the canvas - null, or
  //zoomed in with any zoom `screen`, enlarged at end
  this.madeW = 0;
  this.madeH = 0;
  this.screen = null;
  //the device's pixels a texel to enlarge by (0: stretched), and sharp
  //bilinear's program, made the first time it is drawn with
  this.enlarge = 0;
  this.sharp = null;
  //backing store pixels across one of the engine's, and the programs for
  //below 1 (MINI_FS), made the first time
  this.scale = 1;
  //zoomed out with mipSprites (begin)
  this.mips = false;
  this.mini = null;
  this.count = 0;
  this.lit = false;
  this.sprites = new Float32Array(1024 * FLOATS);
  this.D = null;
  this.outputs = [];
  for (var i = 0; i < TARGETS; i++) this.outputs.push(gl.COLOR_ATTACHMENT0 + i);

  //what lines, shapes and words would be drawn with; nothing here draws
  //any, and anything that tries is a scene the bench does not count yet
  this.context = new Proxy(
    {},
    {
      get: function (target, prop) {
        throw new Error(
          "glsink: no 2D drawing in the bench (" + String(prop) + ")",
        );
      },
    },
  );

  this.spriteProgram = compile(gl, SPRITE_VS, SPRITE_FS);
  this.plainProgram = compile(gl, SPRITE_VS, PLAIN_FS);
  this.litProgram = compile(gl, LIT_VS, LIT_FS);
  this.spriteProgram.fetches = this.plainProgram.fetches = 1;
  this.litProgram.fetches = 3;
  //zoomed out with mipSprites (MIP_FS) and texelLight (TEXEL_FS), made
  //the first time; the pictures and their levels' bytes, made once
  this.atlas = atlas;
  this.mip = null;
  this.texel = null;
  this.leveled = false;
  this.levelBytes = 0;

  //a quad's corners, two triangles
  this.corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
    gl.STATIC_DRAW,
  );
  this.spriteBuffer = gl.createBuffer();

  this.spriteVao = this.instanced(this.spriteProgram);
  this.plainVao = this.instanced(this.plainProgram);
  this.fullVao = gl.createVertexArray();
  gl.bindVertexArray(this.fullVao);
  attribute(gl, this.litProgram, "corner", this.corners, 2, 8, 0, 0);
  gl.bindVertexArray(null);

  //the pictures
  this.pages = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage3D(
    gl.TEXTURE_2D_ARRAY,
    0,
    gl.RGBA8,
    atlas.page,
    atlas.page,
    atlas.pages,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  atlas.entries.forEach(function (e) {
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      e.u,
      e.v,
      e.page,
      e.width,
      e.height,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      e.rgba,
    );
  });

  //the G-buffer, sized at the first begin
  this.targets = [];
  for (i = 0; i < TARGETS; i++) this.targets.push(texture2D(gl));
  this.depth = gl.createRenderbuffer();
  this.first = gl.createFramebuffer();
  //any zoom, zoomed in: the frame as it is to be enlarged (made with the
  //rest)
  this.screenTex = null;
  this.screenFb = null;

  this.locs = {
    spritePages: gl.getUniformLocation(this.spriteProgram, "pages"),
    spriteSize: gl.getUniformLocation(this.spriteProgram, "size"),
    plainPages: gl.getUniformLocation(this.plainProgram, "pages"),
    plainSize: gl.getUniformLocation(this.plainProgram, "size"),
    lit: ["albedo", "normals", "heights"].map(function (name) {
      return gl.getUniformLocation(self.litProgram, name);
    }),
    litSize: gl.getUniformLocation(this.litProgram, "size"),
  };

  //GPU time: the extension (null: none), whether frames are timed, the
  //queries out with their frame and phase, the frame's sums so far, and the
  //totals - ns by phase over the frames counted, and the frames dropped
  this.timer =
    options && options.timer
      ? gl.getExtension("EXT_disjoint_timer_query_webgl2")
      : null;
  this.timing = false;
  this.timed = false;
  this.timedFrames = 0;
  this.query = null;
  this.pending = [];
  this.pendingFrame = [];
  this.pendingPhase = [];
  this.pendingLast = [];
  this.spareQueries = [];
  this.gpuFrame = -1;
  this.gpuFrameNs = [0, 0, 0];
  this.gpuFrameBad = false;
  this.gpu = { frames: 0, dropped: 0, ns: [0, 0, 0] };
}

var p = GLSink.prototype;

p.FLOATS = FLOATS;
p.CLEAR = CLEAR;
p.SPRITES = SPRITES;
p.LIT = LIT;

//what the GPU does from here on is timed as phase, or not, with -1
p.time = function (phase) {
  var gl = this.gl,
    timer = this.timer,
    q;

  if (!this.timed) return;
  if (this.query !== null) gl.endQuery(timer.TIME_ELAPSED_EXT);
  this.query = null;
  if (phase < 0) return;

  q = this.spareQueries.length > 0 ? this.spareQueries.pop() : gl.createQuery();
  gl.beginQuery(timer.TIME_ELAPSED_EXT, q);
  this.query = q;
  this.pending.push(q);
  this.pendingFrame.push(this.timedFrames);
  this.pendingPhase.push(phase);
  this.pendingLast.push(false);
};

//takes in the timings come back, in the order asked - frames later; a
//frame with any of them disjoint is dropped
p.gpuPoll = function () {
  var gl = this.gl,
    timer = this.timer,
    done = 0,
    disjoint,
    q,
    i;

  if (timer === null || this.pending.length === 0) return;
  disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
  if (disjoint) this.gpuFrameBad = true;

  while (done < this.pending.length) {
    q = this.pending[done];
    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;

    if (this.pendingFrame[done] !== this.gpuFrame) {
      this.gpuFrame = this.pendingFrame[done];
      this.gpuFrameNs[0] = this.gpuFrameNs[1] = this.gpuFrameNs[2] = 0;
      this.gpuFrameBad = disjoint;
    }
    this.gpuFrameNs[this.pendingPhase[done]] += gl.getQueryParameter(
      q,
      gl.QUERY_RESULT,
    );
    if (this.pendingLast[done]) {
      if (this.gpuFrameBad) this.gpu.dropped++;
      else {
        this.gpu.frames++;
        for (i = 0; i < 3; i++) this.gpu.ns[i] += this.gpuFrameNs[i];
      }
    }
    this.spareQueries.push(q);
    done++;
  }
  if (done > 0) {
    this.pending.splice(0, done);
    this.pendingFrame.splice(0, done);
    this.pendingPhase.splice(0, done);
    this.pendingLast.splice(0, done);
  }
};

//the totals back to none
p.gpuReset = function () {
  this.gpu.frames = 0;
  this.gpu.dropped = 0;
  this.gpu.ns[0] = this.gpu.ns[1] = this.gpu.ns[2] = 0;
};

p.instanced = function (program) {
  var gl = this.gl,
    vao = gl.createVertexArray(),
    stride = FLOATS * 4,
    b = this.spriteBuffer;

  gl.bindVertexArray(vao);
  attribute(gl, program, "corner", this.corners, 2, 8, 0, 0);
  attribute(gl, program, "rect", b, 4, stride, 0, 1);
  attribute(gl, program, "misc", b, 4, stride, 16, 1);
  attribute(gl, program, "src0", b, 4, stride, 32, 1);
  attribute(gl, program, "src1", b, 4, stride, 48, 1);
  attribute(gl, program, "src2", b, 4, stride, 64, 1);
  gl.bindVertexArray(null);

  return vao;
};

//the pages' two mip levels, of each picture's own pixels (glview
//uploadLevels; its kinds all colours here)
p.levels = function () {
  var gl = this.gl,
    a = this.atlas,
    self = this;

  this.leveled = true;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  for (var l = 1; l <= 2; l++)
    gl.texImage3D(
      gl.TEXTURE_2D_ARRAY,
      l,
      gl.RGBA8,
      a.page >> l,
      a.page >> l,
      a.pages,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, 2);
  gl.texParameteri(
    gl.TEXTURE_2D_ARRAY,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  a.entries.forEach(function (e) {
    var src = e.rgba,
      w = e.width,
      h = e.height;

    for (var l = 1; l <= 2; l++) {
      var lw = Math.ceil(w / 2),
        lh = Math.ceil(h / 2),
        dst = new Uint8Array(lw * lh * 4);

      Pixels.halve(src, w, 0, 0, w, h, dst, lw, 0, 0, Pixels.MEAN, l === 1, 0);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        l,
        e.u >> l,
        e.v >> l,
        e.page,
        lw,
        lh,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        dst,
      );
      self.levelBytes += dst.length;
      src = dst;
      w = lw;
      h = lh;
    }
  });
};

//the programs for zoomed out with mip levels (MIP_FS)
p.mipify = function () {
  var gl = this.gl,
    lit = compile(
      gl,
      MIP_VS,
      MIP_FS.replace("#ifdef LIT", "#define LIT\n#ifdef LIT"),
    ),
    plain = compile(gl, MIP_VS, MIP_FS);

  //a trilinear sample, and the level's texel picked
  lit.fetches = 2;
  plain.fetches = 1;
  this.mip = {
    lit: lit,
    plain: plain,
    litVao: this.instanced(lit),
    plainVao: this.instanced(plain),
    litPages: gl.getUniformLocation(lit, "pages"),
    litSize: gl.getUniformLocation(lit, "size"),
    litUnit: gl.getUniformLocation(lit, "unit"),
    litLod: gl.getUniformLocation(lit, "lod"),
    plainPages: gl.getUniformLocation(plain, "pages"),
    plainSize: gl.getUniformLocation(plain, "size"),
    plainUnit: gl.getUniformLocation(plain, "unit"),
    plainLod: gl.getUniformLocation(plain, "lod"),
  };
};

//the lit pass with texelLight's taps (TEXEL_FS)
p.texelLit = function () {
  var gl = this.gl,
    program = compile(gl, LIT_VS, TEXEL_FS);

  program.fetches = 3 + 32;
  this.texel = {
    program: program,
    lit: ["albedo", "normals", "heights"].map(function (name) {
      return gl.getUniformLocation(program, name);
    }),
    size: gl.getUniformLocation(program, "size"),
  };
};

//the programs for zoomed out (MINI_FS)
p.minify = function () {
  var gl = this.gl,
    lit = compile(
      gl,
      MINI_VS,
      MINI_FS.replace("#ifdef LIT", "#define LIT\n#ifdef LIT"),
    ),
    plain = compile(gl, MINI_VS, MINI_FS);

  this.mini = {
    lit: lit,
    plain: plain,
    litVao: this.instanced(lit),
    plainVao: this.instanced(plain),
    litPages: gl.getUniformLocation(lit, "pages"),
    litSize: gl.getUniformLocation(lit, "size"),
    litUnit: gl.getUniformLocation(lit, "unit"),
    plainPages: gl.getUniformLocation(plain, "pages"),
    plainSize: gl.getUniformLocation(plain, "size"),
    plainUnit: gl.getUniformLocation(plain, "unit"),
  };
};

p.resize = function (w, h, any) {
  var gl = this.gl,
    i;

  //(with any zoom the engine's viewport sizes the canvas, once)
  if (!any) {
    this.canvas.width = w;
    this.canvas.height = h;
  }
  this.width = this.madeW = w;
  this.height = this.madeH = h;

  for (i = 0; i < TARGETS; i++) {
    gl.bindTexture(gl.TEXTURE_2D, this.targets[i]);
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
  }
  gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  for (i = 0; i < TARGETS; i++)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + i,
      gl.TEXTURE_2D,
      this.targets[i],
      0,
    );
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_STENCIL_ATTACHMENT,
    gl.RENDERBUFFER,
    this.depth,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (this.screenTex !== null) this.screenSized();
};

//the frame to be enlarged, the size of the rest (any zoom)
p.screenSized = function () {
  var gl = this.gl;

  if (this.screenTex === null) {
    this.screenTex = texture2D(gl);
    this.screenFb = gl.createFramebuffer();
    //it stands for the canvas: countinggl's picture hash takes it as that
    this.screenFb.screen = true;
  }
  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    this.madeW,
    this.madeH,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    null,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screenFb);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    this.screenTex,
    0,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

//sharp bilinear's program (devicePixels), the screen's texture sampled
//LINEAR - made at the first frame that needs it, after what begin makes
p.sharpen = function () {
  var gl = this.gl,
    program = compile(gl, LIT_VS, SHARP_FS),
    vao = gl.createVertexArray();

  program.fetches = 1;
  gl.bindVertexArray(vao);
  attribute(gl, program, "corner", this.corners, 2, 8, 0, 0);
  gl.bindVertexArray(null);
  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  this.sharp = {
    program: program,
    vao: vao,
    frame: gl.getUniformLocation(program, "frame"),
    size: gl.getUniformLocation(program, "size"),
    made: gl.getUniformLocation(program, "made"),
    k: gl.getUniformLocation(program, "k"),
    n: gl.getUniformLocation(program, "n"),
  };
};

//the frame starts: the G-buffer and the screen cleared (glview begin)
p.begin = function (viewport) {
  var gl = this.gl,
    any = viewport.fixed === true;

  var w = viewport.backingWidth || viewport.width,
    h = viewport.backingHeight || viewport.height;

  //any zoom: made the canvas' size, the frame in its corner - zoomed in,
  //the camera's pixels, enlarged at end
  if (any) {
    if (this.madeW !== w || this.madeH !== h) this.resize(w, h, true);
    if ((viewport.scale || 1) === 1) {
      w = viewport.width;
      h = viewport.height;
    }
    this.width = w;
    this.height = h;
  } else if (this.width !== w || this.height !== h || this.madeW !== w) {
    this.resize(w, h, false);
    this.screen = null;
  }
  this.scale = viewport.scale || 1;
  if (this.scale !== 1 && this.mini === null) this.minify();
  if (Flags.on.mipSprites && !this.leveled) this.levels();
  this.mips = this.scale !== 1 && Flags.on.mipSprites;
  if (this.mips && this.mip === null) this.mipify();
  if (this.scale !== 1 && Flags.on.texelLight && this.texel === null)
    this.texelLit();
  //any zoom: the frame to enlarge made at the first begin, never in a pinch
  //(after what is made lazily above, which keeps its ids: countinggl)
  if (any && this.screenTex === null) this.screenSized();
  this.enlarge = viewport.enlarge || 0;
  if (any)
    this.screen =
      this.width !== this.madeW || this.height !== this.madeH
        ? this.screenFb
        : null;
  //what a fragment of the minified fetches: about unit² texels, and the
  //normal and height picked
  if (this.mini !== null) {
    this.mini.plain.fetches = 1 / (this.scale * this.scale);
    this.mini.lit.fetches = this.mini.plain.fetches + 1;
  }

  this.D = viewport.camera.camera.depthAxes;
  this.timed = this.timing && this.timer !== null;
  this.time(CLEAR);

  gl.viewport(0, 0, this.width, this.height);
  //(a frame in the corner: cleared there only)
  if (this.screen !== null) {
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, this.width, this.height);
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.depthMask(true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screen);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (this.screen !== null) gl.disable(gl.SCISSOR_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
};

p.layer = function (lit) {
  this.lit = lit;
};

//a picture to draw: its 24 floats (glview add + cachedsprite glQuad)
p.collect = function (renderer, sprite, x0, y0, height) {
  if ((this.count + 1) * FLOATS > this.sprites.length) {
    var more = new Float32Array(this.sprites.length * 2);

    more.set(this.sprites);
    this.sprites = more;
  }

  var d = this.sprites,
    o = this.count * FLOATS,
    m = renderer.gameObject.transform.getLocalToWorld(),
    D = this.D;

  //(with mip levels, half a pixel bigger all round: glview pad)
  var pad = this.mips ? 0.5 : 0;

  d[o] = x0 * this.scale - pad;
  d[o + 1] = y0 * this.scale - pad;
  d[o + 2] = sprite.width * this.scale + 2 * pad;
  d[o + 3] = sprite.height * this.scale + 2 * pad;
  d[o + 4] = renderer.opacity;
  d[o + 5] = height || 0;
  d[o + 6] = D[0] * m[12] + D[1] * m[13] + D[2] * m[14];
  d[o + 7] = 0;
  d[o + 8] = sprite.u;
  d[o + 9] = sprite.v;
  d[o + 10] = sprite.width;
  d[o + 11] = sprite.height;
  d[o + 12] = sprite.page;
  d[o + 13] = 0;
  d[o + 14] = 0;
  d[o + 15] = 0;
  d[o + 16] = 0;
  d[o + 17] = 0;
  d[o + 18] = 0;
  d[o + 19] = 0;
  d[o + 20] = 0;
  d[o + 21] = 0;
  d[o + 22] = 0;
  d[o + 23] = 0;
  this.count++;
};

//the layer drawn: its floats re-specified whole and one instanced draw
//(glview flush, batch)
p.flush = function () {
  var gl = this.gl,
    n = this.count;

  this.count = 0;
  if (n === 0) return;

  this.time(SPRITES);
  gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, this.sprites, gl.STREAM_DRAW, 0, n * FLOATS);

  if (this.scale !== 1) {
    var m = this.mips ? this.mip : this.mini,
      lit = this.lit;

    this.batch(
      lit ? this.first : this.screen,
      lit ? m.lit : m.plain,
      lit ? m.litVao : m.plainVao,
      lit ? m.litPages : m.plainPages,
      lit ? m.litSize : m.plainSize,
      n,
    );
  } else if (this.lit)
    this.batch(
      this.first,
      this.spriteProgram,
      this.spriteVao,
      this.locs.spritePages,
      this.locs.spriteSize,
      n,
    );
  else
    this.batch(
      this.screen,
      this.plainProgram,
      this.plainVao,
      this.locs.plainPages,
      this.locs.plainSize,
      n,
    );
};

p.batch = function (frame, program, vao, pages, size, n) {
  var gl = this.gl;

  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  if (frame === this.first) gl.drawBuffers(this.outputs);
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(pages, 0);
  gl.uniform2f(size, this.width, this.height);
  if (this.scale !== 1 && this.mips) {
    var m = this.mip,
      lit = program === m.lit;

    gl.uniform1f(lit ? m.litUnit : m.plainUnit, 1 / this.scale);
    gl.uniform1f(lit ? m.litLod : m.plainLod, Math.log2(1 / this.scale));
  } else if (this.scale !== 1)
    gl.uniform1f(
      program === this.mini.lit ? this.mini.litUnit : this.mini.plainUnit,
      1 / this.scale,
    );
  gl.bindVertexArray(vao);
  if (frame === this.first) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.ALWAYS);
    gl.depthMask(true);
  }
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  gl.disable(gl.DEPTH_TEST);
};

//the lit layers lit onto the screen, one full-screen pass (glview light)
p.light = function () {
  var gl = this.gl,
    i;

  //(zoomed out with texelLight, its taps)
  var texel = this.scale !== 1 && Flags.on.texelLight ? this.texel : null;

  this.time(LIT);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screen);
  gl.useProgram(texel !== null ? texel.program : this.litProgram);
  for (i = 0; i < TARGETS; i++) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, this.targets[i]);
    gl.uniform1i(texel !== null ? texel.lit[i] : this.locs.lit[i], i);
  }
  gl.uniform2f(
    texel !== null ? texel.size : this.locs.litSize,
    this.width,
    this.height,
  );
  gl.bindVertexArray(this.fullVao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
};

//the frame enlarged onto the canvas (glview present): NEAREST over all of
//it, or by enlarge from the top left - a blit by a whole number that
//covers it, else sharp bilinear
p.present = function () {
  var gl = this.gl,
    k = this.enlarge,
    w = this.width,
    h = this.height;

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

  //(the counting context leaves it out of the picture's hash: the
  //enlargement, as the page's stretching is without the flag)
  if (gl.bench) gl.bench.enlarging = true;
  if (this.sharp === null) this.sharpen();

  var s = this.sharp;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, this.madeW, this.madeH);
  gl.disable(gl.BLEND);
  gl.useProgram(s.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.uniform1i(s.frame, 0);
  gl.uniform2f(s.size, w, h);
  gl.uniform2f(s.made, this.madeW, this.madeH);
  gl.uniform1f(s.k, k);
  gl.uniform1f(s.n, Math.ceil(k));
  gl.bindVertexArray(s.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.enable(gl.BLEND);
  if (gl.bench) gl.bench.enlarging = false;
};

//the frame is done; the browser shows the canvas as it is - zoomed in with
//any zoom, once the frame is enlarged onto it (glview present)
p.end = function () {
  if (this.screen !== null) this.present();
  if (!this.timed) return;
  this.time(-1);
  if (this.pending.length > 0)
    this.pendingLast[this.pendingLast.length - 1] = true;
  this.timedFrames++;
  this.timed = false;
};
