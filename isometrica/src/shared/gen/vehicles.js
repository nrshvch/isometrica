/**
 * Cars, vans, trucks, lorries, buses and site machines, out of boxes,
 * painted eight ways round.
 * See isometrica/.claude/skills/generators/roads-vehicles-smoke.md (Vehicles).
 */
import * as Looks from "./looks.js";
import * as Scale from "./scale.js";
import { BRANDS, NAMES as BRAND_NAMES, panel as emblem } from "./brands.js";

var COLORS = {
  orange: [236, 128, 32],
  yellow: [242, 198, 38],
  red: [196, 36, 40],
  blue: [44, 92, 204],
  green: [48, 146, 64],
  black: [44, 44, 52],
  white: [228, 230, 232],
};

var GLASS = [96, 150, 196],
  TYRE = [28, 28, 32],
  CHASSIS = [52, 52, 58],
  HEADLIGHT = [255, 244, 180],
  TAILLIGHT = [220, 30, 30],
  BUMPER = [120, 122, 128],
  SIGN = [250, 238, 196],
  LAMP_BLUE = [48, 96, 236],
  LAMP_RED = [228, 44, 44],
  LIVERY_DARK = [32, 32, 38],
  LIVERY_LIGHT = [242, 244, 246],
  CARGO = [214, 214, 206],
  GRAVEL = [170, 162, 150],
  BUCKET = [72, 74, 80];

//the colour of a look: one of COLORS, or a firm's (shared/gen/brands), in
//whose colours a delivery truck or van goes about
function colorOf(key) {
  return COLORS[key] || (BRANDS[key] && BRANDS[key].main);
}

/**
 * A firm's emblem on both sides of a vehicle, a cell a unit square: along
 * it from l0, w cells, and up from z0, h - read from the front on the left
 * side, from the back on the right, so that it faces the way it goes on
 * both.
 */
function livery(boxes, brand, l0, z0, w, h, width) {
  var ink = emblem(brand, w, h);

  for (var i = 0; i < w; i++)
    for (var j = 0; j < h; j++) {
      var c = ink(i, j);

      boxes.push(box(l0 + i, l0 + i + 1, -0.15, 0, z0 + j, z0 + j + 1, c));
      boxes.push(
        box(
          l0 + w - 1 - i,
          l0 + w - i,
          width,
          width + 0.15,
          z0 + j,
          z0 + j + 1,
          c,
        ),
      );
    }
}

function mix(c, to, k) {
  return [
    c[0] + (to[0] - c[0]) * k,
    c[1] + (to[1] - c[1]) * k,
    c[2] + (to[2] - c[2]) * k,
  ];
}

function lighter(c, k) {
  return mix(c, [255, 255, 255], k);
}

function darker(c, k) {
  return mix(c, [0, 0, 0], k);
}

/**
 * A box in the vehicle's own frame: l along it from the front (0) back, w
 * across it from its left side, z up from the ground.
 */
function box(l0, l1, w0, w1, z0, z1, color) {
  return { l0: l0, l1: l1, w0: w0, w1: w1, z0: z0, z1: z1, color: color };
}

//glass all round a cabin, leaving pillars at the corners
function windows(boxes, l0, l1, w0, w1, z0, z1, pillar, sides) {
  var e = 0.15;

  //front and back
  boxes.push(box(l0 - e, l1 + e, w0 + pillar, w1 - pillar, z0, z1, GLASS));

  //sides, cut into panes
  for (var i = 0; i < sides.length; i++)
    boxes.push(box(sides[i][0], sides[i][1], w0 - e, w1 + e, z0, z1, GLASS));
}

function wheels(boxes, length, width, axles, radius) {
  for (var i = 0; i < axles.length; i++)
    boxes.push(
      box(
        axles[i] - radius,
        axles[i] + radius,
        -0.3,
        width + 0.3,
        0,
        radius * 2.1,
        TYRE,
      ),
    );

  //the underside between them
  boxes.push(box(1, length - 1, 0.8, width - 0.8, 0.6, 1.2, CHASSIS));
}

function lights(boxes, length, width, z0, z1, inset, size) {
  var e = 0.2;

  boxes.push(box(-e, 0, inset, inset + size, z0, z1, HEADLIGHT));
  boxes.push(
    box(-e, 0, width - inset - size, width - inset, z0, z1, HEADLIGHT),
  );
  boxes.push(box(length, length + e, inset, inset + size, z0, z1, TAILLIGHT));
  boxes.push(
    box(
      length,
      length + e,
      width - inset - size,
      width - inset,
      z0,
      z1,
      TAILLIGHT,
    ),
  );
}

//the shape every saloon shares - the plain one, the cab and the police car are
//the same car underneath, only painted differently
function sedanBoxes(c) {
  var b = [];
  wheels(b, 13, 6, [2.6, 10.4], 1.2);
  b.push(box(0, 13, 0, 6, 1.2, 3.8, c));
  b.push(box(-0.2, 0, 0.3, 5.7, 1.2, 2.2, BUMPER));
  b.push(box(13, 13.2, 0.3, 5.7, 1.2, 2.2, BUMPER));
  lights(b, 13, 6, 2.4, 3.3, 0.4, 1.3);
  b.push(box(3.6, 9.6, 0.5, 5.5, 3.8, 6.6, c));
  windows(b, 3.6, 9.6, 0.5, 5.5, 4.2, 6.1, 0.6, [
    [4.2, 6.4],
    [6.9, 9.0],
  ]);
  return b;
}

//a panel painted on both doors. A chequer would be the thing for a cab, but
//four squares of two pixels read as one blur - a plain panel, and the sign on
//the roof, say cab well enough at this size
function panel(boxes, l0, l1, width, z0, z1, color) {
  var e = 0.12;

  boxes.push(box(l0, l1, -e, width + e, z0, z1, color));
}

//Anything that gives off light of its own - a police car's lamp, a cab's sign -
//is painted apart from the car it sits on and laid over it as it is drawn. Two
//reasons: the lamp can flash without a picture of the whole car per flash, and
//once night falls and the cars are darkened, what is lit can be left alone.
//
//The lamp is painted where it stands on the car, so its own middle-of-the-
//vehicle-on-the-ground pivot puts it back exactly where it belongs.

//the base a police car's lamp stands on - this part is just paint, so it stays
//on the car
var LAMP_BASE = [5.1, 7.5, 0.9, 5.1, 6.6, 7.1];

//its two domes, one lit and one dim, turn and turn about
function lampBoxes(blueLit) {
  var l0 = 5.4,
    l1 = 7.2,
    w0 = 1.2,
    w1 = 4.8,
    mid = 3.0,
    z0 = 7.1,
    z1 = 8.0;

  return [
    box(
      l0,
      l1,
      w0,
      mid,
      z0,
      z1,
      blueLit ? lighter(LAMP_BLUE, 0.3) : darker(LAMP_BLUE, 0.55),
    ),
    box(
      l0,
      l1,
      mid,
      w1,
      z0,
      z1,
      blueLit ? darker(LAMP_RED, 0.55) : lighter(LAMP_RED, 0.3),
    ),
  ];
}

//a fire engine's two lamps over its windscreen, one lit and one dim
function fireLamps(leftLit) {
  var lit = lighter(LAMP_BLUE, 0.3),
    dim = darker(LAMP_BLUE, 0.55);

  return [
    box(0.6, 2.2, 0.6, 2.4, 10.4, 11.4, leftLit ? lit : dim),
    box(0.6, 2.2, 5.1, 6.9, 10.4, 11.4, leftLit ? dim : lit),
  ];
}

//where smoke comes out of a type, as points in its own frame - l, w and z like
//a box's: its tailpipe, low under the back bumper on the right, puffs as it
//drives; its engine smokes when it breaks down - under the bonnet on most, low
//on the front of a lorry's cab, which sits over it, and at the back of a bus
var TYPES = {
  sedan: {
    length: 13,
    width: 6,
    speed: 1,
    weight: 5,
    engine: [1.8, 3, 3.8],
    tailpipe: [13.2, 4.8, 1.0],
    build: sedanBoxes,
  },
  //a cab: always yellow, with the chequer down its sides and a sign on top
  taxi: {
    length: 13,
    width: 6,
    speed: 1,
    weight: 2,
    engine: [1.8, 3, 3.8],
    tailpipe: [13.2, 4.8, 1.0],
    colors: ["yellow"],
    build: function (c) {
      var b = sedanBoxes(c);
      panel(b, 4.6, 8.6, 6, 2.0, 3.6, LIVERY_LIGHT);
      //what the sign stands on; the lit part of it is laid over the car
      b.push(box(5.4, 7.6, 1.6, 4.4, 6.6, 7.0, LIVERY_DARK));
      return b;
    },
    //the sign is always on - one frame, so it never changes
    lamps: function () {
      return [[box(5.4, 7.6, 1.6, 4.4, 7.0, 8.0, SIGN)]];
    },
  },
  //a police car: white with black doors and a lamp on the roof - half as
  //many as anything else this rare
  police: {
    length: 13,
    width: 6,
    speed: 1.1,
    weight: 0.5,
    engine: [1.8, 3, 3.8],
    tailpipe: [13.2, 4.8, 1.0],
    colors: ["white"],
    build: function (c) {
      var b = sedanBoxes(c);
      //doors, and the pillars between them
      b.push(box(3.4, 9.8, -0.12, 6.12, 1.2, 3.8, LIVERY_DARK));
      b.push(box(3.6, 9.6, 0.38, 5.62, 3.8, 4.3, LIVERY_DARK));
      b.push(
        box(
          LAMP_BASE[0],
          LAMP_BASE[1],
          LAMP_BASE[2],
          LAMP_BASE[3],
          LAMP_BASE[4],
          LAMP_BASE[5],
          LIVERY_DARK,
        ),
      );
      return b;
    },
    //blue, then red, and round again
    lamps: function () {
      return [lampBoxes(true), lampBoxes(false)];
    },
    //and the light each flash throws round it at night
    glows: [LAMP_BLUE, LAMP_RED],
  },
  hatchback: {
    length: 11,
    width: 6,
    speed: 1,
    weight: 4,
    engine: [1.6, 3, 3.8],
    tailpipe: [11.2, 4.8, 1.0],
    build: function (c) {
      var b = [];
      wheels(b, 11, 6, [2.3, 8.8], 1.2);
      b.push(box(0, 11, 0, 6, 1.2, 3.8, c));
      b.push(box(-0.2, 0, 0.3, 5.7, 1.2, 2.2, BUMPER));
      b.push(box(11, 11.2, 0.3, 5.7, 1.2, 2.2, BUMPER));
      lights(b, 11, 6, 2.4, 3.3, 0.4, 1.3);
      b.push(box(3.2, 10.6, 0.5, 5.5, 3.8, 6.8, c));
      windows(b, 3.2, 10.6, 0.5, 5.5, 4.2, 6.3, 0.6, [
        [3.8, 6.6],
        [7.1, 10.0],
      ]);
      return b;
    },
  },
  pickup: {
    length: 14,
    width: 6,
    speed: 0.95,
    weight: 3,
    engine: [1.8, 3, 4.0],
    tailpipe: [14.2, 4.8, 1.2],
    build: function (c) {
      var b = [];
      wheels(b, 14, 6, [2.7, 11.3], 1.4);
      b.push(box(0, 14, 0, 6, 1.4, 4.0, c));
      b.push(box(-0.2, 0, 0.3, 5.7, 1.4, 2.4, BUMPER));
      b.push(box(14, 14.2, 0.3, 5.7, 1.4, 2.4, BUMPER));
      lights(b, 14, 6, 2.6, 3.5, 0.4, 1.3);
      //cab
      b.push(box(3.6, 7.8, 0.4, 5.6, 4.0, 7.2, c));
      windows(b, 3.6, 7.8, 0.4, 5.6, 4.5, 6.6, 0.6, [[4.1, 7.2]]);
      //the bed: open at the top, a floor and low walls
      b.push(box(8.2, 14, 0, 0.6, 4.0, 5.2, c));
      b.push(box(8.2, 14, 5.4, 6, 4.0, 5.2, c));
      b.push(box(13.4, 14, 0, 6, 4.0, 5.2, c));
      b.push(box(8.2, 13.4, 0.6, 5.4, 3.6, 4.0, darker(c, 0.35)));
      return b;
    },
  },
  //a van in any colour - or white, with a firm's emblem on its sides
  van: {
    length: 13,
    width: 6.5,
    speed: 0.9,
    weight: 3,
    engine: [1.2, 3.25, 4.2],
    tailpipe: [13.2, 5.3, 1.1],
    colors: Object.keys(COLORS).concat(BRAND_NAMES),
    build: function (c, key) {
      var b = [],
        firm = BRANDS[key] !== undefined;

      if (firm) c = COLORS.white;
      wheels(b, 13, 6.5, [2.4, 10.6], 1.3);
      b.push(box(0, 2.4, 0, 6.5, 1.3, 4.2, c));
      b.push(box(2.4, 13, 0, 6.5, 1.3, 8.6, c));
      b.push(box(-0.2, 0, 0.3, 6.2, 1.3, 2.3, BUMPER));
      b.push(box(13, 13.2, 0.3, 6.2, 1.3, 2.3, BUMPER));
      lights(b, 13, 6.5, 2.6, 3.5, 0.4, 1.3);
      b.push(box(2.25, 2.4, 0.6, 5.9, 5.2, 7.8, GLASS));
      b.push(box(2.9, 5.2, -0.15, 6.65, 5.2, 7.6, GLASS));
      if (firm) livery(b, key, 5.6, 2.6, 7, 5, 6.5);
      return b;
    },
  },
  //a box truck in any colour - or in a firm's, its emblem along the box
  truck: {
    length: 21,
    width: 7,
    speed: 0.75,
    weight: 2,
    engine: [0, 3.5, 3.2],
    tailpipe: [21.2, 5.8, 1.2],
    colors: Object.keys(COLORS).concat(BRAND_NAMES),
    build: function (c, key) {
      var b = [];
      wheels(b, 21, 7, [2.8, 14.6, 17.8], 1.5);
      //cab
      b.push(box(0, 5.6, 0, 7, 1.5, 9.4, c));
      b.push(box(-0.2, 0, 0.3, 6.7, 1.5, 2.8, BUMPER));
      b.push(box(-0.15, 0, 0.8, 6.2, 5.4, 8.4, GLASS));
      b.push(box(1.0, 4.4, -0.15, 7.15, 5.4, 8.2, GLASS));
      b.push(box(-0.2, 0, 0.4, 1.6, 3.2, 4.2, HEADLIGHT));
      b.push(box(-0.2, 0, 5.4, 6.6, 3.2, 4.2, HEADLIGHT));
      //cargo box
      b.push(box(6.0, 21, 0, 7, 2.2, 11.6, CARGO));
      b.push(box(6.0, 21, -0.1, 7.1, 9.6, 10.6, c));
      b.push(box(5.6, 6.0, 1.0, 6.0, 1.5, 7.0, CHASSIS));
      b.push(box(21, 21.2, 0.4, 1.6, 2.4, 3.4, TAILLIGHT));
      b.push(box(21, 21.2, 5.4, 6.6, 2.4, 3.4, TAILLIGHT));
      if (BRANDS[key] !== undefined) livery(b, key, 7, 3, 13, 6, 7);
      return b;
    },
  },
  //a fire engine: red, a white band down its sides, the lockers' shutters,
  //blue lamps on the cab and the ladder along its roof - a fire station's
  //(shared/gen/civic firehouse), out on the streets only when called out
  //(onCall; client/responders)
  firetruck: {
    length: 24,
    width: 7.5,
    speed: 0.8,
    weight: 0,
    onCall: true,
    engine: [0, 3.75, 3.4],
    tailpipe: [6.4, 7, 1.2],
    colors: ["red"],
    build: function (c) {
      var b = [],
        shutter = [206, 208, 212],
        white = LIVERY_LIGHT,
        l;
      wheels(b, 24, 7.5, [3.6, 17.6, 20.6], 1.6);
      //the crew cab, glazed front and sides, a bumper across its foot
      b.push(box(0, 7, 0, 7.5, 1.6, 10.4, c));
      b.push(box(-0.3, 0, 0.2, 7.3, 1.6, 3.2, white));
      b.push(box(-0.15, 0, 0.7, 6.8, 5.8, 9.2, GLASS));
      b.push(box(0.8, 6.2, -0.15, 7.65, 6, 9, GLASS));
      b.push(box(-0.2, 0, 0.4, 1.8, 3.6, 4.8, HEADLIGHT));
      b.push(box(-0.2, 0, 5.7, 7.1, 3.6, 4.8, HEADLIGHT));
      //its lamps, a blue one each side over the windscreen
      b.push(box(0.6, 2.2, 0.6, 2.4, 10.4, 11.4, LAMP_BLUE));
      b.push(box(0.6, 2.2, 5.1, 6.9, 10.4, 11.4, LAMP_BLUE));
      //the body: lockers down both sides behind shutters, the white band
      //under them
      b.push(box(7, 24, 0, 7.5, 1.6, 10, c));
      for (l = 7.8; l + 4 <= 23.6; l += 5.2)
        b.push(box(l, l + 4.2, -0.15, 7.65, 4.8, 8.8, shutter));
      b.push(box(0, 24, -0.2, 7.7, 3.2, 4.2, white));
      b.push(box(24, 24.2, 0.4, 1.6, 2.4, 3.6, TAILLIGHT));
      b.push(box(24, 24.2, 5.9, 7.1, 2.4, 3.6, TAILLIGHT));
      //the ladder on the roof, from over the cab to the back: its two
      //rails and the rungs between them
      b.push(box(8, 9, 2.2, 5.3, 10, 11, CHASSIS));
      b.push(box(20, 21, 2.2, 5.3, 10, 11, CHASSIS));
      b.push(box(1, 24, 1.8, 2.6, 11, 12, white));
      b.push(box(1, 24, 4.9, 5.7, 11, 12, white));
      for (l = 2; l < 24; l += 2)
        b.push(box(l, l + 0.6, 2.6, 4.9, 11.2, 11.8, BUMPER));
      return b;
    },
    //called out: its two lamps flashing, one side then the other, over the
    //ones painted on it - and blue all round at night
    lamps: function () {
      return [fireLamps(true), fireLamps(false)];
    },
    glows: [LAMP_BLUE, LAMP_BLUE],
  },
  //a tipper lorry, come to a building site with a load of gravel
  lorry: {
    length: 17,
    width: 7,
    speed: 0.75,
    weight: 1,
    engine: [0, 3.5, 3.2],
    tailpipe: [5.2, 6.2, 1.2],
    colors: ["orange", "yellow", "white", "red"],
    build: function (c) {
      var b = [],
        bed = darker(c, 0.18);
      wheels(b, 17, 7, [2.8, 11.6, 14.6], 1.6);
      //cab
      b.push(box(0, 5, 0, 7, 1.6, 9.4, c));
      b.push(box(-0.2, 0, 0.3, 6.7, 1.6, 2.9, BUMPER));
      b.push(box(-0.15, 0, 0.8, 6.2, 5.4, 8.4, GLASS));
      b.push(box(0.8, 4.2, -0.15, 7.15, 5.4, 8.2, GLASS));
      b.push(box(-0.2, 0, 0.4, 1.6, 3.2, 4.2, HEADLIGHT));
      b.push(box(-0.2, 0, 5.4, 6.6, 3.2, 4.2, HEADLIGHT));
      b.push(box(5, 5.6, 1, 6, 1.6, 6, CHASSIS));
      //the tipping body: its floor, sides and tailgate, a tall headboard
      //over the back of the cab - and the gravel heaped in it
      b.push(box(5.6, 17, 0, 7, 3.4, 4.4, bed));
      b.push(box(5.6, 17, 0, 0.6, 4.4, 9, bed));
      b.push(box(5.6, 17, 6.4, 7, 4.4, 9, bed));
      b.push(box(16.4, 17, 0, 7, 4.4, 9, bed));
      b.push(box(5.6, 6.2, 0, 7, 4.4, 10.4, bed));
      b.push(box(6.2, 16.4, 0.6, 6.4, 4.4, 8.4, GRAVEL));
      b.push(box(7.4, 15, 1.4, 5.6, 8.4, 9.4, lighter(GRAVEL, 0.08)));
      b.push(box(9, 13.2, 2.4, 4.6, 9.4, 10, lighter(GRAVEL, 0.15)));
      b.push(box(17, 17.2, 0.4, 1.6, 2.4, 3.4, TAILLIGHT));
      b.push(box(17, 17.2, 5.4, 6.6, 2.4, 3.4, TAILLIGHT));
      return b;
    },
  },
  //a digger on its tracks, its arm out over the front and down to the
  //ground: a building site's, never out on the roads (street: false)
  excavator: {
    length: 11,
    width: 8,
    speed: 0.3,
    weight: 0,
    street: false,
    engine: [8, 2, 7],
    tailpipe: [9.2, 1.2, 9],
    colors: ["yellow"],
    build: function (c) {
      var b = [],
        dark = darker(c, 0.25);
      b.push(box(0, 11, 0, 2.5, 0, 2.5, TYRE));
      b.push(box(0, 11, 5.5, 8, 0, 2.5, TYRE));
      b.push(box(1, 10, 0.5, 7.5, 2.5, 5, c));
      //the counterweight at the back, the engine beside the cab
      b.push(box(7.5, 10.5, 0.5, 7.5, 5, 7.5, dark));
      b.push(box(5, 7.5, 0.5, 4, 5, 7, c));
      b.push(box(9, 9.5, 1, 1.5, 7.5, 9.5, CHASSIS));
      //the cab, glazed all round
      b.push(box(1, 5, 4, 7.5, 5, 10, c));
      b.push(box(0.85, 5.15, 4.3, 7.2, 7, 9.5, GLASS));
      b.push(box(1.3, 4.7, 3.85, 7.65, 7, 9.5, GLASS));
      //the boom up and out over the front, the stick down, the bucket
      b.push(box(-1, 4, 1.4, 3.4, 8, 10, c));
      b.push(box(-5, -1, 1.4, 3.4, 4, 10, c));
      b.push(box(-7.5, -4, 1, 3.8, 0, 4, BUCKET));
      return b;
    },
  },
  //a bulldozer on its tracks, its blade down in front of it and a ripper
  //at the back: what clears the ground of its trees and stones
  //(client/clearworks), never out on the roads either
  bulldozer: {
    length: 12,
    width: 8,
    speed: 0.25,
    weight: 0,
    street: false,
    engine: [4.5, 2.6, 9],
    tailpipe: [4.5, 2.6, 9],
    colors: ["yellow"],
    build: function (c) {
      var b = [],
        dark = darker(c, 0.25),
        steel = darker(c, 0.12);
      //the tracks, the frame between them, the mudguards over them
      b.push(box(1.2, 11.8, 0, 2.2, 0, 2.8, TYRE));
      b.push(box(1.2, 11.8, 5.8, 8, 0, 2.8, TYRE));
      b.push(box(2, 11.4, 2.2, 5.8, 1.2, 3.2, CHASSIS));
      b.push(box(1.4, 11.6, -0.1, 2.3, 2.8, 3.3, c));
      b.push(box(1.4, 11.6, 5.7, 8.1, 2.8, 3.3, c));
      //the engine under its hood in front, its grille and its stack
      b.push(box(2.4, 7.6, 1.6, 6.4, 3.3, 6.4, c));
      b.push(box(2.25, 2.4, 2.2, 5.8, 3.6, 6.0, CHASSIS));
      b.push(box(4.2, 4.9, 2.3, 3.0, 6.4, 9.0, CHASSIS));
      //the cab behind it, glazed all round, and its roof
      b.push(box(7.6, 11.4, 1.2, 6.8, 3.3, 6.2, c));
      b.push(box(7.8, 11.2, 1.4, 6.6, 6.2, 9.8, c));
      windows(b, 7.8, 11.2, 1.4, 6.6, 6.6, 9.3, 0.5, [[8.3, 10.7]]);
      b.push(box(7.5, 11.5, 1.1, 6.9, 9.8, 10.4, dark));
      //the arms the blade is pushed by, along the outside of the tracks,
      //and the rams that lift it
      b.push(box(0, 6.4, -0.7, -0.1, 1, 2.4, dark));
      b.push(box(0, 6.4, 8.1, 8.7, 1, 2.4, dark));
      b.push(box(0, 2.6, 2, 2.6, 3, 4.8, BUMPER));
      b.push(box(0, 2.6, 5.4, 6, 3, 4.8, BUMPER));
      //the blade, wider than the tracks, its edge of steel along the ground
      b.push(box(-1.3, 0, -0.9, 8.9, 0.5, 5, steel));
      b.push(box(-1, 0.2, -0.9, 8.9, 5, 5.6, c));
      b.push(box(-1.5, -0.1, -0.9, 8.9, 0, 0.6, BUCKET));
      //and the ripper, its tooth down behind
      b.push(box(11.4, 12.4, 2.2, 5.8, 2.6, 3.6, dark));
      b.push(box(12, 12.8, 3.4, 4.6, 0.4, 3.6, BUCKET));
      return b;
    },
  },
  bus: {
    length: 25,
    width: 7.5,
    speed: 0.7,
    weight: 1,
    engine: [25.2, 3.75, 4.2],
    tailpipe: [25.2, 6.3, 1.2],
    build: function (c) {
      var b = [],
        panes = [],
        l;
      wheels(b, 25, 7.5, [4.0, 19.5], 1.5);
      b.push(box(0, 25, 0, 7.5, 1.5, 11.4, c));
      //roof, a shade lighter
      b.push(box(0.6, 24.4, 0.6, 6.9, 11.4, 12.0, lighter(c, 0.45)));
      b.push(box(-0.2, 0, 0.3, 7.2, 1.5, 3.0, BUMPER));
      b.push(box(25, 25.2, 0.3, 7.2, 1.5, 3.0, BUMPER));
      lights(b, 25, 7.5, 3.2, 4.2, 0.4, 1.4);
      //a band of windows down each side, a big one front and back
      for (l = 1.4; l + 2.4 <= 24.2; l += 3.1) panes.push([l, l + 2.4]);
      windows(b, 0, 25, 0, 7.5, 5.6, 9.8, 0.5, panes);
      //a stripe under them
      b.push(box(0.2, 24.8, -0.1, 7.6, 4.0, 4.8, lighter(c, 0.7)));
      return b;
    },
  },
};

//the eight ways a vehicle drives, and where its own frame lies in the world:
//along x or y, and the four ways half way between - those turned by an
//angle, anticlockwise from +x seen from above (+y is a quarter turn round)
var DIRECTIONS = {
  "x+": { alongX: true, forward: true },
  "x-": { alongX: true, forward: false },
  "y+": { alongX: false, forward: true },
  "y-": { alongX: false, forward: false },
  "x+y+": { angle: Math.PI / 4 },
  "x-y+": { angle: (3 * Math.PI) / 4 },
  "x-y-": { angle: (-3 * Math.PI) / 4 },
  "x+y-": { angle: -Math.PI / 4 },
};

/**
 * The boxes in world axes, for a vehicle of this length and width going that
 * way with its middle at the origin. Its front is at the end it is going to;
 * its left side is to the left of the way it is going.
 *
 * Going one of the ways half way between x and y, a box is no longer square
 * to the world: the boxes are given in the vehicle's own frame - f forward
 * from its middle, s to its left, in x and y - and the array carries the
 * angle that frame is turned by (rot), for cast and measure to turn the
 * world into it.
 */
function place(boxes, length, width, dir) {
  if (dir.angle !== undefined) {
    var turned = boxes.map(function (b) {
      return {
        x0: length / 2 - b.l1,
        x1: length / 2 - b.l0,
        y0: width / 2 - b.w1,
        y1: width / 2 - b.w0,
        z0: b.z0,
        z1: b.z1,
        color: b.color,
      };
    });

    turned.rot = dir.angle;

    return turned;
  }

  return boxes.map(function (b) {
    //along the way it goes, front first
    var a0 = dir.forward ? length / 2 - b.l1 : b.l0 - length / 2,
      a1 = dir.forward ? length / 2 - b.l0 : b.l1 - length / 2,
      //across: left of +x is +y, left of +y is -x
      c0,
      c1;

    if (dir.alongX !== dir.forward) {
      c0 = b.w0 - width / 2;
      c1 = b.w1 - width / 2;
    } else {
      c0 = width / 2 - b.w1;
      c1 = width / 2 - b.w0;
    }

    return dir.alongX
      ? { x0: a0, x1: a1, y0: c0, y1: c1, z0: b.z0, z1: b.z1, color: b.color }
      : { x0: c0, x1: c1, y0: a0, y1: a1, z0: b.z0, z1: b.z1, color: b.color };
  });
}

//a tile is this many units along the ground, and a step up of the land this
//many pixels on the screen
var TILE = 32,
  STEP = 8;

/**
 * Where a point in the vehicle's own frame is when it goes that way: off its
 * middle on the ground, [x, z, y] - along the ground in tiles, up in steps of
 * the land, the way a building gives where its chimney smokes.
 */
function placePoint(p, length, width, dir) {
  var placed = place(
      [box(p[0], p[0], p[1], p[1], p[2], p[2])],
      length,
      width,
      dir,
    ),
    b = placed[0],
    x = b.x0,
    y = b.y0;

  if (placed.rot !== undefined) {
    var c = Math.cos(placed.rot),
      s = Math.sin(placed.rot);

    x = b.x0 * c - b.y0 * s;
    y = b.x0 * s + b.y0 * c;
  }

  return [round(x / TILE), round(b.z0 / STEP), round(y / TILE)];
}

function round(v) {
  //no "-0" in the data
  return Math.round(v * 1000) / 1000 || 0;
}

//where a point in the world lands on the screen, the origin at 0, 0
function project(x, y, z) {
  if (view === "top") return [x * TOP, -y * TOP];

  return [x - y, -(x + y) / 2 - z];
}

//how the vehicles are seen: as the game sees them, "iso", or from straight
//above, "top", for the map - two pixels a unit, +x to the right and +y up,
//every picture the same square round the vehicle's middle (topFrame)
var view = "iso",
  TOP = 2,
  topSquare = null,
  //the square seen from above of whatever else is painted the way a vehicle
  //is (paintPlaced), while it is painted
  topOther = null;

function setView(v) {
  view = v === "top" ? "top" : "iso";
}

/**
 * How big every picture of a vehicle from straight above is - a square, big
 * enough for the longest of them whichever way it drives - and where its
 * middle is in it.
 */
export function topFrame() {
  if (topSquare !== null) return topSquare;

  var far = 0;

  Object.keys(TYPES).forEach(function (type) {
    var t = TYPES[type],
      color = (t.colors || Object.keys(COLORS))[0],
      boxes = t
        .build(colorOf(color), color)
        .concat(t.lamps !== undefined ? [].concat.apply([], t.lamps()) : []);

    place(boxes, t.length, t.width, DIRECTIONS["x+"]).forEach(function (b) {
      [b.x0, b.x1].forEach(function (x) {
        [b.y0, b.y1].forEach(function (y) {
          far = Math.max(far, Math.sqrt(x * x + y * y));
        });
      });
    });
  });

  var half = (Math.ceil(far) + 1) * TOP;

  return (topSquare = { w: 2 * half, h: 2 * half, pivotX: half, pivotY: half });
}

/**
 * cast from straight above: the highest box at that point of the picture -
 * of two as high, the first.
 */
function castDown(boxes, sx, sy) {
  var x = sx / TOP,
    y = -sy / TOP,
    turned = boxes.rot !== undefined,
    c = turned ? Math.cos(boxes.rot) : 1,
    s = turned ? Math.sin(boxes.rot) : 0,
    //the point in the vehicle's own frame (see castTurned)
    f = turned ? x * c + y * s : x,
    w = turned ? -x * s + y * c : y,
    hit = null,
    top = -Infinity;

  for (var i = 0; i < boxes.length; i++) {
    var b = boxes[i];

    if (f < b.x0 || f > b.x1 || w < b.y0 || w > b.y1 || b.z1 <= top) continue;

    hit = b;
    top = b.z1;
  }

  hitColor = hit === null ? null : hit.color;
  hitNormal = [0, 0, 1];
  hitZ = hit === null ? 0 : top;

  return hit === null ? null : shade(hit.color, 2);
}

//a face looking up is lit the most, one looking down and to the left (-x)
//less, down and to the right (-y) the least
function shade(color, face) {
  if (face === 2) return lighter(color, 0.22);
  else if (face === 0) return darker(color, 0.1);
  else return darker(color, 0.3);
}

/**
 * The first box a ray through that point on the screen hits, with the face it
 * goes in through. The ray comes from in front, above, and goes along
 * (1, 1, -1), which is what every point that lands on the same pixel lies on.
 */
function cast(boxes, sx, sy) {
  if (view === "top") return castDown(boxes, sx, sy);
  if (boxes.rot !== undefined) return castTurned(boxes, sx, sy);

  //a point on the ray, well in front of everything
  var y = -100,
    x = y + sx,
    z = -(x + y) / 2 - sy,
    best = Infinity,
    hit = null,
    face = -1,
    i,
    b,
    tx0,
    tx1,
    ty0,
    ty1,
    tz0,
    tz1,
    tin,
    tout,
    f;

  for (i = 0; i < boxes.length; i++) {
    b = boxes[i];
    tx0 = b.x0 - x;
    tx1 = b.x1 - x;
    ty0 = b.y0 - y;
    ty1 = b.y1 - y;
    //z goes down along the ray
    tz0 = z - b.z1;
    tz1 = z - b.z0;

    tin = tx0;
    f = 0;
    if (ty0 > tin) {
      tin = ty0;
      f = 1;
    }
    if (tz0 > tin) {
      tin = tz0;
      f = 2;
    }
    tout = Math.min(tx1, ty1, tz1);

    if (tin < tout && tin < best) {
      best = tin;
      hit = b;
      face = f;
    }
  }

  hitColor = hit === null ? null : hit.color;
  hitNormal = face === 0 ? [-1, 0, 0] : face === 1 ? [0, -1, 0] : [0, 0, 1];
  hitZ = hit === null ? 0 : z - best;

  return hit === null ? null : shade(hit.color, face);
}

//what the last ray cast hit: its colour, and which way the face it went in
//through looks in the world
var hitColor = null,
  hitNormal = [0, 0, 1],
  hitZ = 0;

/**
 * The entry and exit of a ray along one axis of a box: the ray at o going d
 * along it, the box from b0 to b1. [tin, tout], or null when it never goes
 * between them.
 */
function slab(o, d, b0, b1) {
  if (Math.abs(d) < 1e-9)
    return o >= b0 && o <= b1 ? [-Infinity, Infinity] : null;

  var t0 = (b0 - o) / d,
    t1 = (b1 - o) / d;

  return t0 < t1 ? [t0, t1] : [t1, t0];
}

/**
 * cast, for boxes given in a vehicle's own frame turned by boxes.rot (see
 * place): the ray is turned into that frame instead, and the face it goes in
 * through turned back out to see which way it looks.
 */
function castTurned(boxes, sx, sy) {
  var y = -100,
    x = y + sx,
    z = -(x + y) / 2 - sy,
    c = Math.cos(boxes.rot),
    s = Math.sin(boxes.rot),
    //the point and the ray's way, (1, 1, -1), in the vehicle's frame
    of = x * c + y * s,
    os = -x * s + y * c,
    df = c + s,
    ds = c - s,
    best = Infinity,
    hit = null,
    axis = -1,
    i,
    b,
    f,
    w,
    tin,
    tout,
    a;

  for (i = 0; i < boxes.length; i++) {
    b = boxes[i];
    f = slab(of, df, b.x0, b.x1);
    if (f === null) continue;
    w = slab(os, ds, b.y0, b.y1);
    if (w === null) continue;

    tin = f[0];
    a = 0;
    if (w[0] > tin) {
      tin = w[0];
      a = 1;
    }
    //down the ray z falls, so the top is gone into first
    if (z - b.z1 > tin) {
      tin = z - b.z1;
      a = 2;
    }
    tout = Math.min(f[1], w[1], z - b.z0);

    if (tin < tout && tin < best) {
      best = tin;
      hit = b;
      axis = a;
    }
  }

  var normal;

  if (axis === 0) normal = df > 0 ? [-c, -s, 0] : [c, s, 0];
  else if (axis === 1) normal = ds > 0 ? [s, -c, 0] : [-s, c, 0];
  else normal = [0, 0, 1];

  hitColor = hit === null ? null : hit.color;
  hitNormal = normal;
  hitZ = hit === null ? 0 : z - best;

  return hit === null ? null : shadeNormal(hit.color, normal);
}

/**
 * shade, for a face that looks any way along the ground: as dark as a face
 * looking -x is for as much as it looks that way, and as one looking -y for
 * as much as it looks that way.
 */
function shadeNormal(color, n) {
  if (n[2] > 0.5) return shade(color, 2);

  var k =
    (n[0] < 0 ? n[0] * n[0] * 0.1 : 0) + (n[1] < 0 ? n[1] * n[1] * 0.3 : 0);

  return darker(color, k);
}

/**
 * @param boxes {object[]}
 * @param [lit] {boolean} true for something that gives off light: no darkened
 *        edge round it, which would only dirty a lamp of three pixels
 */
/**
 * Where on the screen the boxes are, as a picture of them would be cut: its
 * top left corner off the origin, and its size - without painting it.
 */
function measure(boxes) {
  if (view === "top") {
    var f = topOther || topFrame();

    return { x: -f.pivotX, y: -f.pivotY, w: f.w, h: f.h };
  }

  var minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity,
    turned = boxes.rot !== undefined,
    c = turned ? Math.cos(boxes.rot) : 1,
    s = turned ? Math.sin(boxes.rot) : 0,
    corners,
    p;

  boxes.forEach(function (b) {
    corners = [
      [b.x0, b.y0, b.z0],
      [b.x1, b.y0, b.z0],
      [b.x0, b.y1, b.z0],
      [b.x1, b.y1, b.z0],
      [b.x0, b.y0, b.z1],
      [b.x1, b.y0, b.z1],
      [b.x0, b.y1, b.z1],
      [b.x1, b.y1, b.z1],
    ];

    corners.forEach(function (k) {
      p = turned
        ? project(k[0] * c - k[1] * s, k[0] * s + k[1] * c, k[2])
        : project(k[0], k[1], k[2]);
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    });
  });

  minX = Math.floor(minX);
  minY = Math.floor(minY);

  return {
    x: minX,
    y: minY,
    w: Math.ceil(maxX) - minX,
    h: Math.ceil(maxY) - minY,
  };
}

//a ray a pixel of the grid it is painted on (shared/gen/scale): at half
//scale a ray every two of the full picture's, its edge darkened a pixel of
//that wide
function render(boxes, lit) {
  var at = measure(boxes),
    minX = at.x,
    minY = at.y,
    w = Scale.sizeX(at.w),
    h = Scale.sizeY(at.h),
    pixels = [],
    color,
    i,
    j;

  for (j = 0; j < h; j++) {
    for (i = 0; i < w; i++) {
      color = cast(boxes, minX + Scale.atX(i), minY + Scale.atY(j));
      pixels.push(color);
    }
  }

  if (lit !== true) outline(pixels, w, h);

  return { w: w, h: h, pixels: pixels, pivotX: -minX, pivotY: -minY };
}

/**
 * To be lit as it is drawn (shared/gen/looks DEFERRED): every pixel in the
 * colour a top of it is in the sun - its edge darkened, as render darkens
 * it - which way the face the ray went in through looks, and how high it
 * is.
 */
function renderDeferred(boxes) {
  var at = measure(boxes),
    w = Scale.sizeX(at.w),
    h = Scale.sizeY(at.h),
    colors = [],
    faces = [],
    zs = [],
    i,
    j;

  for (j = 0; j < h; j++)
    for (i = 0; i < w; i++) {
      var c = cast(boxes, at.x + Scale.atX(i), at.y + Scale.atY(j));

      colors.push(c === null ? null : shade(hitColor, 2));
      faces.push(hitNormal);
      zs.push(hitZ);
    }

  var out = Looks.blank(w, h, Looks.DEFERRED);

  //its edge darkened, as when it is lit (outline)
  outline(colors, w, h);
  colors.forEach(function (c, n) {
    if (c === null) return;

    var x = n % w,
      y = (n / w) | 0;

    Looks.put(out, w, 0, x, y, c);
    Looks.put(out, w, 1, x, y, Looks.normal(faces[n]));
    Looks.put(out, w, Looks.DEFERRED_HEIGHT, x, y, Looks.height1(zs[n]));
  });

  return out;
}

//darkens the pixels along the edge of the picture a little, so a vehicle
//stands out against a road of about its own darkness - all but the top
//edge, which the light falls on
function outline(pixels, w, h) {
  var edge = [],
    i,
    j,
    k;

  function empty(i, j) {
    return i < 0 || j < 0 || i >= w || j >= h || pixels[j * w + i] === null;
  }

  for (j = 0; j < h; j++) {
    for (i = 0; i < w; i++) {
      k = j * w + i;
      if (
        pixels[k] !== null &&
        !empty(i, j - 1) &&
        (empty(i - 1, j) || empty(i + 1, j) || empty(i, j + 1))
      )
        edge.push(k);
    }
  }

  edge.forEach(function (k) {
    pixels[k] = darker(pixels[k], 0.3);
  });
}

/**
 * Paints every vehicle.
 *
 * @returns {{images: Object, types: Object}} images, every picture by its
 *          sprite name, each with the pivot it is drawn by - the middle of the
 *          vehicle, on the ground; types, every body type by name, with how
 *          fast it drives next to a car (1) and how often it turns up next to
 *          the others, and for each colour and each way it drives (x+, x-, y+,
 *          y-, x+y+...) the name of its picture, its pivot and where smoke comes out:
 *          engine and tailpipe, each [x, z, y] off its middle - along x, up
 *          and along y, in tiles and steps of the land, like a building's
 *          smokeSource. The tailpipe puffs as it drives, the engine smokes
 *          when it breaks down. lamps, for a type with anything lit on it,
 *          the pictures laid over it, one set per flash.
 */
export function generate() {
  var images = {};

  return {
    images: images,
    types: walk(function (name, boxes, lit) {
      var rendered = render(boxes, lit);

      images[name] = toImage(rendered);

      return { pivotX: rendered.pivotX, pivotY: rendered.pivotY };
    }),
  };
}

/**
 * What generate paints, without painting it: every picture's size, and the
 * body types as generate gives them.
 *
 * @returns {{sizes: Object, types: Object}} sizes, {w, h} by picture name
 */
export function describe() {
  var sizes = {};

  return {
    sizes: sizes,
    types: walk(function (name, boxes) {
      var at = measure(boxes);

      sizes[name] = { w: at.w, h: at.h };

      return { pivotX: -at.x, pivotY: -at.y };
    }),
  };
}

/**
 * Goes through every picture there is, handing see(name, boxes, lit) the
 * boxes of each placed the way it drives, and puts together the body types
 * out of what see says the pivot of each is.
 */
function walk(see) {
  var types = {};

  function picture(name, boxes, lit) {
    var look = see(name, boxes, lit);

    return { sprite: name, pivotX: look.pivotX, pivotY: look.pivotY };
  }

  Object.keys(TYPES).forEach(function (type) {
    var t = TYPES[type];

    types[type] = {
      speed: t.speed,
      weight: t.weight,
      //how long and how wide it is, in units - a tile is 32
      length: t.length,
      width: t.width,
      colors: {},
    };

    //a machine for building sites - never sent out into the traffic; or
    //out in it only when called out (a fire engine)
    if (t.street === false) types[type].street = false;
    if (t.onCall === true) types[type].onCall = true;

    //most types come in every colour; a cab or a police car has its own
    (t.colors || Object.keys(COLORS)).forEach(function (color) {
      var boxes = t.build(colorOf(color), color);

      types[type].colors[color] = {};

      Object.keys(DIRECTIONS).forEach(function (d) {
        var look = picture(
          "gen/vehicles/" + type + "/" + color + "/" + d,
          place(boxes, t.length, t.width, DIRECTIONS[d]),
        );

        look.engine = placePoint(t.engine, t.length, t.width, DIRECTIONS[d]);
        look.tailpipe = placePoint(
          t.tailpipe,
          t.length,
          t.width,
          DIRECTIONS[d],
        );
        types[type].colors[color][d] = look;
      });
    });

    //the lit bits that are laid over it, one picture per flash
    if (t.lamps !== undefined) {
      types[type].lamps = t.lamps().map(function (phase, i) {
        var at = {};

        Object.keys(DIRECTIONS).forEach(function (d) {
          at[d] = picture(
            "gen/vehicles/" + type + "/lamp" + i + "/" + d,
            place(phase, t.length, t.width, DIRECTIONS[d]),
            true,
          );
        });

        return at;
      });

      //what light each flash throws round the vehicle, if any
      if (t.glows !== undefined) types[type].glows = t.glows;
    }
  });

  return types;
}

/**
 * One picture, by the name generate gives it: "gen/vehicles/sedan/red/x+",
 * or "gen/vehicles/police/lamp1/y-" for a flash of what is lit on it.
 *
 * @returns {{width, height, data}}
 */
export function paint(name, look, v) {
  setView(v);
  try {
    return paintSeen(name, look);
  } finally {
    setView("iso");
  }
}

function paintSeen(name, look) {
  var parts = name.split("/"),
    t = TYPES[parts[2]],
    dir = DIRECTIONS[parts[4]],
    lamp = /^lamp(\d+)$/.exec(parts[3] || "");

  if (parts.length !== 5 || t === undefined || dir === undefined)
    throw new Error("no such vehicle picture: " + name);

  if (lamp !== null) {
    var phase = t.lamps !== undefined ? t.lamps()[+lamp[1]] : undefined;

    if (phase === undefined)
      throw new Error("no such vehicle picture: " + name);

    var picture = toImage(render(place(phase, t.length, t.width, dir), true));

    //a lamp is lit as a top is, and at night shines (client/carman draws it
    //where things look up, and with what shines)
    if (look === "deferred") return Looks.deferred(picture);
    if (look === "night") return Looks.night(picture);

    return picture;
  }

  if (
    colorOf(parts[3]) === undefined ||
    (t.colors || Object.keys(COLORS)).indexOf(parts[3]) === -1
  )
    throw new Error("no such vehicle picture: " + name);

  var boxes = place(
    t.build(colorOf(parts[3]), parts[3]),
    t.length,
    t.width,
    dir,
  );

  //painted for the light to be worked out as it is drawn (shared/gen/looks)
  if (look === "deferred") return renderDeferred(boxes);
  if (look === "night") return renderNight(boxes);

  return toImage(render(boxes));
}

/**
 * For the night (shared/gen/looks): its headlights shining white and its
 * tail lights red, all of it black, and how high every pixel of it is - for
 * the lamps it passes under to light it as they would.
 */
function renderNight(boxes) {
  var at = measure(boxes),
    w = Scale.sizeX(at.w),
    h = Scale.sizeY(at.h),
    out = Looks.blank(w, h, Looks.NIGHT);

  for (var j = 0; j < h; j++)
    for (var i = 0; i < w; i++) {
      if (cast(boxes, at.x + Scale.atX(i), at.y + Scale.atY(j)) === null)
        continue;

      //its lamps are the same with the first lights on and with more, either
      //way; it throws no light of its own on the ground there
      for (var k = 0; k < Looks.NIGHT; k++)
        Looks.put(
          out,
          w,
          k,
          i,
          j,
          k < 4
            ? shines(hitColor)
            : k === Looks.HEIGHT
              ? Looks.height1(hitZ)
              : k === Looks.NIGHT - 1
                ? [255, 255, 255]
                : [0, 0, 0],
        );
    }

  return out;
}

//what a colour of a vehicle shines at night: its headlights and its tail
//lights, nothing else
function shines(c) {
  if (same(c, HEADLIGHT)) return [255, 248, 214];
  if (same(c, TAILLIGHT)) return [255, 36, 24];

  return [0, 0, 0];
}

function same(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function toImage(p) {
  var data = new Uint8ClampedArray(p.w * p.h * 4),
    c,
    k;

  for (var i = 0; i < p.pixels.length; i++) {
    c = p.pixels[i];
    if (c === null) continue;

    k = i * 4;
    data[k] = Math.round(c[0]);
    data[k + 1] = Math.round(c[1]);
    data[k + 2] = Math.round(c[2]);
    data[k + 3] = 255;
  }

  return { width: p.w, height: p.h, data: data };
}

/**
 * Boxes placed the way something goes (place) painted as a vehicle is - for
 * what else is painted like one, the animals (shared/gen/animals): as it
 * looks, or "deferred" or "night", and seen from the side or from above,
 * top the square it is seen in from there (topFrame).
 *
 * @returns {{width, height, data}}
 */
export function paintPlaced(boxes, look, v, top) {
  setView(v);
  topOther = top || null;
  try {
    if (look === "deferred") return renderDeferred(boxes);
    if (look === "night") return renderNight(boxes);

    return toImage(render(boxes));
  } finally {
    setView("iso");
    topOther = null;
  }
}

/**
 * Where on the screen placed boxes are as they are seen from the side:
 * their top left corner off the origin, and their size.
 */
export function measurePlaced(boxes) {
  return measure(boxes);
}

//for whatever else is painted with cars in it: a car park full of them
export { TYPES, COLORS, DIRECTIONS, place };
