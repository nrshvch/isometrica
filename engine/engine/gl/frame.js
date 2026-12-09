// The frame a renderer draws (GLCore frame): how big, from the viewport
// (engine/CLAUDE.md, Zoomed out) - on the device's pixels the targets made
// the viewport's room on a resize only and the frame drawn into their
// corner, into `screen`, then enlarged onto the canvas (present). The
// renderer makes its own targets the sizes this says (fit).
import Stats from "../stats.js";
import { FULL_VS, SHARP_FS, SHRINK_FS, FXAA_FS } from "./shaders.js";

var DRAWS = Stats.counter("draw calls");

/**
 * @param core {GLCore}
 */
function GLFrame(core) {
  this.core = core;
  //how much of the city the frame takes in, its pixels: the frame's own
  //times unit - its pixels, back w by h, and the margin round it (a map of
  //what is off the screen: the renderer's)
  this.width = this.height = 0;
  this.margin = 0;
  this.unit = 1;
  this.backW = this.backH = 0;
  this.backMargin = 0;
  //the margin the frame takes this frame, unclamped by the targets'
  this.clearMargin = 0;
  //what the targets are made for: the frame, or on the device's pixels
  //(engine Viewport fixed) the canvas or the room, once - the frame in
  //their corner, drawn into `screen` and enlarged onto the canvas
  this.madeW = this.madeH = this.madeMargin = 0;
  this.any = false;
  this.screenTex = null;
  this.screenFrame = null;
  this.screen = null;
  //the screen as a pass's target (GLCore draw): drawn into as it is, no
  //margin - the core's plain pass, a plug-in's over the frame
  this.target = { framebuffer: null, margin: false };
  //the device's pixels across one of the frame's, to enlarge it by
  //(engine Viewport enlarge) - 0: stretched over the canvas, under 1
  //shrunk - and sharp bilinear's program for a fraction, the shrink's,
  //made the first time; the canvas' size (the targets may be bigger)
  this.enlarge = 0;
  this.sharp = null;
  this.shrink = null;
  this.canvasW = this.canvasH = 0;
  //whether zoomed out at the page's pixels, sprites NEAREST (frameWidth)
  this.crisp = false;
  //zoomed out smoothed (engine Viewport smooth): stretched plain bilinear
  this.smooth = false;
  //and antialiased on the way (engine Viewport fxaa): its program, made
  //the first time
  this.fxaa = false;
  this.fxaaPass = null;
  //what it is antialiased into before the stretch, made the first time
  //and sized with the targets
  this.aaTex = null;
  this.aaFrame = null;
  this.aaW = this.aaH = 0;
}

var p = GLFrame.prototype;

//the frame drawn to be enlarged onto the canvas (present): its texture and
//framebuffer, made now - sized with the targets (sizeScreen)
p.makeScreen = function () {
  this.screenTex = this.core.texture2d(true);
  this.screenFrame = this.core.gl.createFramebuffer();
};

/**
 * The frame's size this frame, from viewport (engine Viewport), with margin
 * of the city's pixels round it: true where the renderer is to make its
 * targets (again) madeW by madeH, madeMargin round - for any, on the
 * device's pixels, the screen too (sizeScreen). Without fixed, the canvas
 * is sized to the frame here.
 */
p.fit = function (viewport, margin) {
  var w = viewport.width,
    h = viewport.height,
    backW = viewport.backingWidth,
    backH = viewport.backingHeight,
    unit = unitOf(viewport),
    any = viewport.fixed === true,
    frameW = viewport.frameWidth || 0,
    frameH = viewport.frameHeight || 0,
    roomW = viewport.roomWidth || 0,
    roomH = viewport.roomHeight || 0,
    //the canvas (engine Viewport backingWidth)
    canvasW = backW === undefined ? w : backW,
    canvasH = backH === undefined ? h : backH,
    madeW = roomW > 0 ? roomW : canvasW,
    madeH = roomH > 0 ? roomH : canvasH,
    crisp = frameW > 0,
    make = false;

  //zoomed out on the page's pixels (engine Viewport screenPixels): drawn
  //frameW by frameH, unit of the city's pixels across each - else w by h
  if (crisp) {
    backW = frameW;
    backH = frameH;
    unit = unit || 1;
  } else if (unit === undefined || unit === 1) {
    unit = 1;
    backW = w;
    backH = h;
  }
  //the margin made for a city's pixel a frame's (zoom 1 and in), the most
  //it takes - never made again in a pinch
  var backMargin = Math.ceil(margin / unit),
    madeMargin = margin;

  this.enlarge = viewport.enlarge || 0;
  this.smooth = viewport.smooth === true;
  this.fxaa = viewport.fxaa === true;
  this.crisp = crisp;
  this.canvasW = canvasW;
  this.canvasH = canvasH;
  this.any = any;
  this.clearMargin = backMargin;
  //on the device's pixels (engine Viewport fixed: screenPixels): the
  //targets made the room's size and the margin's, only when they change -
  //the frame in their corner, enlarged by enlarge (present)
  if (any) {
    if (
      this.madeW !== madeW ||
      this.madeH !== madeH ||
      this.madeMargin !== madeMargin
    ) {
      this.made(madeW, madeH, madeMargin);
      make = true;
    }
    this.sized(backW, backH, Math.min(backMargin, madeMargin), unit);
    //FXAA reads the frame, so it is drawn into the screen even at its size
    this.screen =
      backW !== canvasW || backH !== canvasH || this.fxaa
        ? this.screenFrame
        : null;
    this.target.framebuffer = this.screen;
  } else if (
    this.backW !== backW ||
    this.backH !== backH ||
    this.unit !== unit ||
    this.backMargin !== backMargin ||
    this.madeW !== backW
  ) {
    this.core.canvas.width = backW;
    this.core.canvas.height = backH;
    this.sized(backW, backH, backMargin, unit);
    this.made(backW, backH, backMargin);
    make = true;
    this.screen = this.target.framebuffer = null;
  }

  return make;
};

//the city's pixels across one of the frame's: zoomed out on the page's
//pixels (engine Viewport screenPixels) q / p of the zoom p / q, exactly; a
//pinch's on its way (anyZoom), 1 / zoom; by octaves (octaveFrames, scale
//1 / u, snap u) u - 1 above 0.5
function unitOf(viewport) {
  var q = viewport.snap || 1,
    s = viewport.scale || 1;

  if (s === 1) return 1;

  return q > 1 ? q / Math.round(s * q) : 1 / s;
}

//the frame's size within the targets
p.sized = function (w, h, margin, unit) {
  this.backW = w;
  this.backH = h;
  this.backMargin = margin;
  this.unit = unit;
  //what the shaders go by: as much of the city as that takes in
  this.width = w * unit;
  this.height = h * unit;
  this.margin = margin * unit;
};

//what the targets are made for
p.made = function (w, h, margin) {
  this.madeW = w;
  this.madeH = h;
  this.madeMargin = margin;
};

//the screen made w by h (any), the shared depth-stencil rb on it too - for
//what is drawn over the frame as it is (GLCanvas)
p.sizeScreen = function (w, h, rb) {
  var core = this.core;

  core.size(this.screenTex, w, h);
  core.attach(this.screenFrame, [this.screenTex]);
  core.attachDepthStencil(this.screenFrame, rb);
};

//clears within w by h from the corner (fixed: the frame's part of the
//targets), until SCISSOR_TEST is turned off again
p.clip = function (w, h) {
  var gl = this.core.gl;

  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, w, h);
};

/**
 * The frame is done: on the device's pixels (engine Viewport fixed), the
 * frame in the corner of `screen` enlarged onto the canvas by enlarge
 * exactly - zoom × ratio zoom 1 and in, the ratio zoomed out, zoom × unit ×
 * ratio by octaves - from the canvas' top left: NEAREST by a whole number
 * where that covers it, else sharp bilinear (SHARP_FS), under 1 shrunk
 * (SHRINK_FS). Enlarge 0: NEAREST over all of it.
 */
p.present = function () {
  if (this.screen === null) return;

  var core = this.core,
    gl = core.gl,
    k = this.enlarge,
    w = this.backW,
    h = this.backH,
    cw = this.canvasW,
    ch = this.canvasH;

  if (k > 0 && k < 1) {
    shrink(this, core, k, w, h);
    return;
  }

  //antialiased at the frame's size (fxaa): straight onto the canvas at
  //k 1, else into its own texture, stretched from there below
  var src = this.screenTex;

  if (this.fxaa && k > 0) {
    if (k === 1) {
      fxaa(this, core, w, h, null);
      return;
    }
    fxaa(this, core, w, h, aa(this, core));
    src = this.aaTex;
  }

  //smooth (engine Viewport smoothOut): plain bilinear, sharp's with n 1
  if (k === 0 || (k === Math.round(k) && (!this.smooth || k === 1) && w * k >= cw && h * k >= ch)) {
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

  if (this.sharp === null) {
    var sp = core.program(FULL_VS, SHARP_FS);

    this.sharp = { program: sp, vao: gl.createVertexArray() };
    gl.bindVertexArray(this.sharp.vao);
    core.attribute(sp, "corner", core.quad(), 2, 0, 0, 0);
    gl.bindVertexArray(null);
    //sampled LINEAR (nothing else samples it)
    gl.bindTexture(gl.TEXTURE_2D, this.screenTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  var prog = this.sharp.program;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cw, ch);
  gl.disable(gl.BLEND);
  gl.useProgram(prog);
  core.bind(prog, "frame", src, 0);
  gl.uniform2f(core.uniform(prog, "size"), w, h);
  gl.uniform2f(core.uniform(prog, "made"), this.madeW, this.madeH);
  gl.uniform1f(core.uniform(prog, "top"), ch);
  gl.uniform1f(core.uniform(prog, "k"), k);
  gl.uniform1f(core.uniform(prog, "n"), this.smooth ? 1 : Math.ceil(k));
  gl.bindVertexArray(this.sharp.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  core.alphaBlend();
};

//the frame, w by h, antialiased at its size (present, FXAA_FS) into into -
//the canvas' top left when null: one pass, its program made the first time
function fxaa(self, core, w, h, into) {
  var gl = core.gl,
    y = into === null ? self.canvasH - h : 0;

  if (self.fxaaPass === null) {
    var fp = core.program(FULL_VS, FXAA_FS);

    self.fxaaPass = { program: fp, vao: gl.createVertexArray() };
    gl.bindVertexArray(self.fxaaPass.vao);
    core.attribute(fp, "corner", core.quad(), 2, 0, 0, 0);
    gl.bindVertexArray(null);
    //sampled LINEAR (texelFetch, the shrink's, ignores it)
    gl.bindTexture(gl.TEXTURE_2D, self.screenTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  var prog = self.fxaaPass.program;

  gl.bindFramebuffer(gl.FRAMEBUFFER, into);
  gl.viewport(0, y, w, h);
  gl.disable(gl.BLEND);
  gl.useProgram(prog);
  core.bind(prog, "frame", self.screenTex, 0);
  gl.uniform2f(core.uniform(prog, "size"), w, h);
  gl.uniform2f(core.uniform(prog, "made"), self.madeW, self.madeH);
  gl.uniform2f(core.uniform(prog, "from"), 0, y);
  gl.bindVertexArray(self.fxaaPass.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  core.alphaBlend();
}

//what fxaa draws into before the stretch: made the first time, sized as the
//screen is (the targets'), sampled LINEAR by the stretch
function aa(self, core) {
  var gl = core.gl;

  if (self.aaFrame === null) {
    self.aaTex = core.texture2d(false);
    self.aaFrame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, self.aaTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  if (self.aaW !== self.madeW || self.aaH !== self.madeH) {
    self.aaW = self.madeW;
    self.aaH = self.madeH;
    core.size(self.aaTex, self.aaW, self.aaH);
    core.attach(self.aaFrame, [self.aaTex]);
  }

  return self.aaFrame;
}

//the frame, w by h, shrunk onto the canvas by k under 1 (present, SHRINK_FS):
//one full-canvas pass, its program made the first time
function shrink(self, core, k, w, h) {
  var gl = core.gl;

  if (self.shrink === null) {
    var sp = core.program(FULL_VS, SHRINK_FS);

    self.shrink = { program: sp, vao: gl.createVertexArray() };
    gl.bindVertexArray(self.shrink.vao);
    core.attribute(sp, "corner", core.quad(), 2, 0, 0, 0);
    gl.bindVertexArray(null);
  }

  var prog = self.shrink.program;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, self.canvasW, self.canvasH);
  gl.disable(gl.BLEND);
  gl.useProgram(prog);
  core.bind(prog, "frame", self.screenTex, 0);
  gl.uniform2f(core.uniform(prog, "size"), w, h);
  gl.uniform1f(core.uniform(prog, "top"), self.canvasH);
  gl.uniform1f(core.uniform(prog, "k"), k);
  gl.uniform1i(core.uniform(prog, "taps"), tapsOf(k));
  gl.bindVertexArray(self.shrink.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  Stats.count(DRAWS, 1);
  gl.bindVertexArray(null);
  gl.enable(gl.BLEND);
  core.alphaBlend();
}

//the texels a side a pixel shrunk by k may touch (SHRINK_FS)
function tapsOf(k) {
  return Math.min(9, Math.ceil(1 / k) + 1);
}

export default GLFrame;
