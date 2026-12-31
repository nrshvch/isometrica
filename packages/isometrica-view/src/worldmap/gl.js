/**
 * The map drawn: its tiles' texels (sample.js) coloured on the GPU - as
 * the world looks from above, or by height alone with contours - lit from
 * the north-west, with what is built over them. Nothing here is painted
 * ahead: a look, a zoom or a change of the ground costs a frame.
 * See packages/isometrica-view/.claude/skills/worldmap/SKILL.md.
 */
import { APRON, DEEPEST, ROOT, SEA, SHORE } from "./sample";
import { FLOATS } from "./changes";

// how long a tile fades in over the coarser one, ms
var FADE = 180,
  // textures kept past the ones a frame shows
  SPARE = 24;

// the ground's kinds' colours (sample.js), brighter than the skins' own
// (shared/gen/terrain): those are lit in the world
var PALETTE = [
  [98, 146, 62],
  [196, 166, 96],
  [226, 196, 134],
  [238, 243, 250],
  [134, 128, 120],
  [184, 138, 96],
  [130, 100, 70],
  [130, 100, 70],
];

// the heights' colours, steps: no white anywhere, it reads as snow
export var RAMP = [
  [0, [134, 178, 112]],
  [30, [162, 194, 122]],
  [60, [206, 212, 142]],
  [90, [226, 200, 132]],
  [125, [206, 156, 100]],
  [165, [164, 112, 80]],
  [220, [116, 80, 74]],
];

function vec3(c) {
  return (
    "vec3(" +
    c
      .map(function (v) {
        return (v / 255).toFixed(4);
      })
      .join(", ") +
    ")"
  );
}

var TILE_VERTEX = `#version 300 es
in vec2 aAt;
uniform vec4 uRect;
out vec2 vAt;
void main() {
  vAt = aAt;
  gl_Position = vec4(mix(uRect.xy, uRect.zw, aAt), 0.0, 1.0);
}`;

// a texel's neighbours, four each way: the height through them a cubic
// B-spline - smooth however near, its slope with it - and what the ground
// is mixed between the middle four
var TILE_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uTexels;
uniform float uSize, uStep, uTopo, uAlpha, uContour, uPixel;
in vec2 vAt;
out vec4 color;

const vec3 KINDS[8] = vec3[8](${PALETTE.map(vec3).join(", ")});

vec4 spline(float f) {
  float g = 1.0 - f, f2 = f * f, f3 = f2 * f;
  return vec4(g * g * g, 3.0 * f3 - 6.0 * f2 + 4.0,
    -3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0, f3) / 6.0;
}

vec4 slopes(float f) {
  float g = 1.0 - f;
  return vec4(-g * g, 3.0 * f * f - 4.0 * f, -3.0 * f * f + 2.0 * f + 1.0,
    f * f) * 0.5;
}

float steps(float v) {
  float r = max(0.0, v - ${SEA.toFixed(1)}) / ${ROOT.toFixed(1)};
  return v < ${SHORE.toFixed(1)} ? 0.0 : r * r;
}

vec3 ramp(float h) {
  vec3 c = ${vec3(RAMP[0][1])};
${RAMP.slice(1)
  .map(function (r, k) {
    var from = RAMP[k][0];

    return (
      "  c = mix(c, " +
      vec3(r[1]) +
      ", clamp((h - " +
      from.toFixed(1) +
      ") / " +
      (r[0] - from).toFixed(1) +
      ", 0.0, 1.0));"
    );
  })
  .join("\n")}
  return c;
}

void main() {
  vec2 p = vAt * uSize + ${(APRON - 0.5).toFixed(1)};
  ivec2 at = ivec2(floor(p));
  vec2 f = fract(p);
  vec4 wx = spline(f.x), wy = spline(f.y), sx = slopes(f.x), sy = slopes(f.y);
  float level = 0.0, high = 0.0;
  vec2 rise = vec2(0.0);
  vec3 ground = vec3(0.0);
  float land = 0.0, trees = 0.0, snow = 0.0, ice = 0.0;

  for (int j = 0; j < 4; j++)
    for (int i = 0; i < 4; i++) {
      vec3 t = floor(texelFetch(uTexels, at + ivec2(i - 1, j - 1), 0).rgb
        * 255.0 + 0.5);
      float h = steps(t.r);

      level += t.r * wx[i] * wy[j];
      high += h * wx[i] * wy[j];
      // a wood a soft shade, not its trees
      trees += float(int(t.g) >> 4) / 15.0 * wx[i] * wy[j];
      rise += h * vec2(sx[i] * wy[j], wx[i] * sy[j]);
      if (i < 1 || i > 2 || j < 1 || j > 2) continue;

      float w = (i == 1 ? 1.0 - f.x : f.x) * (j == 1 ? 1.0 - f.y : f.y);
      int k = int(t.g);

      if ((k & 8) != 0) ice += w;
      if (t.r < ${SHORE.toFixed(1)}) continue;
      w += 0.0001;
      land += w;
      ground += w * KINDS[k & 7];
      snow += w * t.b / 255.0;
    }

  // how much of the pixel is land: the shore a line, not a row of squares
  float edge = max(fwidth(level), 0.001),
    dry = clamp((level - ${SHORE.toFixed(1)}) / edge + 0.5, 0.0, 1.0);

  // the light, from the north-west: a step is a quarter of a tile high,
  // drawn taller the further out, or nothing would show - little so from
  // above, for a long slope not to look a wall
  float tall = mix(pow(uStep, 0.3), 1.5 * pow(uStep, 0.45), uTopo);
  vec2 g = rise * 0.25 * tall / uStep;
  float lit = dot(normalize(vec3(-g, 1.0)), normalize(vec3(-1.0, 1.0, 1.5)))
    / normalize(vec3(-1.0, 1.0, 1.5)).z;
  // from above, the steeper the less darker for it: black is for no slope
  float soft = lit < 1.0 ? 1.0 - 0.5 * (1.0 - exp(-1.5 * (1.0 - lit)))
    : 1.0 + 0.6 * (lit - 1.0);
  lit = mix(soft, clamp(mix(1.0, lit, 0.75), 0.4, 1.35), uTopo);

  float deep = clamp((${SEA.toFixed(1)} - level) / ${(2 * DEEPEST).toFixed(1)},
    0.0, 1.0);

  // as it looks from above
  vec3 real = land > 0.001 ? ground / land : vec3(0.86, 0.79, 0.59);
  snow /= max(land, 0.0001);
  real = mix(real, vec3(0.16, 0.29, 0.13), trees * 0.45);
  real = mix(real, vec3(0.93, 0.95, 0.98), snow * (1.0 - 0.45 * trees) * 0.9);
  real = mix(vec3(0.86, 0.79, 0.59), real,
    max(smoothstep(47.0, 54.0, level), min(1.0, snow * 2.0)));
  real *= lit;
  // the shallows and the deep, no bed under them: the world's water
  vec3 sea = mix(vec3(0.20, 0.52, 0.70), vec3(0.07, 0.29, 0.53),
    smoothstep(${(SEA - 0.5).toFixed(1)}, ${(SEA - 1.5).toFixed(1)}, level));
  sea = mix(sea, vec3(0.76, 0.86, 0.92), smoothstep(0.2, 0.8, ice));
  real = mix(sea, real, dry);

  // the heights alone
  vec3 topo = ramp(high) * mix(1.0, lit, 0.7);
  if (uContour > 0.0) {
    // half a step off: flat ground lies at whole ones
    float n = (high - 0.5) / uContour, wide = fwidth(n),
      line = 1.0 - smoothstep(0.5, 1.3,
        abs(fract(n - 0.5) - 0.5) / max(wide, 0.0001) / uPixel),
      fifth = 1.0 - step(0.5, abs(mod(floor(n + 0.5), 5.0)));
    line *= (1.0 - smoothstep(0.25, 0.6, wide)) * step(0.5, n);
    topo = mix(topo, vec3(0.38, 0.25, 0.16), line * (0.35 + 0.3 * fifth));
  }
  vec3 chart = mix(vec3(0.70, 0.84, 0.92), vec3(0.42, 0.64, 0.82), deep);
  topo = mix(chart, topo, dry);
  topo = mix(topo, vec3(0.16, 0.32, 0.46),
    0.8 * (1.0 - smoothstep(0.5, 1.4, abs(level - ${SHORE.toFixed(1)}) / edge
      / uPixel)));

  color = vec4(mix(real, topo, uTopo) * uAlpha, uAlpha);
}`;

var BUILT_VERTEX = `#version 300 es
in vec2 aAt;
in vec4 aBox;
in vec3 aColor;
uniform vec2 uCenter, uScale;
uniform float uLeast;
out vec3 vColor;
void main() {
  vec2 size = max(aBox.zw, vec2(uLeast)),
    from = aBox.xy + 0.5 * (aBox.zw - size);
  vColor = aColor;
  gl_Position = vec4((from + aAt * size - uCenter) * uScale, 0.0, 1.0);
}`;

var BUILT_FRAGMENT = `#version 300 es
precision mediump float;
in vec3 vColor;
out vec4 color;
void main() {
  color = vec4(vColor, 1.0);
}`;

function program(gl, vertex, fragment) {
  var p = gl.createProgram();

  [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].forEach(function (s) {
    var shader = gl.createShader(s[0]);

    gl.shaderSource(shader, s[1]);
    gl.compileShader(shader);
    if (
      !gl.getShaderParameter(shader, gl.COMPILE_STATUS) &&
      !gl.isContextLost()
    )
      throw new Error("world map: " + gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
  });
  gl.bindAttribLocation(p, 0, "aAt");
  gl.bindAttribLocation(p, 1, "aBox");
  gl.bindAttribLocation(p, 2, "aColor");
  gl.linkProgram(p);

  var at = {},
    n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;

  for (var k = 0; k < n; k++) {
    var name = gl.getActiveUniform(p, k).name;

    at[name] = gl.getUniformLocation(p, name);
  }

  return { program: p, at: at };
}

/**
 * The map on a canvas. source: the Tiles, changes: the Changes; `again` is
 * called when there is more to draw (a tile came).
 */
export default function MapView(canvas, source, changes, again) {
  var self = this;

  this.canvas = canvas;
  this.source = source;
  this.changes = changes;
  this.again = again;
  this.frame = 0;
  // the tiles on the GPU: key -> {texture, since, used, x, y, step, size}
  this.textures = new Map();
  this.gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  if (this.gl === null) return;

  this.lost = function (e) {
    e.preventDefault();
  };
  this.back = function () {
    self.setUp();
    self.again();
  };
  canvas.addEventListener("webglcontextlost", this.lost);
  canvas.addEventListener("webglcontextrestored", this.back);
  this.setUp();
  source.onTile = again;
}

MapView.prototype.setUp = function () {
  var gl = this.gl,
    corners = gl.createBuffer();

  this.textures.clear();
  this.tile = program(gl, TILE_VERTEX, TILE_FRAGMENT);
  this.built = program(gl, BUILT_VERTEX, BUILT_FRAGMENT);
  this.boxes = gl.createBuffer();
  this.vao = gl.createVertexArray();
  gl.bindVertexArray(this.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, FLOATS * 4, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, FLOATS * 4, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  this.setBuilt();
};

MapView.prototype.setBuilt = function () {
  var gl = this.gl;

  gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes);
  gl.bufferData(gl.ARRAY_BUFFER, this.changes.built, gl.DYNAMIC_DRAW);
};

/** The world read again (changes.js): whether anything on it changed. */
MapView.prototype.refresh = function () {
  if (this.gl === null || this.gl.isContextLost()) return false;

  var self = this,
    list = this.changes.ground(),
    was = this.changes.built,
    now = this.changes.buildings(),
    same =
      was.length === now.length &&
      was.every(function (v, k) {
        return v === now[k];
      });

  if (!same) this.setBuilt();
  if (list.length)
    this.textures.forEach(function (t) {
      self.gl.bindTexture(self.gl.TEXTURE_2D, t.texture);
      for (var k = 0; k < list.length; k += 5)
        self.patch(t, list[k], list[k + 1], list.slice(k + 2, k + 5));
    });

  return !same || list.length > 0;
};

// tile x, y's texel into the bound texture t, if it is one t was read at
MapView.prototype.patch = function (t, x, y, rgb) {
  var i = (x - t.x - (t.step >> 1)) / t.step + APRON,
    j = (y - t.y - (t.step >> 1)) / t.step + APRON,
    side = t.size + 2 * APRON;

  if (i < 0 || j < 0 || i >= side || j >= side || i % 1 || j % 1) return;

  var gl = this.gl;

  gl.texSubImage2D(
    gl.TEXTURE_2D,
    0,
    i,
    j,
    1,
    1,
    gl.RGB,
    gl.UNSIGNED_BYTE,
    new Uint8Array(rgb),
  );
};

// the texture of tile key, made when its texels are there - or null
MapView.prototype.texture = function (key, x, y, now) {
  var t = this.textures.get(key),
    gl = this.gl,
    self = this;

  if (t === undefined) {
    var data = this.source.get(key);

    if (data === undefined) return null;

    var level = this.source.levels[Math.floor(key / 65536)],
      side = level.size + 2 * APRON;

    t = {
      texture: gl.createTexture(),
      since: now,
      used: 0,
      x: x,
      y: y,
      step: level.step,
      size: level.size,
    };
    gl.bindTexture(gl.TEXTURE_2D, t.texture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGB8,
      side,
      side,
      0,
      gl.RGB,
      gl.UNSIGNED_BYTE,
      data,
    );
    [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) {
      gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.changes.texels.forEach(function (v, tile) {
      self.patch(t, tile & 0xffff, tile >>> 16, [
        v >> 16,
        (v >> 8) & 255,
        v & 255,
      ]);
    });
    this.textures.set(key, t);
  }
  t.used = this.frame;

  return t;
};

// contours every so many steps, by how many tiles a device pixel is; none
// far out
function contour(tiles) {
  return tiles > 12 ? 0 : tiles > 5 ? 20 : tiles > 1.2 ? 10 : 5;
}

/**
 * Draws the map round x, y (tiles), s tiles a CSS pixel, on width x height
 * of them; topo: 0 as it looks, 1 by height. Whether it is to be drawn
 * again at once: a tile is fading in, or worked out on this thread.
 */
MapView.prototype.draw = function (x, y, s, width, height, topo) {
  var gl = this.gl;

  if (gl === null || gl.isContextLost()) return false;

  var self = this,
    now = performance.now(),
    dpr = window.devicePixelRatio || 1,
    W = Math.max(1, Math.round(width * dpr)),
    H = Math.max(1, Math.round(height * dpr)),
    tiles = s / dpr,
    x0 = x - (width / 2) * s,
    x1 = x + (width / 2) * s,
    y0 = y - (height / 2) * s,
    y1 = y + (height / 2) * s,
    source = this.source,
    levels = source.levels,
    // a texel to a CSS pixel or so, or nearly two: the shader's curve is
    // smooth between them
    fine = 1.7 * s,
    last = levels.length - 1,
    wanted = new Map(),
    fading = false,
    at = this.tile.at;

  while (last > 0 && levels[last - 1].step <= fine) last--;

  if (this.canvas.width !== W || this.canvas.height !== H) {
    this.canvas.width = W;
    this.canvas.height = H;
  }
  this.frame++;
  gl.viewport(0, 0, W, H);
  gl.clearColor(0.42, 0.64, 0.82, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindVertexArray(this.vao);
  gl.useProgram(this.tile.program);
  gl.uniform1f(at.uTopo, topo);
  gl.uniform1f(at.uContour, contour(tiles));
  gl.uniform1f(at.uPixel, Math.max(1, dpr * 0.75));

  // coarse to fine, each over the one before: a hole shows the coarser
  for (var l = 0; l <= last; l++) {
    // of a world made ahead the levels between are not worth working out
    var ask = l === last || source.url === null || source.made(l);

    gl.uniform1f(at.uStep, levels[l].step);
    gl.uniform1f(at.uSize, levels[l].size);
    source.over(l, x0, y0, x1, y1, function (key, tx, ty, span) {
      var t = self.texture(key, tx, ty, now);

      if (ask && t === null)
        wanted.set(
          key,
          l * 1e6 + Math.hypot(tx + span / 2 - x, ty + span / 2 - y),
        );
      if (t === null) return;

      var alpha = l === 0 ? 1 : Math.min(1, (now - t.since) / FADE);

      if (alpha < 1) fading = true;
      gl.uniform1f(at.uAlpha, alpha);
      gl.uniform4f(
        at.uRect,
        ((tx - x) * 2) / (width * s),
        ((ty - y) * 2) / (height * s),
        ((tx + span - x) * 2) / (width * s),
        ((ty + span - y) * 2) / (height * s),
      );
      gl.bindTexture(gl.TEXTURE_2D, t.texture);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
  }

  if (this.changes.count) {
    gl.useProgram(this.built.program);
    gl.uniform2f(this.built.at.uCenter, x, y);
    gl.uniform2f(this.built.at.uScale, 2 / (width * s), 2 / (height * s));
    gl.uniform1f(this.built.at.uLeast, 1.5 * s);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.changes.count);
  }

  this.trim();
  source.want(wanted);
  // what is still to come, for whoever says so
  this.missing = wanted.size;

  return source.work() || fading;
};

// the textures no frame lately used, let go past SPARE of them
MapView.prototype.trim = function () {
  var self = this,
    old = [];

  this.textures.forEach(function (t, key) {
    if (t.used !== self.frame) old.push(key);
  });
  old.sort(function (a, b) {
    return self.textures.get(a).used - self.textures.get(b).used;
  });
  for (var k = 0; k < old.length - SPARE; k++) {
    this.gl.deleteTexture(this.textures.get(old[k]).texture);
    this.textures.delete(old[k]);
  }
};

MapView.prototype.dispose = function () {
  if (this.gl === null) return;
  this.canvas.removeEventListener("webglcontextlost", this.lost);
  this.canvas.removeEventListener("webglcontextrestored", this.back);

  // the browser has only so many contexts to give
  var lose = this.gl.getExtension("WEBGL_lose_context");

  if (lose) lose.loseContext();
};
