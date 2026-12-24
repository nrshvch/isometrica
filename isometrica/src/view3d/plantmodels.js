/**
 * What grows and lies on the land as models, with no three about (the page
 * and the chunks' worker both make them): every kind of tree and plant,
 * dead wood and stones, each out of its own generator's plan
 * (shared/gen/trees `model`, shared/gen/stones `layout`), at three levels.
 * See isometrica/.claude/skills/generators/models.md (Nature).
 *
 * A model: {positions, normals, colors, details, indices, vertices,
 * triangles, bounds}, in tiles, its foot at the origin, y up, sun-lit
 * colours in linear bytes; details[0] the MATERIAL of a vertex, details[1]
 * what that material reads (trees.js `snowy`).
 */
import Skin from "shared/skin";
import { reset, finish, writer, addTriangle } from "shared/mesh";
import { model as grown, openness } from "../shared/gen/trees";
import { layout, stoneAt } from "../shared/gen/stones";
import { linear as toLinear } from "./srgb";

// units a tile
var TILE = 32,
  // how far a foot goes into the ground: none shows on a slope
  SUNK = 3;

/**
 * A vertex's material: anything (snow by how much it looks up: its second
 * detail), leaves (the same, 2D's own share of it), a birch's bark (the
 * second: how far up the trunk, over 40 units), a cactus's ribs (how far
 * across a rib), a mossy log (as anything, and moss under the snow).
 */
export var MATERIAL = { PLAIN: 0, LEAVES: 1, BIRCH: 2, RIBS: 3, MOSS: 4 };

// 2D's flattened patches (gen/trees FLAT, FLAT_BARK) and what of a top the
// snow lies on (its lit pass: SNOW_UP, SNOW_FLAT)
var FLAT = 1,
  FLAT_BARK = 3,
  SNOW_UP = 0.4,
  SNOW_FLAT = 0.85;

function snowOn(up, flat) {
  // a normal (.., up) flattened: n * flat + up
  var side = Math.sqrt(Math.max(0, 1 - up * up)) * flat,
    y = up * flat + 1,
    t = (y / Math.hypot(side, y) - SNOW_UP) / (SNOW_FLAT - SNOW_UP);

  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

/* --- Putting triangles down -------------------------------------------- */

var W = writer(4096, 8192),
  // the model being made: its generator's scale
  scale = 1;

function dark(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// a triangle of points in the generator's units (x, y along the tile, z
// up), facing away from `from`; rgb as painted; m its material, d its
// corners' second detail (or the one snow share, worked out here)
function tri(a, b, c, from, rgb, m, d) {
  var ux = b[0] - a[0],
    uy = b[1] - a[1],
    uz = b[2] - a[2],
    vx = c[0] - a[0],
    vy = c[1] - a[1],
    vz = c[2] - a[2],
    // in (x, z, y) axes: the world's
    nx = uz * vy - uy * vz,
    ny = uy * vx - ux * vy,
    nz = ux * vz - uz * vx,
    l = Math.sqrt(nx * nx + ny * ny + nz * nz),
    k = scale / TILE,
    t;

  if (l < 1e-6) return;
  if (
    nx * (a[0] - from[0]) + ny * (a[2] - from[2]) + nz * (a[1] - from[1]) <
    0
  ) {
    t = b;
    b = c;
    c = t;
    if (d) d = [d[0], d[2], d[1]];
    ny = -ny;
  }

  var o = W.v * 4;

  addTriangle(
    W,
    a[0] * k,
    a[2] * k,
    a[1] * k,
    b[0] * k,
    b[2] * k,
    b[1] * k,
    c[0] * k,
    c[2] * k,
    c[1] * k,
    Math.round(toLinear(rgb[0] / 255) * 255),
    Math.round(toLinear(rgb[1] / 255) * 255),
    Math.round(toLinear(rgb[2] / 255) * 255),
  );

  var lies = snowOn(ny / l, m === MATERIAL.LEAVES ? FLAT : FLAT_BARK) * 255;

  for (t = 0; t < 3; t++) {
    W.details[o + t * 4] = m;
    W.details[o + t * 4 + 1] = Math.round(d ? d[t] * 255 : lies);
  }
  W.detailed = true;
}

// two unit vectors across the way from a to b
function across(a, b) {
  var d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(d[0], d[1], d[2]) || 1,
    up = Math.abs(d[2]) / l > 0.9,
    // level where it lies, along x where it stands
    s = up ? [1, 0, 0] : [-d[1], d[0], 0],
    k;

  d = [d[0] / l, d[1] / l, d[2] / l];
  k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
  s = [s[0] - d[0] * k, s[1] - d[1] * k, s[2] - d[2] * k];
  l = Math.hypot(s[0], s[1], s[2]);
  s = [s[0] / l, s[1] / l, s[2] / l];
  return [
    s,
    [
      d[1] * s[2] - d[2] * s[1],
      d[2] * s[0] - d[0] * s[2],
      d[0] * s[1] - d[1] * s[0],
    ],
  ];
}

/**
 * A limb of n sides from a (ra thick) to b (rb; 0: a point). o: cap (its
 * far end closed, in that colour), foot (its near end too), turn, m its
 * material, cut (gen/trees: the slope its end is broken off at), v0, v1
 * the second detail at either end.
 */
function limb(a, b, ra, rb, n, rgb, o) {
  var ax = across(a, b),
    turn = o.turn === undefined ? Math.PI / n : o.turn,
    // a few flat sides cut inside a round limb: as wide as it on the whole
    fat = n === 3 ? 1.22 : n === 4 ? 1.12 : 1.04,
    p = [],
    q = [],
    mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
    m = o.m || MATERIAL.PLAIN,
    i;

  for (i = 0; i < n; i++) {
    var t = turn + (2 * Math.PI * i) / n,
      c = Math.cos(t) * fat,
      s = Math.sin(t) * fat;

    p.push([0, 1, 2].map((k) => a[k] + (ax[0][k] * c + ax[1][k] * s) * ra));
    q.push([0, 1, 2].map((k) => b[k] + (ax[0][k] * c + ax[1][k] * s) * rb));
    if (o.cut)
      q[i][2] =
        b[2] + o.cut[0] * (q[i][0] - b[0]) + o.cut[1] * (q[i][1] - b[1]);
  }
  for (i = 0; i < n; i++) {
    var j = (i + 1) % n,
      ribs = m === MATERIAL.RIBS,
      along = o.v0 !== undefined,
      d1 = ribs ? [0, 1, 1] : along ? [o.v0, o.v0, o.v1] : null,
      d2 = ribs ? [0, 1, 0] : along ? [o.v0, o.v1, o.v1] : null,
      side = o.sides ? o.sides(p[i], p[j], mid) : rgb;

    tri(p[i], p[j], q[j], mid, side, m, d1);
    if (rb > 0) tri(p[i], q[j], q[i], mid, side, m, d2);
  }
  if (o.cap)
    for (i = 1; i + 1 < n; i++)
      tri(q[0], q[i], q[i + 1], mid, o.cap, MATERIAL.PLAIN);
  if (o.foot)
    for (i = 1; i + 1 < n; i++)
      tri(p[0], p[i], p[i + 1], mid, o.foot, MATERIAL.PLAIN);
}

/* --- Leaves ------------------------------------------------------------- */

// the tones 2D painted leaves in: in the shade, in the light, where the
// sun catches them
function tones(kind) {
  return [kind.leaves[1], kind.leaves[2], kind.leaves[3]];
}

// a face's tone as 2D had it, by how open it is to the sky and how much it
// looks up (its painted sun stood still over the picture: here, overhead)
function toneAt(tree, mid, n) {
  var light =
      (0.15 + 0.85 * Math.max(0, 0.25 + 0.75 * n[2])) * openness(tree, mid, n),
    t = Math.max(0, Math.min(2, (light - 0.2) / 0.3)),
    c = tones(tree.kind);

  return t < 1 ? mix(c[0], c[1], t) : mix(c[1], c[2], t - 1);
}

function leafFace(tree, a, b, c, from, rgb) {
  tri(a, b, c, from, rgb, MATERIAL.LEAVES);
}

// what of the tree its leaves are, felt once
function skinOf(tree) {
  var lo = Infinity,
    hi = -Infinity,
    out = 0;

  tree.plan.lobes.forEach(function (l) {
    lo = Math.min(lo, l[2] - l[5]);
    hi = Math.max(hi, l[2] + l[5]);
    out = Math.max(out, Math.hypot(l[0], l[1]) + Math.max(l[3], l[4]));
  });

  var s = tree.scale;

  return new Skin(
    function (x, y, z) {
      return tree.crown([x * s, z * s, y * s]) / s;
    },
    {
      x: 0,
      y: (lo + hi) / 2,
      z: 0,
      reach: Math.hypot(out, (hi - lo) / 2) + 4,
    },
  );
}

// one closed crown over all of the lobes, `sides` by `rings`
function crown(tree, skin, sides, rings) {
  var m = skin.mesh(sides, rings, 0.4),
    p = m.points,
    from = [skin.x, skin.z, skin.y],
    s = tree.scale;

  function at(i) {
    return [p[i * 3], p[i * 3 + 2], p[i * 3 + 1]];
  }

  for (var f = 0; f < m.faces.length; f += 3) {
    var a = at(m.faces[f]),
      b = at(m.faces[f + 1]),
      c = at(m.faces[f + 2]),
      mid = [0, 1, 2].map((k) => ((a[k] + b[k] + c[k]) / 3) * s),
      out = normalOf(a, b, c, from);

    leafFace(tree, a, b, c, from, toneAt(tree, mid, out));
  }
}

function normalOf(a, b, c, from) {
  var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    n = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ],
    l = Math.hypot(n[0], n[1], n[2]) || 1,
    s =
      n[0] * (a[0] - from[0]) +
        n[1] * (a[1] - from[1]) +
        n[2] * (a[2] - from[2]) <
      0
        ? -1 / l
        : 1 / l;

  return [n[0] * s, n[1] * s, n[2] * s];
}

// a crown far off, as wide and as tall as the crown on the whole: a top of
// three corners over a rim of three, seven faces - or, a round one, of four
// over four, ten. Nothing under it (never
// seen from under)
function dome(skin, rgb, turn) {
  var h = skin.high - skin.low,
    r = Math.sqrt(skin.size / ((h / 2) * 0.9)),
    // a round crown is broad at its top, a tall one narrow
    top = r * Math.max(0.3, Math.min(0.85, (1.3 * r) / h)),
    z0 = skin.low + h * 0.14,
    from = [skin.x, skin.z, z0 + h * 0.3],
    c = Math.cos(turn),
    s = Math.sin(turn);

  function at(x, y, z) {
    return [skin.x + x * c - y * s, skin.z + x * s + y * c, z];
  }

  var low = [],
    high = [],
    a,
    b,
    i,
    j;

  if (r * 1.35 > h) {
    for (i = 0; i < 4; i++) {
      // a little twisted, and aslant: a crown, not a box
      a = (Math.PI * i) / 2;
      b = a + 0.5;
      low.push(
        at(
          Math.cos(a) * r * 1.2,
          Math.sin(a) * r * 1.2,
          z0 + h * (i % 2 ? 0.26 : 0.1),
        ),
      );
      high.push(
        at(
          Math.cos(b) * r * 0.72,
          Math.sin(b) * r * 0.72,
          skin.high - (i === 2 ? h * 0.14 : 0),
        ),
      );
    }
    for (i = 0; i < 4; i++) {
      j = (i + 1) % 4;
      leafFace(null, low[i], low[j], high[i], from, rgb);
      leafFace(null, low[j], high[i], high[j], from, rgb);
    }
    leafFace(null, high[0], high[1], high[3], from, rgb);
    leafFace(null, high[1], high[2], high[3], from, rgb);
    return;
  }

  // three corners low down, three between them under the top, a top aslant
  low = [];
  high = [];
  for (i = 0; i < 3; i++) {
    a = (2 * Math.PI * i) / 3;
    b = a + Math.PI / 3;
    low.push(
      at(
        Math.cos(a) * r * 1.24,
        Math.sin(a) * r * 1.24,
        z0 + h * (i === 1 ? 0.2 : 0.06),
      ),
    );
    high.push(
      at(
        Math.cos(b) * top * 0.95,
        Math.sin(b) * top * 0.95,
        skin.high - (i === 0 ? 0 : h * 0.2),
      ),
    );
  }
  for (i = 0; i < 3; i++) {
    j = (i + 1) % 3;
    leafFace(null, low[i], low[j], high[i], from, rgb);
    leafFace(null, low[j], high[i], high[j], from, rgb);
  }
  leafFace(null, high[0], high[1], high[2], from, rgb);
}

// a tuft of needles: five corners round its middle, pulled in and out, a
// point over and one under them - 10 faces; or (plain) three sides to a
// point, open under
function tuft(l, plain, low, high, turn) {
  var from = [l[0], l[1], l[2]],
    n = plain ? 3 : 5,
    top = [l[0], l[1], l[2] + l[5] * (plain ? 1.2 : 1.15)],
    under = [l[0], l[1], l[2] - l[5] * 0.95],
    rim = [],
    i;

  for (i = 0; i < n; i++) {
    var a = turn + (2 * Math.PI * i) / n,
      k = plain ? 1.66 : 1.36 + 0.2 * Math.sin(i * 2.4 + turn * 5);

    rim.push([
      l[0] + Math.cos(a) * l[3] * k,
      l[1] + Math.sin(a) * l[4] * k,
      l[2] + l[5] * (plain ? -0.55 : 0.22 * Math.cos(i * 2 + turn) - 0.2),
    ]);
  }
  for (i = 0; i < n; i++) {
    var j = (i + 1) % n;

    leafFace(
      null,
      rim[i],
      rim[j],
      top,
      from,
      mix(low, high, i & 1 ? 0.8 : 0.5),
    );
    if (!plain) leafFace(null, rim[i], rim[j], under, from, low);
  }
}

// a three-sided pyramid of needles, r wide at z0, its point at z1; closed
// under or not
function pyramid(x, y, z0, z1, r, turn, rgb, under) {
  var p = [0, 1, 2].map(function (i) {
      var a = turn + (2 * Math.PI * i) / 3;

      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z0];
    }),
    top = [x, y, z1],
    from = [x, y, z0 + (z1 - z0) * 0.2];

  for (var i = 0; i < 3; i++)
    leafFace(null, p[i], p[(i + 1) % 3], top, from, rgb);
  if (under) leafFace(null, p[0], p[1], p[2], from, under);
}

/* --- The kinds ---------------------------------------------------------- */

// how round a kind's crown is made, at levels 0 and 1
var ROUND = {
  oak: [
    [7, 4],
    [5, 2],
  ],
  beech: [
    [7, 4],
    [5, 2],
  ],
  ash: [
    [7, 4],
    [5, 2],
  ],
  alder: [
    [6, 5],
    [5, 2],
  ],
  birch: [
    [6, 5],
    [5, 2],
  ],
};

// the bark in the light, less where it is kept from it
function barkOf(kind) {
  return kind.bark[1];
}

function trunkOf(tree, to, n, o) {
  var t = tree.plan.trunk,
    k = Math.min(1, to / t.height);

  limb(
    [0, 0, -SUNK],
    [t.lean[0] * k, t.lean[1] * k, t.height * k],
    t.foot + ((t.foot - t.top) * SUNK) / t.height,
    o && o.point ? 0 : t.foot + (t.top - t.foot) * k,
    n,
    barkOf(tree.kind),
    o || {},
  );
}

function broadleaf(name, tree, k) {
  var skin = tree.skin || (tree.skin = skinOf(tree)),
    birch = name === "birch",
    // the trunk ends inside the leaves
    to = Math.min(
      skin.low + (skin.high - skin.low) * 0.3,
      tree.plan.trunk.height,
    );

  trunkOf(tree, k < 2 ? to : tree.plan.trunk.height, k === 0 ? 4 : 3, {
    // far off three faces, their point inside the leaves
    point: k === 2,
    m: birch ? MATERIAL.BIRCH : MATERIAL.PLAIN,
    v0: birch ? 0 : undefined,
    v1: birch ? to / 40 : undefined,
  });
  if (k === 2) {
    dome(skin, tones(tree.kind)[1], 0.4);
    return;
  }
  // the limbs an open crown stands on, where they show under it
  if (k === 0 && name === "ash")
    tree.plan.branches.forEach(function (b) {
      if (b.to[2] < skin.low + 9)
        limb(b.from, b.to, b.ra, b.rb, 3, tree.kind.bark[0], {});
    });
  crown(tree, skin, ROUND[name][k][0], ROUND[name][k][1]);
}

function pine(tree, k) {
  var c = tones(tree.kind),
    plan = tree.plan,
    tufts = plan.lobes.length;

  if (k === 2) {
    // the tufts by twos and threes: a pyramid where each lot of them is
    trunkOf(tree, plan.trunk.height, 3, { point: true });
    [
      [1, 4],
      [2, 5],
      [3, 6],
      [7, 8, 9, 0],
    ].forEach(function (list, i) {
      var x = 0,
        y = 0,
        z = 0,
        r = 0;

      list.forEach(function (t) {
        var l = plan.lobes[t];

        x += l[0] / list.length;
        y += l[1] / list.length;
        z += l[2] / list.length;
        r += (l[3] + l[4]) / 2 / list.length;
      });
      pyramid(
        x,
        y,
        i === 3 ? z - 5 : z - 4,
        i === 3 ? plan.lobes[0][2] + plan.lobes[0][5] : z + 4,
        r * 2.55,
        i,
        mix(c[0], c[1], 0.7),
      );
    });
    return;
  }
  trunkOf(tree, plan.trunk.height, k === 0 ? 4 : 3);
  plan.branches.forEach(function (b, i) {
    // the last three are bare stubs: too thin to show further off
    if (k > 0 && i >= tufts - 1) return;
    limb(b.from, b.to, b.ra * 1.25, 0, 3, barkOf(tree.kind), {});
  });
  plan.lobes.forEach(function (l, i) {
    tuft(l, k > 0, mix(c[0], c[1], 0.45), mix(c[1], c[2], 0.35), i * 1.1);
  });
}

// the spruce, a cone of tiers narrowing to a spike: the owner's fir, its
// pyramids three-sided, one turn to them all
var TIERS = [
  // from, to (units up), as wide as the generator's tier there
  [4.5, 23.5, 15],
  [15.5, 34, 11.8],
  [26.5, 44, 8.4],
  [37, 54.5, 5.2],
];

function spruce(tree, k) {
  var c = tones(tree.kind),
    turn = 0.5 + (tree.seed % 7);

  if (k < 2) trunkOf(tree, 14, 3, { point: true });
  if (k === 2) {
    pyramid(
      0,
      0,
      // down to the ground: no trunk under it so far off
      -0.5,
      TIERS[3][1],
      TIERS[0][2] * 1.28,
      turn,
      mix(c[0], c[1], 0.62),
    );
    return;
  }
  TIERS.forEach(function (t, i) {
    var l = tree.plan.lobes[1 + i * 2];

    pyramid(
      i === 3 ? 0 : l[0],
      i === 3 ? 0 : l[1],
      t[0],
      t[1],
      t[2] * 1.3,
      turn,
      mix(c[0], c[1], 0.45 + i * 0.13),
      k === 0 ? dark(c[0], 0.75) : null,
    );
  });
}

// what stands or lies bare: trunk and branches as the plan has them
function bare(name, tree, k) {
  var kind = tree.kind,
    plan = tree.plan,
    mossy = kind.moss !== undefined,
    face = kind.face,
    m = mossy ? MATERIAL.MOSS : MATERIAL.PLAIN,
    lying = plan.trunk === null,
    stump = /stump/.test(name),
    n = k === 0 ? 5 : k === 1 ? 4 : 3,
    bark = barkOf(kind),
    t = plan.trunk;

  if (t)
    limb(
      [0, 0, -SUNK],
      [t.lean[0], t.lean[1], t.height],
      t.foot,
      t.top,
      stump ? (k === 0 ? 7 : k === 1 ? 5 : 4) : k === 0 ? 5 : 3,
      bark,
      { cap: face ? kind.bark[2] : bark, cut: t.cut },
    );
  plan.branches.forEach(function (b, i) {
    // the trunks that lie, thick both ends, broken off
    if (lying && b.ra > 1) {
      limb(b.from, b.to, b.ra, b.rb, n, bark, {
        cap: mix(bark, kind.bark[0], 0.4),
        foot: mix(bark, kind.bark[0], 0.4),
        m: m,
        turn: Math.PI / 2,
      });
      return;
    }
    // stubs and roots: thinner than a pixel further off; a dead tree's
    // branches are all it is
    if (k > 0 && (lying || stump)) return;
    if (k === 2 && (name !== "deadtree" || b.ra < 0.6)) return;
    if (k === 1 && b.ra < 0.55 && i % 3 === 2) return;
    limb(b.from, b.to, b.ra, k === 0 ? b.rb * 0.8 : 0, 3, bark, {});
  });
}

function cactus(tree, k) {
  var plan = tree.plan,
    kind = tree.kind,
    t = plan.trunk,
    sage = mix(kind.bark[0], kind.bark[1], 0.75),
    n = k === 0 ? 8 : k === 1 ? 5 : 3;

  function post(a, b, ra, rb, sides) {
    var top = [b[0], b[1], b[2] + rb * 0.9];

    limb(a, b, ra, rb, sides, sage, { m: MATERIAL.RIBS });
    // rounded at the top
    limb(b, top, rb, k === 0 ? rb * 0.5 : 0, sides, sage, {
      cap: k === 0 ? sage : undefined,
    });
  }

  post([0, 0, -SUNK], [0, 0, t.height - t.top * 0.2], t.foot, t.top, n);
  // each arm: three pieces round the bend, then up
  for (var i = 0; i < plan.branches.length; i += 4) {
    var b = plan.branches,
      up = b[i + 3],
      bend = [
        up.from[0],
        up.from[1],
        b[i].from[2] + (k === 0 ? 2.6 : 1.4) - up.ra * 0.4,
      ],
      green = sage;

    if (k === 0) {
      var knee = [b[i].to[0] * 1.35, b[i].to[1] * 1.35, b[i].from[2] + 0.8];

      limb(b[i].from, knee, b[i].ra, b[i].ra, 6, green, {});
      limb(knee, bend, b[i].ra, up.ra, 6, green, { foot: green, cap: green });
      post(bend, up.to, up.ra, up.rb, 6);
    } else {
      limb(b[i].from, bend, b[i].ra, up.ra, 3, green, {});
      post(
        [bend[0], bend[1], bend[2] - up.ra],
        up.to,
        up.ra,
        up.rb,
        k === 1 ? 4 : 3,
      );
    }
  }
}

function pear(tree, k) {
  var c = tones(tree.kind);

  tree.plan.lobes.forEach(function (l, i) {
    // far off the pads over one another run together: the big ones alone
    if (k === 2 && i > 3) return;

    var wide = l[3] > l[4] ? 0 : 1,
      w = l[3 + wide],
      thin = l[4 - wide] * (k === 0 ? 1.25 : 1.5),
      n = k === 0 ? 7 : k === 1 ? 5 : 4,
      f = [l[0], l[1], l[2]],
      b = [l[0], l[1], l[2]],
      rim = [];

    f[1 - wide] += thin;
    b[1 - wide] -= thin;
    for (var j = 0; j < n; j++) {
      var a = (2 * Math.PI * (j + (i % 2) / 2)) / n + Math.PI / 2,
        p = [l[0], l[1], l[2] + Math.sin(a) * l[5] * 1.08];

      p[wide] += Math.cos(a) * w * 1.08;
      rim.push(p);
    }
    for (j = 0; j < n; j++) {
      var q = rim[(j + 1) % n],
        // in the light towards the rim's top
        up = (rim[j][2] + q[2]) / 2 > l[2] ? 0.75 : 0.25,
        rgb = mix(c[0], c[1], up + (l[2] > 7 ? 0.35 : 0));

      leafFace(null, rim[j], q, f, l, rgb);
      leafFace(null, rim[j], q, b, l, rgb);
    }
  });
}

/* --- Stones ------------------------------------------------------------- */

// rings of a stone, of how far out it goes: its foot (in the ground), near by
// its belly, and its shoulder, by level
var STONE = [
  { n: 6, rings: [0.9, 1.04, 0.62] },
  { n: 5, rings: [1, 0.68] },
  { n: 3, rings: [1] },
];

function stones(name, k) {
  layout(name).forEach(function (s, i) {
    var q = STONE[k],
      n = q.n - (k === 0 && s.r < 3 ? 1 : 0),
      // as wide as it on the whole, of so many sides
      wide = [1.1, 1.13, 1.36][k],
      from = [s.x - TILE / 2, s.y - TILE / 2, 0],
      high = stoneAt(s, s.x, s.y),
      rings = q.rings.map(function (d, ring) {
        var out = [];

        for (var j = 0; j < n; j++) {
          var a = (2 * Math.PI * (j + (ring & 1) / 2)) / n + i,
            u = Math.cos(a) * s.r * s.long * d,
            v = Math.sin(a) * s.r * d,
            c = Math.cos(s.turn),
            t = Math.sin(s.turn),
            x = s.x + (u * c - v * t) * wide,
            y = s.y + (u * t + v * c) * wide,
            z = stoneAt(
              s,
              s.x + (u * c - v * t) * 0.97,
              s.y + (u * t + v * c) * 0.97,
            );

          // its belly two fifths up
          if (k === 0 && ring === 1) z = high * 0.4;
          out.push([x - TILE / 2, y - TILE / 2, ring === 0 ? -SUNK / 2 : z]);
        }
        return out;
      }),
      last = rings[rings.length - 1];

    for (var r = 0; r + 1 < rings.length; r++)
      for (var j = 0; j < n; j++) {
        var j1 = (j + 1) % n,
          a = rings[r],
          b = rings[r + 1];

        // every other ring stands half a side on
        stoneFace(s, a[j], a[j1], b[r & 1 ? j1 : j], from);
        stoneFace(s, b[j], b[j1], a[r & 1 ? j : j1], from);
      }
    // its top: flat, a little higher in the middle near by, or a point
    var top = [from[0], from[1], high * (k === 2 ? 1 : 1.04)];

    if (k === 1) {
      for (j = 1; j < 4; j++)
        tri(last[0], last[j], last[j + 1], from, s.colours[0], MATERIAL.PLAIN);
      return;
    }
    for (j = 0; j < n; j++) stoneFace(s, last[j], last[(j + 1) % n], top, from);
  });
}

// a stone's tone by which way it looks, as 2D had it: its top the lightest,
// its sides the next two
function stoneFace(s, a, b, c, from) {
  var n = normalOf(a, b, c, from);

  tri(
    a,
    b,
    c,
    from,
    n[2] > 0.88
      ? s.colours[0]
      : n[2] > 0.5
        ? mix(s.colours[0], s.colours[1], 0.6)
        : n[2] > -0.05
          ? mix(s.colours[1], s.colours[2], 0.35)
          : s.colours[2],
    MATERIAL.PLAIN,
  );
}

/* --- Levels ------------------------------------------------------------- */

var MADE = new Map(),
  GROWN = new Map();

function make(name, k) {
  var m = /^([a-z]+)-(\d+)$/.exec(name),
    foot = 0;

  reset(W);
  if (m === null || /stone/.test(name)) {
    scale = 1;
    stones(name, k);
  } else {
    var kind = m[1].replace(/^snow/, ""),
      tree = GROWN.get(kind + m[2]);

    if (!tree) {
      tree = grown(kind, +m[2]);
      GROWN.set(kind + m[2], tree);
    }
    scale = tree.scale;
    foot = tree.foot;
    if (ROUND[kind]) broadleaf(kind, tree, k);
    else if (kind === "pine") pine(tree, k);
    else if (kind === "spruce") spruce(tree, k);
    else if (kind === "cactus") cactus(tree, k);
    else if (kind === "pricklypear") pear(tree, k);
    else bare(kind, tree, k);
  }

  var g = finish(W);

  g.bounds = boundsOf(g);
  // how thick a tree is at its foot, units: it lies on that much of itself
  g.foot = foot;
  return g;
}

function boundsOf(g) {
  var b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

  for (var i = 0; i < g.positions.length; i++) {
    b[i % 3] = Math.min(b[i % 3], g.positions[i]);
    b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], g.positions[i]);
  }
  return new Float32Array(b);
}

// a face's light in the middle of the day from no side in particular
// (sky.js: some from everywhere, most of it from the sun up there)
function lightOf(ny) {
  return 0.45 + 0.75 * Math.max(0, 0.2 + 0.75 * ny);
}

/**
 * The mean colour (linear, 0..255) a model shows from about it: what of
 * every face is seen from round it at 40 degrees up, as lit there.
 */
export function meanColour(g) {
  var sum = [0, 0, 0],
    all = 0,
    p = g.positions;

  for (var t = 0; t < g.indices.length; t += 3) {
    var a = g.indices[t] * 3,
      b = g.indices[t + 1] * 3,
      c = g.indices[t + 2] * 3,
      ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2],
      area =
        Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2,
      ny = g.normals[a + 1] / 127,
      flat = Math.sqrt(Math.max(0, 1 - ny * ny)),
      seen = 0;

    for (var i = 0; i < 8; i++)
      seen += Math.max(
        0,
        ny * 0.64 + flat * 0.77 * Math.cos((Math.PI * (i + 0.5)) / 8),
      );
    seen *= area;
    all += seen;
    for (i = 0; i < 3; i++) sum[i] += seen * lightOf(ny) * g.colors[a + i];
  }
  return sum.map((v) => v / (all || 1));
}

// a coarser level's colours moved to the mean the first shows
function matched(g, first) {
  var want = meanColour(first),
    has = meanColour(g);

  for (var i = 0; i < g.colors.length; i++)
    g.colors[i] = Math.min(
      255,
      Math.round((g.colors[i] * want[i % 3]) / (has[i % 3] || 1)),
    );
  return g;
}

/**
 * The model of `name` - a tree's ("oak-1"; data/trees) or a tile of stones'
 * ("stone0-m"; data/rocks) - at level k (0, 1, 2), made once. The first is
 * closed on every side, for one lying (`foot`: how thick its trunk is).
 */
export function plantModel(name, k) {
  var key = name + "/" + k,
    g = MADE.get(key);

  if (g === undefined) {
    g = make(name, k);
    if (k > 0) matched(g, plantModel(name, 0));
    MADE.set(key, g);
  }
  return g;
}
