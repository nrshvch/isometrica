/**
 * The street vehicles as models that are one body (go3d step 11): a type's
 * sections (shared/gen/vehicleshapes) lofted into a closed body (shared/loft)
 * - sides leaning in to a narrower roof, the glass sloped - with what the
 * generator's boxes (shared/gen/vehicles) put on it painted into a texture
 * lying on that surface: glass, lamps, bumpers, grille, doors, bands,
 * shutters, a firm's emblem. Only what has depth in life stays geometry:
 * wheels, a cab's sign, a lamp bar, a ladder, a tipper's body and load.
 * Three levels; one atlas for every type (atlas()), its alpha how much of a
 * texel is the car's own paint. No three in here: numbers in, numbers out.
 * See packages/isometrica/.claude/skills/generators/models.md.
 */
import { TYPES, PARTS } from "isometrica/shared/gen/vehicles";
import { NAMES as BRAND_NAMES } from "isometrica/shared/gen/brands";
import { SHAPES } from "isometrica/shared/gen/vehicleshapes";
import { loft, merge } from "shared/loft";
import { shelves } from "shared/texel";

// units a tile (shared/gen/vehicles TILE)
var UNITS = 32;

// texels a unit of the generator's: a saloon's side 104 across
export var TEXELS = 8;

// the atlas's width, texels; a chart's margin, its edge texels repeated
// there so a smaller mip does not bleed the chart beside it in
var WIDTH = 1024,
  PAD = 2;

// how far a box may stand out of a body and still be paint on it, units
var PROUD = 0.32,
  // glass keeps this far in from a body's edge, along and up: its pillars
  // and the rail under the roof
  PILLAR = 0.45,
  RAIL = 0.4,
  // how near a screen's foot a band round the cabin must be to cross it
  BAND = 0.25,
  // a tyre stands this far out of the body's side
  TYRE_OUT = 0.12,
  TYRE_WIDE = 1.4,
  // how thick a plate lying on a kept box is drawn
  FLAT = 0.04,
  WHITE = [255, 255, 255],
  BLACK = [0, 0, 0],
  HUB = [168, 170, 176, 0],
  GRILLE = [40, 40, 46, 0],
  // a line between two panels: what is under it this much darker
  SEAM = 0.72;

function same(a, b) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

// a part colour as a texel: [r, g, b, 0]
function plain(c) {
  return [c[0], c[1], c[2], 0];
}

var GLASS = plain(PARTS.glass),
  TYRE = plain(PARTS.tyre),
  CHASSIS = plain(PARTS.chassis);

/**
 * A type's boxes for a look (a colour's or a firm's key), each with its
 * colour as a texel: [r, g, b, paint] - painted black, and how much of the
 * car's own paint comes on top (0..255), found by building it twice.
 */
export function boxesOf(name, key) {
  var T = TYPES[name],
    white = T.build(WHITE, key || ""),
    black = T.build(BLACK, key || "");

  if (T.lamps) {
    white = white.concat(T.lamps()[0]);
    black = black.concat(T.lamps()[0]);
  }
  return black.map(function (b, i) {
    var w = white[i].color,
      c = b.color;

    return {
      l0: b.l0,
      l1: b.l1,
      w0: b.w0,
      w1: b.w1,
      z0: b.z0,
      z1: b.z1,
      src: c,
      col: [
        Math.round(c[0]),
        Math.round(c[1]),
        Math.round(c[2]),
        Math.round(Math.max(w[0] - c[0], w[1] - c[1], w[2] - c[2])),
      ],
    };
  });
}

// a body's sections with what is asked of them often
function Body(shape, W) {
  var s = shape.sections;

  this.shape = shape;
  this.sections = s;
  this.W = W;
  this.la = s[0].l;
  this.lb = s[s.length - 1].l;
  this.top = 0;
  this.floor = Infinity;
  for (var i = 0; i < s.length; i++) {
    this.top = Math.max(this.top, s[i].zT);
    this.floor = Math.min(this.floor, s[i].zF);
  }
  // its colour: a part's by name, or (partsOf) the biggest box's it stands for
  this.base = shape.base ? plain(PARTS[shape.base]) : null;
}

// field f of the sections at l, between the two it lies in; none outside
Body.prototype.at = function (f, l) {
  var s = this.sections;

  if (l < this.la || l > this.lb) return -Infinity;
  for (var i = 0; i + 1 < s.length; i++)
    if (l <= s[i + 1].l && s[i + 1].l > s[i].l)
      return (
        s[i][f] +
        ((s[i + 1][f] - s[i][f]) * (l - s[i].l)) / (s[i + 1].l - s[i].l)
      );
  return s[s.length - 1][f];
};

// the highest the roof's edge stands between l0 and l1
Body.prototype.topOver = function (l0, l1) {
  var s = this.sections,
    top = Math.max(
      this.at("zT", Math.max(l0, this.la)),
      this.at("zT", Math.min(l1, this.lb)),
    );

  for (var i = 0; i < s.length; i++)
    if (s[i].l >= l0 && s[i].l <= l1) top = Math.max(top, s[i].zT);
  return top;
};

/**
 * A type's look sorted (the rule: models.md): the boxes its bodies replace
 * dropped; those lying on a body's face, proud of it by no more than PROUD,
 * as paint on that face (decals: {body, face, box}) - face "a" its side at
 * w < 0, "b" the other, "front", "back", "top"; its wheels' axles; and the
 * boxes kept as geometry.
 */
export function partsOf(name, key) {
  var T = TYPES[name],
    W = T.width,
    bodies = SHAPES[name].bodies.map(function (shape) {
      return new Body(shape, W);
    }),
    out = { bodies: bodies, wheels: [], decals: [], kept: [], dropped: 0 },
    volumes = bodies.map(function () {
      return 0;
    });

  boxesOf(name, key).forEach(function (b) {
    // a pair of wheels: tyre from side to side, on the ground
    if (same(b.src, PARTS.tyre) && b.z0 === 0 && b.w0 < 0 && b.w1 > W) {
      out.wheels.push({ l: (b.l0 + b.l1) / 2, r: b.z1 / 2 });
      return;
    }

    var painted = false,
      inside = false;

    bodies.forEach(function (body, k) {
      var overL = b.l1 > body.la && b.l0 < body.lb,
        overW = b.w1 > 0 && b.w0 < W,
        overZ = b.z1 > body.floor && b.z0 < body.top,
        top = body.topOver(b.l0, b.l1);

      function decal(face) {
        out.decals.push({ body: k, face: face, box: b });
        painted = true;
      }
      // a thin skin on the roof or a bed's floor, flush with it
      if (
        overL &&
        overW &&
        b.z1 - b.z0 <= 0.65 &&
        Math.abs(b.z1 - top) <= 0.05 &&
        b.w0 >= -PROUD &&
        b.w1 <= W + PROUD
      )
        return decal("top");
      if (overW && overZ) {
        if (b.l0 < body.la && body.la - b.l0 <= PROUD && b.l1 >= body.la)
          decal("front");
        if (b.l1 > body.lb && b.l1 - body.lb <= PROUD && b.l0 <= body.lb)
          decal("back");
      }
      if (overL && overZ) {
        if (b.w0 < 0 && -b.w0 <= PROUD && b.w1 >= 0) decal("a");
        if (b.w1 > W && b.w1 - W <= PROUD && b.w0 <= W) decal("b");
      }
      if (
        b.l0 >= body.la - PROUD &&
        b.l1 <= body.lb + PROUD &&
        b.w0 >= -PROUD &&
        b.w1 <= W + PROUD &&
        b.z0 >= body.floor - 0.05 &&
        b.z1 <= top + 0.05
      ) {
        inside = true;
        // a band round the cabin's foot (a police car's): thin, from side
        // to side, under the roof - paint along both sides and across
        // under the screens, where the body's top passes through it
        if (
          b.z1 - b.z0 <= 1 &&
          b.w1 - b.w0 >= 0.7 * W &&
          b.z0 > body.floor + 1 &&
          b.z1 < top - 0.5 &&
          !same(b.src, PARTS.glass)
        ) {
          decal("a");
          decal("b");
          decal("band");
        }

        var v = (b.l1 - b.l0) * (b.w1 - b.w0) * (b.z1 - b.z0);

        // the body is the colour of the biggest box it stands for
        if (
          !body.shape.base &&
          !painted &&
          !same(b.src, PARTS.glass) &&
          v > volumes[k]
        ) {
          volumes[k] = v;
          body.base = b.col;
        }
      }
    });
    // glass is never a box of its own: where no face took it, the body's
    // own glass (its shape's screens and panes) stands for it
    if (painted || inside || same(b.src, PARTS.glass)) {
      if (!painted) out.dropped++;
      return;
    }
    // a thin plate on a box that is kept (a tipper's tail lamps): flat on
    // it, as paint would be
    if (b.l1 - b.l0 <= PROUD) {
      if (b.l0 + b.l1 > T.length) b.l1 = b.l0 + FLAT;
      else b.l0 = b.l1 - FLAT;
    }
    // a lamp lit over the same lamp unlit: the later one
    for (var i = 0; i < out.kept.length; i++) {
      var o = out.kept[i];

      if (
        o.l0 === b.l0 &&
        o.l1 === b.l1 &&
        o.w0 === b.w0 &&
        o.w1 === b.w1 &&
        o.z0 === b.z0 &&
        o.z1 === b.z1
      ) {
        out.kept[i] = b;
        return;
      }
    }
    // a smaller box of the same stuff on top of the last one (gravel
    // heaped in a tipper): one heap with it, sloped, not steps
    var under = out.kept[out.kept.length - 1];

    if (
      under &&
      b.z0 === (under.heap ? under.heap[under.heap.length - 1].z1 : under.z1) &&
      within(b, under.heap ? under.heap[under.heap.length - 1] : under) &&
      Math.abs(b.src[0] - under.src[0]) +
        Math.abs(b.src[1] - under.src[1]) +
        Math.abs(b.src[2] - under.src[2]) <
        90
    ) {
      under.heap = (under.heap || [under]).concat([b]);
      return;
    }
    out.kept.push(b);
  });
  bodies.forEach(function (body) {
    if (body.base === null) body.base = [255, 255, 255, 0];
  });
  return out;
}

// a's footprint inside b's, clear of its edges
function within(a, b) {
  return a.l0 > b.l0 && a.l1 < b.l1 && a.w0 > b.w0 && a.w1 < b.w1;
}

/*
 * Painting. A chart is a face of a body seen square on, TEXELS a unit:
 * its sides by (l, z), its top by (l, w), its ends by (w, z).
 */

function Chart(u0, v0, u1, v1) {
  this.u0 = u0;
  this.v0 = v0;
  this.w = Math.max(1, Math.ceil((u1 - u0) * TEXELS));
  this.h = Math.max(1, Math.ceil((v1 - v0) * TEXELS));
  this.data = new Uint8Array(this.w * this.h * 4);
}

// every texel in the rectangle set to col as far as `where` holds over it
// (sampled 3 x 3: an edge that slants comes out smooth) - or, col a number,
// darkened by it
Chart.prototype.rect = function (u0, v0, u1, v1, col, where) {
  var x0 = Math.max(0, Math.round((u0 - this.u0) * TEXELS)),
    x1 = Math.min(this.w, Math.round((u1 - this.u0) * TEXELS)),
    y0 = Math.max(0, Math.round((v0 - this.v0) * TEXELS)),
    y1 = Math.min(this.h, Math.round((v1 - this.v0) * TEXELS)),
    d = this.data;

  for (var y = y0; y < y1; y++)
    for (var x = x0; x < x1; x++) {
      var k = 1,
        p = (y * this.w + x) * 4;

      if (where) {
        k = 0;
        for (var i = 0; i < 9; i++)
          if (
            where(
              this.u0 + (x + ((i % 3) * 2 + 1) / 6) / TEXELS,
              this.v0 + (y + (((i / 3) | 0) * 2 + 1) / 6) / TEXELS,
            )
          )
            k += 1 / 9;
        if (k === 0) continue;
      }
      for (var c = 0; c < 4; c++)
        d[p + c] =
          typeof col === "number"
            ? d[p + c] * (1 - k + k * col)
            : d[p + c] + (col[c] - d[p + c]) * k;
    }
};

Chart.prototype.all = function (col, where) {
  this.rect(-1e9, -1e9, 1e9, 1e9, col, where);
};

// a body's five charts for a look's decals, painted
function paintBody(body, k, parts, shape) {
  var W = body.W,
    la = body.la,
    lb = body.lb,
    charts = {
      a: new Chart(la, 0, lb, body.top),
      b: new Chart(la, 0, lb, body.top),
      top: new Chart(la, 0, lb, W),
      front: new Chart(0, 0, W, body.top),
      back: new Chart(0, 0, W, body.top),
    },
    s = body.sections,
    mid = W / 2;

  // glass keeps clear of the body's edge seen from the side
  function clear(l, z) {
    return (
      z <= body.at("zT", l) - RAIL &&
      z <= body.at("zT", l - PILLAR) &&
      z <= body.at("zT", l + PILLAR)
    );
  }

  ["a", "b"].forEach(function (side) {
    var c = charts[side];

    c.all(body.base);
    // under the floor: what the furthest level shows for an underside
    c.all(CHASSIS, function (l, z) {
      return z < body.at("zF", l);
    });
    // each wheel's arch, dark round where the tyre turns
    parts.wheels.forEach(function (wh) {
      var r = wh.r + 0.35;

      c.rect(wh.l - r, 0, wh.l + r, wh.r + r, CHASSIS, function (l, z) {
        return (l - wh.l) * (l - wh.l) + (z - wh.r) * (z - wh.r) <= r * r;
      });
    });
    parts.decals.forEach(function (d) {
      var b = d.box;

      if (d.body !== k || d.face !== side) return;
      c.rect(b.l0, b.z0, b.l1, b.z1, b.col, same(b.src, PARTS.glass) && clear);
    });
    // the panes down a car's side, between its screens, but for pillars
    if (shape.glazed) {
      var g0 = s[shape.glazed[0]],
        g1 = s[shape.glazed[1]],
        sill = Math.max(g0.zB, g1.zB) + 0.3;

      c.rect(g0.l, sill, g1.l, body.top, GLASS, function (l, z) {
        return (
          clear(l, z) &&
          !shape.pillars.some(function (p) {
            return l >= p[0] && l <= p[1];
          })
        );
      });
    }
    // the doors' edges
    (shape.doors || [])
      .concat(
        (shape.pillars || []).map(function (p) {
          return (p[0] + p[1]) / 2;
        }),
      )
      .forEach(function (l) {
        var t = 0.5 / TEXELS;

        c.rect(l - t, body.at("zM", l) - 0.6, l + t, body.at("zB", l), SEAM);
      });
    // the tyres themselves, for the level that has no wheels
    parts.wheels.forEach(function (wh) {
      c.rect(wh.l - wh.r, 0, wh.l + wh.r, wh.r * 2, TYRE, function (l, z) {
        return (l - wh.l) * (l - wh.l) + (z - wh.r) * (z - wh.r) <= wh.r * wh.r;
      });
      c.rect(wh.l - wh.r, 0, wh.l + wh.r, wh.r * 2, HUB, function (l, z) {
        return (
          (l - wh.l) * (l - wh.l) + (z - wh.r) * (z - wh.r) <= wh.r * wh.r * 0.3
        );
      });
    });
  });

  charts.top.all(body.base);
  parts.decals.forEach(function (d) {
    var b = d.box;

    if (d.body === k && d.face === "top")
      charts.top.rect(b.l0, b.w0, b.l1, b.w1, b.col);
  });

  ["front", "back"].forEach(function (end) {
    var c = charts[end],
      at = end === "front" ? s[0] : s[s.length - 1],
      lamps = [];

    c.all(body.base);
    c.rect(0, 0, W, at.zF, CHASSIS);
    parts.decals.forEach(function (d) {
      var b = d.box;

      if (d.body !== k || d.face !== end) return;
      c.rect(b.w0, b.z0, b.w1, b.z1, b.col);
      if (same(b.src, PARTS.headlight)) lamps.push(b);
    });
    // a grille between the headlamps
    if (shape.grille && lamps.length === 2) {
      var inner = lamps
        .map(function (b) {
          return b.w0 < mid ? b.w1 : b.w0;
        })
        .sort(function (x, y) {
          return x - y;
        });

      c.rect(
        inner[0] + 0.35,
        lamps[0].z0 + 0.1,
        inner[1] - 0.35,
        lamps[0].z1 - 0.1,
        GRILLE,
      );
    }
  });

  // the screens: glass across the body between two sections, on its top
  // chart and on the end it faces
  (shape.screens || []).forEach(function (sc) {
    var p = s[sc[0]],
      q = s[sc[1]],
      rise = q.zT - p.zT,
      lo = sc[2] !== undefined ? sc[2] : Math.min(p.zT, q.zT) + 0.35,
      hi = sc[3] !== undefined ? sc[3] : Math.max(p.zT, q.zT) - 0.45;

    function half(z) {
      return p.hT + ((q.hT - p.hT) * (z - p.zT)) / rise - PILLAR;
    }
    charts.top.rect(p.l, 0, q.l, W, GLASS, function (l, w) {
      var z = p.zT + (rise * (l - p.l)) / (q.l - p.l);

      return z >= lo && z <= hi && Math.abs(w - mid) <= half(z);
    });
    charts[rise > 0 ? "front" : "back"].rect(
      0,
      lo,
      W,
      hi,
      GLASS,
      function (w, z) {
        return Math.abs(w - mid) <= half(z);
      },
    );
  });
  // a band across under the screens (a police car's, round the cabin's
  // foot): from each screen's foot up it as high as the band's box is,
  // over the glass, as the box stands out of the cabin
  parts.decals.forEach(function (d) {
    var b = d.box;

    if (d.body !== k || d.face !== "band") return;
    (shape.screens || []).forEach(function (sc) {
      var p = s[sc[0]],
        q = s[sc[1]],
        foot = Math.min(p.zT, q.zT);

      if (Math.abs(foot - b.z0) > BAND) return;
      charts.top.rect(p.l, b.w0, q.l, b.w1, b.col, function (l) {
        return body.at("zT", l) <= foot + (b.z1 - b.z0);
      });
      // and on the end the screen faces, where its faces may be mapped
      charts[q.zT > p.zT ? "front" : "back"].rect(
        b.w0,
        foot,
        b.w1,
        foot + (b.z1 - b.z0),
        b.col,
      );
    });
  });
  return charts;
}

// a wheel's face: the tyre, its hub and the hub's cap
function wheelChart(r) {
  var c = new Chart(-r, 0, r, r * 2);

  c.all(TYRE);
  c.all(HUB, function (l, z) {
    return l * l + (z - r) * (z - r) <= r * r * 0.34;
  });
  c.all(CHASSIS, function (l, z) {
    return l * l + (z - r) * (z - r) <= r * r * 0.03;
  });
  return c;
}

function equal(a, b) {
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** The looks a type's texture has a variant for: "" and each firm's. */
export function looksOf(name) {
  var colors = TYPES[name].colors || [];

  return [""].concat(
    BRAND_NAMES.filter(function (b) {
      return colors.indexOf(b) >= 0;
    }),
  );
}

/** The types with a shape: every one the traffic drives. */
export var NAMES = Object.keys(SHAPES);

var ATLAS = null;

// every type painted and packed: the atlas, and each type's charts by name
function build() {
  var rects = [],
    types = {};

  // a chart, or a chart a look, as a rectangle of the atlas
  function place(variants) {
    var c = variants[0],
      r = { chart: c, variants: variants, x: 0, y: 0, step: 0 };

    if (
      variants.every(function (v) {
        return equal(v.data, c.data);
      })
    )
      r.variants = [c];
    // the same picture twice (a cab's roof and a saloon's) is kept once
    for (var i = 0; i < rects.length; i++) {
      var o = rects[i];

      if (
        o.variants.length === r.variants.length &&
        o.chart.w === c.w &&
        o.chart.h === c.h &&
        o.chart.u0 === c.u0 &&
        o.chart.v0 === c.v0 &&
        o.variants.every(function (v, j) {
          return equal(v.data, r.variants[j].data);
        })
      )
        return o;
    }
    rects.push(r);
    return r;
  }

  function swatch(col) {
    var c = new Chart(0, 0, 2 / TEXELS, 2 / TEXELS);

    c.all(col);
    return place([c]);
  }

  NAMES.forEach(function (name) {
    var looks = looksOf(name),
      parts = looks.map(function (key) {
        return partsOf(name, key);
      }),
      first = parts[0],
      t = {
        parts: first,
        looks: looks,
        bodies: [],
        wheel: null,
        swatches: new Map(),
        under: null,
      };

    first.bodies.forEach(function (body, k) {
      var painted = parts.map(function (p) {
          return paintBody(p.bodies[k], k, p, body.shape);
        }),
        charts = {};

      ["a", "b", "top", "front", "back"].forEach(function (face) {
        charts[face] = place(
          painted.map(function (p) {
            return p[face];
          }),
        );
      });
      t.bodies.push(charts);
    });
    if (first.wheels.length) t.wheel = place([wheelChart(first.wheels[0].r)]);
    first.kept.forEach(function (b) {
      var key = b.col.join(",");

      if (!t.swatches.has(key)) t.swatches.set(key, swatch(b.col));
    });
    t.under = swatch(CHASSIS);
    t.tyre = swatch(TYRE);
    types[name] = t;
  });

  var n = rects.length,
    sizes = new Uint16Array(n * 2),
    at = new Uint32Array(n * 2);

  rects.forEach(function (r, i) {
    sizes[i * 2] = r.chart.w + PAD * 2;
    sizes[i * 2 + 1] = (r.chart.h + PAD * 2) * r.variants.length;
  });

  var height = Math.ceil(shelves(sizes, n, WIDTH, at) / 4) * 4,
    data = new Uint8Array(WIDTH * height * 4);

  rects.forEach(function (r, i) {
    var w = r.chart.w,
      h = r.chart.h;

    r.x = at[i * 2] + PAD;
    r.y = at[i * 2 + 1] + PAD;
    r.step = h + PAD * 2;
    r.variants.forEach(function (c, v) {
      // the chart and its margin, the edge texels repeated into it
      for (var y = -PAD; y < h + PAD; y++)
        for (var x = -PAD; x < w + PAD; x++) {
          var from =
              (Math.max(0, Math.min(h - 1, y)) * w +
                Math.max(0, Math.min(w - 1, x))) *
              4,
            to = ((r.y + v * r.step + y) * WIDTH + r.x + x) * 4;

          data[to] = c.data[from];
          data[to + 1] = c.data[from + 1];
          data[to + 2] = c.data[from + 2];
          data[to + 3] = c.data[from + 3];
        }
    });
  });
  ATLAS = { width: WIDTH, height: height, data: data, types: types };
  return ATLAS;
}

/**
 * The atlas every type's model reads: {width, height, data} - RGBA as
 * painted (sRGB), a texel's colour its rgb plus alpha (0..1) times the
 * car's own paint. Row 0 is v = 0.
 */
export function atlas() {
  return ATLAS || build();
}

/*
 * Geometry. A part is lofted in the generator's frame (l, w, z) and its
 * texture found there; then put in the view's: front towards +x, y up,
 * its middle over the origin, in tiles.
 */

var RING = new Float32Array(16 * 3);

// a geometry's vertices from (l, w, z) to the view's frame, with UVs:
// uv(l, w, z, nl, nw, nz, strip, out) fills out[0..2] = u, v, shift
function finish(g, L, W, uv) {
  var n = g.vertices,
    p = g.positions,
    nr = g.normals,
    a = ATLAS,
    out = [0, 0, 0];

  g.uvs = new Float32Array(n * 2);
  g.shifts = new Float32Array(n);
  for (var i = 0; i < n; i++) {
    var o = i * 3,
      l = p[o],
      w = p[o + 1],
      z = p[o + 2],
      nl = nr[o],
      nw = nr[o + 1],
      nz = nr[o + 2];

    out[2] = 0;
    uv(l, w, z, nl, nw, nz, g.strips[i], out);
    g.uvs[i * 2] = out[0] / a.width;
    g.uvs[i * 2 + 1] = out[1] / a.height;
    g.shifts[i] = out[2] / a.height;
    p[o] = (L / 2 - l) / UNITS;
    p[o + 1] = z / UNITS;
    p[o + 2] = (W / 2 - w) / UNITS;
    nr[o] = -nl;
    nr[o + 1] = nz;
    nr[o + 2] = -nw;
  }
  // two axes turned about and two swapped: a mirror, so the triangles
  // turn the other way round
  for (var t = 0; t < g.indices.length; t += 3) {
    var k = g.indices[t + 1];

    g.indices[t + 1] = g.indices[t + 2];
    g.indices[t + 2] = k;
  }
  return g;
}

// texel (u, v) of rectangle r's chart into out, held a little inside it
function texel(r, u, v, out) {
  var c = r.chart,
    x = (u - c.u0) * TEXELS,
    y = (v - c.v0) * TEXELS;

  out[0] = r.x + Math.max(0.25, Math.min(c.w - 0.25, x));
  out[1] = r.y + Math.max(0.25, Math.min(c.h - 0.25, y));
  out[2] = r.variants.length > 1 ? r.step : 0;
}

function middle(r, out) {
  out[0] = r.x + r.chart.w / 2;
  out[1] = r.y + r.chart.h / 2;
  out[2] = 0;
}

// a body lofted: every section's ring (k = 8, or 6 without the widest
// line), its faces on the chart they face
function bodyOf(body, charts, t, L, W, level) {
  var far = level === 2,
    s = body.sections.filter(function (x) {
      return !far || !x.minor;
    }),
    fields = far
      ? [
          ["hF", "zF"],
          ["hB", "zB"],
          ["hT", "zT"],
        ]
      : [
          ["hF", "zF"],
          ["hM", "zM"],
          ["hB", "zB"],
          ["hT", "zT"],
        ],
    k = fields.length * 2,
    rings = new Float32Array(s.length * k * 3),
    mid = W / 2;

  s.forEach(function (x, i) {
    fields.forEach(function (f, j) {
      // the furthest level has no wheels under it: it stands on its sides
      var z = far && f[1] === "zF" ? 0 : x[f[1]],
        h = far && f[1] === "zF" ? x.hM : x[f[0]],
        o = (i * k + j) * 3,
        m = (i * k + k - 1 - j) * 3;

      rings[o] = rings[m] = x.l;
      rings[o + 1] = mid - h;
      rings[m + 1] = mid + h;
      rings[o + 2] = rings[m + 2] = z;
    });
  });
  return finish(
    loft(rings, s.length, k),
    L,
    W,
    function (l, w, z, nl, nw, nz, strip, out) {
      var al = Math.abs(nl),
        aw = Math.abs(nw),
        az = Math.abs(nz);

      if (aw >= al && aw >= az) texel(charts[nw < 0 ? "a" : "b"], l, z, out);
      else if (az >= al) {
        if (nz > 0) texel(charts.top, l, w, out);
        else middle(t.under, out);
      } else texel(charts[nl < 0 ? "front" : "back"], w, z, out);
    },
  );
}

// a wheel: a prism of `sides` across the axle at l, its outer face out of
// the body's side by TYRE_OUT, flat on the road
function wheelOf(t, L, W, l, r, sides, left) {
  var rc = r / Math.cos(Math.PI / sides),
    out = left ? -TYRE_OUT : W + TYRE_OUT,
    inn = left ? TYRE_WIDE : W - TYRE_WIDE;

  for (var j = 0; j < sides; j++) {
    var a = ((j + 0.5) * 2 * Math.PI) / sides,
      o = j * 3,
      m = (sides + j) * 3;

    RING[o] = RING[m] = l + Math.sin(a) * rc;
    RING[o + 1] = out;
    RING[m + 1] = inn;
    RING[o + 2] = RING[m + 2] = r - Math.cos(a) * rc;
  }
  return finish(
    loft(RING, 2, sides, { caps: 1 }),
    L,
    W,
    function (pl, pw, pz, nl, nw, nz, strip, o) {
      if (strip === sides) texel(t.wheel, pl - l, pz, o);
      else middle(t.tyre, o);
    },
  );
}

// a heap: its boxes' footprints as rings going up, each at its box's top
// (the lowest at its foot too), the sides between them sloped
function heapOf(t, L, W, heap) {
  var n = heap.length + 1,
    rings = new Float32Array(n * 12);

  for (var i = 0; i < n; i++) {
    var b = heap[Math.max(0, i - 1)],
      ls = [b.l0, b.l1, b.l1, b.l0],
      ws = [b.w0, b.w0, b.w1, b.w1];

    for (var j = 0; j < 4; j++) {
      rings[(i * 4 + j) * 3] = ls[j];
      rings[(i * 4 + j) * 3 + 1] = ws[j];
      rings[(i * 4 + j) * 3 + 2] = i ? b.z1 : b.z0;
    }
  }

  var sw = t.swatches.get(heap[0].col.join(","));

  return finish(loft(rings, n, 4), L, W, function (l, w, z, nl, nw, nz, s, o) {
    middle(sw, o);
  });
}

function boxOf(t, L, W, b) {
  if (b.heap) return heapOf(t, L, W, b.heap);

  var ws = [b.w0, b.w1, b.w1, b.w0],
    zs = [b.z0, b.z0, b.z1, b.z1];

  for (var j = 0; j < 4; j++) {
    RING[j * 3] = b.l0;
    RING[12 + j * 3] = b.l1;
    RING[j * 3 + 1] = RING[12 + j * 3 + 1] = ws[j];
    RING[j * 3 + 2] = RING[12 + j * 3 + 2] = zs[j];
  }

  var sw = t.swatches.get(b.col.join(","));

  return finish(loft(RING, 2, 4), L, W, function (l, w, z, nl, nw, nz, s, o) {
    middle(sw, o);
  });
}

// how far a kept box is sunk into what it stands on or against, units
var SEAT = 0.12,
  HAIR = 0.04;

/**
 * The kept boxes seated: one standing on a body goes SEAT down into it,
 * and of two that meet face to face the first goes SEAT into the second -
 * surfaces that cross, not edges that meet without shared corners (a
 * hairline of the sky shows along those). Heaps as they are.
 */
function seated(parts) {
  var list = parts.kept.map(function (b) {
    return b.heap ? b : Object.assign({}, b);
  });

  list.forEach(function (b, i) {
    if (b.heap) return;

    var src = parts.kept[i];

    parts.bodies.forEach(function (body) {
      if (src.l1 <= body.l0 || src.l0 >= body.l1) return;
      if (Math.abs(src.z0 - body.topOver(src.l0, src.l1)) >= 0.3) return;
      b.z0 -= SEAT;
      // and a hair out all round, its sides not in the body's own planes
      b.l0 -= HAIR;
      b.l1 += HAIR;
      b.w0 -= HAIR;
      b.w1 += HAIR;
    });
    parts.kept.forEach(function (c, j) {
      if (j === i || c.heap) return;
      [
        ["l0", "l1", "w0", "w1", "z0", "z1"],
        ["w0", "w1", "l0", "l1", "z0", "z1"],
        ["z0", "z1", "l0", "l1", "w0", "w1"],
      ].forEach(function (a) {
        var over =
          Math.min(src[a[3]], c[a[3]]) - Math.max(src[a[2]], c[a[2]]) > 1e-3 &&
          Math.min(src[a[5]], c[a[5]]) - Math.max(src[a[4]], c[a[4]]) > 1e-3;

        if (!over) return;
        // the first of the two alone moves: once, not both into each other
        if (Math.abs(src[a[1]] - c[a[0]]) < 1e-3 && i < j) b[a[1]] += SEAT;
        if (Math.abs(src[a[0]] - c[a[1]]) < 1e-3 && i < j) b[a[0]] -= SEAT;
      });
    });
  });
  return list;
}

/**
 * A type's bodies alone at a level, each its own closed surface - what
 * the tests measure (closed, wound outward, its widths).
 */
export function bodiesOf(name, level) {
  var t = atlas().types[name],
    T = TYPES[name];

  return t.parts.bodies.map(function (body, k) {
    return bodyOf(body, t.bodies[k], t, T.length, T.width, level);
  });
}

var MADE = new Map();

/**
 * A type's models, [full, simplified, far], in tiles at the one scale, its
 * front towards +x: {positions, normals (Int8), uvs (into atlas()), shifts
 * (how far up the atlas a vertex's texel moves a look: looksOf), indices,
 * vertices, triangles, bounds}. Full: the body, eight-sided wheels, every
 * kept box. Simplified: six-sided wheels, the small boxes gone. Far: the
 * body alone down to the road, its corners' sections out, its wheels
 * paint, and the biggest boxes.
 */
export function modelsOf(name) {
  var made = MADE.get(name);

  if (made !== undefined) return made;

  var t = atlas().types[name],
    T = TYPES[name],
    L = T.length,
    W = T.width,
    parts = t.parts;

  made = [0, 1, 2].map(function (level) {
    var list = parts.bodies.map(function (body, k) {
      return bodyOf(body, t.bodies[k], t, L, W, level);
    });

    if (level < 2)
      parts.wheels.forEach(function (wh) {
        list.push(
          wheelOf(t, L, W, wh.l, wh.r, level ? 6 : 8, true),
          wheelOf(t, L, W, wh.l, wh.r, level ? 6 : 8, false),
        );
      });
    seated(parts).forEach(function (b) {
      var dl = b.l1 - b.l0,
        dw = b.w1 - b.w0,
        dz = b.z1 - b.z0,
        under = b.z1 <= parts.bodies[0].floor + 0.05;

      if (level === 1 && Math.max(dl, dw) < 1.2) return;
      if (level === 2 && (under || dl * dw * dz < 15)) return;
      list.push(boxOf(t, L, W, b));
    });

    var g = merge(list, { uvs: 2, shifts: 1 }),
      p = g.positions,
      b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];

    for (var i = 0; i < p.length; i++) {
      b[i % 3] = Math.min(b[i % 3], p[i]);
      b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], p[i]);
    }
    g.bounds = b;
    return g;
  });
  MADE.set(name, made);
  return made;
}
