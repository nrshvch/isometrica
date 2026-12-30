/**
 * The animals - the farms' cows and sheep, the wild bears - out of boxes, blocky, painted eight
 * ways round as the vehicles are (shared/gen/vehicles paintPlaced), in each
 * of their poses: standing, the two steps of walking, grazing head down.
 * client/herds walks them about their pens.
 * See packages/isometrica/.claude/skills/generators/roads-vehicles-smoke.md (Animals).
 */
import { DIRECTIONS, place, paintPlaced, measurePlaced } from "./vehicles.js";

//a tile is this many units along the ground (shared/gen/vehicles)
var TILE = 32;

function mix(c, to, k) {
  return [
    c[0] + (to[0] - c[0]) * k,
    c[1] + (to[1] - c[1]) * k,
    c[2] + (to[2] - c[2]) * k,
  ];
}

function darker(c, k) {
  return mix(c, [0, 0, 0], k);
}

/**
 * A box in the animal's own frame, as a vehicle's: l along it from its nose
 * (0) back, w across it from its left side, z up from the ground.
 */
function box(l0, l1, w0, w1, z0, z1, color) {
  return { l0: l0, l1: l1, w0: w0, w1: w1, z0: z0, z1: z1, color: color };
}

//the poses: standing, a step with the left fore and right hind leg forward,
//the other step, and grazing with its head down in the grass
export var POSES = ["stand", "step0", "step1", "graze"];

/**
 * Four legs, length l0 (fore) and l1 (hind) along it, at w0 and w1 across,
 * so thick and so high - forward and back a little in a step, the leg
 * going forward lifted off the ground.
 */
function legs(b, pose, fore, hind, w0, w1, thick, high, color) {
  var swing = thick * 0.6;

  [
    [fore, w0, 1],
    [fore, w1, -1],
    [hind, w0, -1],
    [hind, w1, 1],
  ].forEach(function (leg) {
    var d =
        pose === "step0"
          ? -leg[2] * swing
          : pose === "step1"
            ? leg[2] * swing
            : 0,
      lift = d < 0 ? 0.4 : 0;

    b.push(
      box(
        leg[0] + d,
        leg[0] + d + thick,
        leg[1],
        leg[1] + thick,
        lift,
        high,
        color,
      ),
    );
  });
}

/**
 * A cow, Minecraft-blocky: a long body on four legs, a square head with
 * horns, a tail, an udder; black patches on white, or white on brown. Its
 * head lowered into the grass grazing.
 */
function cow(look) {
  return function (pose) {
    var b = [],
      body = look.body,
      patch = look.patch,
      leg = darker(body, 0.2),
      graze = pose === "graze",
      //the head, lowered to the grass grazing: so far forward, so high
      hl = graze ? -0.6 : 0,
      hz = graze ? 0.4 : 3.4;

    legs(b, pose, 2.1, 6.6, 0.2, 1.9, 0.9, 2.5, leg);
    b.push(box(1.6, 8, 0, 3, 2.4, 5, body));
    //patches, on its back and down its sides
    b.push(box(3, 5, -0.1, 3.1, 3.4, 5.1, patch));
    b.push(box(5.8, 7.2, -0.1, 1.4, 2.6, 4.4, patch));
    b.push(box(6.6, 7.7, 1.8, 3.1, 3.8, 5.1, patch));
    b.push(box(5.4, 6.4, 0.8, 2.2, 1.8, 2.4, [226, 150, 150]));
    b.push(box(8, 8.4, 1.3, 1.7, 2.4, 4.6, leg));

    //the neck down to the grass, grazing
    if (graze) b.push(box(0.8, 2.2, 0.7, 2.3, 1.8, 4.2, body));
    b.push(box(hl, hl + 2, 0.5, 2.5, hz, hz + 2.1, look.face));
    b.push(box(hl - 0.3, hl + 0.5, 0.8, 2.2, hz, hz + 1, [226, 150, 150]));
    b.push(box(hl + 1.2, hl + 1.6, 0.1, 0.5, hz + 1.7, hz + 2.6, look.horn));
    b.push(box(hl + 1.2, hl + 1.6, 2.5, 2.9, hz + 1.7, hz + 2.6, look.horn));
    //its eyes
    b.push(box(hl + 0.4, hl + 0.8, 0.4, 0.5, hz + 1.2, hz + 1.6, [30, 26, 26]));
    b.push(box(hl + 0.4, hl + 0.8, 2.5, 2.6, hz + 1.2, hz + 1.6, [30, 26, 26]));

    return b;
  };
}

/**
 * A sheep: a woolly box on short dark legs, a dark face under a cap of
 * wool, its ears out to the sides; head down grazing.
 */
function sheep(look) {
  return function (pose) {
    var b = [],
      wool = look.wool,
      face = look.face,
      graze = pose === "graze",
      hl = graze ? -0.4 : 0,
      hz = graze ? 0.4 : 2.8;

    legs(b, pose, 1.9, 4.3, 0.4, 2.1, 0.7, 1.7, face);
    b.push(box(1.2, 5.6, 0, 3.2, 1.6, 4.4, wool));
    //a rounder back
    b.push(box(1.6, 5.2, 0.4, 2.8, 4.4, 4.9, mix(wool, [255, 255, 255], 0.1)));
    b.push(box(5.6, 5.9, 1.2, 2, 3, 4, wool));

    if (graze) b.push(box(0.6, 1.8, 0.9, 2.3, 1.4, 3.6, wool));
    b.push(box(hl, hl + 1.6, 0.8, 2.4, hz, hz + 1.6, face));
    b.push(box(hl + 0.6, hl + 1.7, 0.7, 2.5, hz + 1.2, hz + 1.9, wool));
    b.push(box(hl + 0.9, hl + 1.3, 0.2, 0.8, hz + 0.9, hz + 1.3, face));
    b.push(box(hl + 0.9, hl + 1.3, 2.4, 3, hz + 0.9, hz + 1.3, face));

    return b;
  };
}

/**
 * A bear: a heavy body on thick legs, a round head with small ears and a
 * paler snout, a hump over the shoulders (a brown bear's); nose down to the
 * ground sniffing, as the others graze.
 */
function bear(look) {
  return function (pose) {
    var b = [],
      fur = look.fur,
      paw = darker(fur, 0.25),
      graze = pose === "graze",
      hl = graze ? -0.4 : 0,
      hz = graze ? 0.6 : 3.2;

    legs(b, pose, 1.8, 6.4, 0.2, 2.2, 1.2, 2.4, paw);
    b.push(box(1.4, 8, 0, 3.4, 2.2, 5, fur));
    b.push(box(1.6, 4.2, 0.3, 3.1, 5, 5.3 + look.hump, fur));
    b.push(box(6.2, 8.4, 0.4, 3, 2.6, 4.8, fur));

    if (graze) b.push(box(0.6, 2, 0.8, 2.6, 1.6, 4, fur));
    b.push(box(hl + 0.6, hl + 2.4, 0.5, 2.9, hz, hz + 2, fur));
    b.push(box(hl - 0.4, hl + 0.8, 1.1, 2.3, hz, hz + 1, look.snout));
    b.push(box(hl - 0.6, hl - 0.3, 1.4, 2, hz + 0.5, hz + 1, [24, 20, 20]));
    b.push(box(hl + 1.6, hl + 2.2, 0.5, 1.1, hz + 2, hz + 2.6, fur));
    b.push(box(hl + 1.6, hl + 2.2, 2.3, 2.9, hz + 2, hz + 2.6, fur));
    //its eyes
    b.push(box(hl + 0.5, hl + 0.8, 0.9, 1.2, hz + 1.2, hz + 1.5, [24, 20, 20]));
    b.push(box(hl + 0.5, hl + 0.8, 2.2, 2.5, hz + 1.2, hz + 1.5, [24, 20, 20]));

    return b;
  };
}

/**
 * The kinds: how long and wide each is, in units (a tile is 32), how fast it
 * walks (tiles a second), the call it makes (client/herds), and its boxes in
 * each pose.
 */
var KINDS = {
  cow: {
    length: 8.4,
    width: 3,
    speed: 0.1,
    call: "moo",
    build: cow({
      body: [238, 234, 226],
      patch: [44, 40, 40],
      face: [238, 234, 226],
      horn: [232, 226, 200],
    }),
  },
  //a brown one with a white face
  brown: {
    length: 8.4,
    width: 3,
    speed: 0.1,
    call: "moo",
    build: cow({
      body: [150, 92, 58],
      patch: [120, 70, 44],
      face: [236, 226, 210],
      horn: [232, 226, 200],
    }),
  },
  sheep: {
    length: 5.9,
    width: 3.2,
    speed: 0.12,
    call: "baa",
    build: sheep({ wool: [242, 238, 226], face: [52, 46, 44] }),
  },
  //now and then, a black one
  black: {
    length: 5.9,
    width: 3.2,
    speed: 0.12,
    call: "baa",
    build: sheep({ wool: [70, 64, 62], face: [40, 36, 36] }),
  },
  //the wild ones (client/herds ranges): a polar bear in the north, a brown
  //bear in the green - silent, no call of their own yet
  polar: {
    length: 8.4,
    width: 3.4,
    speed: 0.13,
    call: null,
    build: bear({ fur: [236, 232, 218], snout: [214, 206, 188], hump: 0 }),
  },
  bear: {
    length: 8.4,
    width: 3.4,
    speed: 0.13,
    call: null,
    build: bear({ fur: [108, 70, 44], snout: [150, 110, 76], hump: 0.6 }),
  },
};

//how big every picture from straight above is: the longest of them, any
//way round, two pixels a unit
var TOP = 2;

export function topFrame() {
  var far = 0;

  Object.keys(KINDS).forEach(function (kind) {
    var k = KINDS[kind];

    POSES.forEach(function (pose) {
      place(k.build(pose), k.length, k.width, DIRECTIONS["x+"]).forEach(
        function (b) {
          [b.x0, b.x1].forEach(function (x) {
            [b.y0, b.y1].forEach(function (y) {
              far = Math.max(far, Math.sqrt(x * x + y * y));
            });
          });
        },
      );
    });
  });

  var half = (Math.ceil(far) + 1) * TOP;

  return { w: 2 * half, h: 2 * half, pivotX: half, pivotY: half };
}

function name(kind, pose, dir) {
  return "gen/animals/" + kind + "/" + pose + "/" + dir;
}

function placed(kind, pose, dir) {
  var k = KINDS[kind];

  return place(k.build(pose), k.length, k.width, DIRECTIONS[dir]);
}

/**
 * What is painted, without painting it: every picture's size, and the kinds
 * - for each, how long, how wide and how fast, its call, and the picture of
 * every pose every way it faces with its pivot (the middle of it, on the
 * ground).
 *
 * @returns {{sizes: Object, kinds: Object}}
 */
export function describe() {
  var sizes = {},
    kinds = {};

  Object.keys(KINDS).forEach(function (kind) {
    var k = KINDS[kind],
      poses = {};

    POSES.forEach(function (pose) {
      poses[pose] = {};

      Object.keys(DIRECTIONS).forEach(function (dir) {
        var at = measurePlaced(placed(kind, pose, dir)),
          n = name(kind, pose, dir);

        sizes[n] = { w: at.w, h: at.h };
        poses[pose][dir] = { sprite: n, pivotX: -at.x, pivotY: -at.y };
      });
    });

    kinds[kind] = {
      length: k.length / TILE,
      width: k.width / TILE,
      speed: k.speed,
      call: k.call,
      poses: poses,
    };
  });

  return { sizes: sizes, kinds: kinds };
}

/**
 * One picture by its name, "gen/animals/cow/graze/x+y-": as it looks, or
 * "deferred" or "night", seen from the side or from above (v "top").
 *
 * @returns {{width, height, data}}
 */
export function paint(n, look, v) {
  var p = n.split("/");

  if (
    p.length !== 5 ||
    KINDS[p[2]] === undefined ||
    POSES.indexOf(p[3]) === -1 ||
    DIRECTIONS[p[4]] === undefined
  )
    throw new Error("no such animal picture: " + n);

  return paintPlaced(
    placed(p[2], p[3], p[4]),
    look,
    v,
    v === "top" ? topFrame() : null,
  );
}

export { KINDS };
