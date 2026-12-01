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
 */
var FLOATS = 24,
  //G-buffer targets: albedo, normal, height
  TARGETS = 3;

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

var LIT_VS = `#version 300 es
in vec2 corner;
void main() {
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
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
 */
export default function GLSink(gl, canvas, atlas) {
  var self = this;

  this.gl = gl;
  this.canvas = canvas;
  this.width = 0;
  this.height = 0;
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
}

var p = GLSink.prototype;

p.FLOATS = FLOATS;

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

p.resize = function (w, h) {
  var gl = this.gl,
    i;

  this.canvas.width = this.width = w;
  this.canvas.height = this.height = h;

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
};

//the frame starts: the G-buffer and the screen cleared (glview begin)
p.begin = function (viewport) {
  var gl = this.gl;

  if (this.width !== viewport.width || this.height !== viewport.height)
    this.resize(viewport.width, viewport.height);

  this.D = viewport.camera.camera.depthAxes;

  gl.viewport(0, 0, this.width, this.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.depthMask(true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.first);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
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

  d[o] = x0;
  d[o + 1] = y0;
  d[o + 2] = sprite.width;
  d[o + 3] = sprite.height;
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

  gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, this.sprites, gl.STREAM_DRAW, 0, n * FLOATS);

  if (this.lit)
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
      null,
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
  if (frame !== null) gl.drawBuffers(this.outputs);
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pages);
  gl.uniform1i(pages, 0);
  gl.uniform2f(size, this.width, this.height);
  gl.bindVertexArray(vao);
  if (frame !== null) {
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

  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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

//the frame is done; the browser shows the canvas as it is
p.end = function () {};
