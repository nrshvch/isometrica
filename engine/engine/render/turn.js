// The smooth turn's GL (engine render/): a picture of each side of the world
// laid on a mesh lifted by how high each pixel stands (DeferredRenderer
// readHeights) and by the ground under it, turned about a spot on the
// ground, and the two sides' mixed into one on a canvas of its own. The side
// camera's maths (render/cameras side). A world hands in the pictures, the
// ground's heights and the turn's numbers; when to turn and which sides it
// takes are its own. See the engine's skill rendering.
import namespace from "namespace";

var Engine = namespace("Isometrica.Engine");

//how many pixels of a picture apart the points of the mesh it is laid over
//are; and how far past its edges the flat ground drawn out from them goes,
//as a share of it
var GRID = 2,
  SKIRT = 0.5;

//how sure a side's picture is of what it shows, for the two to be mixed by
//(MIX_FS weight): of anything standing; of the ground; of its edge drawn
//out past it, only where neither has anything else. How few pixels of the
//picture to a pixel of the screen, across and down - two unturned - the
//mesh is taken to be drawn out between something and what is behind it -
//and how blurred the edge drawn out is, as a level of its mipmaps
var THING = "1.0",
  GROUND = "0.7",
  EDGE = "0.3",
  STRETCH = "1.0",
  EDGE_BLUR = 5;

//how many pixels of a picture apart how high the ground is under it is
//looked up (elevations) - in between, it goes from one to the next
var ELEV_STEP = 16;

//every point of the mesh: where it is on its picture, from the top left,
//lifted as high as what is there stands, and the ground it stands on over
//the sea - from the ground as low as the sea under it, turned about the up
//axis through that under the spot it turns about, back up and onto the
//screen - as near the eye as it is from there. The skirt, flat, past the
//edges
var MESH_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 at;

//how high each pixel stands over what it stands on, its rows from the
//bottom up (DeferredRenderer readHeights); how high the ground is over the sea where
//the ground as low as the sea is seen, every ELEV_STEP pixels (elevations)
uniform sampler2D heights;
uniform sampler2D elevs;
uniform vec2 picture;
//the cosine and sine of how far it is turned; and about what: where that is
//on the screen as it is when it starts, page pixels, and on this picture
uniform vec2 turn;
uniform vec2 spot;
uniform vec2 under;
//the screen, page pixels; how many of them a pixel of the world takes up;
//and how much bigger it is shown, about where
uniform vec2 screen;
uniform float zoom;
uniform float grow;
uniform vec2 pivot;
uniform bool skirt;

out vec2 vUv;

float elevAt(vec2 p) {
  return texture(elevs, (p / ${ELEV_STEP}.0 + 0.5) / vec2(textureSize(elevs, 0))).r;
}

void main() {
  float h = 0.0;

  if (!skirt) {
    ivec2 t = clamp(ivec2(int(at.x), int(picture.y - 1.0 - at.y)), ivec2(0),
      ivec2(picture) - 1);
    vec4 hv = texelFetch(heights, t, 0);
    h = hv.a > 0.5 ? hv.r * 255.0 : 0.0;
  }

  //and the ground it stands on, over the sea: where that is depends on how
  //high it is - a few goes round settle it
  float e = 0.0;

  for (int k = 0; k < 3; k++) e = elevAt(vec2(at.x, at.y + h + e));
  h += e;

  //the ground under it, from the ground under the spot: along the world's
  //x and y - across the screen x - y, down it (x + y) / 2
  vec2 d = vec2(at.x, at.y + h) - under;
  vec2 g = vec2(d.y + d.x * 0.5, d.y - d.x * 0.5);

  g = vec2(g.x * turn.x - g.y * turn.y, g.x * turn.y + g.y * turn.x);

  vec2 q = vec2(g.x - g.y, (g.x + g.y) * 0.5 - h);
  vec2 s = pivot + (spot + q * zoom - pivot) * grow;
  float depth = skirt ? 0.999 : clamp(0.5 - (2.0 * q.y + 3.0 * h) / 16384.0, 0.0, 0.99);

  gl_Position = vec4(s.x / screen.x * 2.0 - 1.0, 1.0 - s.y / screen.y * 2.0,
    depth * 2.0 - 1.0, 1.0);
  vUv = (at + 0.5) / picture;
}
`;

//its colours, and how sure of them it is in the alpha (MIX_FS weight): sure
//of anything standing (THING), less of the ground (GROUND) - and nothing
//where the mesh is drawn out between the top of something and the ground
//behind it, steeper than STRETCH, which the other side's picture may have.
//Past its edges, the skirt: the edge drawn out, all blurred (EDGE)
var MESH_FS = `#version 300 es
precision highp float;

uniform sampler2D colours;
uniform sampler2D heights;
uniform bool skirt;
uniform vec2 picture;
uniform float zoom;
uniform float grow;

in vec2 vUv;
out vec4 color;

void main() {
  vec2 uv = clamp(vUv, 0.0, 1.0);

  if (skirt) {
    color = vec4(textureLod(colours, uv, ${EDGE_BLUR}.0).rgb, ${EDGE});
    return;
  }

  //drawn out: much more of the screen than of the picture to the pixel -
  //from the top of something to the ground behind it, turned
  vec2 step = fwidth(vUv * picture) * zoom * grow;

  if (step.x + step.y < ${STRETCH}) discard;

  float there = texture(heights, vec2(uv.x, 1.0 - uv.y)).a;

  color = vec4(textureLod(colours, uv, 0.0).rgb, there > 0.5 ? ${THING} : ${GROUND});
}
`;

var FULL_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec2 corner;
out vec2 vUv;

void main() {
  vUv = corner;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

//the two sides' pictures, turned, into one: the next side's coming in over
//this side's by mixed - where one has nothing, the other; where neither, the
//edges drawn out; where not even those, the backdrop
var MIX_FS = `#version 300 es
precision highp float;

uniform sampler2D a;
uniform sampler2D b;
uniform float mixed;

in vec2 vUv;
out vec4 color;

float weight(float alpha) {
  return alpha > 0.9 ? 1.0 : alpha > 0.5 ? 0.6 : alpha > 0.1 ? 0.01 : 0.0;
}

void main() {
  vec4 ca = texture(a, vUv), cb = texture(b, vUv);
  float wa = weight(ca.a) * (1.0 - mixed + 0.0001),
    wb = weight(cb.a) * (mixed + 0.0001);

  color = wa + wb > 0.0
    ? vec4((ca.rgb * wa + cb.rgb * wb) / (wa + wb), 1.0)
    : vec4(0.106, 0.122, 0.141, 1.0);
}
`;

function compile(gl, type, source) {
  var shader = gl.createShader(type);

  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(shader));

  return shader;
}

function program(gl, vs, fs) {
  var p = gl.createProgram();

  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(p));

  return p;
}

function texture(gl, filter) {
  var t = gl.createTexture();

  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  return t;
}

/**
 * Where a spot dx, dy page pixels from another on the ground, as it is seen,
 * is seen once the world is turned deg degrees round the up axis through
 * that other one: onto the ground (MESH_VS), turned, and back up.
 */
function turned(deg, dx, dy) {
  var r = (deg * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r),
    gx = dy + dx * 0.5,
    gy = dy - dx * 0.5,
    tx = gx * c - gy * s,
    ty = gx * s + gy * c;

  return [tx - ty, (tx + ty) / 2];
}

/**
 * The turn's own WebGL on canvas: the programs, the meshes by the size of
 * the picture, the corners of the screen, and somewhere to draw each side
 * into.
 */
function TurnView(canvas) {
  var gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    premultipliedAlpha: false,
  });

  this.canvas = canvas;
  this.gl = gl;
  this.meshProgram = program(gl, MESH_VS, MESH_FS);
  this.mixProgram = program(gl, FULL_VS, MIX_FS);
  this.meshes = {};

  this.full = gl.createVertexArray();
  gl.bindVertexArray(this.full);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  this.sides = [0, 1].map(function () {
    return {
      frame: gl.createFramebuffer(),
      tex: texture(gl, gl.LINEAR),
      depth: gl.createRenderbuffer(),
    };
  });
  this.targetSize = [0, 0];
}

var p = TurnView.prototype;

//the two sides' targets, w by h
p.targets = function (w, h) {
  var gl = this.gl;

  if (this.targetSize[0] === w && this.targetSize[1] === h) return;

  this.targetSize = [w, h];
  this.sides.forEach(function (t) {
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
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
    gl.bindRenderbuffer(gl.RENDERBUFFER, t.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      t.tex,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      t.depth,
    );
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

//the mesh for a picture w by h: a point every GRID pixels, two triangles
//between every four - and its skirt, flat, SKIRT of it past every edge
p.mesh = function (w, h) {
  var key = w + "x" + h,
    m = this.meshes[key];

  if (m) return m;

  var gl = this.gl,
    cols = Math.ceil((w - 1) / GRID) + 1,
    rows = Math.ceil((h - 1) / GRID) + 1,
    at = new Float32Array(cols * rows * 2 + 8),
    index = new Uint32Array((cols - 1) * (rows - 1) * 6 + 6),
    r,
    c,
    n = 0;

  for (r = 0; r < rows; r++)
    for (c = 0; c < cols; c++) {
      at[(r * cols + c) * 2] = Math.min(c * GRID, w - 1);
      at[(r * cols + c) * 2 + 1] = Math.min(r * GRID, h - 1);
    }

  for (r = 0; r + 1 < rows; r++)
    for (c = 0; c + 1 < cols; c++) {
      var i = r * cols + c;

      index.set([i, i + 1, i + cols, i + 1, i + cols + 1, i + cols], n);
      n += 6;
    }

  //the skirt: four corners past the edges, two triangles
  var o = cols * rows,
    sx = w * SKIRT,
    sy = h * SKIRT;

  at.set([-sx, -sy, w + sx, -sy, -sx, h + sy, w + sx, h + sy], o * 2);
  index.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], n);

  var vao = gl.createVertexArray();

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  m = this.meshes[key] = { vao: vao, count: n, skirt: n };

  return m;
};

/**
 * A picture of a side: its colours from source (the canvas the frame was
 * drawn on) and how high each pixel stands (heights, DeferredRenderer
 * readHeights) - its two textures, {colours, heights}.
 */
p.take = function (source, heights) {
  var gl = this.gl,
    colours = texture(gl),
    high = texture(gl);

  gl.bindTexture(gl.TEXTURE_2D, colours);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  //blurred too, for the edges drawn out past it (MESH_FS)
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindTexture(gl.TEXTURE_2D, high);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    heights.w,
    heights.h,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    heights.data,
  );

  return { colours: colours, heights: high };
};

/**
 * How high the ground is over the sea where the ground as low as the sea is
 * seen, every ELEV_STEP pixels of a picture, cols by rows of it, pixels -
 * the world's numbers (data) as a texture.
 */
p.elevations = function (cols, rows, data) {
  var gl = this.gl,
    t = texture(gl, gl.LINEAR);

  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R16F,
    cols,
    rows,
    0,
    gl.RED,
    gl.FLOAT,
    data,
  );

  return t;
};

//a picture let go of - but for its elevations, if they are kept
p.forget = function (picture, keep) {
  var gl = this.gl;

  gl.deleteTexture(picture.colours);
  gl.deleteTexture(picture.heights);
  if (picture.elevs !== keep) gl.deleteTexture(picture.elevs);
};

/**
 * Each side's picture - a of side k, b of k + 1, either may be missing -
 * turned into its own target, then the two into one on the canvas, b coming
 * in over a by mixed. turn: how far it is turned, deg; about what, spot (on
 * the screen) - the screen's size; the zoom the pictures were taken at;
 * how much bigger shown, grow, about pivot.
 */
p.show = function (turn, a, b, k, mixed) {
  var gl = this.gl,
    w = turn.size[0],
    h = turn.size[1];

  gl.viewport(0, 0, w, h);
  this.render(turn, this.sides[0], a, k);
  this.render(turn, this.sides[1], b, k + 1);

  var p = this.mixProgram;

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.sides[0].tex);
  gl.uniform1i(gl.getUniformLocation(p, "a"), 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, this.sides[1].tex);
  gl.uniform1i(gl.getUniformLocation(p, "b"), 1);
  gl.uniform1f(gl.getUniformLocation(p, "mixed"), !a ? 1 : !b ? 0 : mixed);
  gl.bindVertexArray(this.full);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
  gl.bindVertexArray(null);
};

//a picture of side, over its mesh, turned from that side to where the turn
//is, into target - or nothing there, if there is no picture
p.render = function (turn, target, picture, side) {
  var gl = this.gl,
    p = this.meshProgram;

  gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
  gl.clearColor(0, 0, 0, 0);
  gl.clearDepth(1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  if (!picture) return;

  var r = ((turn.deg - side * 90) * Math.PI) / 180,
    m = this.mesh(picture.w, picture.h),
    //where the ground the turn is about is on this side's picture: where it
    //is on the screen, the camera moved for it to be
    under = [turn.spot[0] - turn.size[0] / 2, turn.spot[1] - turn.size[1] / 2];

  gl.useProgram(p);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, picture.heights);
  gl.uniform1i(gl.getUniformLocation(p, "heights"), 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, picture.colours);
  gl.uniform1i(gl.getUniformLocation(p, "colours"), 1);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, picture.elevs);
  gl.uniform1i(gl.getUniformLocation(p, "elevs"), 2);
  gl.uniform2f(gl.getUniformLocation(p, "picture"), picture.w, picture.h);
  gl.uniform2f(gl.getUniformLocation(p, "turn"), Math.cos(r), Math.sin(r));
  gl.uniform2f(gl.getUniformLocation(p, "spot"), turn.spot[0], turn.spot[1]);
  gl.uniform2f(
    gl.getUniformLocation(p, "under"),
    Math.floor(picture.w / 2) + under[0] / turn.zoom,
    Math.floor(picture.h / 2) + under[1] / turn.zoom,
  );
  gl.uniform2f(gl.getUniformLocation(p, "screen"), turn.size[0], turn.size[1]);
  gl.uniform1f(gl.getUniformLocation(p, "zoom"), turn.zoom);
  gl.uniform1f(gl.getUniformLocation(p, "grow"), turn.grow);
  gl.uniform2f(gl.getUniformLocation(p, "pivot"), turn.pivot[0], turn.pivot[1]);
  gl.bindVertexArray(m.vao);

  //the skirt first, behind everything; then the picture
  gl.uniform1i(gl.getUniformLocation(p, "skirt"), 1);
  gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, m.skirt * 4);
  gl.uniform1i(gl.getUniformLocation(p, "skirt"), 0);
  gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
  gl.disable(gl.DEPTH_TEST);
};

TurnView.turned = turned;
TurnView.ELEV_STEP = ELEV_STEP;

Engine.TurnView = TurnView;

export default TurnView;
