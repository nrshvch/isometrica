/**
 * What grows and lies on the land as models, with no three about (the page
 * and the chunks' worker both make them): every kind of tree and plant,
 * dead wood and stones, each out of its own generator's plan
 * (shared/gen/trees `model`, shared/gen/stones `layout`), at LEVELS levels.
 * See packages/isometrica/.claude/skills/generators/models.md (Nature).
 *
 * A model: {positions, normals, colors, details, indices, vertices,
 * triangles, bounds}, in tiles, its foot at the origin, y up, sun-lit
 * colours in linear bytes; details[0] the MATERIAL of a vertex, details[1]
 * what that material reads (trees.js `snowy`).
 */
import Skin from "shared/skin";
import { reset, finish, writer, addTriangle } from "shared/mesh";
import { model as grown, openness } from "isometrica/shared/gen/trees";
import { layout, stoneAt } from "isometrica/shared/gen/stones";
import { linear as toLinear } from "./srgb";

// units a tile
var TILE = 32,
  // how far a foot goes into the ground: none shows on a slope
  SUNK = 3;

/** How many levels a model has: near by, further, far, a few pixels tall. */
export var LEVELS = 4;

/**
 * A vertex's material: anything, leaves, a birch's bark, a cactus's ribs, a
 * mossy log. Its second detail: how high it is on what snow lies on - its
 * tier, its tuft, its crown, its stone: 0 at the foot of it, where none
 * comes, to 1 at its top, over 1 under the tier above (LEAVES, PLAIN and
 * MOSS: trees.js brings the snow down from there); how far up the trunk,
 * over 40 units (BIRCH); how far across a rib (RIBS).
 */
export var MATERIAL = {
  PLAIN: 0,
  LEAVES: 1,
  BIRCH: 2,
  RIBS: 3,
  MOSS: 4,
  // a spruce's leaves, its tiers one pyramid: how far up it for its detail,
  // its lower corners told apart by SIDE
  TIERS: 5,
};

// how high the top of a thing is said to be: under where the shade of the
// tier above begins (trees.js)
var TOP = 0.92;

export var SIDE = 512 / 255;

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
// corners' second detail (without: how much it looks up), tone what of the
// colour each has (1)
function tri(a, b, c, from, rgb, m, d, tone) {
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
    if (tone) tone = [tone[0], tone[2], tone[1]];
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

  var lies = Math.max(0, ny / l) * TOP;

  for (t = 0; t < 3; t++) {
    W.details[o + t * 4] = m;
    W.details[o + t * 4 + 1] = Math.round((d ? d[t] : lies) * 255);
    if (tone)
      for (var i = 0; i < 3; i++)
        W.colors[(o / 4 + t) * 3 + i] = Math.min(
          255,
          Math.round(toLinear(Math.min(1, (rgb[i] * tone[t]) / 255)) * 255),
        );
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
    // the snow: on what is the top of it, less the steeper it stands
    lies = [],
    i;

  for (i = 0; i < n; i++) {
    var t = turn + (2 * Math.PI * i) / n,
      c = Math.cos(t) * fat,
      s = Math.sin(t) * fat;

    p.push([0, 1, 2].map((k) => a[k] + (ax[0][k] * c + ax[1][k] * s) * ra));
    q.push([0, 1, 2].map((k) => b[k] + (ax[0][k] * c + ax[1][k] * s) * rb));
    lies.push(Math.max(0, (ax[0][2] * c + ax[1][2] * s) / fat - 0.1));
    if (o.cut)
      q[i][2] =
        b[2] + o.cut[0] * (q[i][0] - b[0]) + o.cut[1] * (q[i][1] - b[1]);
  }
  for (i = 0; i < n; i++) {
    var j = (i + 1) % n,
      ribs = m === MATERIAL.RIBS,
      along = o.v0 !== undefined,
      d1 = ribs
        ? [0, 1, 1]
        : along
          ? [o.v0, o.v0, o.v1]
          : [lies[i], lies[j], lies[j]],
      d2 = ribs
        ? [0, 1, 0]
        : along
          ? [o.v0, o.v1, o.v1]
          : [lies[i], lies[j], lies[i]],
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

function leafFace(a, b, c, from, rgb, d, tone) {
  tri(a, b, c, from, rgb, MATERIAL.LEAVES, d, tone);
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

// one closed crown over all of the lobes, `sides` by `rings`; open: nothing
// under it (never seen from under), as wide as `area` says it looks from
// about it
function crown(tree, skin, sides, rings, open, area) {
  var m = skin.mesh(sides, rings, 0.4),
    p = m.points,
    from = [skin.x, skin.z, skin.y],
    s = tree.scale,
    up = new Float32Array(m.count),
    all = new Float32Array(m.count),
    faces = [],
    seen = 0,
    f,
    k;

  function at(i) {
    return [p[i * 3], p[i * 3 + 2], p[i * 3 + 1]];
  }

  for (f = 0; f < m.faces.length; f += 3) {
    var i = [m.faces[f], m.faces[f + 1], m.faces[f + 2]],
      q = i.map(at),
      out = normalOf(q[0], q[1], q[2], from),
      size = areaOf(q[0], q[1], q[2]);

    for (k = 0; k < 3; k++) {
      up[i[k]] += out[2] * size;
      all[i[k]] += size;
    }
    seen += size * seenOf(out[2]);
    if (!open || i[0] !== m.count - 1) faces.push([i, q, out]);
  }

  var wide = area ? Math.min(1.25, area / seen) : 1;

  faces.forEach(function (face) {
    var q = face[1],
      mid = [0, 1, 2].map((k) => ((q[0][k] + q[1][k] + q[2][k]) / 3) * s),
      // how high it is on the crown, and on the lump of it it is on
      d = face[0].map(function (i, k) {
        var h = (q[k][2] - skin.low) / (skin.high - skin.low);

        return TOP * (0.6 * h + 0.4 * Math.max(0, up[i] / (all[i] || 1)));
      }),
      rgb = toneAt(tree, mid, face[2]);

    q.forEach(function (c) {
      c[0] = skin.x + (c[0] - skin.x) * wide;
      c[1] = skin.z + (c[1] - skin.z) * wide;
    });
    leafFace(q[0], q[1], q[2], from, rgb, d);
  });

  return seen;
}

// @hot a model made: every face of it
function areaOf(a, b, c) {
  return area(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
}

// a triangle's area by its corners' numbers
// @hot a model made: every face of it
function area(ax, ay, az, bx, by, bz, cx, cy, cz) {
  var u0 = bx - ax,
    u1 = by - ay,
    u2 = bz - az,
    v0 = cx - ax,
    v1 = cy - ay,
    v2 = cz - az;

  return (
    Math.hypot(u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0) / 2
  );
}

// what of a face shows from about it, 40 degrees up: its normal's rise `up`
// @hot a model made: every face of its leaves
function seenOf(up) {
  var flat = Math.sqrt(Math.max(0, 1 - up * up)),
    seen = 0;

  for (var i = 0; i < 8; i++)
    seen += Math.max(
      0,
      up * 0.64 + flat * 0.77 * Math.cos((Math.PI * (i + 0.5)) / 8),
    );

  return seen / 8;
}

function normalOf(a, b, c, from) {
  var u0 = b[0] - a[0],
    u1 = b[1] - a[1],
    u2 = b[2] - a[2],
    v0 = c[0] - a[0],
    v1 = c[1] - a[1],
    v2 = c[2] - a[2],
    n0 = u1 * v2 - u2 * v1,
    n1 = u2 * v0 - u0 * v2,
    n2 = u0 * v1 - u1 * v0,
    l = Math.hypot(n0, n1, n2) || 1,
    s =
      n0 * (a[0] - from[0]) + n1 * (a[1] - from[1]) + n2 * (a[2] - from[2]) < 0
        ? -1 / l
        : 1 / l;

  // alloc: the normal, its caller's to keep
  return [n0 * s, n1 * s, n2 * s];
}

// a crown a few pixels tall: a top of n corners over a rim of n (four),
// upright, as tall as the crown and, `area`, as wide as it looks
function dome(tree, skin, area, n) {
  var h = skin.high - skin.low,
    z0 = skin.low + h * 0.18,
    from = [skin.x, skin.z, z0 + h * 0.3],
    wide = 1;

  function faces(put) {
    var r = Math.sqrt(skin.size / ((h / 2) * 0.9)) * wide,
      low = [],
      high = [];

    for (var i = 0; i < n; i++) {
      var a = 0.4 + (2 * Math.PI * i) / n,
        b = a + Math.PI / n;

      low.push([skin.x + Math.cos(a) * r, skin.z + Math.sin(a) * r, z0]);
      high.push([
        skin.x + Math.cos(b) * r * 0.76,
        skin.z + Math.sin(b) * r * 0.76,
        // a ridge from one corner to the one across
        n > 3 && i & 1 ? skin.high - h * 0.18 : skin.high,
      ]);
    }
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n;

      put(low[i], low[j], high[i]);
      put(low[j], high[i], high[j]);
    }
    put(high[0], high[1], high[2]);
    if (n > 3) put(high[0], high[2], high[3]);
  }

  for (var t = 0; t < 4; t++) {
    var seen = 0;

    faces(function (a, b, c) {
      seen += areaOf(a, b, c) * seenOf(normalOf(a, b, c, from)[2]);
    });
    wide *= area / seen;
  }
  faces(function (a, b, c) {
    leafFace(
      a,
      b,
      c,
      from,
      toneAt(
        tree,
        [0, 1, 2].map((i) => ((a[i] + b[i] + c[i]) / 3) * tree.scale),
        normalOf(a, b, c, from),
      ),
      [a, b, c].map((p) => (TOP * (p[2] - z0)) / (skin.high - z0)),
    );
  });
}

// a tuft of needles: five corners round its middle, pulled in and out, a
// point over and one under them - 10 faces; or (plain) three sides to a
// point, open under
function tuft(l, plain, low, high, turn, whole) {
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

    leafFace(rim[i], rim[j], top, from, mix(low, high, i & 1 ? 0.8 : 0.5), [
      0,
      0,
      TOP,
    ]);
    if (whole) leafFace(rim[i], rim[j], under, from, low, [0, 0, 0]);
  }
}

// a three-sided pyramid of needles, r wide at z0, its point at z1; closed
// under or not; shown: how high it is covered from by the one over it
// (none: its point), dark in under that
function pyramid(x, y, z0, z1, r, turn, rgb, under, shown) {
  var p = [0, 1, 2].map(function (i) {
      var a = turn + (2 * Math.PI * i) / 3;

      return [x + Math.cos(a) * r, y + Math.sin(a) * r, z0];
    }),
    top = [x, y, z1],
    from = [x, y, z0 + (z1 - z0) * 0.2],
    // (shown under 0: the tiers one pyramid)
    one = shown < 0,
    d = [0, 0, shown ? (z1 - z0) / (shown - z0) : TOP],
    tone = shown > 0 ? [1.12, 1.12, Math.max(0.1, 1.12 - 0.5 * d[2])] : null;

  for (var i = 0; i < 3; i++)
    tri(
      p[i],
      p[(i + 1) % 3],
      top,
      from,
      rgb,
      one ? MATERIAL.TIERS : MATERIAL.LEAVES,
      one ? [SIDE, SIDE * 2, 1] : d,
      tone,
    );
  if (under) leafFace(p[0], p[1], p[2], from, under, [0, 0, 0]);
}

/* --- The kinds ---------------------------------------------------------- */

// how round a kind's crown is made, at levels 0, 1 and 2
var ROUND = {
  oak: [
    [7, 4],
    [5, 2],
    [5, 2],
  ],
  beech: [
    [7, 4],
    [5, 2],
    [5, 2],
  ],
  ash: [
    [7, 4],
    [5, 2],
    [5, 2],
  ],
  alder: [
    [6, 5],
    [5, 2],
    [5, 2],
  ],
  birch: [
    [6, 5],
    [5, 2],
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

function broadleaf(name, tree, k, leaves) {
  var skin = tree.skin || (tree.skin = skinOf(tree)),
    birch = name === "birch",
    // the trunk ends inside the leaves
    to = Math.min(
      skin.low + (skin.high - skin.low) * 0.3,
      tree.plan.trunk.height,
    );

  if (!leaves)
    trunkOf(
      tree,
      k < 2 ? to : Math.max(to, tree.plan.trunk.height),
      k === 0 ? 4 : 3,
      {
        // far off three faces, their point inside the leaves
        point: k > 1,
        m: birch ? MATERIAL.BIRCH : MATERIAL.PLAIN,
        v0: birch ? 0 : undefined,
        v1: birch ? to / 40 : undefined,
      },
    );
  // how big the crown looks near by: as big at every level
  if (tree.seen === undefined) {
    var had = [W.v, W.t];

    tree.seen = crown(tree, skin, ROUND[name][0][0], ROUND[name][0][1]);
    W.v = had[0];
    W.t = had[1];
  }
  if (k === 3) {
    dome(tree, skin, tree.seen, leaves ? 3 : 4);
    return;
  }
  // the limbs an open crown stands on, where they show under it
  if (k === 0 && name === "ash")
    tree.plan.branches.forEach(function (b) {
      if (b.to[2] < skin.low + 9)
        limb(b.from, b.to, b.ra, b.rb, 3, tree.kind.bark[0], {});
    });
  crown(
    tree,
    skin,
    ROUND[name][k][0],
    ROUND[name][k][1],
    k === 2,
    // (an ash's lobes stand before one another)
    k > 0 ? tree.seen * (/^ash/.test(name) ? 0.97 : 1) : 0,
  );
}

// a branch as one face, seen from over it: ra to either side at a, its point
// at b
function splinter(a, b, ra, rgb) {
  var l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    x = (-(b[1] - a[1]) / l) * ra,
    y = ((b[0] - a[0]) / l) * ra;

  tri(
    [a[0] + x, a[1] + y, a[2]],
    [a[0] - x, a[1] - y, a[2]],
    b,
    [a[0], a[1], a[2] - 100],
    rgb,
    MATERIAL.PLAIN,
    [0.3, 0.3, 0.3],
  );
}

function pine(tree, k, leaves, whole) {
  var c = tones(tree.kind),
    plan = tree.plan,
    tufts = plan.lobes.length;

  if (k > 1) {
    // the tufts by twos and threes: a pyramid where each lot of them is
    if (!leaves) trunkOf(tree, plan.trunk.height, 3, { point: true });

    // (what casts for it a few pixels tall: two)
    var two = leaves && k === 3,
      lots = two
        ? [
            [1, 2, 3, 4, 5, 6],
            [7, 8, 9, 0],
          ]
        : [
            [1, 4],
            [2, 5],
            [3, 6],
            [7, 8, 9, 0],
          ];

    lots.forEach(function (list, i) {
      var last = i === lots.length - 1;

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
        last ? z - 5 : z - (two ? 6 : 4),
        last ? plan.lobes[0][2] + plan.lobes[0][5] : z + (two ? 5 : 4),
        r * (!two ? 2.65 : last ? 3.1 : 4.1),
        i,
        mix(c[0], c[1], 0.7),
      );
    });
    return;
  }
  trunkOf(tree, plan.trunk.height, k === 0 ? 4 : 3, { point: k > 0 });
  plan.branches.forEach(function (b, i) {
    // the last three are bare stubs: too thin to show further off, where a
    // branch is a flat splinter, looking up
    if (k > 0) {
      if (i < tufts - 1) splinter(b.from, b.to, b.ra * 1.5, barkOf(tree.kind));
      return;
    }
    limb(b.from, b.to, b.ra * 1.25, 0, 3, barkOf(tree.kind), {});
  });
  plan.lobes.forEach(function (l, i) {
    tuft(
      l,
      k > 0,
      mix(c[0], c[1], 0.45),
      mix(c[1], c[2], 0.35),
      i * 1.1,
      whole,
    );
  });
}

// the spruce, in the owner's words: three three-sided pyramids stacked, each
// pulled down over the one under it, on one tall three-sided pyramid of a
// trunk that shows under the lowest; one turn to them all. As tall and as
// wide as the generator's cone
export var TIERS = [
  // from, to (units up), how wide
  [12.5, 33.5, 19.5],
  [23.5, 44, 14.4],
  [34.5, 54.5, 9.2],
];

TIERS.forEach(function (t, i) {
  var over = TIERS[i + 1];

  // how high it is seen to: where the tier over it comes down on its sides,
  // or its point
  t.push(
    over
      ? t[1] - ((t[1] - over[0]) * over[2]) / t[2] + 4
      : t[0] + (t[1] - t[0]) / TOP,
  );
});

// the trunk: from, to and how wide, as a tier's; and the pyramid all of a
// spruce is in
export var TRUNK = [-SUNK, 30, 3.8, 30],
  ENVELOPE = [
    6,
    TIERS[2][1],
    (TIERS[0][2] * (TIERS[2][1] - 6)) / (TIERS[2][1] - TIERS[0][0]),
  ];

/** A spruce's tier i, linear, 0..1 - or its trunk, 3 (trees.js, far off). */
export function tierColour(i) {
  var kind = treeOf("spruce", 1).kind,
    c = tones(kind);

  if (i === 3) return kind.bark[1].map((v) => toLinear(v / 255));

  return mix(c[0], c[1], 0.5 + i * 0.16).map((v) => toLinear(v / 255));
}

function spruce(tree, k, leaves, whole) {
  var c = tones(tree.kind),
    turn = 0.5 + (tree.seed % 7);

  // the first two levels are one: nothing changes between them
  if (k === 3 && leaves)
    // what casts for it: as much shade as the three's
    return pyramid(0, 0, 1, TIERS[2][1], 16.4, turn, c[1]);
  if (k === 3) {
    // the three's rims stand on one pyramid: it, and down to where its foot
    // hides the trunk's; trees.js finds the tiers and the trunk in it
    pyramid(
      0,
      0,
      ENVELOPE[0],
      ENVELOPE[1],
      ENVELOPE[2],
      turn,
      mix(c[0], c[1], 0.58),
      null,
      -1,
    );
    return;
  }
  if (!leaves)
    limb(
      [0, 0, TRUNK[0]],
      [0, 0, TRUNK[1]],
      TRUNK[2],
      0,
      3,
      tree.kind.bark[1],
      {
        turn: turn,
      },
    );
  TIERS.forEach(function (t, i) {
    var over = TIERS[i + 1];

    pyramid(
      // (each right over the last: far off they are one)
      0,
      0,
      t[0],
      t[1],
      t[2],
      turn,
      mix(c[0], c[1], 0.5 + i * 0.16),
      whole ? dark(c[0], 0.75) : null,
      // where the tier over it comes down on its sides
      over ? t[3] : 0,
    );
  });
}

// dead wood a few pixels wide: a stump its cut end and a face down each side
// of it, a trunk that lies its two upper sides, further still its top alone
function lump(tree, stump, k, rgb, m) {
  var plan = tree.plan;

  if (stump) {
    var t = plan.trunk,
      top = [],
      foot = [],
      mid = [0, 0, 0];

    for (var i = 0; i < 3; i++) {
      var a = (2 * Math.PI * i) / 3,
        b = a + Math.PI / 3;

      top.push([
        Math.cos(a) * t.top * 1.6,
        Math.sin(a) * t.top * 1.6,
        t.height,
      ]);
      foot.push([Math.cos(b) * t.foot * 1.8, Math.sin(b) * t.foot * 1.8, -1]);
    }
    tri(top[0], top[1], top[2], mid, rgb, MATERIAL.PLAIN);
    for (i = 0; i < 3; i++)
      tri(
        top[i],
        top[(i + 1) % 3],
        foot[i],
        mid,
        barkOf(tree.kind),
        m,
        [0.3, 0.3, 0],
      );
    return;
  }
  plan.branches.forEach(function (b) {
    if (b.ra <= 1) return;

    var l = Math.hypot(b.to[0] - b.from[0], b.to[1] - b.from[1]) || 1,
      x = -(b.to[1] - b.from[1]) / l,
      y = (b.to[0] - b.from[0]) / l,
      mid = [0, 1, 2].map((i) => (b.from[i] + b.to[i]) / 2);

    function edge(side, up) {
      return [
        [
          b.from[0] + x * b.ra * side,
          b.from[1] + y * b.ra * side,
          b.from[2] + b.ra * up,
        ],
        [
          b.to[0] + x * b.rb * side,
          b.to[1] + y * b.rb * side,
          b.to[2] + b.rb * up,
        ],
      ];
    }

    function side(p, q) {
      var d = [p[0], p[1], q[0], q[1]].map((c, i) =>
        i < 2 && k === 2 ? TOP : k === 2 ? 0.1 : 0.55,
      );

      tri(p[0], p[1], q[1], [mid[0], mid[1], -9], rgb, m, [d[0], d[1], d[3]]);
      tri(p[0], q[1], q[0], [mid[0], mid[1], -9], rgb, m, [d[0], d[3], d[2]]);
    }

    if (k === 2) {
      side(edge(0, 1), edge(1.1, -0.6));
      side(edge(0, 1), edge(-1.1, -0.6));
    } else side(edge(1.35, 0.8), edge(-1.35, 0.8));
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
    face1 = mix(bark, kind.bark[2], 0.6),
    t = plan.trunk;

  if (k > 1 && (stump || lying)) {
    lump(tree, stump, k, stump && face ? face1 : bark, m);
    return;
  }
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
    if (k > 1 && (name !== "deadtree" || b.ra < 0.6)) return;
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
    // a few pixels tall: a post without its top, its arms spikes
    if (k === 3)
      return limb(a, b, ra * fat, a[2] < 0 ? rb * fat : 0, sides, sage, {
        m: MATERIAL.RIBS,
      });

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
      if (k < 3) limb(b[i].from, bend, b[i].ra, up.ra, 3, green, {});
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
    if (k > 1 && i > 4) return;

    var wide = l[3] > l[4] ? 0 : 1,
      big = k < 2 ? 1.08 : 1.2,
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
        p = [l[0], l[1], l[2] + Math.sin(a) * l[5] * big];

      p[wide] += Math.cos(a) * w * big;
      rim.push(p);
    }
    for (j = 0; j < n; j++) {
      var q = rim[(j + 1) % n],
        // in the light towards the rim's top
        up = (rim[j][2] + q[2]) / 2 > l[2] ? 0.75 : 0.25,
        rgb = mix(c[0], c[1], up + (l[2] > 7 ? 0.35 : 0));

      var d = [rim[j], q, l].map(
        (c) => TOP * Math.max(0, (c[2] - l[2]) / l[5]),
      );

      leafFace(rim[j], q, f, l, rgb, d);
      leafFace(rim[j], q, b, l, rgb, d);
    }
  });
}

/* --- Stones ------------------------------------------------------------- */

// a stone near by: rings of it, of how far out it goes: its foot (in the
// ground), its belly and its shoulder
var STONE = { n: 6, rings: [0.9, 1.04, 0.62] },
  // how thick one is that keeps more than a tent's sides further off, units
  BIG = 3;

function stones(name, k) {
  layout(name).forEach(function (s, i) {
    var from = [s.x - TILE / 2, s.y - TILE / 2, 0],
      high = stoneAt(s, s.x, s.y),
      big = s.r >= BIG;

    // n corners round it, d of its size out, z up, a turned
    function ring(n, d, z, a) {
      var out = [];

      for (var j = 0; j < n; j++) {
        var b = (2 * Math.PI * j) / n + i + a,
          u = Math.cos(b) * s.r * s.long * d,
          v = Math.sin(b) * s.r * d,
          c = Math.cos(s.turn),
          t = Math.sin(s.turn);

        out.push([from[0] + u * c - v * t, from[1] + u * t + v * c, z]);
      }
      return out;
    }

    // its faces at level k, made `wide` times as wide
    function faces(k, wide, put) {
      // sides from ring a up to b, which stands half a side on
      function sides(a, b) {
        for (var j = 0; j < a.length; j++) {
          var j1 = (j + 1) % a.length;

          put(a[j], a[j1], b[j]);
          put(b[j], b[j1], a[j1]);
        }
      }

      function tent(a, z) {
        for (var j = 0; j < a.length; j++)
          put(a[j], a[(j + 1) % a.length], [from[0], from[1], z]);
      }

      function lid(a) {
        for (var j = 2; j < a.length; j++) put(a[0], a[j - 1], a[j]);
      }

      if (k === 0) {
        var n = STONE.n - (big ? 0 : 1),
          r = STONE.rings.map(function (d, at) {
            return ring(
              n,
              d * 1.1,
              at === 0 ? -SUNK / 2 : at === 1 ? high * 0.4 : high * 0.86,
              (at * Math.PI) / n,
            );
          });

        sides(r[0], r[1]);
        sides(r[1], r[2]);
        tent(r[2], high * 1.04);
      } else if (k === 1) {
        // three corners at its foot, as many over them: a boulder, not a
        // post
        var top = ring(3, wide * 0.66, high * 0.95, Math.PI / 3);

        sides(ring(3, wide, -0.4, 0), top);
        lid(top);
      } else if (k === 2 && big) {
        // its top, and a side down from each edge of it to a point
        var over = ring(3, wide * 0.76, high * 0.95, 0),
          foot = ring(3, wide * 0.8, -0.4, Math.PI / 3);

        lid(over);
        for (var j = 0; j < 3; j++) put(over[j], over[(j + 1) % 3], foot[j]);
      }
      // a few pixels of it: its top
      else lid(ring(big ? 4 : 3, wide, high * 0.85, 0));
    }

    function seen(k, wide) {
      var all = 0;

      faces(k, wide, function (a, b, c) {
        all += areaOf(a, b, c) * seenOf(normalOf(a, b, c, from)[2]);
      });

      return all;
    }

    var wide = 1.2;

    for (var n = 0; k > 0 && n < 5; n++)
      wide = Math.min(
        [1, 1.75, 2.1, 1.55][k],
        wide * Math.sqrt(seen(0, 1) / seen(k, wide)),
      );

    var at = 0;

    faces(k, wide * fat, function (a, b, c) {
      // far off half of what is seen of them is a top, half a side
      stoneFace(s, a, b, c, from, high, k === 3 && (at++ + i) & 1);
    });
  });
}

// a stone's tone by which way it looks, as 2D had it: its top the lightest,
// its sides the next two
function stoneFace(s, a, b, c, from, high, side) {
  var n = normalOf(a, b, c, from);

  tri(
    a,
    b,
    c,
    from,
    n[2] > 0.88 && !side
      ? s.colours[0]
      : n[2] > 0.5 && !side
        ? mix(s.colours[0], s.colours[1], 0.6)
        : n[2] > -0.05 && !side
          ? mix(s.colours[1], s.colours[2], 0.35)
          : s.colours[2],
    MATERIAL.PLAIN,
    // the snow comes down from its top
    [a, b, c].map((p) => TOP * Math.max(0, Math.min(1, p[2] / high))),
  );
}

/* --- Levels ------------------------------------------------------------- */

// a name's models made: the whole one, what casts near and far, then its
// levels (undefined: not made yet; what casts may be null)
var MADE = new Map(),
  GROWN = new Map(),
  WHOLE = 0,
  NEAR = 1,
  FAR = 2,
  LEVEL = 3;

function madeOf(name) {
  var made = MADE.get(name);

  if (made === undefined) {
    // alloc: once a name
    made = new Array(LEVEL + LEVELS).fill(undefined);
    MADE.set(name, made);
  }

  return made;
}

// how much wider than its own sums say a level's stones or posts are made
// (sized)
var fat = 1;

/**
 * How much of the picture a model takes over level ground, from 4 ways
 * round it at 40 degrees up, in quarters of a unit: what hides behind
 * another part of it or is under the ground is not counted.
 */
// @hot a model made to be as much of the picture as another: six times
export function coverOf(g) {
  var N = COVER,
    p = g.positions,
    index = g.indices,
    seen = COVERED,
    all = 0,
    up = Math.sin((40 * Math.PI) / 180),
    out = Math.cos((40 * Math.PI) / 180),
    i,
    o,
    x,
    y,
    z;

  for (var way = 0; way < 4; way++) {
    var c = Math.cos(way * (Math.PI / 2) + 0.4),
      s = Math.sin(way * (Math.PI / 2) + 0.4);

    seen.fill(0);
    for (var t = 0; t < index.length; t += 3) {
      // the triangle's corners a, b, d in the picture, and how high each is
      o = index[t] * 3;
      x = (p[o] * c - p[o + 2] * s) * TILE;
      z = (p[o] * s + p[o + 2] * c) * TILE;
      y = p[o + 1] * TILE;

      var ax = x * 2 + N / 2,
        ay = (y * out - z * up) * 2 + N / 3,
        az = y;

      o = index[t + 1] * 3;
      x = (p[o] * c - p[o + 2] * s) * TILE;
      z = (p[o] * s + p[o + 2] * c) * TILE;
      y = p[o + 1] * TILE;

      var bx = x * 2 + N / 2,
        by = (y * out - z * up) * 2 + N / 3,
        bz = y;

      o = index[t + 2] * 3;
      x = (p[o] * c - p[o + 2] * s) * TILE;
      z = (p[o] * s + p[o + 2] * c) * TILE;
      y = p[o + 1] * TILE;

      var dx = x * 2 + N / 2,
        dy = (y * out - z * up) * 2 + N / 3,
        dz = y,
        area = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);

      if (Math.abs(area) < 1e-9) continue;
      for (
        var j = Math.max(0, Math.ceil(Math.min(ay, by, dy)));
        j <= Math.min(N - 1, Math.max(ay, by, dy));
        j++
      )
        for (
          i = Math.max(0, Math.ceil(Math.min(ax, bx, dx)));
          i <= Math.min(N - 1, Math.max(ax, bx, dx));
          i++
        ) {
          var u = ((i - ax) * (dy - ay) - (j - ay) * (dx - ax)) / area,
            v = ((bx - ax) * (j - ay) - (by - ay) * (i - ax)) / area;

          if (u < 0 || v < 0 || u + v > 1) continue;
          if (az + (bz - az) * u + (dz - az) * v < 0) continue;
          seen[j * N + i] = 1;
        }
    }
    for (i = 0; i < seen.length; i++) all += seen[i];
  }

  return all / 4;
}

// coverOf's picture, a side, and what of it is covered
var COVER = 160,
  COVERED = new Uint8Array(COVER * COVER);

// level k of a heap of stones or a saguaro as much of the picture as its
// nearest: its stones, its posts so much wider
function sized(name, k) {
  var want = coverOf(plantModel(name, 0)),
    g;

  fat = 1;
  for (var n = 0; n < 5; n++) {
    g = make(name, k);

    var has = coverOf(g);

    if (Math.abs(has / want - 1) < 0.02) break;
    fat *= Math.pow(want / has, /stone/.test(name) ? 0.6 : 1);
  }
  fat = 1;

  return g;
}

function treeOf(kind, seed) {
  var tree = GROWN.get(kind + seed);

  if (!tree) GROWN.set(kind + seed, (tree = grown(kind, seed)));

  return tree;
}

function make(name, k, leaves, whole) {
  var m = /^([a-z]+)-(\d+)$/.exec(name),
    foot = 0;

  reset(W);
  if (m === null || /stone/.test(name)) {
    scale = 1;
    stones(name, k);
  } else {
    var kind = m[1].replace(/^snow/, ""),
      tree = treeOf(kind, +m[2]);

    scale = tree.scale;
    foot = tree.foot;
    if (ROUND[kind]) broadleaf(kind, tree, k, leaves);
    else if (kind === "pine") pine(tree, k, leaves, whole);
    else if (kind === "spruce") spruce(tree, k, leaves, whole);
    else if (kind === "cactus") cactus(tree, k);
    else if (kind === "pricklypear") pear(tree, k);
    else bare(kind, tree, k);
  }

  var g = finish(W);

  if (m !== null && ROUND[m[1].replace(/^snow/, "")]) evened(g);
  g.bounds = boundsOf(g);
  // how thick a tree is at its foot, units: it lies on that much of itself
  g.foot = foot;
  return g;
}

// a crown's snow made to lie on as much of what is seen of it as there is
// (trees.js: at a share s down to 0.95 (1 - sqrt(s)), a tier's own): how
// high its corners are said to be, by how much of the crown is higher
// @hot a broadleaf's model made
function evened(g) {
  var d = g.details,
    p = g.positions,
    STEPS = 8,
    BINS = 256,
    over = OVER;

  for (var pass = 0; pass < 4; pass++) {
    over.fill(0);
    for (var t = 0; t < g.indices.length; t += 3) {
      var a = g.indices[t],
        b = g.indices[t + 1],
        c = g.indices[t + 2];

      if (d[a * 4] !== MATERIAL.LEAVES) continue;

      var size =
        area(
          p[a * 3],
          p[a * 3 + 1],
          p[a * 3 + 2],
          p[b * 3],
          p[b * 3 + 1],
          p[b * 3 + 2],
          p[c * 3],
          p[c * 3 + 1],
          p[c * 3 + 2],
        ) * seenOf(g.normals[a * 3 + 1] / 127);

      for (var i = 0; i < STEPS; i++)
        for (var j = 0; j < STEPS - i; j++) {
          var u = (i + 0.33) / STEPS,
            w = (j + 0.33) / STEPS;

          over[
            Math.round(
              d[a * 4 + 1] * (1 - u - w) + d[b * 4 + 1] * u + d[c * 4 + 1] * w,
            )
          ] += size;
        }
    }
    for (i = BINS - 1; i >= 0; i--) over[i] += over[i + 1];
    for (var v = 0; v < g.vertices; v++)
      if (d[v * 4] === MATERIAL.LEAVES) {
        var was = d[v * 4 + 1],
          share = over[was] / (over[0] || 1);

        d[v * 4 + 1] = Math.round(
          (was + 255 * 0.95 * (1 - Math.sqrt(share))) / 2,
        );
      }
  }
}

// evened's: how much of a crown is as high or higher, by how high
var OVER = new Float64Array(257);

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
 * A tree as it goes over and lies: its nearest level with the undersides of
 * its tiers and tufts, which nothing sees of one that stands.
 */
export function wholeModel(name) {
  var made = madeOf(name),
    g = made[WHOLE];

  if (g === undefined) made[WHOLE] = g = make(name, 0, false, true);

  return g;
}

/**
 * What casts a plant's shadow where its level 1 is drawn, or (far) those
 * past it: fewer faces than are seen, no trunk where that is a line under a
 * pixel wide, nothing for what lies low. A spruce casts as it is drawn, tier
 * on tier, as near by: no line of shade goes out at the switch. Null: none.
 */
export function castModel(name, far) {
  var made = madeOf(name),
    slot = far ? FAR : NEAR,
    g = made[slot];

  if (g !== undefined) return g;
  if (/^spruce/.test(name)) g = make(name, far ? 3 : 1, true);
  else if (/^pine/.test(name)) g = far ? make(name, 3, true) : make(name, 2);
  else if (far && /stone|log|stump/.test(name)) g = null;
  else g = make(name, 3, far);
  made[slot] = g;
  return g;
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
      seen = area * seenOf(ny);

    all += seen;
    for (var i = 0; i < 3; i++)
      sum[i] +=
        (seen *
          lightOf(ny) *
          (g.colors[a + i] + g.colors[b + i] + g.colors[c + i])) /
        3;
  }
  return sum.map((v) => v / (all || 1));
}

// a coarser level's colours moved to the mean the first shows
function matched(g, first, dim) {
  var want = meanColour(first),
    has = meanColour(g);

  for (var i = 0; i < g.colors.length; i++)
    g.colors[i] = Math.min(
      255,
      Math.round((g.colors[i] * want[i % 3] * dim) / (has[i % 3] || 1)),
    );
  return g;
}

/**
 * The model of `name` - a tree's ("oak-1"; data/trees) or a tile of stones'
 * ("stone0-m"; data/rocks) - at level k (under LEVELS), made once. The first is
 * closed on every side, for one lying (`foot`: how thick its trunk is).
 */
export function plantModel(name, k) {
  var made = madeOf(name),
    g = made[LEVEL + k];

  if (g === undefined) {
    g =
      (k > 1 && /stone/.test(name)) || (k === 3 && /^cactus/.test(name))
        ? sized(name, k)
        : make(name, k);
    // (a far spruce's own corners are of its tiers' mean colour: trees.js
    // draws the tiers' and the trunk's own)
    if (k === 3 && /^spruce/.test(name))
      matched(g, castModel(name, false), 0.96);
    else if (k > 0) matched(g, plantModel(name, 0), 1);
    made[LEVEL + k] = g;
  }
  return g;
}
