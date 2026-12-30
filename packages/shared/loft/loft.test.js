import { describe, expect, it } from "vitest";
import { loft, volume, openEdges, merge } from "./index.js";

// a ring of k points round (cx, cz) in the plane x, half-widths a and b
function ring(out, at, k, x, a, b, turn) {
  for (var j = 0; j < k; j++) {
    var t = ((turn ? -1 : 1) * (j + 0.5) * 2 * Math.PI) / k;

    out[at + j * 3] = x;
    out[at + j * 3 + 1] = Math.sin(t) * b;
    out[at + j * 3 + 2] = Math.cos(t) * a;
  }
}

function prism(n, k, turn) {
  var rings = new Float32Array(n * k * 3);

  for (var i = 0; i < n; i++) ring(rings, i * k * 3, k, i, 1, 1, turn);
  return rings;
}

// every triangle's winding agrees with its vertices' normal
function agree(g) {
  var p = g.positions;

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
      d =
        (uy * vz - uz * vy) * g.normals[a] +
        (uz * vx - ux * vz) * g.normals[a + 1] +
        (ux * vy - uy * vx) * g.normals[a + 2];

    if (!(d > 0)) return false;
  }
  return true;
}

describe("loft", function () {
  it("a box from two squares: 12 triangles, closed, its volume", function () {
    var g = loft(prism(2, 4), 2, 4);

    expect(g.triangles).toBe(12);
    // a flat side shares its four corners; a cap is a fan of triangles
    expect(g.vertices).toBe(4 * 4 + 2 * 6);
    expect(openEdges(g)).toBe(0);
    // a square of half-diagonal 1 is 2 in area, 1 long
    expect(volume(g)).toBeCloseTo(2, 5);
    expect(agree(g)).toBe(true);
  });

  it("faces out whichever way round the rings run", function () {
    var a = loft(prism(3, 8, false), 3, 8),
      b = loft(prism(3, 8, true), 3, 8);

    expect(volume(a)).toBeGreaterThan(0);
    expect(volume(b)).toBeCloseTo(volume(a), 5);
    expect(agree(a)).toBe(true);
    expect(agree(b)).toBe(true);
    expect(openEdges(b)).toBe(0);
  });

  it("names each vertex's strip and span, the caps apart", function () {
    var k = 6,
      g = loft(prism(4, k), 4, k),
      seen = new Set();

    for (var v = 0; v < g.vertices; v++) {
      seen.add(g.strips[v]);
      if (g.strips[v] === k) expect(g.positions[v * 3]).toBe(0);
      else if (g.strips[v] === k + 1) expect(g.positions[v * 3]).toBe(3);
      else expect(g.spans[v]).toBeLessThan(3);
    }
    expect(seen.size).toBe(k + 2);
  });

  it("splits a twisted quad in two, each with its own normal", function () {
    var rings = prism(2, 4);

    // the far ring turned an eighth: no side lies in a plane
    ring(rings, 12, 4, 1, 1, 1, false);
    for (var j = 0; j < 4; j++) {
      var t = (j * 2 * Math.PI) / 4;

      rings[12 + j * 3 + 1] = Math.sin(t);
      rings[12 + j * 3 + 2] = Math.cos(t);
    }
    var g = loft(rings, 2, 4);

    expect(g.triangles).toBe(12);
    expect(g.vertices).toBe(8 * 3 + 2 * 6);
    expect(openEdges(g)).toBe(0);
    expect(agree(g)).toBe(true);
  });

  it("rings that meet: a wedge closes with triangles", function () {
    // a square, then the same square squeezed to a line: a roof
    var rings = prism(2, 4);

    for (var j = 0; j < 4; j++) rings[12 + j * 3 + 1] = 0;
    // points 0, 1 and 2, 3 of the far ring now meet in pairs
    rings[12 + 2] = rings[12 + 5] = 0.5;
    rings[12 + 8] = rings[12 + 11] = -0.5;
    var g = loft(rings, 2, 4);

    expect(openEdges(g)).toBe(0);
    expect(volume(g)).toBeGreaterThan(0);
    expect(agree(g)).toBe(true);
    // two sloped quads, two end triangles, the square cap
    expect(g.triangles).toBe(2 * 2 + 2 + 2);
  });

  it("a step: two rings in one plane make the riser alone", function () {
    var rings = new Float32Array(4 * 4 * 3),
      sizes = [1, 1, 0.5, 0.5],
      xs = [0, 2, 2, 4];

    for (var i = 0; i < 4; i++)
      ring(rings, i * 12, 4, xs[i], sizes[i], sizes[i]);
    var g = loft(rings, 4, 4);

    expect(openEdges(g)).toBe(0);
    expect(agree(g)).toBe(true);
    expect(volume(g)).toBeCloseTo(2 * 2 + 2 * 0.5, 4);
  });

  it("without caps it is open at the ends", function () {
    var g = loft(prism(2, 4), 2, 4, { caps: 0 });

    expect(g.triangles).toBe(8);
    expect(openEdges(g)).toBe(8);
  });
});

describe("merge", function () {
  it("keeps every part's vertices, indices moved on, fields carried", function () {
    var a = loft(prism(2, 4), 2, 4),
      b = loft(prism(2, 8), 2, 8);

    b.uvs = new Float32Array(b.vertices * 2).fill(0.5);
    var g = merge([a, b], { uvs: 2, strips: 1 });

    expect(g.vertices).toBe(a.vertices + b.vertices);
    expect(g.triangles).toBe(a.triangles + b.triangles);
    expect(g.uvs[0]).toBe(0);
    expect(g.uvs[a.vertices * 2]).toBe(0.5);
    expect(g.strips.length).toBe(g.vertices);
    expect(Math.max.apply(null, Array.from(g.indices))).toBe(g.vertices - 1);
    expect(openEdges(g)).toBe(0);
    expect(volume(g)).toBeCloseTo(volume(a) + volume(b), 5);
  });
});
