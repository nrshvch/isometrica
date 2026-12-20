/**
 * Round 01, option D - ink: the old 2D game's drawn look carried into 3D.
 * Muted, paper-warm flat colours, light in three hard steps (toon), and a
 * dark ink line along every crease and open edge (shared/mesh edges, one
 * draw call of screen-wide lines for the whole block). Simple geometry: the
 * line does the work detail would.
 */
import {
  MeshToonMaterial,
  DataTexture,
  RedFormat,
  NearestFilter,
  Matrix4,
  Vector3,
} from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { addBox, edges } from "shared/mesh";
import { lit, table, hash3, shade } from "./kit.js";
import { block, tree, waterOf } from "./draw.js";
import { TREES, heightAt } from "./data.js";

var C = table({
  grass: [170, 184, 116],
  sand: [234, 218, 178],
  road: [128, 124, 122],
  bed: [120, 140, 136],
  cliff: [196, 176, 150],
  bank: [170, 146, 118],
  mark: [244, 238, 222],
  water: [128, 172, 180],
  walls: [
    [246, 238, 220],
    [222, 160, 128],
    [188, 204, 206],
    [236, 212, 154],
  ],
  roofs: [
    [196, 104, 82],
    [96, 120, 128],
    [172, 120, 90],
    [196, 104, 82],
  ],
  trim: [250, 246, 236],
  frame: [250, 246, 236],
  glass: [92, 112, 124],
  sill: [250, 246, 236],
  door: [146, 98, 72],
  canopy: [140, 132, 124],
  plinth: [186, 176, 164],
  chimney: [196, 120, 96],
  cap: [140, 132, 124],
  flat: [196, 190, 180],
  unit: [216, 210, 200],
  shopglass: [110, 136, 148],
  awning: [206, 92, 80],
  awning2: [246, 240, 228],
  sign: [80, 110, 132],
  garagedoor: [232, 228, 218],
  hedge: [124, 150, 92],
  pole: [96, 96, 100],
  lamp: [255, 240, 204],
  car: [206, 96, 80],
  cabin: [92, 112, 124],
  tyre: [60, 58, 60],
  headlamp: [255, 250, 224],
  trunk: [140, 106, 80],
  leaves: [132, 162, 92],
  needles: [96, 132, 100],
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
  if (p && p.t !== undefined && role === "grass")
    return shade(C.grass, 0.97 + 0.06 * hash3(p.x, p.z, 2));
  return C[role] || [255, 0, 255];
}

export var STYLE = {
  c: colour,
  box: addBox,
  tag: function (b, role, glow) {
    b.part(glow, 0, 0);
  },
  over: 0.06,
  thick: 0.03,
  trims: false,
  frames: false,
  sills: true,
  stripes: true,
  marks: true,
  crownSides: 5,
  windowW: 0.17,
  windowH: 0.19,
};

// the light in three steps: shade, half, lit
var STEPS = new DataTexture(new Uint8Array([90, 170, 255]), 3, 1, RedFormat);

STEPS.magFilter = STEPS.minFilter = NearestFilter;
STEPS.needsUpdate = true;

var M = new Matrix4(),
  V = new Vector3();

// segments of a geometry's ink, and each tree's placed by its pose
function ink(solid, water, trees) {
  var parts = [edges(solid, 25), edges(water, 25)];

  for (var k = 0; k < 2; k++) {
    var e = edges(trees[k], k ? 35 : 50);

    for (var t = 0; t < TREES.length; t += 4) {
      if (TREES[t + 2] !== k) continue;
      var x = TREES[t],
        z = TREES[t + 1],
        s = TREES[t + 3],
        out = new Float32Array(e.length);

      // the pose index.js gives the tree's instance
      M.makeRotationY(t * 1.7)
        .scale(V.set(s, s, s))
        .setPosition(x, heightAt(x, z) - 0.02, z);
      for (var i = 0; i < e.length; i += 3) {
        V.set(e[i], e[i + 1], e[i + 2]).applyMatrix4(M);
        out[i] = V.x;
        out[i + 1] = V.y;
        out[i + 2] = V.z;
      }
      parts.push(out);
    }
  }
  var n = 0,
    all;

  parts.forEach(function (p) {
    n += p.length;
  });
  all = new Float32Array(n);
  n = 0;
  parts.forEach(function (p) {
    all.set(p, n);
    n += p.length;
  });
  return all;
}

var material = null;

export default {
  name: "ink",
  texel: false,
  glow: [1.6, 1.15, 0.6],
  pool: { rgb: [255, 206, 140], steps: 3 },
  day: {
    background: 0xe8e2d4,
    fog: [0xe8e2d4, 40, 90],
    sun: [0xfff6e8, 2.2, 35, 48],
    sky: [0xf4eee2, 0x9a8c74, 1.0],
    shadow: 1,
  },
  night: {
    background: 0x1c2030,
    fog: [0x1c2030, 30, 80],
    sun: [0xa0b0e8, 0.8, -40, 42],
    sky: [0x56628a, 0x1a181e, 1.1],
    shadow: 1,
  },
  ink: { day: 0x3a2e28, night: 0x0c0e16 },
  materials: function (u) {
    var solid = lit(
      new MeshToonMaterial({ vertexColors: true, gradientMap: STEPS }),
      u,
    );

    // the faces a hair back, so the ink on their edges wins the depth test
    solid.polygonOffset = true;
    solid.polygonOffsetFactor = 1;
    solid.polygonOffsetUnits = 1;
    material = new LineMaterial({
      color: 0x3a2e28,
      linewidth: 1.4,
      worldUnits: false,
    });
    return {
      solid: solid,
      tree: solid,
      // opaque: ink under water would show through
      water: lit(
        new MeshToonMaterial({ vertexColors: true, gradientMap: STEPS }),
        u,
      ),
      line: material,
    };
  },
  build: function (level) {
    var solid = block(STYLE, level).finish(),
      water = waterOf(STYLE, 0.03).finish(),
      trees = [tree(STYLE, 0, level).finish(), tree(STYLE, 1, level).finish()],
      geo = new LineSegmentsGeometry(),
      lines;

    geo.setPositions(ink(solid, water, trees));
    lines = new LineSegments2(geo, material);
    lines.renderOrder = 3;
    return { solid: solid, trees: trees, water: water, lines: lines };
  },
};
