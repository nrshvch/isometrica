/**
 * Round 01, option B - faceted: no textures, every face one flat colour of
 * a small set, light doing the rest; more shape instead of pattern - roof
 * overhangs with depth, corner trims, framed windows with sills, chunky
 * faceted crowns. Lambert, hard sun shadows.
 */
import { MeshLambertMaterial } from "three";
import { addBox } from "shared/mesh";
import { lit, table } from "./kit.js";
import { block, tree, waterOf } from "./draw.js";

var C = table({
  grass: [112, 158, 70],
  sand: [226, 204, 146],
  road: [82, 84, 92],
  bed: [70, 104, 110],
  cliff: [140, 124, 108],
  bank: [128, 100, 74],
  mark: [236, 232, 214],
  water: [64, 140, 182],
  walls: [
    [238, 226, 202],
    [206, 124, 92],
    [176, 198, 212],
    [232, 204, 124],
  ],
  roofs: [
    [178, 74, 56],
    [84, 96, 118],
    [162, 98, 64],
    [178, 74, 56],
  ],
  trim: [248, 244, 234],
  frame: [248, 244, 234],
  glass: [46, 66, 88],
  sill: [236, 230, 218],
  door: [112, 72, 50],
  canopy: [92, 92, 98],
  plinth: [150, 144, 138],
  chimney: [164, 92, 72],
  cap: [92, 92, 96],
  flat: [146, 146, 148],
  unit: [176, 176, 178],
  shopglass: [70, 104, 124],
  awning: [204, 62, 62],
  awning2: [246, 242, 236],
  sign: [36, 82, 128],
  garagedoor: [206, 206, 206],
  hedge: [72, 124, 62],
  pole: [62, 66, 72],
  lamp: [255, 240, 204],
  car: [40, 112, 204],
  cabin: [44, 52, 64],
  tyre: [34, 34, 36],
  headlamp: [255, 250, 224],
  trunk: [112, 82, 56],
  leaves: [92, 152, 62],
  needles: [52, 108, 72],
});

// a role's colour: buildings by their seed, ground a little by tile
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

export var STYLE = {
  c: colour,
  box: addBox,
  tag: function (b, role, glow) {
    b.part(glow, 0, 0);
  },
  over: 0.07,
  thick: 0.035,
  trims: true,
  frames: true,
  bars: true,
  stripes: true,
  marks: true,
  facet: 0.16,
  windowW: 0.17,
  windowH: 0.19,
};

export default {
  name: "faceted",
  texel: false,
  glow: [1.6, 1.1, 0.55],
  pool: { rgb: [255, 196, 120], steps: 0 },
  day: {
    background: 0xbad6ee,
    fog: [0xbad6ee, 40, 90],
    sun: [0xfff0dc, 2.5, 35, 48],
    sky: [0xd4e6ff, 0x6a5c44, 1.15],
    shadow: 1,
  },
  night: {
    background: 0x0e1830,
    fog: [0x0e1830, 30, 80],
    sun: [0x9fb4ff, 0.7, -40, 42],
    sky: [0x4a5e90, 0x14141c, 1.1],
    shadow: 1,
  },
  materials: function (u) {
    return {
      solid: lit(new MeshLambertMaterial({ vertexColors: true }), u),
      tree: lit(new MeshLambertMaterial({ vertexColors: true }), u),
      water: lit(
        new MeshLambertMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.82,
        }),
        u,
      ),
    };
  },
  build: function (level) {
    return {
      solid: block(STYLE, level).finish(),
      trees: [tree(STYLE, 0, level).finish(), tree(STYLE, 1, level).finish()],
      water: waterOf(STYLE).finish(),
    };
  },
};
