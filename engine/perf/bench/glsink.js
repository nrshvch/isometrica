/**
 * The bench's Config.gl (engine/engine/config.js): what the engine's
 * renderGL hands a frame to - begin(viewport, M), context, layer(lit,
 * flat), collect(renderer, sprite, x0, y0, height), flush(), light(),
 * end(ctx, viewport) - drawn on any WebGL2 context: the counting one in
 * Node (countinggl.js), a real one in a browser (step 03).
 *
 * Shaped like isometrica's GLView (isometrica/src/client/glview.js: begin
 * ~1472, add ~1835, flush ~1883, batch ~2038, light ~2090) so that its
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
 * With screenPixels (engine Viewport fixed; steps 05, 05f, B18): the
 * targets and the canvas the device's pixels, made again only on a resize;
 * the frame drawn into their corner, cleared within a scissor - zoom 1 and
 * in the camera's pixels, a texel each; zoomed out (Viewport frameWidth)
 * the page's CSS pixels, rects in them (the engine's times scale), the
 * sprites NEAREST - and enlarged onto the canvas by enlarge at end
 * (present): from the top left, a NEAREST blit by a whole number that
 * covers the canvas, else a full pass of SHARP_FS (its calls left out of
 * countinggl's picture). Any zoom with pinchZoom (step 05c, B16). With
 * octaveFrames (step 07, B19) zoomed out the frame at a power of two of the
 * engine's pixels, the targets made the viewport's room (up to 2× the
 * device at dpr 1), and under 1 shrunk by SHRINK_FS (9 fetches). A scene
 * with `pages` (scenes.js) draws through a model of isometrica's sprite
 * pages (pages.js): nothing drawn till painted within a budget. By octaves
 * at u 2 and up (step 08) a sprite's colour is the mean of the texels a
 * pixel covers (MEAN_FS, up to 4 by 4). Programs say what a fragment
 * fetches (program.fetches, countinggl).
 *
 * GPU time (a real context only - npm run perf:gpu, engine/perf/gpu): given
 * options.timer, and while timing is on, one TIME_ELAPSED query
 * (EXT_disjoint_timer_query_webgl2, where the browser has it) around the
 * clears, each sprite pass and the lit pass; gpuPoll() takes in what has
 * come back, a frame counted only once all its queries are in and none was
 * disjoint (glview's gpuPhase, ~1078). Without the option nothing of it is
 * called: the counting context's calls stay as they were.
 */
import Flags from "../../engine/flags.js";
import Pages, { NONE } from "./pages.js";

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

//zoomed out by octaves at u 2 and up (glview MEAN): the colour the mean of
//the opaque texels of the u by u block a pixel covers (4 by 4 at most,
//spread over it), within the picture's own rect; the rest the texel at its
//middle. Made the first time it is drawn with (meanMade)
var MEAN_VS = `#version 300 es
in vec2 corner;
in vec4 rect;
in vec4 misc;
in vec4 src0;
in vec4 src1;
uniform vec2 size;
out vec3 vUv;
out float vAlpha;
flat out vec4 vBox;
void main() {
  vec2 px = rect.xy + corner * rect.zw;
  gl_Position = vec4(px.x / size.x * 2.0 - 1.0, 1.0 - px.y / size.y * 2.0, 0.5, 1.0);
  vUv = vec3(src0.xy + corner * src0.zw, src1.x);
  vAlpha = misc.x;
  vBox = vec4(src0.xy, src0.xy + src0.zw);
}`;

var MEAN = `
uniform int unit;
uniform int means;
in vec3 vUv;
in float vAlpha;
flat in vec4 vBox;
vec3 mean(vec3 picked) {
  int step = unit / means;
  ivec2 from = ivec2(vUv.xy) - ivec2(unit >> 1) + ivec2(step >> 1);
  ivec2 lo = ivec2(vBox.xy), hi = ivec2(vBox.zw);
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int j = 0; j < 4; j++) {
    if (j >= means) break;
    for (int i = 0; i < 4; i++) {
      if (i >= means) break;
      ivec2 t = from + ivec2(i, j) * step;
      if (t.x < lo.x || t.y < lo.y || t.x >= hi.x || t.y >= hi.y) continue;
      vec4 c = texelFetch(pages, ivec3(t, int(vUv.z)), 0);
      if (c.a > 0.5) {
        sum += c.rgb;
        n += 1.0;
      }
    }
  }
  return n > 0.0 ? sum / n : picked;
}`;

var MEAN_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
${MEAN}
layout(location = 0) out vec4 out0;
layout(location = 1) out vec4 out1;
layout(location = 2) out vec4 out2;
void main() {
  vec4 c = texelFetch(pages, ivec3(vUv), 0);
  if (c.a < 0.5) discard;
  out0 = vec4(mean(c.rgb), c.a * vAlpha);
  out1 = vec4(0.5, 0.5, 1.0, 1.0);
  out2 = vec4(c.a, 0.0, 0.0, 1.0);
}`;

var MEAN_PLAIN_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray pages;
${MEAN}
out vec4 colour;
void main() {
  vec4 c = texelFetch(pages, ivec3(vUv), 0);
  if (c.a < 0.5) discard;
  colour = vec4(mean(c.rgb), c.a * vAlpha);
}`;

var LIT_VS = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

//the frame enlarged by a fraction (Viewport enlarge; glview SHARP_FS): sharp
//bilinear, one filtered sample a pixel
var SHARP_FS = `#version 300 es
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
}`;

//the frame shrunk by k under 1 (octaveFrames; glview SHRINK_FS): a box
//filter over each pixel's footprint, taps by taps texels fetched
var SHRINK_FS = `#version 300 es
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
 * @param options {timer: true} to time the GPU (see the top); pages: the
 *        scene's pictures, drawn through the model of the pages (pages.js)
 */
export default function GLSink(gl, canvas, atlas, options) {
  var self = this;

  this.gl = gl;
  this.canvas = canvas;
  this.width = 0;
  this.height = 0;
  //what the targets are made for: the frame's size, or with screenPixels
  //the canvas' (fixed); the framebuffer drawn as the canvas - null, or
  //`screen`, enlarged at end
  this.madeW = 0;
  this.madeH = 0;
  this.screen = null;
  //the device's pixels a texel to enlarge by (0: stretched), and sharp
  //bilinear's program, made the first time it is drawn with
  this.enlarge = 0;
  this.sharp = null;
  //the shrink's program (octaveFrames, enlarge under 1); the canvas' size
  //(the targets may be bigger: the viewport's room)
  this.shrink = null;
  this.canvasW = 0;
  this.canvasH = 0;
  //backing store pixels across one of the engine's
  this.scale = 1;
  //zoomed out at the page's pixels, sprites NEAREST (Viewport frameWidth)
  this.crisp = false;
  //by octaves at u 2 and up, the texels a side a sprite's colour is the
  //mean of (MEAN_FS), and its programs, made the first time they are drawn
  //with (meanMade) - 1: none
  this.means = 1;
  this.mean = null;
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
  this.atlas = atlas;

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

  //the pictures through the model of the pages, for a scene with them
  this.model =
    options && options.pages
      ? new Pages(gl, this.pages, atlas, options.pages)
      : null;

  //the G-buffer, sized at the first begin
  this.targets = [];
  for (i = 0; i < TARGETS; i++) this.targets.push(texture2D(gl));
  this.depth = gl.createRenderbuffer();
  this.first = gl.createFramebuffer();
  //fixed: the frame as it is to be enlarged (made with the rest)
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

//the frame to be enlarged, the size of the rest (fixed)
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

//sharp bilinear's program (enlarge a fraction), the screen's texture sampled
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
    top: gl.getUniformLocation(program, "top"),
  };
};

//the mean's programs (MEAN_FS), lit and not, made the first time they are
//drawn with; a fragment fetches up to means² texels besides its own pick,
//counted as means² (the pick is one of them at u 2 and 4)
p.meanMade = function () {
  var gl = this.gl,
    self = this;

  function made(fs) {
    var program = compile(gl, MEAN_VS, fs);

    return {
      program: program,
      vao: self.instanced(program),
      pages: gl.getUniformLocation(program, "pages"),
      size: gl.getUniformLocation(program, "size"),
      unit: gl.getUniformLocation(program, "unit"),
      means: gl.getUniformLocation(program, "means"),
    };
  }

  this.mean = { sprite: made(MEAN_FS), plain: made(MEAN_PLAIN_FS) };
};

//the shrink's program (enlarge under 1), made the first time it is drawn with
p.shrinkMade = function () {
  var gl = this.gl,
    program = compile(gl, LIT_VS, SHRINK_FS),
    vao = gl.createVertexArray();

  program.fetches = 9;
  gl.bindVertexArray(vao);
  attribute(gl, program, "corner", this.corners, 2, 8, 0, 0);
  gl.bindVertexArray(null);
  this.shrink = {
    program: program,
    vao: vao,
    frame: gl.getUniformLocation(program, "frame"),
    size: gl.getUniformLocation(program, "size"),
    top: gl.getUniformLocation(program, "top"),
    k: gl.getUniformLocation(program, "k"),
    taps: gl.getUniformLocation(program, "taps"),
  };
};

//the frame starts: the G-buffer and the screen cleared (glview begin)
p.begin = function (viewport) {
  var gl = this.gl,
    any = viewport.fixed === true;

  var w = viewport.backingWidth || viewport.width,
    h = viewport.backingHeight || viewport.height,
    roomW = viewport.roomWidth || w,
    roomH = viewport.roomHeight || h;

  this.crisp = viewport.frameWidth > 0;
  this.canvasW = w;
  this.canvasH = h;
  //fixed: made the viewport's room (the canvas' size, or by octaves the
  //most a frame takes), the frame in its corner - zoom 1 and in the
  //camera's pixels, zoomed out the page's or by octaves - enlarged at end
  if (any) {
    if (this.madeW !== roomW || this.madeH !== roomH)
      this.resize(roomW, roomH, true);
    if (this.crisp) {
      w = viewport.frameWidth;
      h = viewport.frameHeight;
    } else if ((viewport.scale || 1) === 1) {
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
  //by octaves at u 2 and up, the colours a mean (MEAN_FS)
  this.means =
    Flags.on.octaveFrames && this.crisp && 1 / this.scale >= 2
      ? Math.min(Math.round(1 / this.scale), 4)
      : 1;
  if (this.model !== null) this.model.begin();
  //fixed: the frame to enlarge made at the first begin, never in a pinch
  //(after what is made lazily above, which keeps its ids: countinggl)
  if (any && this.screenTex === null) this.screenSized();
  if (this.means > 1 && this.mean === null) this.meanMade();
  this.enlarge = viewport.enlarge || 0;
  if (any)
    this.screen =
      this.width !== this.canvasW || this.height !== this.canvasH
        ? this.screenFb
        : null;
  //(cleared within the frame where the targets are bigger, as glview clips)
  var clipped =
    any && (this.width !== this.madeW || this.height !== this.madeH);

  this.D = viewport.camera.camera.depthAxes;
  this.timed = this.timing && this.timer !== null;
  this.time(CLEAR);

  gl.viewport(0, 0, this.width, this.height);
  //(a frame in the corner: cleared there only)
  if (clipped) {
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
  if (clipped) gl.disable(gl.SCISSOR_TEST);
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
    D = this.D,
    from = sprite,
    drawn = this.model !== null ? this.model.use(sprite) : 0;

  //through the pages: not painted yet
  if (drawn === NONE) return;

  d[o] = x0 * this.scale;
  d[o + 1] = y0 * this.scale;
  d[o + 2] = sprite.width * this.scale;
  d[o + 3] = sprite.height * this.scale;
  d[o + 4] = renderer.opacity;
  d[o + 5] = height || 0;
  d[o + 6] = D[0] * m[12] + D[1] * m[13] + D[2] * m[14];
  d[o + 7] = 0;
  d[o + 8] = from.u;
  d[o + 9] = from.v;
  d[o + 10] = from.width;
  d[o + 11] = from.height;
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

  if (this.means > 1) {
    var m = this.lit ? this.mean.sprite : this.mean.plain;

    this.batch(this.lit ? this.first : this.screen, m.program, m.vao, m.pages, m.size, n, m);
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

p.batch = function (frame, program, vao, pages, size, n, mean) {
  var gl = this.gl;

  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  if (frame === this.first) gl.drawBuffers(this.outputs);
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(pages, 0);
  gl.uniform2f(size, this.width, this.height);
  //by octaves at u 2 and up (MEAN_FS): u, and the texels a side
  if (mean) {
    program.fetches = this.means * this.means;
    gl.uniform1i(mean.unit, Math.round(1 / this.scale));
    gl.uniform1i(mean.means, this.means);
  }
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

  this.time(LIT);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.screen);
  gl.useProgram(this.litProgram);
  for (i = 0; i < TARGETS; i++) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, this.targets[i]);
    gl.uniform1i(this.locs.lit[i], i);
  }
  gl.uniform2f(this.locs.litSize, this.width, this.height);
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
//covers it, else sharp bilinear; under 1 shrunk (octaveFrames)
p.present = function () {
  var gl = this.gl,
    k = this.enlarge,
    w = this.width,
    h = this.height,
    cw = this.canvasW,
    ch = this.canvasH;

  if (k > 0 && k < 1) {
    this.shrunk(k, w, h);
    return;
  }

  if (k === 0 || (k === Math.round(k) && w * k >= cw && h * k >= ch)) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.screen);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(
      0,
      0,
      w,
      h,
      0,
      k === 0 ? 0 : ch - h * k,
      k === 0 ? cw : w * k,
      ch,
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
  gl.viewport(0, 0, cw, ch);
  gl.disable(gl.BLEND);
  gl.useProgram(s.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.uniform1i(s.frame, 0);
  gl.uniform2f(s.size, w, h);
  gl.uniform2f(s.made, this.madeW, this.madeH);
  gl.uniform1f(s.top, ch);
  gl.uniform1f(s.k, k);
  gl.uniform1f(s.n, Math.ceil(k));
  gl.bindVertexArray(s.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.enable(gl.BLEND);
  if (gl.bench) gl.bench.enlarging = false;
};

//the frame shrunk onto the canvas by k under 1 (glview shrink): one
//full-canvas pass, left out of the picture as the enlargement is
p.shrunk = function (k, w, h) {
  var gl = this.gl;

  if (gl.bench) gl.bench.enlarging = true;
  if (this.shrink === null) this.shrinkMade();

  var s = this.shrink;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, this.canvasW, this.canvasH);
  gl.disable(gl.BLEND);
  gl.useProgram(s.program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
  gl.uniform1i(s.frame, 0);
  gl.uniform2f(s.size, w, h);
  gl.uniform1f(s.top, this.canvasH);
  gl.uniform1f(s.k, k);
  var taps = Math.min(9, Math.ceil(1 / k) + 1);
  gl.uniform1i(s.taps, taps);
  s.program.fetches = taps * taps;
  gl.bindVertexArray(s.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.enable(gl.BLEND);
  if (gl.bench) gl.bench.enlarging = false;
};

//the frame is done; the browser shows the canvas as it is - fixed, once
//the frame is enlarged onto it (glview present). Pictures
//that waited to be painted, or were (pages.js): the next frame
p.end = function (ctx, viewport) {
  if (this.screen !== null) this.present();
  if (this.model !== null && (this.model.behind || this.model.painted) && viewport) {
    var game = viewport.graphics !== null ? viewport.graphics.game : null;

    if (game && typeof game.requestFrame === "function")
      game.requestFrame("pages");
  }
  if (!this.timed) return;
  this.time(-1);
  if (this.pending.length > 0)
    this.pendingLast[this.pendingLast.length - 1] = true;
  this.timedFrames++;
  this.timed = false;
};
