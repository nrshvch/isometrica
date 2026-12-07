/**
 * A WebGL2 context that draws nothing and counts what it is asked, a frame
 * at a time - the counting context of the engine's bench (axes C and V,
 * skill engine-perf, measuring.md). Any call or constant it does not know
 * throws, so nothing goes uncounted.
 *
 *   var gl = CountingGL(canvas, { rect: "rect", depth: "misc", depthAt: 2 });
 *   gl.bench.begin(); ...a frame's calls...; var f = gl.bench.end();
 *
 * Per frame (f, one object, reused): calls; draws and instances; binds of
 * programs, textures, buffers, framebuffers and vertex arrays - switches,
 * and rebinds of what was bound already apart; uniforms; bytes uploaded by
 * buffer and texture calls; clears and the pixels cleared; pixels shaded:
 * an instanced draw's quads, read from its instance attribute `rect` (x, y,
 * w, h in pixels from the viewport's top left), clipped to the viewport and
 * counted by pixel centre; any other draw a full-viewport pass; texture
 * fetches - pixels shaded times what the program says a fragment fetches
 * (program.fetches, set by whoever made it: glsink; a filtered sample one,
 * 0 unsaid). With
 * bench.overdraw on, every instanced draw with `rect` is also a coverage
 * pass: a count per pixel (rect coverage, not alpha - the upper bound),
 * pixels covered and covered more than once, the most layers, and the
 * fragments a z-buffer would reject - each instance at its depth (the
 * attribute `depth`'s component `depthAt`, smaller nearer; without one, a
 * later instance is nearer), a fragment wasted when a nearer instance
 * drawn after it covers the same pixel. And hash: every call, its
 * arguments and the bytes it uploads, in order (shared/hash).
 *
 * Also (step 05c): reallocs - storage made again (texImage2D/3D,
 * renderbufferStorage, and the canvas' width or height set: its drawing
 * buffer); clears within the scissor while SCISSOR_TEST is on; blits and
 * the pixels they write (blitPixels, in pixelsShaded too); and picture -
 * the hash of the picture as it reaches the page: a framebuffer marked
 * `screen` taken for the canvas, and its enlargement onto the canvas (READ
 * and DRAW binds, the scissor, the blit) left out, as the page's own
 * stretching is without it. A blit from a `screen` onto the canvas must be
 * the whole frame, NEAREST, covering the whole canvas, or it throws; the
 * blit's pixels are those of the canvas it covers. Step 05d: whatever is
 * called while bench.enlarging is true (glsink's sharp bilinear pass onto
 * the canvas) is left out of the picture too.
 *
 * bench.mode "inert" keeps the cheap counts only - no hash, no copies of
 * the buffers, no pixels - for timing the engine against it (axis U).
 */
import Hash from "shared/hash";

//the constants it knows, by their WebGL2 values
var GL = {
  NO_ERROR: 0,
  ZERO: 0,
  ONE: 1,
  NONE: 0,
  TRIANGLES: 0x0004,
  TRIANGLE_STRIP: 0x0005,
  DEPTH_BUFFER_BIT: 0x0100,
  STENCIL_BUFFER_BIT: 0x0400,
  COLOR_BUFFER_BIT: 0x4000,
  NEVER: 0x0200,
  LESS: 0x0201,
  EQUAL: 0x0202,
  LEQUAL: 0x0203,
  GREATER: 0x0204,
  GEQUAL: 0x0206,
  ALWAYS: 0x0207,
  SRC_ALPHA: 0x0302,
  ONE_MINUS_SRC_ALPHA: 0x0303,
  FUNC_ADD: 0x8006,
  MAX: 0x8008,
  BLEND: 0x0be2,
  DEPTH_TEST: 0x0b71,
  SCISSOR_TEST: 0x0c11,
  CULL_FACE: 0x0b44,
  BACK: 0x0405,
  UNSIGNED_BYTE: 0x1401,
  FLOAT: 0x1406,
  RGBA: 0x1908,
  RGBA8: 0x8058,
  DEPTH24_STENCIL8: 0x88f0,
  ARRAY_BUFFER: 0x8892,
  ELEMENT_ARRAY_BUFFER: 0x8893,
  STREAM_DRAW: 0x88e0,
  STATIC_DRAW: 0x88e4,
  DYNAMIC_DRAW: 0x88e8,
  TEXTURE_2D: 0x0de1,
  TEXTURE_2D_ARRAY: 0x8c1a,
  TEXTURE0: 0x84c0,
  TEXTURE_MAG_FILTER: 0x2800,
  TEXTURE_MIN_FILTER: 0x2801,
  TEXTURE_WRAP_S: 0x2802,
  TEXTURE_WRAP_T: 0x2803,
  NEAREST: 0x2600,
  LINEAR: 0x2601,
  LINEAR_MIPMAP_LINEAR: 0x2703,
  TEXTURE_MAX_LEVEL: 0x813d,
  CLAMP_TO_EDGE: 0x812f,
  FRAMEBUFFER: 0x8d40,
  READ_FRAMEBUFFER: 0x8ca8,
  DRAW_FRAMEBUFFER: 0x8ca9,
  RENDERBUFFER: 0x8d41,
  COLOR_ATTACHMENT0: 0x8ce0,
  DEPTH_STENCIL_ATTACHMENT: 0x821a,
  FRAMEBUFFER_COMPLETE: 0x8cd5,
  VERTEX_SHADER: 0x8b31,
  FRAGMENT_SHADER: 0x8b30,
  COMPILE_STATUS: 0x8b81,
  LINK_STATUS: 0x8b82,
};

//what a frame counted, in this order (one object, reset by begin)
var FIELDS = [
  "calls",
  "draws",
  "instances",
  "programSwitches",
  "programRebinds",
  "textureSwitches",
  "textureRebinds",
  "bufferSwitches",
  "bufferRebinds",
  "framebufferSwitches",
  "framebufferRebinds",
  "vaoSwitches",
  "vaoRebinds",
  "uniforms",
  "bytesUploaded",
  "bufferBytes",
  "textureBytes",
  "clears",
  "clearedPixels",
  "pixelsShaded",
  "quadPixels",
  "fullPixels",
  "fetches",
  "overdrawPasses",
  "overdrawFragments",
  "covered",
  "coveredMore",
  "maxLayers",
  "zRejectable",
  "reallocs",
  "blitPixels",
];

export { GL, FIELDS };

export default function CountingGL(canvas, options) {
  options = options || {};

  var rectName = options.rect || "rect",
    depthName = options.depth || null,
    depthAt = options.depthAt || 0,
    hash = Hash(),
    picture = Hash(),
    nextId = 1,
    frame = {},
    impl = {},
    //state
    defaultVao = made("vao", { attribs: [] }),
    vao = defaultVao,
    program = null,
    arrayBuffer = null,
    drawFb = null,
    readFb = null,
    renderbuffer = null,
    unit = 0,
    //bound textures: unit * 2 + (0 for TEXTURE_2D, 1 for TEXTURE_2D_ARRAY)
    textures = [],
    vp = [0, 0, 0, 0],
    scissorOn = false,
    box = [0, 0, 0, 0],
    //overdraw: a count and the nearest depth to come, per pixel
    cover = new Uint16Array(0),
    nearest = new Float32Array(0);

  var bench = {
    //"count": everything; "inert": the cheap counts only (see the top)
    mode: "count",
    overdraw: false,
    //the frame being enlarged onto the canvas: left out of the picture
    enlarging: false,
    frame: frame,

    begin: function () {
      for (var i = 0; i < FIELDS.length; i++) frame[FIELDS[i]] = 0;
      frame.hash = "";
      frame.picture = "";
      hash.reset();
      picture.reset();
    },

    end: function () {
      if (bench.mode === "count") {
        frame.hash = hash.digest();
        frame.picture = picture.digest();
      }

      return frame;
    },
  };

  bench.begin();

  //the canvas' size set: its drawing buffer made again, even the same size
  ["width", "height"].forEach(function (k) {
    var v = canvas[k];

    Object.defineProperty(canvas, k, {
      get: function () {
        return v;
      },
      set: function (x) {
        v = x;
        frame.reallocs++;
      },
    });
  });

  function made(kind, fields) {
    var o = { id: nextId++, kind: kind };

    for (var k in fields) o[k] = fields[k];

    return o;
  }

  function hashArg(x, into) {
    into = into || hash;
    if (x === undefined) into.u32(1);
    else if (x === null) into.u32(2);
    else if (typeof x === "boolean") into.u32(x ? 4 : 3);
    else if (typeof x === "number") into.u32(5).f64(x);
    else if (typeof x === "string") into.u32(6).str(x);
    else if (x.id !== undefined && x.kind !== undefined) {
      //(the picture: a framebuffer standing for the canvas is the canvas)
      if (into === picture && x.screen === true) into.u32(2);
      else into.u32(7).u32(x.id);
    } else if (x.length !== undefined) {
      //small arrays (uniforms) by their values; uploads hash their bytes
      //themselves, by the range uploaded
      if (x.length <= 16) {
        into.u32(8).u32(x.length);
        for (var i = 0; i < x.length; i++) into.f64(x[i]);
      } else into.u32(9).u32(x.length);
    } else throw new Error("countinggl: can't hash " + x);
  }

  //whether a call is left out of the picture's hash: the enlargement onto
  //the canvas (see the top)
  function plumbing(name, a) {
    if (bench.enlarging) return true;
    if (name === "blitFramebuffer" || name === "scissor") return true;
    if (name === "enable" || name === "disable") return a === GL.SCISSOR_TEST;
    if (name === "bindFramebuffer") return a !== GL.FRAMEBUFFER;

    return false;
  }

  //a call: counted, hashed with its arguments (the first n, fn.length
  //unless given), then done
  function def(name, fn, n) {
    if (n === undefined) n = fn.length;

    impl[name] = function (a, b, c, d, e, f, g, h, i, j, k) {
      frame.calls++;
      if (bench.mode === "count") {
        hash.str(name);
        if (n > 0) hashArg(a);
        if (n > 1) hashArg(b);
        if (n > 2) hashArg(c);
        if (n > 3) hashArg(d);
        if (n > 4) hashArg(e);
        if (n > 5) hashArg(f);
        if (n > 6) hashArg(g);
        if (n > 7) hashArg(h);
        if (n > 8) hashArg(i);
        if (n > 9) hashArg(j);
        if (n > 10) hashArg(k);
        if (!plumbing(name, a)) {
          picture.str(name);
          if (n > 0) hashArg(a, picture);
          if (n > 1) hashArg(b, picture);
          if (n > 2) hashArg(c, picture);
          if (n > 3) hashArg(d, picture);
          if (n > 4) hashArg(e, picture);
          if (n > 5) hashArg(f, picture);
          if (n > 6) hashArg(g, picture);
          if (n > 7) hashArg(h, picture);
          if (n > 8) hashArg(i, picture);
          if (n > 9) hashArg(j, picture);
          if (n > 10) hashArg(k, picture);
        }
      }

      return fn(a, b, c, d, e, f, g, h, i, j, k);
    };
  }

  function bound(was, now, switches, rebinds) {
    if (was === now) frame[rebinds]++;
    else frame[switches]++;
  }

  //bytes uploaded from view, count elements from element start (all of
  //it from start when count is undefined); hashed in count mode
  function uploaded(view, start, count, field) {
    var size = view.BYTES_PER_ELEMENT || 1,
      from = (start || 0) * size,
      bytes = count === undefined ? view.byteLength - from : count * size;

    frame.bytesUploaded += bytes;
    frame[field] += bytes;
    if (bench.mode === "count") {
      hash.bytes(view, from, from + bytes);
      picture.bytes(view, from, from + bytes);
    }

    return bytes;
  }

  //the size of what is drawn into
  function targetWidth() {
    return drawFb === null ? canvas.width : drawFb.width;
  }

  function targetHeight() {
    return drawFb === null ? canvas.height : drawFb.height;
  }

  function texture(target) {
    if (target === GL.TEXTURE_2D) return textures[unit * 2] || null;
    if (target === GL.TEXTURE_2D_ARRAY) return textures[unit * 2 + 1] || null;
    throw new Error("countinggl: texture target " + target);
  }

  //the instance attribute name of the program, in the vertex array bound
  function instanceAttrib(name) {
    if (name === null || program === null) return null;

    var loc = program.attribs[name];

    if (loc === undefined) return null;

    var a = vao.attribs[loc];

    if (a === undefined || !a.enabled || a.divisor !== 1) return null;
    if (a.buffer === null || a.buffer.floats === null) return null;

    return a;
  }

  /* creating */

  def("createBuffer", function () {
    return made("buffer", { size: 0, bytes: null, floats: null });
  });
  def("createTexture", function () {
    return made("texture", { width: 0, height: 0, depth: 0 });
  });
  def("createFramebuffer", function () {
    return made("framebuffer", { width: 0, height: 0, attached: {} });
  });
  def("createRenderbuffer", function () {
    return made("renderbuffer", { width: 0, height: 0 });
  });
  def("createVertexArray", function () {
    return made("vao", { attribs: [] });
  });
  def("createShader", function (type) {
    return made("shader", { type: type, source: "" });
  });
  def("createProgram", function () {
    return made("program", { attribs: {}, next: 0, uniforms: {} });
  });
  def("shaderSource", function (shader, source) {
    shader.source = source;
  });
  def("compileShader", function () {}, 1);
  def("attachShader", function () {}, 2);
  def("linkProgram", function () {}, 1);
  def("getShaderParameter", function () {
    return true;
  });
  def("getProgramParameter", function () {
    return true;
  });
  def("getShaderInfoLog", function () {
    return "";
  });
  def("getProgramInfoLog", function () {
    return "";
  });
  def("bindAttribLocation", function (p, loc, name) {
    p.attribs[name] = loc;
    if (loc >= p.next) p.next = loc + 1;
  });
  def("getAttribLocation", function (p, name) {
    if (p.attribs[name] === undefined) p.attribs[name] = p.next++;

    return p.attribs[name];
  });
  def("getUniformLocation", function (p, name) {
    return (
      p.uniforms[name] ||
      (p.uniforms[name] = made("uniform", { name: name, program: p.id }))
    );
  });
  def("getExtension", function () {
    return null;
  });
  def("getError", function () {
    return GL.NO_ERROR;
  });
  def("isContextLost", function () {
    return false;
  });
  def("checkFramebufferStatus", function () {
    return GL.FRAMEBUFFER_COMPLETE;
  });
  ["Buffer", "Texture", "Framebuffer", "Renderbuffer", "VertexArray"].forEach(
    function (what) {
      def("delete" + what, function () {}, 1);
    },
  );
  def("deleteShader", function () {}, 1);
  def("deleteProgram", function () {}, 1);

  /* binding */

  def("useProgram", function (p) {
    bound(program, p, "programSwitches", "programRebinds");
    program = p;
  });
  def("bindVertexArray", function (v) {
    var now = v === null ? defaultVao : v;

    bound(vao, now, "vaoSwitches", "vaoRebinds");
    vao = now;
  });
  def("bindBuffer", function (target, buffer) {
    if (target === GL.ARRAY_BUFFER) {
      bound(arrayBuffer, buffer, "bufferSwitches", "bufferRebinds");
      arrayBuffer = buffer;
    } else if (target === GL.ELEMENT_ARRAY_BUFFER) {
      bound(vao.elements, buffer, "bufferSwitches", "bufferRebinds");
      vao.elements = buffer;
    } else throw new Error("countinggl: buffer target " + target);
  });
  def("activeTexture", function (u) {
    unit = u - GL.TEXTURE0;
  });
  def("bindTexture", function (target, t) {
    var at = unit * 2 + (target === GL.TEXTURE_2D_ARRAY ? 1 : 0);

    if (target !== GL.TEXTURE_2D && target !== GL.TEXTURE_2D_ARRAY)
      throw new Error("countinggl: texture target " + target);
    bound(textures[at] || null, t, "textureSwitches", "textureRebinds");
    textures[at] = t;
  });
  def("bindFramebuffer", function (target, fb) {
    if (target === GL.FRAMEBUFFER || target === GL.DRAW_FRAMEBUFFER) {
      bound(drawFb, fb, "framebufferSwitches", "framebufferRebinds");
      drawFb = fb;
    }
    if (target === GL.FRAMEBUFFER || target === GL.READ_FRAMEBUFFER)
      readFb = fb;
  });
  def("bindRenderbuffer", function (target, rb) {
    renderbuffer = rb;
  });

  /* vertex arrays */

  function attrib(loc) {
    return (
      vao.attribs[loc] ||
      (vao.attribs[loc] = {
        enabled: false,
        buffer: null,
        size: 4,
        stride: 0,
        offset: 0,
        divisor: 0,
      })
    );
  }

  def("enableVertexAttribArray", function (loc) {
    attrib(loc).enabled = true;
  });
  def("disableVertexAttribArray", function (loc) {
    attrib(loc).enabled = false;
  });
  def("vertexAttribPointer", function (loc, size, type, norm, stride, offset) {
    var a = attrib(loc);

    if (type !== GL.FLOAT)
      throw new Error("countinggl: attribute type " + type);
    a.buffer = arrayBuffer;
    a.size = size;
    a.stride = stride || size * 4;
    a.offset = offset;
  });
  def("vertexAttribDivisor", function (loc, divisor) {
    attrib(loc).divisor = divisor;
  });

  /* uploading */

  //a copy of what the buffer holds, for draws to read the quads from
  function keep(buffer, size) {
    if (buffer.bytes === null || buffer.bytes.byteLength < size) {
      var bytes = new Uint8Array(Math.max(size, 2 * (buffer.size || 0), 64));

      buffer.bytes = bytes;
      buffer.floats = new Float32Array(bytes.buffer, 0, bytes.byteLength >> 2);
    }
    buffer.size = size;
  }

  def("bufferData", function (target, src, usage, srcOffset, length) {
    var buffer = target === GL.ARRAY_BUFFER ? arrayBuffer : vao.elements,
      bytes;

    if (typeof src === "number") {
      if (bench.mode === "count") {
        keep(buffer, src);
        buffer.bytes.fill(0, 0, src);
      }
      buffer.size = src;
      return;
    }

    bytes = uploaded(src, srcOffset, length, "bufferBytes");
    if (bench.mode === "count") {
      keep(buffer, bytes);
      buffer.bytes.set(
        new Uint8Array(
          src.buffer,
          src.byteOffset + (srcOffset || 0) * (src.BYTES_PER_ELEMENT || 1),
          bytes,
        ),
      );
    }
    buffer.size = bytes;
  });
  def("bufferSubData", function (target, dst, src, srcOffset, length) {
    var buffer = target === GL.ARRAY_BUFFER ? arrayBuffer : vao.elements,
      bytes = uploaded(src, srcOffset, length, "bufferBytes");

    if (bench.mode === "count" && buffer.bytes !== null)
      buffer.bytes.set(
        new Uint8Array(
          src.buffer,
          src.byteOffset + (srcOffset || 0) * (src.BYTES_PER_ELEMENT || 1),
          bytes,
        ),
        dst,
      );
  });

  function pixelsOf(pixels) {
    if (pixels === null || pixels === undefined) return;
    if (pixels.BYTES_PER_ELEMENT === undefined)
      throw new Error("countinggl: only typed arrays are uploaded here");
    uploaded(pixels, 0, undefined, "textureBytes");
  }

  def(
    "texImage2D",
    function (target, level, ifmt, w, h, border, fmt, type, px) {
      var t = texture(target);

      if (level === 0) {
        t.width = w;
        t.height = h;
        t.depth = 1;
      }
      frame.reallocs++;
      pixelsOf(px);
    },
  );
  def(
    "texImage3D",
    function (target, level, ifmt, w, h, d, border, fmt, type, px) {
      var t = texture(target);

      if (level === 0) {
        t.width = w;
        t.height = h;
        t.depth = d;
      }
      frame.reallocs++;
      pixelsOf(px);
    },
  );
  def("texSubImage2D", function (target, level, x, y, w, h, fmt, type, px) {
    pixelsOf(px);
  });
  def(
    "texSubImage3D",
    function (target, level, x, y, z, w, h, d, fmt, type, px) {
      pixelsOf(px);
    },
  );
  def("texParameteri", function () {}, 3);
  def("generateMipmap", function () {}, 1);
  def("pixelStorei", function () {}, 2);
  def("renderbufferStorage", function (target, fmt, w, h) {
    renderbuffer.width = w;
    renderbuffer.height = h;
    frame.reallocs++;
  });

  /* framebuffers */

  function attach(target, at, what) {
    var fb = target === GL.READ_FRAMEBUFFER ? readFb : drawFb;

    if (fb === null) throw new Error("countinggl: attach to no framebuffer");
    fb.attached[at] = what;
    //its size, as its first colour attachment's (or whatever is there)
    if (at === GL.COLOR_ATTACHMENT0 || fb.width === 0) {
      fb.width = what === null ? 0 : what.width;
      fb.height = what === null ? 0 : what.height;
    }
  }

  def("framebufferTexture2D", function (target, at, textarget, t) {
    attach(target, at, t);
  });
  def("framebufferTextureLayer", function (target, at, t) {
    attach(target, at, t);
  });
  def("framebufferRenderbuffer", function (target, at, rbtarget, rb) {
    attach(target, at, rb);
  });
  def("drawBuffers", function () {}, 1);
  def("readBuffer", function () {}, 1);

  /* state */

  def("viewport", function (x, y, w, h) {
    vp[0] = x;
    vp[1] = y;
    vp[2] = w;
    vp[3] = h;
  });
  def("scissor", function (x, y, w, h) {
    box[0] = x;
    box[1] = y;
    box[2] = w;
    box[3] = h;
  });
  //(hashed by four arguments, as they always were)
  def(
    "enable",
    function (cap) {
      if (cap === GL.SCISSOR_TEST) scissorOn = true;
    },
    4,
  );
  def(
    "disable",
    function (cap) {
      if (cap === GL.SCISSOR_TEST) scissorOn = false;
    },
    4,
  );
  [
    "clearColor",
    "clearDepth",
    "clearStencil",
    "colorMask",
    "depthMask",
    "depthFunc",
    "blendFunc",
    "blendFuncSeparate",
    "blendEquation",
    "blendEquationSeparate",
    "cullFace",
  ].forEach(function (name) {
    def(name, function () {}, 4);
  });
  [
    "uniform1i",
    "uniform1f",
    "uniform2f",
    "uniform3f",
    "uniform4f",
    "uniform1fv",
    "uniform2fv",
    "uniform3fv",
    "uniform4fv",
    "uniform2i",
  ].forEach(function (name) {
    def(
      name,
      function () {
        frame.uniforms++;
      },
      5,
    );
  });
  def(
    "uniformMatrix4fv",
    function () {
      frame.uniforms++;
    },
    3,
  );

  /* drawing */

  def("clear", function (mask) {
    frame.clears++;
    if (
      mask &
      (GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT | GL.STENCIL_BUFFER_BIT)
    )
      frame.clearedPixels += scissorOn
        ? Math.max(0, Math.min(targetWidth(), box[0] + box[2]) - box[0]) *
          Math.max(0, Math.min(targetHeight(), box[1] + box[3]) - box[1])
        : targetWidth() * targetHeight();
  });

  def(
    "blitFramebuffer",
    function (sx0, sy0, sx1, sy1, dx0, dy0, dx1, dy1, mask, filter) {
      var px = Math.abs(dx1 - dx0) * Math.abs(dy1 - dy0);

      //the frame enlarged onto the canvas: what the page's stretching does
      if (drawFb === null && readFb !== null && readFb.screen === true) {
        if (
          sx0 !== 0 ||
          sy0 !== 0 ||
          dx0 > 0 ||
          dy0 > 0 ||
          dx1 < canvas.width ||
          dy1 < canvas.height ||
          filter !== GL.NEAREST
        )
          throw new Error(
            "countinggl: a screen's blit is the whole frame over the whole canvas, NEAREST",
          );
        //(what of it lands on the canvas)
        px = canvas.width * canvas.height;
      }
      frame.draws++;
      frame.blitPixels += px;
      frame.pixelsShaded += px;
    },
  );

  def(
    "drawArrays",
    function () {
      frame.draws++;
      frame.instances++;
      if (bench.mode === "count") {
        //a full-screen pass, as every non-instanced draw here is taken for
        frame.pixelsShaded += vp[2] * vp[3];
        frame.fullPixels += vp[2] * vp[3];
        frame.fetches += vp[2] * vp[3] * fetchesOf();
      }
    },
    3,
  );

  def("drawArraysInstanced", function (mode, first, count, instances) {
    var rect = instanceAttrib(rectName);

    frame.draws++;
    frame.instances += instances;
    if (bench.mode !== "count") return;

    if (rect === null) {
      frame.pixelsShaded += vp[2] * vp[3] * instances;
      frame.fullPixels += vp[2] * vp[3] * instances;
      frame.fetches += vp[2] * vp[3] * instances * fetchesOf();
      return;
    }

    var shaded = quads(rect, instances);

    frame.pixelsShaded += shaded;
    frame.quadPixels += shaded;
    frame.fetches += shaded * fetchesOf();
    if (bench.overdraw) overdraw(rect, instanceAttrib(depthName), instances);
  });

  //texture fetches a fragment of the program in use, as it says
  function fetchesOf() {
    return program !== null && program.fetches ? program.fetches : 0;
  }

  //where instance i's quad starts and ends on screen, by pixel centres,
  //clipped to the viewport: span[0..3] = x0, y0, x1, y1
  var span = new Int32Array(4);

  function clip(rect, i) {
    var f = rect.buffer.floats,
      o = (rect.offset + i * rect.stride) >> 2,
      x = f[o],
      y = f[o + 1],
      w = vp[2],
      h = vp[3];

    span[0] = Math.max(0, Math.ceil(x - 0.5));
    span[1] = Math.max(0, Math.ceil(y - 0.5));
    span[2] = Math.min(w, Math.ceil(x + f[o + 2] - 0.5));
    span[3] = Math.min(h, Math.ceil(y + f[o + 3] - 0.5));

    return span[2] > span[0] && span[3] > span[1];
  }

  function quads(rect, instances) {
    var shaded = 0;

    for (var i = 0; i < instances; i++)
      if (clip(rect, i)) shaded += (span[2] - span[0]) * (span[3] - span[1]);

    return shaded;
  }

  function overdraw(rect, depth, instances) {
    var w = vp[2],
      size = w * vp[3],
      covered = 0,
      more = 0,
      most = frame.maxLayers,
      wasted = 0,
      fragments = 0,
      f = depth === null ? null : depth.buffer.floats,
      i,
      d,
      x,
      y,
      p,
      c;

    if (cover.length < size) {
      cover = new Uint16Array(size);
      nearest = new Float32Array(size);
    }
    cover.fill(0, 0, size);
    nearest.fill(Infinity, 0, size);

    //last drawn first: what is still to come over a pixel is known by then
    for (i = instances - 1; i >= 0; i--) {
      if (!clip(rect, i)) continue;

      d =
        f === null
          ? instances - i
          : f[((depth.offset + i * depth.stride) >> 2) + depthAt];

      for (y = span[1]; y < span[3]; y++) {
        for (p = y * w + span[0], x = span[0]; x < span[2]; x++, p++) {
          c = cover[p];
          if (c === 0) covered++;
          else if (c === 1) more++;
          if (c < 65535) cover[p] = ++c;
          if (c > most) most = c;

          if (nearest[p] < d) wasted++;
          else nearest[p] = d;
        }
      }
      fragments += (span[2] - span[0]) * (span[3] - span[1]);
    }

    frame.overdrawPasses++;
    frame.overdrawFragments += fragments;
    frame.covered += covered;
    frame.coveredMore += more;
    frame.maxLayers = most;
    frame.zRejectable += wasted;
  }

  impl.canvas = canvas;
  impl.bench = bench;
  for (var name in GL) impl[name] = GL[name];
  Object.defineProperty(impl, "drawingBufferWidth", {
    get: function () {
      return canvas.width;
    },
  });
  Object.defineProperty(impl, "drawingBufferHeight", {
    get: function () {
      return canvas.height;
    },
  });

  return new Proxy(impl, {
    get: function (target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === "symbol") return undefined;
      throw new Error("countinggl: no " + String(prop) + " here - add it");
    },
    set: function (target, prop) {
      throw new Error("countinggl: can't set " + String(prop));
    },
  });
}
