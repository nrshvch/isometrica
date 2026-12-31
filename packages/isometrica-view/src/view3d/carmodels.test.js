// view3d/carmodels: the street vehicles as one body each (go3d step 11) -
// closed, wound outward, leaning in to a narrower roof, their glass and
// lamps texture on it; counts by level within budget.
import { describe, expect, it } from "vitest";
import { openEdges, volume } from "shared/loft";
import { TYPES, PARTS } from "isometrica/shared/gen/vehicles";
import { SHAPES } from "isometrica/shared/gen/vehicleshapes";
import {
  NAMES,
  TEXELS,
  atlas,
  bodiesOf,
  looksOf,
  modelsOf,
  partsOf,
} from "./carmodels";

var UNITS = 32,
  // triangles a model may have, by level; bytes the atlas may take
  BUDGET = [450, 400, 160],
  ATLAS_BYTES = 4 << 20;

// the atlas's texel under a vertex's UV, for look k
function texelAt(g, v, k) {
  var a = atlas(),
    x = Math.floor(g.uvs[v * 2] * a.width),
    y = Math.floor((g.uvs[v * 2 + 1] + g.shifts[v] * (k || 0)) * a.height),
    p = (y * a.width + x) * 4;

  return [a.data[p], a.data[p + 1], a.data[p + 2], a.data[p + 3]];
}

// the widest a geometry is (|z|, units) among its vertices at height y
function halfWidthAt(g, y) {
  var w = 0;

  for (var v = 0; v < g.vertices; v++)
    if (Math.abs(g.positions[v * 3 + 1] * UNITS - y) < 1e-3)
      w = Math.max(w, Math.abs(g.positions[v * 3 + 2]) * UNITS);
  return w;
}

describe("every type the traffic drives has a shape", function () {
  it("the generator's street types, no more and no fewer", function () {
    var street = Object.keys(TYPES).filter(function (n) {
      return TYPES[n].street !== false;
    });

    expect(NAMES.slice().sort()).toEqual(street.sort());
  });
});

NAMES.forEach(function (name) {
  describe(name, function () {
    var T = TYPES[name];

    it("each body one closed surface, wound outward, at every level", function () {
      [0, 1, 2].forEach(function (level) {
        bodiesOf(name, level).forEach(function (g) {
          expect(openEdges(g, 1e-5)).toBe(0);
          expect(volume(g)).toBeGreaterThan(0);
          // flat shaded: every vertex's normal a unit one
          for (var v = 0; v < g.vertices; v++)
            expect(
              Math.hypot(
                g.normals[v * 3],
                g.normals[v * 3 + 1],
                g.normals[v * 3 + 2],
              ),
            ).toBeGreaterThan(120);
        });
      });
    });

    it("its sides lean in: the roof's edge inside the belt's, as designed", function () {
      SHAPES[name].bodies.forEach(function (shape, k) {
        var g = bodiesOf(name, 0)[k],
          // the section the roof is highest at
          s = shape.sections.reduce(function (a, b) {
            return b.zT > a.zT ? b : a;
          });

        expect(halfWidthAt(g, s.zT)).toBeCloseTo(s.hT, 3);
        expect(halfWidthAt(g, s.zM)).toBeCloseTo(
          Math.max.apply(
            null,
            shape.sections.map(function (x) {
              return x.hM;
            }),
          ),
          3,
        );
        expect(s.hT).toBeLessThan(s.hB);
        expect(s.hB).toBeLessThanOrEqual(s.hM);
        // nothing of a body is wider than the type
        expect(g.vertices).toBeGreaterThan(0);
        for (var v = 0; v < g.vertices; v++)
          expect(Math.abs(g.positions[v * 3 + 2]) * UNITS).toBeLessThanOrEqual(
            T.width / 2 + 1e-3,
          );
      });
    });

    it("three levels within the budget, each no more than the last", function () {
      var m = modelsOf(name);

      expect(m.length).toBe(3);
      m.forEach(function (g, level) {
        expect(g.triangles).toBeLessThanOrEqual(BUDGET[level]);
        expect(g.triangles).toBeGreaterThan(0);
        expect(g.indices.length).toBe(g.triangles * 3);
        if (level)
          expect(g.triangles).toBeLessThanOrEqual(m[level - 1].triangles);
      });
      // the far one: the body down to the road, no wheels
      expect(m[2].triangles).toBeLessThan(m[0].triangles / 2);
      expect(m[2].bounds[1]).toBeCloseTo(0, 5);
    });

    it("the levels keep the silhouette: one length, width and height", function () {
      var m = modelsOf(name),
        b = m[0].bounds;

      [1, 2].forEach(function (level) {
        var c = m[level].bounds;

        expect((c[3] - c[0]) * UNITS).toBeCloseTo((b[3] - b[0]) * UNITS, 0);
        // the far one has no tyres standing out of its sides
        expect(Math.abs(c[5] - c[2] - (b[5] - b[2])) * UNITS).toBeLessThan(0.4);
        // nor what is small on its roof (a cab's sign, a lamp bar)
        expect((b[4] - c[4]) * UNITS).toBeLessThanOrEqual(1.5);
      });
    });

    it("every vertex's texel inside the atlas, in every look", function () {
      var looks = looksOf(name).length;

      modelsOf(name).forEach(function (g) {
        for (var v = 0; v < g.vertices; v++) {
          var u = g.uvs[v * 2],
            w = g.uvs[v * 2 + 1];

          expect(u).toBeGreaterThan(0);
          expect(u).toBeLessThan(1);
          expect(w).toBeGreaterThan(0);
          expect(w + g.shifts[v] * (looks - 1)).toBeLessThan(1);
        }
      });
    });

    it("painted where its body is, not its glass and tyres", function () {
      var g = modelsOf(name)[0],
        full = 0,
        none = 0,
        glass = 0;

      for (var v = 0; v < g.vertices; v++) {
        var t = texelAt(g, v, 0);

        if (t[3] === 255) full++;
        if (t[3] === 0) none++;
      }
      expect(full).toBeGreaterThan(0);
      expect(none).toBeGreaterThan(0);
      // glass is in the texture, and no box of glass is geometry
      var a = atlas(),
        charts = a.types[name].bodies[0];

      ["a", "b", "front"].forEach(function (face) {
        var r = charts[face],
          c = r.chart;

        for (var i = 0; i < c.data.length; i += 4)
          if (
            c.data[i] === PARTS.glass[0] &&
            c.data[i + 1] === PARTS.glass[1] &&
            c.data[i + 2] === PARTS.glass[2]
          )
            glass++;
      });
      expect(glass).toBeGreaterThan(20);
      partsOf(name, "").kept.forEach(function (b) {
        expect(b.src).not.toEqual(PARTS.glass);
      });
    });

    it("nothing kept as a box stands proud of a body by a pane's depth", function () {
      // what the owner named: glass, lamps and panels sticking out of the
      // body. Whatever lay on a face is paint (a decal); a kept box is a
      // thing with depth of its own
      var p = partsOf(name, "");

      expect(p.decals.length).toBeGreaterThan(3);
      p.kept.forEach(function (b) {
        var thin = Math.min(b.l1 - b.l0, b.w1 - b.w0, b.z1 - b.z0);

        // a plate left on a kept box is laid flat on it
        expect(thin < 0.1 || thin >= 0.35).toBe(true);
      });
    });
  });
});

describe("the looks (a firm's livery)", function () {
  it("a van and a truck come plain and in each firm's, the rest plain", function () {
    expect(looksOf("van").length).toBeGreaterThan(1);
    expect(looksOf("truck").length).toBe(looksOf("van").length);
    expect(looksOf("sedan")).toEqual([""]);
    expect(looksOf("bus")).toEqual([""]);
  });

  it("a look moves only the faces its emblem is on, to its own picture", function () {
    var g = modelsOf("van")[0],
      looks = looksOf("van"),
      moved = 0,
      differ = 0;

    for (var v = 0; v < g.vertices; v++) if (g.shifts[v] > 0) moved++;
    expect(moved).toBeGreaterThan(0);
    // a saloon has no look to move to
    expect(Array.from(modelsOf("sedan")[0].shifts).every((s) => s === 0)).toBe(
      true,
    );
    // somewhere on the van's side each firm's texels are not the plain ones
    var a = atlas(),
      r = a.types.van.bodies[0].a;

    expect(r.variants.length).toBe(looks.length);
    for (var k = 1; k < looks.length; k++) {
      var same = true;

      for (var i = 0; i < r.chart.data.length && same; i++)
        same = r.variants[k].data[i] === r.variants[0].data[i];
      if (!same) differ++;
    }
    expect(differ).toBe(looks.length - 1);
  });
});

describe("the atlas", function () {
  it("one texture for every type, within its budget, a density", function () {
    var a = atlas();

    expect(a.data.length).toBe(a.width * a.height * 4);
    expect(a.data.byteLength).toBeLessThanOrEqual(ATLAS_BYTES);
    // a saloon's side: its length at TEXELS a unit
    expect(a.types.sedan.bodies[0].a.chart.w).toBe(TYPES.sedan.length * TEXELS);
  });

  it("a saloon's windscreen is glass on its surface, its bonnet paint", function () {
    var a = atlas(),
      front = a.types.sedan.bodies[0].front.chart,
      top = a.types.sedan.bodies[0].top.chart,
      s = SHAPES.sedan.bodies[0].sections;

    function at(c, u, v) {
      var x = Math.floor((u - c.u0) * TEXELS),
        y = Math.floor((v - c.v0) * TEXELS),
        p = (y * c.w + x) * 4;

      return [c.data[p], c.data[p + 1], c.data[p + 2], c.data[p + 3]];
    }
    // half way up the screen, on the car's middle line
    expect(at(front, 3, (s[2].zT + s[3].zT) / 2).slice(0, 3)).toEqual(
      PARTS.glass,
    );
    // its pillar beside it is the body's paint
    expect(
      at(front, 3 - (s[2].hT + s[3].hT) / 2 + 0.1, (s[2].zT + s[3].zT) / 2)[3],
    ).toBe(255);
    // the bonnet and the roof are paint
    expect(at(top, 2, 3)[3]).toBe(255);
    expect(at(top, 7, 3)[3]).toBe(255);
  });

  it("a police car's dark band is paint along both sides and across under both screens", function () {
    var faces = partsOf("police", "white")
      .decals.filter(function (d) {
        // the band's box: thin, across the cabin's foot
        return d.box.z1 - d.box.z0 <= 1 && d.box.z0 > 3;
      })
      .map(function (d) {
        return d.face;
      });

    expect(faces).toContain("a");
    expect(faces).toContain("b");
    expect(faces).toContain("band");
  });
});
