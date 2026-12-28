/**
 * Highlights on the 3D view's ground (View#highlight), as 2D drew them:
 * per token a tint over each tile's top and a line round each tile - or,
 * with style.outline, round the whole set, a little inside it - a width
 * in 2D's frame pixels (view/frame.js), dashed or not, lying on the
 * relief; a handle's arrow or square (style.markers). Two layers, 2D's:
 * "ground" under roads and buildings (a city's border), the rest over
 * everything. Batched: every token's lines of a layer are one mesh
 * (engine-three Lines over shared/strokes), its tints another; made again
 * when a token came or went, nothing a frame.
 * See isometrica/docs/view.md (Marks).
 */
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  ShaderMaterial,
} from "three";
import { Lines } from "engine-three";
import { strokes, stroke, reset, STYLE } from "shared/strokes";
import Terrain from "../core/terrain";
import { TILE, arrow, ball, dot, drape, square } from "../view/relief";
import { cornersOf, rings, slopeOf } from "../view/outline";
import { wide, along } from "../view/frame";
import { STEP } from "./ground";

// how far over the ground a mark lies, tiles: clear of it, and under a
// road's surface (roads.js LIFT)
var LIFT = 0.008;

// the lines on the ground (a city's border): how much nearer the eye they
// are tested against the ground's depth, tiles - more than a wide line's
// edge can sink into a slope beside it, less than a ridge is thick; 2D's
// smallest width of the border (3 px at its furthest zoom, 0.5); and their
// place in a frame: after the ground (the view gives it the order before
// this) and before everything that stands on it
var PULL = 0.15,
  LEAST_PX = 1.5;

export var GROUND_ORDER = -1;

// the lines a building covers: after the ghosts' passes (ghost.js ORDER
// 30, 31), and how much nearer the eye they are tested, tiles - more than
// a lot's lawn and paths stand over its edge, less than a wall is thick
var COVERED_ORDER = 32,
  COVERED_PULL = 0.1;

// a line's width where a style gives none, frame pixels: 2D's per tile
// (tilehiliterenderer) and round a set (view2d highlight)
var TILE_WIDTH = 1,
  OUTLINE_WIDTH = 2;

var CORNERS = [0, 0, 0, 0],
  SLOPE = [0, 0],
  RING = new Float32Array(12),
  NORMALS = new Float32Array(12),
  LINE = Object.assign({}, STYLE);

// a CSS colour as r, g, b (0..255) and alpha; "none": nothing
function parse(css, fallback) {
  css = (css || fallback).trim();

  var m = /^rgba?\(([^)]+)\)$/.exec(css);

  if (m) {
    var p = m[1].split(",").map(Number);

    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  if (css === "white") return [255, 255, 255, 1];

  return [0, 0, 0, 0];
}

// tints: triangles with a colour a vertex, sRGB straight to the canvas
var VERTEX =
    "attribute vec4 tint;\nvarying vec4 vTint;\nvoid main() {\n" +
    "  vTint = tint;\n" +
    "  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );\n}",
  FRAGMENT = "varying vec4 vTint;\nvoid main() {\n  gl_FragColor = vTint;\n}";

function Tints(depthTest, order) {
  this.material = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthTest: depthTest,
    depthWrite: false,
    side: DoubleSide,
  });
  this.mesh = new Mesh(new BufferGeometry(), this.material);
  this.mesh.frustumCulled = false;
  this.mesh.matrixAutoUpdate = false;
  this.mesh.renderOrder = order;
  this.mesh.visible = false;
  this.positions = [];
  this.colours = [];
}

// positions (x, h in steps, y) from `from` on, coloured c
function tinted(t, from, c) {
  var p = t.positions,
    a = Math.round(c[3] * 255);

  for (var k = from; k < p.length; k += 3) {
    p[k + 1] *= STEP;
    t.colours.push(c[0], c[1], c[2], a);
  }
}

function upload(t) {
  var g = new BufferGeometry();

  t.mesh.geometry.dispose();
  t.mesh.visible = t.positions.length > 0;
  if (t.mesh.visible) {
    g.setAttribute(
      "position",
      new BufferAttribute(new Float32Array(t.positions), 3),
    );
    g.setAttribute(
      "tint",
      new BufferAttribute(new Uint8Array(t.colours), 4, true),
    );
  }
  t.mesh.geometry = g;
  t.triangles = t.positions.length / 9;
  t.positions.length = 0;
  t.colours.length = 0;
}

function Layer(group, ground, order) {
  this.tints = new Tints(ground, order);
  // the lines on the ground: drawn straight after it and before all that
  // stands on it (engine-three Lines `ground`; the view orders the ground
  // before this group: view3d.js), never under 2D's smallest width
  this.lines = new Lines(
    ground
      ? { ground: true, lit: true, pull: PULL, least: LEAST_PX }
      : { depthTest: false, renderOrder: order + 1 },
  );
  this.batch = strokes(1024);
  group.add(this.tints.mesh);
  if (ground) {
    this.first = new Group();
    this.first.matrixAutoUpdate = false;
    this.first.renderOrder = GROUND_ORDER;
    this.first.add(this.lines.mesh);
    group.add(this.first);
  } else group.add(this.lines.mesh);
}

/**
 * @param terrain the core's terrain (heights read when marks are made)
 * @param [lots] {function(number): ?number} how high the lot of what
 *   stands on a tile is, steps, or null: the marks over everything lie on
 *   it (view/outline.js cornersOf)
 */
export default function Marks(terrain, lots) {
  this.terrain = terrain;
  this.lots = lots || null;
  this.group = new Group();
  this.group.matrixAutoUpdate = false;
  this.under = new Layer(this.group, true, 1);
  this.over = new Layer(this.group, false, 10);
  // the lines a building covers (style.layer "covered": round the one
  // looked at): drawn after the ghosts' depth pass, which leaves that
  // building's depth alone (ghost.js, an item at opacity 0), and tested
  // against it from a little nearer the eye, so its own lot does not
  // swallow the line and its neighbours do not hide it
  this.covered = {
    lines: new Lines({ renderOrder: COVERED_ORDER, pull: COVERED_PULL }),
    batch: strokes(256),
  };
  this.group.add(this.covered.lines.mesh);
  // handles' arrows and squares: over all of it
  this.markers = new Tints(false, 12);
  this.group.add(this.markers.mesh);
  // token -> {list, tiles (Set), style}, in the order they came
  this.tokens = new Map();
  this.dirty = false;
  // what was last made: lines' vertices and tints' triangles a layer
  this.made = { under: [0, 0], over: [0, 0], covered: 0, markers: 0 };
}

Marks.prototype.add = function (token, tiles, style) {
  this.tokens.set(token, {
    list: tiles,
    tiles: new Set(tiles),
    style: style || {},
  });
  this.dirty = true;
};

Marks.prototype.remove = function (token) {
  if (this.tokens.delete(token)) this.dirty = true;
};

/** Whether any mark is on tile. */
Marks.prototype.has = function (tile) {
  var found = false;

  this.tokens.forEach(function (m) {
    if (m.tiles.has(tile)) found = true;
  });

  return found;
};

/** The canvas's size, CSS px (the lines' widths are measured in it). */
Marks.prototype.resize = function (width, height) {
  this.under.lines.resize(width, height);
  this.over.lines.resize(width, height);
  this.covered.lines.resize(width, height);
};

// a line through n points (x, h in steps, y) with the ground's slopes
// there (or one slope for all), into layer's batch
function line(layer, points, slopes, n, one, lift) {
  var pts = n * 3 <= RING.length ? RING : new Float32Array(n * 3),
    normals = n * 3 <= NORMALS.length ? NORMALS : new Float32Array(n * 3);

  for (var i = 0; i < n; i++) {
    var sx = (one ? slopes[0] : slopes[i * 2]) * STEP,
      sy = (one ? slopes[1] : slopes[i * 2 + 1]) * STEP,
      l = Math.sqrt(sx * sx + 1 + sy * sy);

    pts[i * 3] = points[i * 3];
    pts[i * 3 + 1] = points[i * 3 + 1] * STEP + lift;
    pts[i * 3 + 2] = points[i * 3 + 2];
    normals[i * 3] = -sx / l;
    normals[i * 3 + 1] = 1 / l;
    normals[i * 3 + 2] = -sy / l;
  }
  stroke(layer.batch, pts, n, true, normals, LINE);
}

// a line's colour and dash
function dressed(border, dash) {
  LINE.r = border[0];
  LINE.g = border[1];
  LINE.b = border[2];
  LINE.a = Math.round(border[3] * 255);
  LINE.on = dash && dash.length > 0 ? along(dash[0]) : 0;
  LINE.period =
    dash && dash.length > 0
      ? along(dash[0] + (dash.length > 1 ? dash[1] : dash[0]))
      : 0;
}

// a box's sides and top, its corners along x, up and along y, and the way
// each looks
var FACES = [
  [0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, -1, 0, 0],
  [1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 0, 0],
  [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, -1],
  [0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 0, 1],
  [0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 0],
];

// a block over tile from height h, `tall` steps: a line round each side of
// it and the tint on it (x, h in steps, y: tinted)
function block(layer, tile, h, tall) {
  var x = Terrain.extractX(tile),
    y = Terrain.extractY(tile),
    p = layer.tints.positions;

  FACES.forEach(function (f) {
    for (var k = 0; k < 4; k++) {
      RING[k * 3] = x + f[k * 3];
      RING[k * 3 + 1] = (h + f[k * 3 + 1] * tall) * STEP;
      RING[k * 3 + 2] = y + f[k * 3 + 2];
      for (var a = 0; a < 3; a++) NORMALS[k * 3 + a] = f[12 + a];
    }
    stroke(layer.batch, RING, 4, true, NORMALS, LINE);
    [0, 1, 2, 0, 2, 3].forEach(function (k) {
      p.push(RING[k * 3], RING[k * 3 + 1] / STEP, RING[k * 3 + 2]);
    });
  });
}

function one(self, m) {
  var style = m.style,
    list = m.list,
    terrain = style.ground || self.terrain,
    layer = style.layer === "ground" ? self.under : self.over,
    // a tile's own mark, or a line round a building's lot (style.lot),
    // lies on the lot's top where a building stands levelled up; a line
    // round an area (a reach, a border) on the ground all the way
    lots = style.outline && !style.lot ? null : self.lots,
    lined = style.layer === "covered" ? self.covered : layer,
    fill = parse(style.fill, "rgba(0,160,255,0.35)"),
    border = parse(style.border, "rgba(0,192,255,0.9)"),
    marker = parse(style.marker, "rgb(255,255,255)"),
    under = style.underwater === true,
    lift = LIFT / STEP,
    tints = layer.tints,
    from = tints.positions.length,
    i;

  // where the i-th tile lies
  function lies(i) {
    return style.tops
      ? style.tops[i]
      : cornersOf(terrain, list[i], under, CORNERS, lots);
  }

  if (style.box) {
    LINE.width = wide(style.width || TILE_WIDTH);
    dressed(border, style.dash);
    for (i = 0; i < list.length; i++)
      block(
        layer,
        list[i],
        style.base === undefined
          ? cornersOf(terrain, list[i], true, CORNERS)[0]
          : style.base,
        style.box,
      );
    if (fill[3] > 0) tinted(tints, from, fill);
    else tints.positions.length = from;
    return;
  }

  // the tint: per tile, or over the whole set where an outline has one
  if (fill[3] > 0 && (!style.outline || style.fill)) {
    for (i = 0; i < list.length; i++)
      drape(
        lies(i),
        TILE,
        Terrain.extractX(list[i]),
        Terrain.extractY(list[i]),
        lift,
        tints.positions,
      );
    tinted(tints, from, fill);
  }

  if (style.markers) {
    from = self.markers.positions.length;
    for (i = 0; i < list.length; i++) {
      var mk = style.markers[i];

      if (mk === null || mk === undefined) continue;
      drape(
        lies(i),
        mk === 0 ? square() : arrow(mk[0], mk[1]),
        Terrain.extractX(list[i]),
        Terrain.extractY(list[i]),
        lift,
        self.markers.positions,
      );
    }
    tinted(self.markers, from, marker);
  }

  if (style.dots) {
    from = self.markers.positions.length;
    style.dots.forEach(function (d) {
      dot(d.x, d.y, d.h + lift, self.markers.positions);
    });
    tinted(self.markers, from, marker);
  }

  if (style.ball) {
    from = self.markers.positions.length;
    ball(
      style.ball.x,
      style.ball.y,
      style.ball.h,
      STEP,
      self.markers.positions,
    );
    tinted(self.markers, from, marker);
  }

  if (!(border[3] > 0)) return;

  LINE.width = wide(
    style.width > 0 ? style.width : style.outline ? OUTLINE_WIDTH : TILE_WIDTH,
  );
  dressed(border, style.dash);

  if (style.outline) {
    var found = rings(terrain, list, wide(style.inset || 0), under, lots);

    for (i = 0; i < found.length; i++)
      line(lined, found[i].points, found[i].slopes, found[i].n, false, LIFT);
    return;
  }
  // a line round each tile, on its own corners (2D's tilehiliterenderer:
  // two tiles side by side both draw the edge between them)
  for (i = 0; i < list.length; i++) {
    var c = lies(i),
      x = Terrain.extractX(list[i]),
      y = Terrain.extractY(list[i]);

    RING[0] = x;
    RING[1] = c[0];
    RING[2] = y;
    RING[3] = x + 1;
    RING[4] = c[1];
    RING[5] = y;
    RING[6] = x + 1;
    RING[7] = c[3];
    RING[8] = y + 1;
    RING[9] = x;
    RING[10] = c[2];
    RING[11] = y + 1;
    line(lined, RING, slopeOf(c, SLOPE), 4, true, LIFT);
  }
}

/**
 * The meshes made again if a token came or went (or the ground under
 * them changed: stale()). Whether anything was made.
 */
Marks.prototype.update = function () {
  if (!this.dirty) return false;
  this.dirty = false;

  var self = this;

  reset(this.under.batch);
  reset(this.over.batch);
  reset(this.covered.batch);
  this.tokens.forEach(function (m) {
    one(self, m);
  });
  [this.under, this.over].forEach(function (layer, i) {
    layer.lines.set(layer.batch);
    upload(layer.tints);
    self.made[i === 0 ? "under" : "over"] = [
      layer.batch.v,
      layer.tints.triangles,
    ];
  });
  this.covered.lines.set(this.covered.batch);
  this.made.covered = this.covered.batch.v;
  upload(this.markers);
  this.made.markers = this.markers.triangles;

  return true;
};

/** The ground moved: every mark is laid on it again. */
Marks.prototype.stale = function () {
  if (this.tokens.size > 0) this.dirty = true;
};

/** Its GL buffers and materials let go. */
Marks.prototype.dispose = function () {
  [this.under, this.over].forEach(function (layer) {
    layer.lines.dispose();
    layer.tints.mesh.geometry.dispose();
    layer.tints.material.dispose();
  });
  this.covered.lines.dispose();
  this.markers.mesh.geometry.dispose();
  this.markers.material.dispose();
  this.tokens.clear();
};
