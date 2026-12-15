// The engine's deferred renderer, on its WebGL2 core (gl/): the G-buffer and
// its targets, the sprites' passes as tables, the lamps' light, the lit pass
// (sun, shadows, clouds, fog, rain, lightning), xray and readHeights. A world
// hands it what to draw - pictures on pages, sprites as records, lamps, the
// sky and weather as numbers, its look (render/shaders LOOK) - and draws
// nothing of its own. See the engine's skill rendering.
import namespace from "namespace";
import Stats from "../stats.js";
import Flags from "../flags.js";
import GLCore from "../gl/glcore.js";
import GLCanvas from "../gl/glcanvas.js";
import { SPRITE_VS, FULL_VS, PLAIN_FS } from "../gl/shaders.js";
import {
  LOOK,
  BOLT,
  SPRITE_FS,
  XRAY_FS,
  STAMP_VS,
  STAMP_FS,
  LAMP_VS,
  LAMP_FS,
  OVERLAY_LIT,
  litFS,
} from "./shaders.js";
import { PROJECTIONS, project, sunStep, upOf } from "./cameras.js";

var Engine = namespace("Isometrica.Engine");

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
 * The world drawn in WebGL, and lit pixel by pixel as it is - driven a frame
 * at a time by the world's Config.gl plug-in (begin, add, flush, lamp, light,
 * present), which hands in what to draw and how it is lit.
 *
 * Every picture there is lives on the pages - the layers of one texture
 * (pages): handed over into its slot once (upload), drawn from there from
 * then on.
 *
 * A layer is drawn as one batch of squares, a picture each, in the order the
 * engine sorts them (sprites): from the pictures it is painted as - its
 * colours with no light on them, which way every pixel looks, and at night
 * how high every pixel stands and what shines of it (the floats the world
 * fills in, add) - into as many pictures of the screen at once, the frame's
 * (the G-buffer), each covering what was drawn there before as a picture
 * drawn over another does. What a layer draws as lines, shapes and words
 * instead is drawn over the layer's pictures in WebGL too (engine GLCanvas,
 * overlay; its lit tail OVERLAY_LIT). The frame is drawn on the canvas
 * shown on the page.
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
  SHINE = 3,
  //and what is drawn over the city on its own, for the lit pass to lay it
  //over the snow (OVERLAY_LIT): its colour, premultiplied, and how much of
  //it there is (in the red) - cleared under every picture drawn after it
  OVER = 4,
  COVER = 5;

/**
 * @param pageSize {number} how big a page of pictures is
 * @param maxPages {number} and how many there can be
 * @param [look] {object} the lighting model's numbers the world wants, over
 *        the engine's (render/shaders LOOK)
 */
function DeferredRenderer(pageSize, maxPages, look) {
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
  this.look = Object.assign({}, LOOK, look);
  //how far off the screen what casts a shadow on it can stand: as far as
  //the shadow march goes (litFS shadowed) - a world draws that much more
  this.shadowMargin = this.look.shadowSteps * this.look.shadowStep;
  this.setup();

  //the world onto the screen this frame (begin), and where the world's
  //origin is on it as the frame begins and as it is lit
  this.M = null;
  this.origin = [0, 0];
  this.litOrigin = [0, 0];
  this.level = [0, 0];
  //what is kept in sight (seeThrough): the squares it was drawn as in the
  //layer being drawn, with the colour it shows through in
  this.sight = {
    floats: new Float32Array(FLOATS * 4),
    count: 0,
    tint: [1, 1, 1],
  };

  //whether the lamps' light was left black by the frame before, all of it
  //and every smaller copy of it - for the next with no lamps to leave it so
  this.lightBlack = false;

  //what is drawn over the city as lines, shapes and words
  //how many pictures the sprites and the lines draw into at once: five
  //with the overlay's own, where the GPU can (WebGL2 promises four) - else
  //the snow is laid over the lines too
  this.outs =
    this.core.gl.getParameter(this.core.gl.MAX_DRAW_BUFFERS) >= 5 ? 5 : 3;
  this.overlay = new GLCanvas(this.core, OVERLAY_LIT, this.outs);

  //what the GPU takes is timed with, where the browser has it (gpuPhase)
  this.timer = this.core.timer();
}

//whether what is drawn as lines, shapes and words is drawn at all - for a
//debug panel to see what the GPU takes for it
DeferredRenderer.prototype.overlayShown = true;

/**
 * Times what the GPU does from here on as phase (GPU) - 0 the lit city, 1
 * its light, 2 what goes over it - or stops timing, with -1; and takes in
 * what earlier frames' timings have come back. Only while a debug panel asks
 * (engine Stats), and where the browser can.
 */
DeferredRenderer.prototype.gpuPhase = function (phase) {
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

DeferredRenderer.prototype.setup = function () {
  var core = this.core,
    gl = this.gl;

  this.spriteProgram = core.program(SPRITE_VS, SPRITE_FS);
  this.plainProgram = core.program(SPRITE_VS, PLAIN_FS);
  this.lampProgram = core.program(LAMP_VS, LAMP_FS);
  this.stampProgram = core.program(STAMP_VS, STAMP_FS);
  this.xrayProgram = core.program(SPRITE_VS, XRAY_FS);
  this.litProgram = core.program(FULL_VS, litFS(this.look));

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
  this.targets = [0, 1, 2, 3, 4, 5].map(function () {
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
 * A picture painted, w by h, into its slot at x, y on page (the world's
 * cache of pictures): its pixels, not premultiplied - the pages grown to take it
 * (engine GLCore pages).
 */
DeferredRenderer.prototype.upload = function (page, x, y, w, h, pixels) {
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
//straight above (render/cameras PROJECTIONS) - the world picks it a frame
DeferredRenderer.prototype.projection = PROJECTIONS.side;

//the haze by height this frame: on (1) or not, and the camera's ground
//(begin's level) - for the sprites' uniform heightFog
DeferredRenderer.prototype.level = null;

/**
 * @param M {number[]} the world onto the screen (engine Canvas2dRenderer)
 * @param camera {string} which of the cameras ("side", "top"; render/cameras
 *        PROJECTIONS) the world is looked at through
 * @param bare {boolean} only the city drawn, nothing over it (readHeights)
 * @param overlay {boolean} what is drawn as lines, shapes and words drawn
 * @param [level] {number} how high the ground the camera stands on is, a
 *        pixel a unit (as elev): what stands well below or above it hazed
 *        (lit.md, Haze by height); none, no haze
 */
DeferredRenderer.prototype.begin = function (
  viewport,
  M,
  camera,
  night,
  shadows,
  margin,
  bare,
  overlay,
  level,
) {
  this.projection = PROJECTIONS[camera];
  this.level[0] = typeof level === "number" ? 1 : 0;
  this.level[1] = this.level[0] === 1 ? level : 0;
  this.M = M;
  this.lamps.count = 0;
  this.bare = bare;
  //for the dither of what is drawn see-through to stay put with the lamps'
  this.origin[0] = Math.round(M[12]);
  this.origin[1] = Math.round(M[13]);
  this.overlayShown = overlay;
  this.clear(viewport, night, shadows, margin);
  //by octaves (engine flag octaveFrames) at u 2 and up, the sprites'
  //colours the mean of the texels a pixel covers (MEAN)
  this.means =
    Flags.on.octaveFrames && this.frame.crisp && this.frame.unit >= 2
      ? Math.min(this.frame.unit, 4)
      : 1;
  this.gpuPhase(0);
};

//the targets made again if the frame says so, and cleared
DeferredRenderer.prototype.clear = function (viewport, night, shadows, margin) {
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
  //all of its pictures, the overlay's alone too
  this.core.drawBuffers(this.outs);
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
 * anything there - its rows from the bottom up, w by h (the smooth turn's pictures, render/turn).
 *
 * @returns {{data: Uint8Array, w: number, h: number}}
 */
//whether only the city is drawn - nothing over it, neither the layers
//over the lit ones nor the lines, shapes and words on any but the grid over
//the ground (a picture of it being taken)
DeferredRenderer.prototype.bare = false;

DeferredRenderer.prototype.readHeights = function () {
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
 * (engine GLFrame present).
 */
DeferredRenderer.prototype.present = function () {
  this.frame.present();
  this.gpuPhase(-1);
};

//the targets made w by h, the ground's map margin more all round - fixed,
//the screen's too (engine GLFrame sizeScreen)
DeferredRenderer.prototype.make = function (w, h, margin, any) {
  var core = this.core,
    t = this.targets;

  core.size(this.groundTex, w + 2 * margin, h + 2 * margin);
  core.attach(this.groundFrame, [this.groundTex]);

  t.concat([this.lightTex]).forEach(function (tex) {
    core.size(tex, w, h);
  });

  core.attach(
    this.first,
    this.outs === 5
      ? [t[ALBEDO], t[NORMAL], t[HEIGHT], t[OVER], t[COVER]]
      : [t[ALBEDO], t[NORMAL], t[HEIGHT]],
  );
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

//where the world's origin is on the screen, this frame (the world's
//begin) - for the dither of what is drawn see-through to stay put
DeferredRenderer.prototype.origin = [0, 0];

/**
 * A square of a picture to draw, at x, y on the screen, w by h, as see-
 * through as alpha: the floats for the rest of it (see FLOATS), from
 * offset on, to be filled in by the world: where its pictures are on the
 * pages and how each is drawn (SKIP, DARK, FROM, GLOW).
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
DeferredRenderer.prototype.add = function (x, y, w, h, alpha, elev, dither, over) {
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
DeferredRenderer.prototype.keep = function () {
  this.sprites.keep();
};

/**
 * A particle - a puff of smoke - at x, y on the screen, w by h, as see-
 * through as alpha, dithered: elev high on the screen and over by over
 * (add), its pictures' 16 floats from src at at; over below 0 standing on the
 * ground with heights of its own, as near as each pixel of it stands (an
 * animal).
 */
DeferredRenderer.prototype.particle = function (
  x,
  y,
  w,
  h,
  alpha,
  elev,
  over,
  src,
  at,
) {
  var d = this.add(x, y, w, h, alpha, elev, true, over),
    o = this.offset;

  for (var i = 0; i < 16; i++) d[o + i] = src[at + i];
  this.keep();
};

/**
 * What is kept in sight shows through, wherever anything stands in front of
 * it, every other pixel of it in tint - a CSS colour - glowing (xray); the
 * squares of it the world keeps (keepSight) a layer at a time (layer).
 */
DeferredRenderer.prototype.seeThrough = function (tint) {
  if (tint) this.sight.tint = rgb(tint);
};

//a CSS colour - #rgb, #rrggbb or rgb(r, g, b) - as red, green and blue 0..1
function rgb(css) {
  if (/^rgb/.test(css))
    return css
      .replace(/[^0-9.,]/g, "")
      .split(",")
      .slice(0, 3)
      .map(function (n) {
        return +n / 255;
      });

  var h = css.replace("#", "");

  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];

  return [0, 2, 4].map(function (i) {
    return parseInt(h.substr(i, 2), 16) / 255;
  });
}

//a layer starts: nothing of it kept in sight yet
DeferredRenderer.prototype.layer = function () {
  this.sight.count = 0;
};

//the square just kept is of what is kept in sight, to be drawn again where
//it is hidden (flush)
DeferredRenderer.prototype.keepSight = function () {
  var sight = this.sight,
    d = this.sprites.data,
    from = this.offset - 8,
    n = FLOATS;

  if ((sight.count + 1) * n > sight.floats.length) {
    var more = new Float32Array(sight.floats.length * 2);

    more.set(sight.floats);
    sight.floats = more;
  }

  sight.floats.set(d.subarray(from, from + n), sight.count * n);
  sight.count++;
};

//where the squares of the layer's particles start, -1 for none (particles)
DeferredRenderer.prototype.particlesFrom = -1;

/**
 * The squares added from now until the layer is drawn are particles - puffs
 * of smoke: drawn after the rest of the layer, in one batch,
 * each as near as its middle (the shader's billboard) and hidden behind what
 * of the layer stands nearer, rather than sorted in among it.
 */
DeferredRenderer.prototype.particles = function () {
  this.particlesFrom = this.sprites.count;
};

/**
 * Draws the squares added since, and over them what was drawn as lines,
 * shapes and words (engine GLCanvas) - into the pictures of the screen of
 * the lit city (lit), or over it as they are; and by day, what the lit ones
 * not on flat ground stand over into the map of the ground (stamp): the
 * layer kind's passes (setPasses), each as its when says.
 */
DeferredRenderer.prototype.flush = function (lit, flat) {
  var sight = this.sight,
    all = this.sprites.count,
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
  if (lit && sight.count > 0) {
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
DeferredRenderer.prototype.run = function (passes, flat, n) {
  for (var i = 0; i < passes.length; i++) {
    var when = passes[i].data.when;

    if (when === null || when(this, flat)) this.core.draw(passes[i], n);
  }
};

//the colour of what is kept in sight, this layer (flush, xray's uniforms)
DeferredRenderer.prototype.tint = null;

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
DeferredRenderer.prototype.setPasses = function () {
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
    sprites(first, this.vaos[0][0], this.outs, all, true, false, null),
    sprites(second, this.vaos[1][0], 1, null, false, false, atNight),
    stamp,
  ];
  this.litParticles = [
    sprites(first, this.vaos[0][0], this.outs, nearer, true, true, null),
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
  loc = core.uniform(p, "heightFog");
  if (loc !== null) gl.uniform2f(loc, view.level[0], view.level[1]);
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
 * Lights the city drawn so far into the frame: by the sun, and by every
 * lamp put in since begin (lamp) - none, lamps false.
 *
 * @param sky {{ambient, sun, dir, step, weather}} the light of the sky and
 *        the sun, 0..1, which way the sun is, and by day the way to it a step
 *        at a time, along the ground on the screen and up (sunStep; litFS
 *        shadowed); the weather's numbers (NO_WEATHER), or none
 */
DeferredRenderer.prototype.light = function (sky, lamps) {
  var origin = this.litOrigin;

  origin[0] = Math.round(this.M[12]);
  origin[1] = Math.round(this.M[13]);
  this.gpuPhase(1);
  lightUp(this, lamps ? this.lamps.count : 0, sky, origin);
  this.gpuPhase(2);
};

//the lamps' light, then the lit pass, count lamps
function lightUp(self, count, sky, origin) {
  var gl = self.gl,
    core = self.core,
    f = self.frame,
    t = self.targets,
    w = f.width,
    h = f.height;

  gl.disable(gl.BLEND);

  //the lamps' light, at any hour: by day there are fewer of them on - a
  //police car's, the cars' indicators and brake lights, the beacons
  //- by day mostly none, and black it is still from the frame before, if
  //that had none either: nothing to be done to it
  if (count > 0 || !self.lightBlack) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, self.lightFrame);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (count > 0) {
      self.lamps.upload(0, count);
      gl.useProgram(self.lampProgram);
      project(core, self.lampProgram, self.projection);
      core.bind(self.lampProgram, "normals", t[NORMAL], 0);
      core.bind(self.lampProgram, "heights", t[HEIGHT], 1);
      gl.uniform2f(core.uniform(self.lampProgram, "size"), w, h);
      gl.uniform1f(core.uniform(self.lampProgram, "unit"), f.unit);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(self.lampVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
      Stats.count(DRAWS, 1);
      Stats.count(LAMPS, count);
      gl.disable(gl.BLEND);
    }

    //smaller and smaller copies of it, for it blurred: the glow of the
    //lamps in the fog, how lit the city is round about
    gl.bindTexture(gl.TEXTURE_2D, self.lightTex);
    gl.generateMipmap(gl.TEXTURE_2D);
    self.lightBlack = count === 0;
  }

  var p = self.litProgram;

  gl.bindFramebuffer(gl.FRAMEBUFFER, f.screen);
  gl.useProgram(p);
  project(core, p, self.projection);
  core.bind(p, "albedo", t[ALBEDO], 0);
  core.bind(p, "normals", t[NORMAL], 1);
  core.bind(p, "overlaid", t[OVER], 2);
  core.bind(p, "covered", t[COVER], 7);
  gl.uniform1i(core.uniform(p, "overs"), self.outs === 5 ? 1 : 0);
  core.bind(p, "shine", t[SHINE], 3);
  core.bind(p, "light", self.lightTex, 4);
  core.bind(p, "heights", t[HEIGHT], 5);
  core.bind(p, "ground", self.groundTex, 6);
  gl.uniform1i(core.uniform(p, "shadows"), self.shadows ? 1 : 0);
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
  gl.uniform1i(core.uniform(p, "night"), self.night ? 1 : 0);
  weather(core, p, sky.weather || NO_WEATHER, h);
  gl.bindVertexArray(self.fullVao);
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
  snow: [0, 0, 0],
  falling: 0,
  blizzard: 0,
  fallAt: [0, 0],
  fallWind: [0, 0],
  rain: 0,
  slant: 0,
  flash: 0,
  bolt: null,
  time: 0,
};

var boltData = new Float32Array(BOLT * 2);

//the weather into the lighting's uniforms (litFS)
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
  gl.uniform3fv(core.uniform(p, "snow"), w.snow || NO_WEATHER.snow);
  gl.uniform1f(core.uniform(p, "falling"), w.falling || 0);
  gl.uniform1f(core.uniform(p, "blizzard"), w.blizzard || 0);
  gl.uniform2fv(core.uniform(p, "fallAt"), w.fallAt || NO_WEATHER.fallAt);
  gl.uniform2fv(core.uniform(p, "fallWind"), w.fallWind || NO_WEATHER.fallWind);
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

DeferredRenderer.BOLT = BOLT;
DeferredRenderer.sunStep = sunStep;
DeferredRenderer.upOf = upOf;
DeferredRenderer.WRAP = WRAP;
DeferredRenderer.PROJECTIONS = PROJECTIONS;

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
DeferredRenderer.prototype.lamp = function (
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

DeferredRenderer.FLOATS = FLOATS;
DeferredRenderer.SKIP = SKIP;
DeferredRenderer.DARK = DARK;
DeferredRenderer.FROM = FROM;
DeferredRenderer.GLOW = GLOW;

DeferredRenderer.LOOK = LOOK;

Engine.DeferredRenderer = DeferredRenderer;

export default DeferredRenderer;
