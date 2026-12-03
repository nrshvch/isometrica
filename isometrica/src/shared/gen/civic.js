/**
 * The town's own buildings - a church, a town hall, a fire station, a square
 * - painted whole and cut into tiles.
 * See isometrica/.claude/skills/generators/buildings.md (The town's own).
 */
import * as iso from "./isobox.js";
import {
  box,
  darker,
  TILE,
  STOREY,
  GRASS,
  WOOD,
  METAL,
  CONCRETE,
  GLASSY,
  MATTE,
  LIT,
  made,
  madeOf,
  finishOf,
  vehicle,
  random,
  namesOf,
  tree,
  measureOnTile,
  onTile,
  TURNS,
} from "./blocks.js";
import {
  face,
  windowOn,
  windowsOn,
  windowsAround,
  doorOn,
  walls,
  pitched,
  flatRoof,
  column,
  steps,
  balustrade,
  lawn,
  paved,
  flowers,
  bush,
  cypress,
  site,
  SH,
  PANE,
} from "./houses.js";
import { gable, pyramid } from "./oldtown.js";
import { turned, disc } from "./utilities.js";

var STAINED = [70, 92, 150],
  IRON = [46, 46, 54],
  GOLD = [214, 178, 64],
  CLOCK = [244, 240, 228],
  SLABS = madeOf([196, 190, 176], "slabs"),
  SETTS = madeOf([170, 162, 150], "setts"),
  PATH = madeOf([206, 196, 176], "slabs"),
  CHURCHYARD = madeOf([116, 160, 84], "grass"),
  COPPER = [104, 168, 146],
  POLE = [70, 74, 82],
  LAMP = [252, 238, 180];

//what a lamp glows with after dark, lighting what is round it (shared/gen
//parks lamp)
var GLOWS = Object.assign({}, LIT, { glow: true });

function constant(c) {
  return function () {
    return c;
  };
}

//a lamp on a post
function lamp(b, x, y) {
  b.push(box(x, x + 1, y, y + 1, 1, 10, POLE));
  b.push(box(x - 0.5, x + 1.5, y - 0.5, y + 1.5, 10, 11, LAMP, GLOWS));
  b.push(box(x - 0.5, x + 1.5, y - 0.5, y + 1.5, 11, 11.5, POLE));
}

//a seat 4 long along x at x, y, its back towards +y or -y (back)
function seat(b, x, y, back) {
  b.push(box(x, x + 4, y, y + 2, 2, 3, WOOD));
  b.push(
    box(x, x + 4, back > 0 ? y + 1 : y, back > 0 ? y + 2 : y + 1, 3, 4, WOOD),
  );
  b.push(box(x, x + 1, y, y + 2, 1, 2, METAL));
  b.push(box(x + 3, x + 4, y, y + 2, 1, 2, METAL));
}

//and along y at x, y, its back towards +x or -x
function seatY(b, x, y, back) {
  b.push(box(x, x + 2, y, y + 4, 2, 3, WOOD));
  b.push(
    box(back > 0 ? x + 1 : x, back > 0 ? x + 2 : x + 1, y, y + 4, 3, 4, WOOD),
  );
  b.push(box(x, x + 2, y, y + 1, 1, 2, METAL));
  b.push(box(x, x + 2, y + 3, y + 4, 1, 2, METAL));
}

//a flag on a pole at x, y, in the town's colours
function flagpole(b, x, y, colors) {
  b.push(box(x - 0.8, x + 0.8, y - 0.8, y + 0.8, 1, 1.8, CONCRETE));
  b.push(box(x - 0.25, x + 0.25, y - 0.25, y + 0.25, 1.8, 26, [220, 220, 216]));
  colors.forEach(function (c, i) {
    b.push(
      box(x + 0.25, x + 7, y - 0.1, y + 0.1, 25 - i * 1.5, 26 - i * 1.5, c),
    );
  });
}

/* --- The church ------------------------------------------------------- */

//what a church is built of: whitewashed, or dark red brick with stone dressings
var CHURCHES = {
  white: {
    wall: [238, 234, 222],
    trim: [250, 248, 240],
    door: [92, 62, 44],
  },
  red: {
    wall: madeOf([138, 56, 46], "brick"),
    trim: madeOf([222, 210, 190], "stone"),
    door: [62, 48, 40],
  },
};

var CHURCH_ROOFS = { slate: [84, 88, 102], tiles: [150, 74, 56] };

/**
 * A church on a tile across and two deep, its front to the street at -y.
 */
function church(o, rnd, stage) {
  var W = TILE,
    D = 2 * TILE,
    mid = W / 2,
    P = CHURCHES[o.style],
    roof = CHURCH_ROOFS[o.roof],
    t = { x0: mid - 5, x1: mid + 5, y0: 8, y1: 19 },
    r = { x0: 7, x1: 25, y0: 18, y1: 50 },
    h = 15,
    //its tower half as high again as the old town's, a storey more
    th = 48,
    b = [];

  if (stage)
    return site(
      W,
      D,
      [
        { rect: t, storeys: 4 },
        { rect: r, storeys: 1 },
      ],
      stage,
      rnd,
    );

  lawn(b, 0, W, 0, D, CHURCHYARD);
  paved(b, mid - 2.5, mid + 2.5, 0.3, t.y0, PATH);

  //a low wall along the street, the way in through it
  b.push(box(0.5, mid - 4, 1, 2, 1, 3, P.trim));
  b.push(box(mid + 4, W - 0.5, 1, 2, 1, 3, P.trim));
  [mid - 5, mid + 4].forEach(function (x) {
    b.push(box(x, x + 1, 0.6, 2.4, 1, 4.2, P.trim));
  });

  //gravestones in rows down both sides, a yew or two among them
  [
    [1.5, 5.5],
    [26.5, 30.5],
  ].forEach(function (side) {
    for (var y = 24; y < D - 6; y += 5)
      for (var x = side[0]; x < side[1]; x += 3) {
        if (rnd() < 0.35) continue;

        var grey = [148 + Math.floor(rnd() * 30), 148, 144];

        if (rnd() < 0.3) {
          b.push(box(x, x + 0.5, y, y + 0.5, 1.2, 4.6, grey));
          b.push(box(x - 0.8, x + 1.3, y, y + 0.5, 3.4, 3.9, grey));
        } else b.push(box(x, x + 1.8, y, y + 0.6, 1.2, 3.6, grey));
      }
  });
  cypress(b, 3.5, 13, 14);
  cypress(b, W - 3.5, 13, 14);
  tree(b, mid, D - 5, 3);

  //the nave, buttresses and tall windows down its sides
  b.push(
    box(r.x0 - 0.4, r.x1 + 0.4, r.y0, r.y1 + 0.4, 1, 2, darker(P.wall, 0.2)),
  );
  b.push(box(r.x0, r.x1, r.y0, r.y1, 2, h, P.wall));
  for (var y = r.y0 + 4; y < r.y1 - 3; y += 6)
    ["-x", "+x"].forEach(function (f) {
      b.push(face(r, f, y - 0.6, y + 0.6, 1, h - 3, 0, 1.4, P.trim));
      b.push(face(r, f, y + 1.6, y + 4.2, 5, 12.5, 0, 0.3, STAINED, GLASSY));
      b.push(face(r, f, y + 2.4, y + 3.4, 12.5, 13.8, 0, 0.3, STAINED, GLASSY));
    });
  gable(b, r, h, "y", 1, 1, roof, P.wall, made(o.roof));

  //the apse at the back, round in steps
  [7, 5, 3].forEach(function (w, i) {
    b.push(box(mid - w, mid + w, r.y1, r.y1 + 2 + i * 1.3, 1, h - 3, P.wall));
  });

  //the tower at the front
  b.push(
    box(t.x0 - 0.5, t.x1 + 0.5, t.y0 - 0.5, t.y1, 1, 3, darker(P.wall, 0.15)),
  );
  b.push(box(t.x0, t.x1, t.y0, t.y1, 3, th, P.wall));
  [18, 31].forEach(function (z) {
    b.push(box(t.x0 - 0.3, t.x1 + 0.3, t.y0 - 0.3, t.y1, z, z + 1, P.trim));
  });

  //the door, arched, in its foot, and the step before it
  b.push(face(t, "-y", mid - 2.2, mid + 2.2, 1.2, 9, 0, 0.3, P.door));
  b.push(face(t, "-y", mid - 1.2, mid + 1.2, 9, 10, 0, 0.3, P.door));
  b.push(face(t, "-y", mid - 3, mid + 3, 1, 1.4, 0, 0.8, CONCRETE));
  b.push(face(t, "-y", mid - 0.8, mid + 0.8, 12, 16, 0, 0.3, STAINED, GLASSY));
  b.push(face(t, "-y", mid - 0.8, mid + 0.8, 23, 28, 0, 0.3, STAINED, GLASSY));
  //the clock
  b.push(face(t, "-y", mid - 2, mid + 2, 35.5, 39.5, 0, 0.3, CLOCK));
  b.push(face(t, "-y", mid - 0.25, mid + 0.25, 37.4, 39, 0, 0.4, IRON));

  //the belfry: an opening on every side
  [
    ["-y", t.x0, t.x1],
    ["+y", t.x0, t.x1],
    ["-x", t.y0, t.y1],
    ["+x", t.y0, t.y1],
  ].forEach(function (q) {
    var m = (q[1] + q[2]) / 2;

    b.push(face(t, q[0], m - 2, m + 2, 42, 46.5, -0.5, 0.05, [40, 40, 46]));
  });
  b.push(
    box(t.x0 - 0.6, t.x1 + 0.6, t.y0 - 0.6, t.y1 + 0.6, th, th + 1, P.trim),
  );

  var sh = pyramid(
      b,
      t.x0 - 0.2,
      t.x1 + 0.2,
      t.y0 - 0.2,
      t.y1 + 0.2,
      th + 1,
      3,
      roof,
      made(o.roof),
    ),
    cy = (t.y0 + t.y1) / 2;

  //the cross, gilt, on top
  b.push(
    box(mid - 0.3, mid + 0.3, cy - 0.3, cy + 0.3, th + sh, th + sh + 4, GOLD),
  );
  b.push(
    box(
      mid - 1.3,
      mid + 1.3,
      cy - 0.3,
      cy + 0.3,
      th + sh + 2.4,
      th + sh + 3,
      GOLD,
    ),
  );

  return b;
}

/* --- The town hall ---------------------------------------------------- */

//what a town hall is built of, and its roof
var HALLS = {
  capitol: {
    wall: [242, 240, 234],
    trim: [252, 252, 248],
    door: [70, 56, 46],
    roof: COPPER,
  },
  cream: {
    wall: [236, 220, 178],
    trim: [250, 246, 234],
    door: [86, 58, 40],
    roof: [96, 100, 112],
  },
  wooden: {
    wall: madeOf([228, 226, 216], "siding"),
    trim: [86, 104, 126],
    door: [120, 52, 44],
    shutter: [86, 104, 126],
    roof: [104, 92, 84],
  },
  brick: {
    wall: madeOf([164, 84, 62], "brick"),
    trim: madeOf([222, 212, 192], "stone"),
    door: [56, 74, 62],
    roof: [84, 88, 102],
    texture: "quoins",
  },
};

//the town's colours, on its flag
var FLAG = [
  [36, 84, 160],
  [246, 246, 240],
  [200, 52, 44],
];

/**
 * A town hall on a footprint W by D tiles, its front to the street at -y,
 * behind a forecourt: end on to the street on a tile across and two deep,
 * or along it, its long side to it, on two across and one deep.
 */
function townhallOn(W, D) {
  return function (o, rnd, stage) {
    return townhall(o, rnd, stage, W * TILE, D * TILE);
  };
}

function townhall(o, rnd, stage, W, D) {
  var deep = D > W,
    mid = W / 2,
    P = HALLS[o.style],
    r = deep
      ? { x0: 4, x1: 28, y0: 22, y1: 56 }
      : { x0: 8, x1: 56, y0: 11, y1: 28 },
    z0 = 2.6,
    porch = o.style === "capitol" || o.style === "cream",
    //how far from the middle the flower beds are, and from where to where
    //back from the street
    fx = deep ? 9 : 13,
    fy = deep ? [6, 12] : [2, 6],
    //and the lamps
    lx = deep ? 9 : 11,
    b = [];

  if (stage)
    return site(W, D, [{ rect: r, storeys: 2, z: z0 - 1 }], stage, rnd);

  //the forecourt: paved, a lawn and flowers either side, the flag and lamps
  lawn(b, 0, W, 0, D);
  paved(b, mid - 7, mid + 7, 0.3, r.y0, SLABS);
  paved(b, 1.5, W - 1.5, r.y0 - 4, r.y0, SLABS);
  flowers(b, 2, mid - fx, fy[0], fy[1], rnd);
  flowers(b, mid + fx, W - 2, fy[0], fy[1], rnd);
  flagpole(b, 4, deep ? 15 : 7, FLAG);
  lamp(b, mid - lx, deep ? 2 : 1.5);
  lamp(b, mid + lx - 1, deep ? 2 : 1.5);
  //and round the back of it, a hedge
  bush(b, 2.5, D - 3, 2);
  bush(b, W - 2.5, D - 3, 2);

  //a terrace it stands on, the steps up to it
  b.push(box(r.x0 - 1, r.x1 + 1, r.y0 - 2, r.y1 + 1, 1, z0, P.trim));
  steps(b, mid - 5, mid + 5, r.y0 - 2, z0, 2, 1.2, P.trim);

  var top = walls(b, r, z0, 2, P);

  windowsAround(b, r, z0, 2, 3, PANE + 1, P, {
    "-y": [mid - (porch ? 9 : 4), mid + (porch ? 9 : 4)],
  });
  doorOn(b, r, "-y", mid - 2.5, 5, z0 + 0.1, 9, P);
  if (!porch) windowOn(b, r, "-y", mid - 2, 4, z0 + SH + 3, PANE + 1, P);

  if (porch) {
    //a portico of columns two storeys high, an entablature over them, a
    //pediment over that, and the steps up to it
    var p = { x0: mid - 9, x1: mid + 9, y0: r.y0 - 7, y1: r.y0 + 1 };

    b.push(box(p.x0, p.x1, p.y0, r.y0, 1, z0, P.trim));
    steps(b, mid - 7, mid + 7, p.y0, z0, 3, 1, P.trim);
    [mid - 7.5, mid - 2.5, mid + 2.5, mid + 7.5].forEach(function (x) {
      column(b, x, p.y0 + 1.5, z0, top, P.trim);
    });
    b.push(box(p.x0, p.x1, p.y0, p.y1, top, top + 1.6, P.trim));
    gable(b, p, top + 1.6, "y", 0.5, 0.4, P.trim, P.trim, made("render"));
    windowsOn(b, r, "-y", [mid - 5.5, mid + 3.5], 2, z0 + 3.5, PANE + 1, P);
    windowsOn(
      b,
      r,
      "-y",
      [mid - 5.5, mid - 1, mid + 3.5],
      2,
      z0 + SH + 3.5,
      PANE,
      P,
    );
  }

  if (o.style === "capitol") {
    //a flat roof behind a balustrade, and a dome on a drum in the middle of it
    flatRoof(b, r, top, P.trim, 0.8);
    balustrade(b, r.x0, r.x1, r.y0 + 0.4, top + 1.2, P.trim);
    var cy = (r.y0 + r.y1) / 2 + (deep ? 2 : 0),
      dz = top + 1.2;

    turned(b, mid, cy, dz, dz + 5, constant(7), constant(P.wall), "render");
    for (var k = 0; k < 8; k++) {
      var a = (k / 8) * Math.PI * 2;

      b.push(
        box(
          mid + Math.cos(a) * 7 - 0.5,
          mid + Math.cos(a) * 7 + 0.5,
          cy + Math.sin(a) * 7 - 0.5,
          cy + Math.sin(a) * 7 + 0.5,
          dz,
          dz + 5,
          P.trim,
        ),
      );
    }
    turned(
      b,
      mid,
      cy,
      dz + 5,
      dz + 12,
      function (z) {
        var u = (z - dz - 5) / 7;

        return 7.5 * Math.sqrt(Math.max(0, 1 - u * u));
      },
      constant(P.roof),
    );
    turned(
      b,
      mid,
      cy,
      dz + 12,
      dz + 15,
      constant(1.5),
      constant(P.trim),
      "render",
    );
    b.push(
      box(mid - 0.3, mid + 0.3, cy - 0.3, cy + 0.3, dz + 15, dz + 18, GOLD),
    );
  } else if (o.style === "cream") {
    //a hipped roof, a clock tower standing on the middle of its ridge
    pitched(
      b,
      r,
      top,
      {
        kind: "hip",
        axis: deep ? "y" : "x",
        rise: 8,
        over: 1.2,
        color: P.roof,
      },
      P.wall,
    );
    var cy0 = deep ? r.y0 + 10 : (r.y0 + r.y1) / 2 - 3.5,
      c = { x0: mid - 3.5, x1: mid + 3.5, y0: cy0, y1: cy0 + 7 };

    b.push(box(c.x0, c.x1, c.y0, c.y1, top, top + 16, P.wall));
    b.push(
      box(
        c.x0 - 0.4,
        c.x1 + 0.4,
        c.y0 - 0.4,
        c.y1 + 0.4,
        top + 15,
        top + 16,
        P.trim,
      ),
    );
    b.push(
      face(c, "-y", mid - 2, mid + 2, top + 9.5, top + 13.5, 0, 0.3, CLOCK),
    );
    b.push(
      face(c, "-y", mid - 0.25, mid + 0.25, top + 11.4, top + 13, 0, 0.4, IRON),
    );
    pyramid(
      b,
      c.x0 - 0.3,
      c.x1 + 0.3,
      c.y0 - 0.3,
      c.y1 + 0.3,
      top + 16,
      1.4,
      P.roof,
      made("slate"),
    );
  } else if (o.style === "wooden") {
    //a gable end to the street - or its eaves, along it - a porch on posts
    //over the door, and a bell cupola on the ridge
    pitched(
      b,
      r,
      top,
      {
        kind: "gable",
        axis: deep ? "y" : "x",
        rise: 9,
        over: 1.2,
        color: P.roof,
      },
      P.wall,
    );
    var q = { x0: mid - 5, x1: mid + 5, y0: r.y0 - 5, y1: r.y0 };

    [q.x0 + 0.5, q.x1 - 1.3].forEach(function (x) {
      b.push(box(x, x + 0.8, q.y0 + 0.5, q.y0 + 1.3, z0, z0 + SH - 1, P.trim));
    });
    b.push(box(q.x0, q.x1, q.y0, q.y1, z0 + SH - 1, z0 + SH, P.trim));
    b.push(
      box(
        q.x0 - 0.5,
        q.x1 + 0.5,
        q.y0 - 0.5,
        q.y1,
        z0 + SH,
        z0 + SH + 0.8,
        P.roof,
      ),
    );
    //as high as the ridge is over the eaves (houses pitched): half a unit
    //for every one across, from the eaves either side
    var uy0 = deep ? r.y0 + 4 : (r.y0 + r.y1) / 2 - 2.5,
      u = { x0: mid - 2.5, x1: mid + 2.5, y0: uy0, y1: uy0 + 5 },
      ridge = top + 0.25 * ((deep ? r.x1 - r.x0 : r.y1 - r.y0) + 2) + 1.5;

    b.push(box(u.x0, u.x1, u.y0, u.y1, top + 2, ridge + 4, [244, 244, 238]));
    b.push(
      face(
        u,
        "-y",
        mid - 1.2,
        mid + 1.2,
        ridge,
        ridge + 3,
        -0.2,
        0.05,
        [40, 40, 46],
      ),
    );
    pyramid(
      b,
      u.x0 - 0.4,
      u.x1 + 0.4,
      u.y0 - 0.4,
      u.y1 + 0.4,
      ridge + 4,
      1.6,
      P.roof,
      made("slate"),
    );
  } else {
    //a hipped roof of slate, and a gable over the front with the clock in it
    pitched(
      b,
      r,
      top,
      { kind: "hip", axis: "x", rise: 8, over: 1.2, color: P.roof },
      P.wall,
    );
    var g = { x0: mid - 6, x1: mid + 6, y0: r.y0 - 0.6, y1: r.y0 + 6 };

    b.push(box(g.x0, g.x1, g.y0, g.y1, top, top + 1, P.trim));
    gable(b, g, top + 1, "y", 1, 0.4, P.roof, P.wall, made("slate"));
    b.push(
      face(g, "-y", mid - 2, mid + 2, top + 1.5, top + 5.5, 0, 0.3, CLOCK),
    );
    b.push(
      face(g, "-y", mid - 0.25, mid + 0.25, top + 3.4, top + 5, 0, 0.4, IRON),
    );
    //lanterns either side of the door
    [mid - 4.5, mid + 3.5].forEach(function (x) {
      b.push(box(x, x + 1, r.y0 - 0.8, r.y0, z0 + 6, z0 + 8, LAMP, GLOWS));
    });
  }

  return b;
}

/* --- The fire station --------------------------------------------------- */

//what a fire station is built of: red siding, white trim and doors that roll
//up out of the way; or red brick dressed in white stone, wooden doors that
//swing open - and what its apron is laid with
var FIREHOUSES = {
  modern: {
    wall: madeOf([182, 44, 40], "siding"),
    trim: [244, 244, 240],
    door: [226, 228, 230],
    roof: [96, 98, 104],
    apron: madeOf([192, 190, 184], "concrete"),
  },
  historic: {
    wall: madeOf([158, 56, 44], "brick"),
    trim: madeOf([238, 232, 218], "stone"),
    door: madeOf([126, 84, 52], "wood"),
    roof: [84, 88, 102],
    apron: SETTS,
  },
};

var INSIDE = [170, 166, 158],
  PANES = [92, 126, 160],
  HYDRANT = [204, 40, 36],
  WHITE = [246, 246, 242],
  BELL = [176, 134, 60];

//the engine house: the back row of tiles, its front a little behind the
//seam so all of it stands there; its two bays, the first the open one,
//and how deep that is
var HOUSE = { x0: 3, x1: 43, y0: 33, y1: 61 },
  BAYS = [
    [7, 20],
    [26, 39],
  ],
  BAY_DEPTH = 20;

//how high a bay's opening is u along it, w across: from its sides at lo,
//square or arched up to hi in the middle
function openingAt(u, w, lo, hi) {
  var k = (2 * u) / w - 1;

  return lo + (hi - lo) * Math.sqrt(Math.max(0, 1 - k * k));
}

/**
 * The engine house r, walls to z1, its bays along its front: each a door in
 * a frame - shut, a face on the wall, rolled up out of sight or swung out on
 * the apron, open, cut through it - each a unit at a time under its arch;
 * the one open its floor, its back and side walls, what is seen in it
 * darker (isobox indoor), and its engine out before it. The
 * house is whole behind the bays, and all in front touches it, so it burns
 * and falls in as one (isobox ruined).
 */
function engineHouse(b, r, z1, P, lo, hi, modern) {
  var finish = finishOf(P.wall, MATTE),
    open = BAYS[0],
    y1 = r.y0 + BAY_DEPTH;

  b.push(box(r.x0 - 0.3, r.x1 + 0.3, r.y0 - 0.3, r.y1 + 0.3, 1, 1.8, CONCRETE));
  b.push(box(r.x0, r.x1, y1, r.y1, 1.8, z1, P.wall, finish));
  b.push(box(r.x0, open[0], r.y0, y1, 1.8, z1, P.wall, finish));
  b.push(box(open[1], r.x1, r.y0, y1, 1.8, z1, P.wall, finish));

  BAYS.forEach(function (bay, i) {
    var w = bay[1] - bay[0];

    for (var u = 0; u < w; u++) {
      var a = bay[0] + u,
        h = Math.round(openingAt(u + 0.5, w, lo, hi));

      //over the open one, the wall from its arch up
      if (i === 0) b.push(box(a, a + 1, r.y0, y1, h, z1, P.wall, finish));
      //the frame round it
      b.push(face(r, "-y", a, a + 1, h, h + 1.2, 0, 0.3, P.trim));
      //and shut, the door in it
      if (i > 0) b.push(face(r, "-y", a, a + 1, 1, h, 0.15, 0.3, P.door));
    }
    [bay[0] - 1, bay[1]].forEach(function (a) {
      b.push(face(r, "-y", a, a + 1, 1, lo + 1, 0, 0.3, P.trim));
    });
  });

  //the open bay: its floor, its back wall and the one side of it seen,
  //each lined inside - and its engine out on the apron before it, whole on
  //the front tiles, so it stands whatever becomes of the house
  b.push(box(open[0], open[1], r.y0, y1, 1, 1.2, CONCRETE));
  b.push(box(open[0], open[1], y1 - 1, y1, 1.2, hi, INSIDE));
  b.push(box(open[1] - 0.3, open[1], r.y0 + 0.6, y1 - 1, 1.2, hi, INSIDE));
  b.push(iso.indoor(open[0], open[1], r.y0 + 0.6, y1 - 1, 1, hi));
  vehicle(b, "firetruck", "red", (open[0] + open[1]) / 2, r.y0 - 14, 1.2, "y-");

  var shut = BAYS[1],
    mid = (shut[0] + shut[1]) / 2;

  if (modern) {
    //rolled up, the foot of the door shows under the lintel; shut, its
    //sections one over another, a row of windows across them
    b.push(box(open[0], open[1], r.y0, r.y0 + 1, lo - 1, lo, P.door));
    for (var z = 2.6; z < lo; z += 2)
      b.push(
        face(
          r,
          "-y",
          shut[0],
          shut[1],
          z,
          z + 0.3,
          0.3,
          0.4,
          darker(P.door, 0.18),
        ),
      );
    for (var x = shut[0] + 1; x < shut[1] - 1; x += 2.75)
      b.push(face(r, "-y", x, x + 2, 9.6, 11.2, 0.3, 0.4, PANES, GLASSY));
    return;
  }

  //wooden doors: the two leaves meeting in the middle, a row of panes over
  //their panels; open, folded back flat against the apron's sides
  b.push(
    face(
      r,
      "-y",
      mid - 0.3,
      mid + 0.3,
      1,
      hi - 0.5,
      0.3,
      0.45,
      darker(P.door, 0.35),
    ),
  );
  [shut[0] + 1, mid + 0.5].forEach(function (x) {
    b.push(face(r, "-y", x, x + 5, 9, 11, 0.3, 0.4, PANES, GLASSY));
    b.push(face(r, "-y", x, x + 5, 3, 3.6, 0.3, 0.45, darker(P.door, 0.25)));
    b.push(face(r, "-y", x, x + 5, 6.4, 7, 0.3, 0.45, darker(P.door, 0.25)));
  });
  [
    [open[0] - 0.7, open[0]],
    [open[1], open[1] + 0.7],
  ].forEach(function (q) {
    var y0 = r.y0 - (open[1] - open[0]) / 2;

    b.push(box(q[0], q[1], y0, r.y0, 1, lo - 0.5, P.door));
    b.push(
      box(q[0] - 0.1, q[1] + 0.1, y0 + 0.8, r.y0 - 0.8, 9, 11, PANES, GLASSY),
    );
  });
}

//a bollard, banded red and white, keeping the corner of the apron
function bollard(b, x, y) {
  b.push(box(x, x + 1, y, y + 1, 1, 4, HYDRANT));
  b.push(box(x, x + 1, y, y + 1, 2.4, 3.2, WHITE));
}

//a hydrant: a red post, its cap and the outlets either side
function hydrant(b, x, y) {
  b.push(box(x - 0.8, x + 0.8, y - 0.8, y + 0.8, 1, 4, HYDRANT));
  b.push(box(x - 1.3, x + 1.3, y - 0.4, y + 0.4, 2.4, 3.2, HYDRANT));
  b.push(box(x - 0.6, x + 0.6, y - 0.6, y + 0.6, 4, 4.8, WHITE));
}

/**
 * A fire station on two tiles by two, its front to the street at -y: its
 * engine house along the back row, its two bays onto the apron in front of
 * them out to the street - one shut, the other open, its engine out on the
 * apron - and on the corner its tower, where the hoses hang to dry and the
 * lookout is kept, at the top.
 */
function firehouse(o, rnd, stage) {
  var W = 2 * TILE,
    D = 2 * TILE,
    P = FIREHOUSES[o.style],
    modern = o.style === "modern",
    r = HOUSE,
    //the tower, and the wing behind it
    t = modern
      ? { x0: 50, x1: 60, y0: 34, y1: 41 }
      : { x0: 46, x1: 57, y0: 35, y1: 46 },
    wg = modern
      ? { x0: r.x1, x1: 61, y0: 38, y1: 61 }
      : { x0: r.x1, x1: 61, y0: 46, y1: 61 },
    b = [];

  if (stage)
    return site(
      W,
      D,
      [
        { rect: r, storeys: 2 },
        { rect: wg, storeys: modern ? 2 : 1 },
        { rect: t, storeys: 4 },
      ],
      stage,
      rnd,
    );

  //the ground: grass, the apron out to the street, bollards at its corners,
  //a hydrant by it, the town's flag, bushes at the back
  lawn(b, 0, W, 0, D);
  paved(b, 1, r.x1 + 1, 0.3, r.y0, P.apron);
  bollard(b, 1.5, 1);
  bollard(b, r.x1 - 0.5, 1);
  hydrant(b, r.x1 + 3, 4);
  flagpole(b, W - 6, 8, FLAG);
  bush(b, 2.5, D - 2.5, 2);
  bush(b, W - 3, D - 3, 2);

  if (modern) {
    //lines down the apron, a bay's way out each
    BAYS.forEach(function (bay) {
      [bay[0] + 0.4, bay[1] - 1].forEach(function (x) {
        b.push(box(x, x + 0.6, 2, r.y0 - 1, 1.2, 1.25, WHITE));
      });
    });

    //a hall a storey and a half high, a white band over its doors, a flat
    //roof behind a white coping
    engineHouse(b, r, 21, P, 14, 14, true);
    b.push(face(r, "-y", r.x0, r.x1, 16, 19, 0, 0.3, P.trim));
    windowsOn(b, r, "-x", [38, 45, 52], 4, 13, 4, P);
    windowsOn(b, r, "+y", [8, 17, 26, 35], 4, 13, 4, P);
    b.push(box(r.x0 - 0.3, r.x1 + 0.3, r.y0 - 0.3, r.y1 + 0.3, 21, 22, P.trim));
    b.push(
      box(r.x0 + 0.7, r.x1 - 0.7, r.y0 + 0.7, r.y1 - 0.7, 21.5, 21.7, P.roof),
    );

    //the wing: two storeys of the crew's rooms, a door under a canopy and a
    //path up to it
    var top = walls(b, wg, 1, 2, P);

    windowsAround(b, wg, 1, 2, 3, PANE + 1, P, { "-y": [44, 48] });
    doorOn(b, wg, "-y", 44.5, 3.5, 1.1, 9, P);
    b.push(face(wg, "-y", 43, 49.5, 10.5, 11.3, 0, 3, P.trim));
    paved(b, 44, 48, 0.3, wg.y0, SLABS);
    flatRoof(b, wg, top, P.trim, 0.4);

    //the tower: oblong in section, white corners, the lookout glazed all
    //round under a roof standing out over it, and its mast
    var tz = 44;

    b.push(box(t.x0, t.x1, t.y0, t.y1, 1, tz, P.wall, finishOf(P.wall, MATTE)));
    [
      [t.x0, t.y0],
      [t.x1 - 1, t.y0],
      [t.x0, t.y1 - 1],
      [t.x1 - 1, t.y1 - 1],
    ].forEach(function (c) {
      b.push(
        box(c[0] - 0.2, c[0] + 1.2, c[1] - 0.2, c[1] + 1.2, 1, tz + 7, P.trim),
      );
    });
    [12, 24, 36].forEach(function (z) {
      windowOn(b, t, "-y", (t.x0 + t.x1) / 2 - 1, 2, z, 4, P);
      windowOn(b, t, "-x", (t.y0 + t.y1) / 2 - 1, 2, z, 4, P);
    });
    b.push(
      box(t.x0 - 0.3, t.x1 + 0.3, t.y0 - 0.3, t.y1 + 0.3, tz, tz + 1, P.trim),
    );
    b.push(
      box(
        t.x0 + 0.3,
        t.x1 - 0.3,
        t.y0 + 0.3,
        t.y1 - 0.3,
        tz + 1,
        tz + 6,
        PANES,
        GLASSY,
      ),
    );
    b.push(
      box(t.x0 - 1, t.x1 + 1, t.y0 - 1, t.y1 + 1, tz + 6, tz + 7.2, P.trim),
    );
    b.push(
      box(
        t.x1 - 2.5,
        t.x1 - 1.5,
        t.y1 - 2.5,
        t.y1 - 1.5,
        tz + 7.2,
        tz + 16,
        POLE,
      ),
    );
    b.push(box(t.x1 - 3, t.x1 - 1, t.y1 - 3, t.y1 - 1, tz + 10, tz + 11, POLE));

    return b;
  }

  //two storeys of brick: the engines' below, under a white band, the crew's
  //rooms over them, a cornice and a hipped roof of slate
  engineHouse(b, r, 28, P, 12.5, 15, false);
  b.push(face(r, "-y", r.x0, r.x1, 17, 18, 0, 0.5, P.trim));
  b.push(box(r.x0 - 0.5, r.x1 + 0.5, r.y0 - 0.5, r.y1 + 0.5, 27, 28, P.trim));
  windowsOn(b, r, "-y", [8.5, 15.5, 27.5, 34.5], 3, 20, 5.5, P);
  windowsOn(b, r, "-x", [38, 46, 54], 3, 20, 5.5, P);
  [5, 20].forEach(function (z) {
    windowsOn(b, r, "+y", [8.5, 15.5, 27.5, 34.5], 3, z, 5.5, P);
  });
  [13.5, 32.5].forEach(function (x) {
    b.push(face(r, "-y", x - 0.5, x + 0.5, 16, 17, 0, 1.6, IRON));
    b.push(face(r, "-y", x - 0.6, x + 0.6, 15.2, 16, 1, 1.8, LAMP, GLOWS));
  });
  pitched(
    b,
    r,
    28,
    { kind: "hip", axis: "x", rise: 8, over: 1, color: P.roof },
    P.wall,
  );

  //the hose room behind the tower, a storey under a roof of its own
  var hz = walls(b, wg, 1, 1, P);

  windowsAround(b, wg, 1, 1, 3, PANE + 1, P, { "-x": "all" });
  pitched(
    b,
    wg,
    hz,
    { kind: "gable", axis: "x", rise: 6, over: 1, color: P.roof },
    P.wall,
  );

  //the tower: brick banded with stone, a door at its foot, slits up it,
  //the lookout open on every side round its bell, a pyramid roof over it
  var mx = (t.x0 + t.x1) / 2,
    my = (t.y0 + t.y1) / 2,
    lz = 48;

  b.push(box(t.x0 - 0.3, t.x1 + 0.3, t.y0 - 0.3, t.y1 + 0.3, 1, 1.8, CONCRETE));
  b.push(box(t.x0, t.x1, t.y0, t.y1, 1.8, lz, P.wall, finishOf(P.wall, MATTE)));
  [17, 29, lz - 1].forEach(function (z) {
    b.push(
      box(t.x0 - 0.4, t.x1 + 0.4, t.y0 - 0.4, t.y1 + 0.4, z, z + 1, P.trim),
    );
  });
  doorOn(b, t, "-y", mx - 2, 4, 1.8, 10, P);
  paved(b, mx - 2, mx + 2, 0.3, t.y0, SLABS);
  [21, 33, 40].forEach(function (z) {
    windowOn(b, t, "-y", mx - 0.75, 1.5, z, 4.5, P);
    windowOn(b, t, "-x", my - 0.75, 1.5, z, 4.5, P);
  });
  [
    [t.x0, t.y0],
    [t.x1 - 1.6, t.y0],
    [t.x0, t.y1 - 1.6],
    [t.x1 - 1.6, t.y1 - 1.6],
  ].forEach(function (c) {
    b.push(box(c[0], c[0] + 1.6, c[1], c[1] + 1.6, lz, lz + 8, P.trim));
  });
  balustrade(b, t.x0 + 1.6, t.x1 - 1.6, t.y0 + 0.4, lz, P.trim);
  b.push(box(mx - 1.2, mx + 1.2, my - 1.2, my + 1.2, lz + 3.5, lz + 6, BELL));
  b.push(
    box(t.x0 - 0.6, t.x1 + 0.6, t.y0 - 0.6, t.y1 + 0.6, lz + 8, lz + 9, P.trim),
  );

  var sh = pyramid(
    b,
    t.x0 - 0.4,
    t.x1 + 0.4,
    t.y0 - 0.4,
    t.y1 + 0.4,
    lz + 9,
    1.2,
    P.roof,
    made("slate"),
  );

  b.push(
    box(
      mx - 0.3,
      mx + 0.3,
      my - 0.3,
      my + 0.3,
      lz + 9 + sh,
      lz + 13 + sh,
      GOLD,
    ),
  );

  return b;
}

/* --- The square --------------------------------------------------------- */

//what stands in the middle of a square
//- or nothing at all, no benches or trees either: paving to walk across
var STANDS = ["none", "ads", "food", "icecream", "empty"];

//the posters on an advertising column, in bands round it
var POSTERS = [
  [214, 64, 60],
  [246, 206, 72],
  [70, 132, 196],
  [244, 244, 236],
  [96, 170, 104],
  [226, 120, 170],
];

/**
 * An advertising column at x, y: a drum pasted all over with posters, a
 * band round its foot, a green cap over it with a finial.
 */
function adColumn(b, x, y, rnd) {
  var a = Math.floor(rnd() * POSTERS.length);

  turned(b, x, y, 1, 2, constant(2.6), constant([60, 82, 70]), "render");
  turned(
    b,
    x,
    y,
    2,
    11,
    constant(2.2),
    function (z) {
      return POSTERS[(a + Math.floor((z - 2) / 3)) % POSTERS.length];
    },
    "render",
  );
  turned(
    b,
    x,
    y,
    11,
    13.5,
    function (z) {
      return 2.8 - (z - 11) * 0.8;
    },
    constant([60, 82, 70]),
  );
  b.push(box(x - 0.3, x + 0.3, y - 0.3, y + 0.3, 13.5, 15, [60, 82, 70]));
}

/**
 * A street food stand about x, y: a kiosk with its hatch to the front under
 * a striped awning, its board on top, and two tables to stand at.
 */
function foodStand(b, x, y) {
  var k = { x0: x - 4, x1: x + 4, y0: y - 1, y1: y + 4 },
    red = [200, 56, 44],
    cream = [244, 236, 214];

  b.push(box(k.x0, k.x1, k.y0, k.y1, 1, 9, cream));
  b.push(face(k, "-y", k.x0 + 1, k.x1 - 1, 4, 7, 0, 0.2, [70, 62, 56]));
  b.push(
    face(k, "-y", k.x0 + 0.5, k.x1 - 0.5, 3.6, 4, 0, 1.4, [180, 180, 176]),
  );
  for (var i = 0; i < 4; i++)
    b.push(
      face(
        k,
        "-y",
        k.x0 + i * 2,
        k.x0 + i * 2 + 2,
        8,
        9,
        0,
        2.2,
        i % 2 ? cream : red,
      ),
    );
  b.push(box(k.x0 - 0.2, k.x1 + 0.2, k.y0 - 0.2, k.y1 + 0.2, 9, 9.6, red));
  b.push(box(x - 3, x + 3, k.y0 + 1, k.y0 + 1.6, 9.6, 12, [246, 196, 52], LIT));
  b.push(box(x - 2, x + 2, k.y0 + 0.9, k.y0 + 1, 10.2, 11.4, red));

  [x - 8, x + 7].forEach(function (tx) {
    b.push(box(tx - 0.3, tx + 0.3, y - 5.3, y - 4.7, 1, 6, METAL));
    b.push(box(tx - 1.4, tx + 1.4, y - 6.4, y - 3.6, 6, 6.4, WOOD));
  });
}

/**
 * An ice cream cart about x, y: a white box on two wheels with its lids on
 * top, a cone on a stick over it, and a striped parasol.
 */
function iceCreamCart(b, x, y) {
  var pink = [240, 150, 180],
    white = [246, 246, 242];

  b.push(box(x - 4, x + 4, y - 2, y + 2, 2.5, 7, white));
  b.push(box(x - 4, x + 4, y - 2.1, y - 2, 3.5, 5.5, pink));
  [x - 3, x - 0.5, x + 2].forEach(function (lx) {
    b.push(box(lx, lx + 1.6, y - 1.4, y + 1.4, 7, 7.4, [170, 196, 214]));
  });
  [x - 3.2, x + 2.4].forEach(function (wx) {
    b.push(box(wx, wx + 0.8, y - 2.4, y - 2.1, 0.8, 3.2, [52, 52, 58]));
    b.push(box(wx, wx + 0.8, y + 2.1, y + 2.4, 0.8, 3.2, [52, 52, 58]));
  });
  b.push(box(x + 4, x + 6, y - 0.3, y + 0.3, 5, 5.5, METAL));

  //the parasol, in segments of colour round its pole
  b.push(box(x - 0.2, x + 0.2, y - 0.2, y + 0.2, 7, 15, METAL));
  turned(
    b,
    x,
    y,
    14,
    16.5,
    function (z) {
      return 6 - (z - 14) * 2.2;
    },
    function (z) {
      return z < 15 ? pink : white;
    },
  );
  //a cone, big, on a stick
  b.push(box(x - 3.6, x - 3.2, y - 0.2, y + 0.2, 7, 11, METAL));
  b.push(box(x - 4.2, x - 2.6, y - 0.5, y + 0.5, 11, 13, [214, 168, 100]));
  b.push(box(x - 4.5, x - 2.3, y - 0.8, y + 0.8, 13, 14.6, pink));
}

/**
 * A square on a tile: paving all over, a bench along each side facing in,
 * a tree in a tub at each corner, two lamps - and whatever stands in the
 * middle (STANDS).
 */
function square(o, rnd, stage) {
  var W = TILE,
    mid = W / 2,
    ground = o.paving === "cobbles" ? SETTS : SLABS,
    b = [];

  if (stage) return site(W, W, [], stage, rnd);

  b.push(box(0, W, 0, W, 0, 1, GRASS));
  b.push(box(0, W, 0, W, 1, 1.2, ground));

  //bare paving, and nothing else
  if (o.stand === "empty") return b;

  //a ring of a darker stone round the middle
  for (var i = 0; i < 24; i++) {
    var a = (i / 24) * Math.PI * 2,
      x = mid + Math.cos(a) * 8,
      y = mid + Math.sin(a) * 8;

    b.push(
      box(x - 0.6, x + 0.6, y - 0.6, y + 0.6, 1.2, 1.3, darker(ground, 0.2)),
    );
  }

  //the trees in their tubs at the corners
  [
    [4, 4],
    [W - 4, 4],
    [4, W - 4],
    [W - 4, W - 4],
  ].forEach(function (c) {
    b.push(
      box(c[0] - 2, c[0] + 2, c[1] - 2, c[1] + 2, 1.2, 3, [150, 146, 138]),
    );
    tree(b, c[0], c[1], 2);
  });

  seat(b, mid - 2, W - 4, 1);
  seatY(b, 1.5, mid - 2, -1);
  seatY(b, W - 3.5, mid - 2, 1);
  lamp(b, mid - 7, 2);
  lamp(b, mid + 6, W - 4);

  if (o.stand === "ads") adColumn(b, mid, mid, rnd);
  else if (o.stand === "food") foodStand(b, mid, mid);
  else if (o.stand === "icecream") iceCreamCart(b, mid, mid);
  else disc(b, mid, mid, 3, 1.4, darker(ground, 0.12), "slabs");

  return b;
}

/* --- Parts ---------------------------------------------------------------- */

var DESIGNS = {
  church: church,
  townhall: townhallOn(1, 2),
  townhallwide: townhallOn(2, 1),
  firehouse: firehouse,
  square: square,
};

//the options in a part's name after its design, by design, in order
var OPTIONS = {
  church: ["style", "roof"],
  townhall: ["style"],
  townhallwide: ["style"],
  firehouse: ["style"],
  square: ["paving", "stand"],
};

var AXES = {
  church: { style: Object.keys(CHURCHES), roof: Object.keys(CHURCH_ROOFS) },
  townhall: { style: Object.keys(HALLS) },
  townhallwide: { style: Object.keys(HALLS) },
  firehouse: { style: Object.keys(FIREHOUSES) },
  square: { paving: ["slabs", "cobbles"], stand: STANDS },
};

//how many tiles across and deep each is
var SIZES = {
  church: [1, 2],
  townhall: [1, 2],
  townhallwide: [2, 1],
  firehouse: [2, 2],
  square: [1, 1],
};

//the tiles of a design, the part on each named by its options then the tile
function design(name) {
  var size = SIZES[name],
    template =
      "civic/" +
      name +
      "/" +
      OPTIONS[name]
        .map(function (axis) {
          return "{" + axis + "}";
        })
        .join("/"),
    tiles = [];

  for (var y = 0; y < size[1]; y++)
    for (var x = 0; x < size[0]; x++)
      tiles.push({ x: x, y: y, parts: [template + "/" + x + "/" + y] });

  return { design: name, weight: 1, axes: AXES[name], tiles: tiles };
}

/**
 * What every one can be, as shared/gen/shops has its footprints: a design
 * each, every option of it picked at random.
 */
var FOOTPRINTS = {
  church: [design("church")],
  townhall: [design("townhall")],
  "townhall-wide": [design("townhallwide")],
  firehouse: [design("firehouse")],
  square: [design("square")],
};

/**
 * Every part there is, by name without its turn - every design with every
 * option, "civic/church/red/slate/0/1" - and what each tile is while it goes
 * up, by the design and its first option and the stage
 * (shared/gen/stacking houseSite names them): "civic/frame/church/red/1/0/1".
 */
var PARTS = (function () {
  var out = {};

  Object.keys(FOOTPRINTS).forEach(function (fp) {
    FOOTPRINTS[fp].forEach(function (d) {
      d.tiles.forEach(function (t) {
        namesOf(t.parts[0], d.axes).forEach(function (name) {
          var q = name.split("/");

          out[name] = true;
          [1, 2].forEach(function (stage) {
            out[
              [
                "civic/frame",
                q[1],
                q[2],
                stage,
                q[q.length - 2],
                q[q.length - 1],
              ].join("/")
            ] = true;
          });
        });
      });
    });
  });

  return out;
})();

var whole = {};

/**
 * The whole of one, by its name without the tile: its boxes in the
 * footprint's own place.
 */
function built(id) {
  if (whole[id] !== undefined) return whole[id];

  var p = id.split("/"),
    o = {},
    stage = 0,
    name = p[1];

  if (name === "frame") {
    name = p[2];
    o[OPTIONS[name][0]] = p[3];
    stage = +p[4];
  } else
    OPTIONS[name].forEach(function (axis, k) {
      o[axis] = p[2 + k];
    });

  var made = DESIGNS[name](o, random(id), stage);

  //a building site is painted the houses' way, with its bays (none)
  whole[id] = Array.isArray(made) ? made : made.boxes;

  return whole[id];
}

/**
 * The boxes of a part by its name without its turn, as it is painted: the
 * whole of it, so far off as the tile is from the corner of the footprint -
 * onTile cuts out the tile.
 */
export function partBoxes(key) {
  if (PARTS[key] === undefined) throw new Error("no such part: " + key);

  var p = key.split("/"),
    cx = +p[p.length - 2],
    cy = +p[p.length - 1];

  return built(p.slice(0, p.length - 2).join("/")).map(function (c) {
    return iso.moved(c, -cx * TILE, -cy * TILE, 0);
  });
}

/**
 * Every part, by sprite name - "gen/civic/townhall/brick/0/1/r2" - with its
 * size and pivot, without painting it; and what every one can be.
 */
export function describe() {
  var sizes = {};

  Object.keys(PARTS).forEach(function (key) {
    TURNS.forEach(function (turns) {
      sizes["gen/" + key + "/r" + turns] = measureOnTile(
        iso.rotate(partBoxes(key), 1, 1, turns),
      );
    });
  });

  return {
    sizes: sizes,
    data: {
      storey: STOREY,
      footprints: FOOTPRINTS,
      turns: TURNS,
      overlays: {},
    },
  };
}

/**
 * One part, by sprite name.
 *
 * @returns {{width, height, data}}
 */
export function paint(name) {
  var key = name.replace(/^gen\//, ""),
    at = key.lastIndexOf("/r"),
    turns = parseInt(key.slice(at + 2), 10);

  if (TURNS.indexOf(turns) === -1) throw new Error("no such part: " + name);

  return iso.toImage(
    onTile(iso.rotate(partBoxes(key.slice(0, at)), 1, 1, turns)),
  );
}

export { PARTS, STOREY, FOOTPRINTS };
