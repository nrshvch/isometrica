// The engine's WebGL2 core: the context, the helpers every program is made
// and fed with, the texture-array pages pictures are drawn from, instance
// streams, the GPU's timer, the frame (GLFrame: its size from the viewport,
// the screen it is drawn into, enlarged onto the canvas) and passes - one
// draw described as a record and run (draw). A renderer is a plug-in on it:
// its own shaders, targets and passes (isometrica's client/glview). See
// engine/CLAUDE.md, WebGL.
import namespace from "namespace";
import Stats from "../stats.js";
import GLFrame from "./frame.js";
import InstanceStream from "./stream.js";
import TexturePages from "./pages.js";
import GPUTimer from "./timer.js";
import GLCanvas from "./glcanvas.js";
import * as shaders from "./shaders.js";

var Engine = namespace("Isometrica.Engine");

//for a debug panel: the draw calls made (the plug-in's own count into it too)
var DRAWS = Stats.counter("draw calls");

/**
 * @param gl {WebGL2RenderingContext} (GLCore.context makes one)
 */
function GLCore(gl) {
  this.gl = gl;
  this.canvas = gl.canvas;
  //where uniform name of a program is, by program and by name (uniform)
  this.uniforms = new Map();
  //a square, two triangles, 0..1 (quad), made the first time
  this.corners = null;
  //the first n colour attachments, by n (drawBuffers)
  this.attachments = null;
  //the frame drawn: its size, the screen it is drawn into, how it reaches
  //the canvas (GLFrame)
  this.frame = new GLFrame(this);
}

/**
 * A WebGL2 context on canvas with attributes; throws where there is none.
 */
GLCore.context = function (canvas, attributes) {
  var gl = canvas.getContext("webgl2", attributes);

  if (gl === null) throw new Error("WebGL2 is needed to draw");

  return gl;
};

var p = GLCore.prototype;

/* --- Programs ---------------------------------------------------------- */

//a program of a vertex and a fragment shader, compiled and linked; throws
//with the log where either fails
p.program = function (vs, fs) {
  var gl = this.gl,
    prog = gl.createProgram();

  shader(gl, prog, gl.VERTEX_SHADER, vs);
  shader(gl, prog, gl.FRAGMENT_SHADER, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog));

  return prog;
};

function shader(gl, prog, type, source) {
  var sh = gl.createShader(type);

  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(sh));
  gl.attachShader(prog, sh);
}

//where uniform name of program prog is: asked of GL the first time, and
//kept - asked every frame, it was forty lookups a frame and a location
//made for each. null where the program has none
p.uniform = function (prog, name) {
  var of = this.uniforms.get(prog),
    at;

  if (of === undefined) this.uniforms.set(prog, (of = new Map()));

  at = of.get(name);
  if (at === undefined) {
    at = this.gl.getUniformLocation(prog, name);
    of.set(name, at);
  }

  return at;
};

//attribute name of prog from buffer into the vertex array bound: size
//floats at offset bytes, every stride, divisor 1 a step an instance; one
//the shader left out is skipped
p.attribute = function (prog, name, buffer, size, stride, offset, divisor) {
  var gl = this.gl,
    at = gl.getAttribLocation(prog, name);

  if (at < 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
  gl.vertexAttribDivisor(at, divisor);
};

//texture tex of TEXTURE_2D into unit, as prog's sampler name
p.bind = function (prog, name, tex, unit) {
  var gl = this.gl;

  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(this.uniform(prog, name), unit);
};

/* --- Buffers, textures, framebuffers ----------------------------------- */

//the square every quad and every full pass is drawn from: corners 0..1,
//two triangles (attribute "corner", 2 floats)
p.quad = function () {
  var gl = this.gl;

  if (this.corners !== null) return this.corners;

  this.corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]),
    gl.STATIC_DRAW,
  );

  return this.corners;
};

//a TEXTURE_2D to draw into or sample, NEAREST, clamped; blank: a pixel of
//nothing in it already, to be sampled before it is made its size
p.texture2d = function (blank) {
  var gl = this.gl,
    t = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (blank)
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
};

//texture tex made w by h, RGBA8, nothing in it
p.size = function (tex, w, h) {
  var gl = this.gl;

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
};

//textures as frame's colour attachments 0, 1...
p.attach = function (frame, textures) {
  var gl = this.gl;

  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  for (var i = 0; i < textures.length; i++)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0 + i,
      gl.TEXTURE_2D,
      textures[i],
      0,
    );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

//the depth-stencil renderbuffer the targets share, made w by h
p.depthStencil = function (rb, w, h) {
  var gl = this.gl;

  gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h);
};

//the shared depth-stencil rb attached to frame too
p.attachDepthStencil = function (frame, rb) {
  var gl = this.gl;

  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferRenderbuffer(
    gl.FRAMEBUFFER,
    gl.DEPTH_STENCIL_ATTACHMENT,
    gl.RENDERBUFFER,
    rb,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

//draws into the first n colour attachments of the framebuffer bound
p.drawBuffers = function (n) {
  var gl = this.gl,
    a = this.attachments;

  if (a === null) {
    a = this.attachments = [null];
    for (var k = 1; k <= 4; k++) {
      var list = [];

      for (var i = 0; i < k; i++) list.push(gl.COLOR_ATTACHMENT0 + i);
      a.push(list);
    }
  }

  gl.drawBuffers(a[n]);
};

/* --- Pages, streams, the timer ----------------------------------------- */

//the pages pictures are drawn from: a TEXTURE_2D_ARRAY of size by size
//layers, as many as there are so far and room for more, max at most
p.pages = function (size, max) {
  return new TexturePages(this, size, max);
};

//a stream of instances, floats each, room for capacity to start with
//(InstanceStream)
p.stream = function (floats, capacity) {
  return new InstanceStream(this, floats, capacity);
};

//the GPU's timer, where the browser has one (GPUTimer)
p.timer = function () {
  return new GPUTimer(this.gl);
};

/* --- Passes ------------------------------------------------------------ */

/**
 * A pass, every field there (one shape for them all): fields' own, the rest
 * as draw says - data the plug-in's own, for its uniforms (and its when).
 */
GLCore.pass = function (fields) {
  return {
    target: fields.target,
    program: fields.program,
    vao: fields.vao,
    outputs: fields.outputs || 0,
    blend: fields.blend || null,
    depth: fields.depth === undefined ? null : fields.depth,
    unbind: fields.unbind === true,
    uniforms: fields.uniforms,
    owner: fields.owner === undefined ? null : fields.owner,
    data: fields.data === undefined ? null : fields.data,
  };
};

/**
 * One pass run: n instances of the quad (0: one full pass, drawArrays)
 * drawn by pass, a record -
 *
 *   {target: {framebuffer, margin}, program, vao, outputs, blend, depth,
 *    unbind, uniforms, owner, data} (GLCore.pass)
 *
 * target.framebuffer (null: the canvas) is bound and, where target.margin,
 * the viewport made the frame's with its margin round (GLFrame) and back
 * after; outputs > 0, drawn into that many colour attachments; the program
 * used and uniforms(owner, pass) sets its uniforms and textures; blend
 * {equation, src, dst} set for it and the frame's alpha blend put back
 * after; depth {func, write} the test on for it, null left off - turned off
 * after either way - or false, not touched at all; unbind, no vertex array
 * left bound. The calls are exactly these, in this order - nothing cached
 * away, so a pass is the same GL a hand-written draw was.
 */
p.draw = function (pass, n) {
  var gl = this.gl,
    target = pass.target,
    f = this.frame,
    blend = pass.blend,
    depth = pass.depth;

  gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
  if (target.margin)
    gl.viewport(0, 0, f.backW + 2 * f.backMargin, f.backH + 2 * f.backMargin);
  if (pass.outputs > 0) this.drawBuffers(pass.outputs);
  gl.useProgram(pass.program);
  pass.uniforms(pass.owner, pass);
  if (blend !== null) {
    gl.blendEquation(blend.equation);
    gl.blendFunc(blend.src, blend.dst);
  }
  gl.bindVertexArray(pass.vao);
  if (depth) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(depth.func);
    gl.depthMask(depth.write);
  }

  if (n > 0) gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
  else gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);

  if (pass.unbind) gl.bindVertexArray(null);
  if (blend !== null) {
    gl.blendEquation(gl.FUNC_ADD);
    this.alphaBlend();
  }
  if (depth !== false) gl.disable(gl.DEPTH_TEST);
  if (target.margin) gl.viewport(0, 0, f.backW, f.backH);
};

//the blend everything drawn over what is there goes by: alpha over, the
//alpha kept as coverage
p.alphaBlend = function () {
  var gl = this.gl;

  gl.blendFuncSeparate(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
};

GLCore.DRAWS = DRAWS;
GLCore.Frame = GLFrame;
GLCore.Stream = InstanceStream;
GLCore.Pages = TexturePages;
GLCore.Timer = GPUTimer;
GLCore.Canvas = GLCanvas;
GLCore.shaders = shaders;

Engine.GLCore = GLCore;

export default GLCore;
