/**
 * Round 01, option C - soft toy: no textures, pastel vertex colour that
 * shades smoothly (darker where a thing meets the ground, lighter up the
 * walls, the ground's colour drifting across the block), chamfered bodies,
 * round smooth-shaded crowns, warm sky light and soft shadows.
 */
import { MeshLambertMaterial } from "three";
import { addBox, addQuad, addTriangle } from "shared/mesh";
import { lit, table, hash3 } from "./kit.js";
import { block, tree, waterOf } from "./draw.js";
import { heightAt } from "./data.js";

var C = table({
  grass: [150, 196, 112],
  sand: [240, 222, 176],
  road: [122, 122, 136],
  bed: [96, 150, 160],
  cliff: [196, 168, 140],
  bank: [176, 140, 110],
  mark: [250, 246, 232],
  water: [110, 186, 212],
  walls: [
    [250, 238, 216],
    [240, 168, 140],
    [196, 220, 236],
    [246, 222, 160],
  ],
  roofs: [
    [222, 110, 96],
    [120, 136, 176],
    [200, 132, 100],
    [222, 110, 96],
  ],
  glass: [96, 124, 156],
  sill: [255, 250, 240],
  door: [168, 110, 90],
  canopy: [236, 128, 112],
  plinth: [206, 196, 186],
  chimney: [224, 138, 112],
  cap: [180, 176, 176],
  flat: [196, 196, 204],
  unit: [220, 220, 226],
  shopglass: [110, 150, 180],
  awning: [240, 110, 110],
  awning2: [255, 248, 240],
  sign: [100, 140, 200],
  garagedoor: [240, 240, 240],
  hedge: [116, 172, 104],
  pole: [110, 110, 124],
  lamp: [255, 240, 204],
  car: [240, 120, 100],
  cabin: [120, 150, 190],
  tyre: [70, 70, 80],
  headlamp: [255, 250, 224],
  trunk: [176, 126, 92],
  leaves: [130, 194, 104],
  needles: [92, 160, 120],
});

function colour(role, p) {
  if (
    role === "wall" ||
    role === "gable" ||
    role === "parapet" ||
    role === "garage"
  )
    return C.walls[p.seed % 4];
  if (role === "roof") return C.roofs[p.seed % 4];
  return C[role] || [255, 0, 255];
}

/**
 * A box with its upright edges and its top edges cut at 45 degrees (c
 * deep): small boxes stay plain boxes.
 */
// chamfers at level 0 only: level 1 keeps plain boxes inside its budget
var chamfers = true;

function chamfered(w, x0, y0, z0, x1, y1, z1, r, g, b) {
  var c = Math.min(0.035, (x1 - x0) * 0.2, (z1 - z0) * 0.2, (y1 - y0) * 0.3);

  if (c < 0.012 || !chamfers) {
    addBox(w, x0, y0, z0, x1, y1, z1, r, g, b);
    return;
  }
  // the outline, an octagon, counter-clockwise seen from above
  var X = [x0 + c, x1 - c, x1, x1, x1 - c, x0 + c, x0, x0],
    Z = [z1, z1, z1 - c, z0 + c, z0, z0, z0 + c, z1 - c],
    // the same pulled in by c, for the top
    XI = [x0 + c, x1 - c, x1 - c, x1 - c, x1 - c, x0 + c, x0 + c, x0 + c],
    ZI = [z1 - c, z1 - c, z1 - c, z0 + c, z0 + c, z0 + c, z0 + c, z1 - c],
    yt = y1 - c;

  for (var k = 0; k < 8; k++) {
    var n = (k + 1) % 8;

    addQuad(
      w,
      X[k],
      y0,
      Z[k],
      X[n],
      y0,
      Z[n],
      X[n],
      yt,
      Z[n],
      X[k],
      yt,
      Z[k],
      r,
      g,
      b,
    );
    if (XI[k] !== XI[n] || ZI[k] !== ZI[n])
      addQuad(
        w,
        X[k],
        yt,
        Z[k],
        X[n],
        yt,
        Z[n],
        XI[n],
        y1,
        ZI[n],
        XI[k],
        y1,
        ZI[k],
        r,
        g,
        b,
      );
    else
      addTriangle(w, X[k], yt, Z[k], X[n], yt, Z[n], XI[k], y1, ZI[k], r, g, b);
  }
  addQuad(
    w,
    x0 + c,
    y1,
    z1 - c,
    x1 - c,
    y1,
    z1 - c,
    x1 - c,
    y1,
    z0 + c,
    x0 + c,
    y1,
    z0 + c,
    r,
    g,
    b,
  );
}

// a ball of `seg` around and `rings` up, smooth: each vertex's normal
// points out of the middle
function ball(w, cx, cy, cz, rx, ry, seg, rings, rgb) {
  var v0 = w.v;

  for (var j = 0; j < rings; j++) {
    var p0 = (j / rings) * Math.PI,
      p1 = ((j + 1) / rings) * Math.PI;

    for (var i = 0; i < seg; i++) {
      var a0 = (i / seg) * Math.PI * 2,
        a1 = ((i + 1) / seg) * Math.PI * 2,
        pt = function (a, p) {
          return [
            cx + Math.cos(a) * Math.sin(p) * rx,
            cy + Math.cos(p) * ry,
            cz + Math.sin(a) * Math.sin(p) * rx,
          ];
        },
        A = pt(a0, p0),
        B = pt(a1, p0),
        Cc = pt(a1, p1),
        Dd = pt(a0, p1);

      if (j === 0)
        addTriangle(
          w,
          A[0],
          A[1],
          A[2],
          Cc[0],
          Cc[1],
          Cc[2],
          Dd[0],
          Dd[1],
          Dd[2],
          rgb[0],
          rgb[1],
          rgb[2],
        );
      else if (j === rings - 1)
        addTriangle(
          w,
          A[0],
          A[1],
          A[2],
          B[0],
          B[1],
          B[2],
          Dd[0],
          Dd[1],
          Dd[2],
          rgb[0],
          rgb[1],
          rgb[2],
        );
      else
        addQuad(
          w,
          A[0],
          A[1],
          A[2],
          B[0],
          B[1],
          B[2],
          Cc[0],
          Cc[1],
          Cc[2],
          Dd[0],
          Dd[1],
          Dd[2],
          rgb[0],
          rgb[1],
          rgb[2],
        );
    }
  }
  smooth(w, v0, cx, cy, cz, rx, ry);
}

// normals from a middle: an ellipsoid's
function smooth(w, v0, cx, cy, cz, rx, ry) {
  for (var v = v0; v < w.v; v++) {
    var x = (w.positions[v * 3] - cx) / (rx * rx),
      y = (w.positions[v * 3 + 1] - cy) / (ry * ry),
      z = (w.positions[v * 3 + 2] - cz) / (rx * rx),
      l = Math.sqrt(x * x + y * y + z * z) || 1;

    w.normals[v * 3] = Math.round((x / l) * 127);
    w.normals[v * 3 + 1] = Math.round((y / l) * 127);
    w.normals[v * 3 + 2] = Math.round((z / l) * 127);
  }
}

// a smooth cone (normals leaning out and up), 10 sides
function softCone(w, y0, r, h, rgb) {
  var v0 = w.v,
    sides = 10;

  for (var s = 0; s < sides; s++) {
    var a0 = (s / sides) * Math.PI * 2,
      a1 = ((s + 1) / sides) * Math.PI * 2;

    addTriangle(
      w,
      Math.cos(a0) * r,
      y0,
      Math.sin(a0) * r,
      0,
      y0 + h,
      0,
      Math.cos(a1) * r,
      y0,
      Math.sin(a1) * r,
      rgb[0],
      rgb[1],
      rgb[2],
    );
  }
  for (var v = v0; v < w.v; v++) {
    var x = w.positions[v * 3],
      z = w.positions[v * 3 + 2],
      l = Math.sqrt(x * x + z * z);

    if (l < 1e-4) {
      // the tip: straight up
      w.normals[v * 3] = 0;
      w.normals[v * 3 + 1] = 127;
      w.normals[v * 3 + 2] = 0;
      continue;
    }
    var k = h / Math.sqrt(h * h + r * r),
      up = r / Math.sqrt(h * h + r * r);

    w.normals[v * 3] = Math.round((x / l) * k * 127);
    w.normals[v * 3 + 1] = Math.round(up * 127);
    w.normals[v * 3 + 2] = Math.round((z / l) * k * 127);
  }
}

export var STYLE = {
  c: colour,
  box: chamfered,
  tag: function (b, role, glow) {
    b.part(glow, 0, 0);
  },
  tree: function (b, k, level) {
    var w = b.w,
      leaf = colour(k ? "needles" : "leaves"),
      trunk = colour("trunk");

    if (k === 0) {
      if (level === 0) {
        chamfered(
          w,
          -0.05,
          0,
          -0.05,
          0.05,
          0.45,
          0.05,
          trunk[0],
          trunk[1],
          trunk[2],
        );
        ball(w, 0, 0.62, 0, 0.34, 0.3, 10, 6, leaf);
        ball(w, 0.12, 0.82, 0.04, 0.2, 0.18, 8, 5, leaf);
      } else ball(w, 0, 0.62, 0, 0.34, 0.36, 6, 4, leaf);
    } else if (level === 0) {
      chamfered(
        w,
        -0.04,
        0,
        -0.04,
        0.04,
        0.25,
        0.04,
        trunk[0],
        trunk[1],
        trunk[2],
      );
      softCone(w, 0.15, 0.3, 0.5, leaf);
      softCone(w, 0.45, 0.22, 0.5, leaf);
    } else softCone(w, 0.1, 0.3, 0.9, leaf);
    b.part(0, 0, 0);
  },
  over: 0.08,
  thick: 0.05,
  // roofs rounded like a toy's: a curve of facets, fewer at level 1
  profile: [
    [0, 0],
    [0.22, 0.42],
    [0.5, 0.78],
    [0.78, 0.95],
    [1, 1],
  ],
  profile1: [
    [0, 0],
    [0.4, 0.7],
    [1, 1],
  ],
  trims: false,
  frames: false,
  sills: true,
  stripes: true,
  marks: true,
  windowW: 0.16,
  windowH: 0.18,
};

/**
 * The soft gradients: every vertex darker near the ground under it (a
 * contact shade), lighter higher up; the ground's own colour drifting
 * slowly across the block.
 */
function gradients(g) {
  for (var v = 0; v < g.vertices; v++) {
    var x = g.positions[v * 3],
      y = g.positions[v * 3 + 1],
      z = g.positions[v * 3 + 2],
      above = y - heightAt(x, z),
      k = 0.8 + 0.3 * Math.min(1, Math.max(0, above / 0.7));

    if (above < 0.01 && g.normals[v * 3 + 1] > 100)
      k =
        0.9 +
        0.16 *
          (0.5 +
            0.5 * Math.sin(x * 0.7 + z * 0.4) * Math.cos(z * 0.6 - x * 0.2)) +
        0.03 * hash3(x | 0, z | 0, 3);
    for (var c = 0; c < 3; c++)
      g.colors[v * 3 + c] = Math.min(255, g.colors[v * 3 + c] * k);
  }
  return g;
}

export default {
  name: "soft toy",
  texel: false,
  soft: true,
  glow: [1.5, 1.1, 0.65],
  pool: { rgb: [255, 200, 140], steps: 0 },
  day: {
    background: 0xcfe2f0,
    fog: [0xcfe2f0, 38, 90],
    sun: [0xffe6c8, 1.9, 35, 52],
    sky: [0xfff0dc, 0x8a7a68, 1.5],
    ambient: [0xffe8d0, 0.35],
    shadow: 6,
  },
  night: {
    background: 0x18203a,
    fog: [0x18203a, 30, 80],
    sun: [0xa8b8ff, 0.7, -40, 42],
    sky: [0x5a6aa0, 0x221a20, 1.2],
    ambient: [0x40486a, 0.35],
    shadow: 6,
  },
  materials: function (u) {
    return {
      solid: lit(new MeshLambertMaterial({ vertexColors: true }), u),
      tree: lit(new MeshLambertMaterial({ vertexColors: true }), u),
      water: lit(
        new MeshLambertMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.78,
        }),
        u,
      ),
    };
  },
  build: function (level) {
    chamfers = level === 0;
    return {
      solid: gradients(block(STYLE, level).finish()),
      trees: [tree(STYLE, 0, level).finish(), tree(STYLE, 1, level).finish()],
      water: waterOf(STYLE).finish(),
    };
  },
};
