import { expect, it } from "vitest";
import { DIG, Ground, box } from "./index.js";
import { pieceOf } from "../fixtures/scenes.js";
import { Writer } from "./writer.js";

// (a file of its own: the mesh's writer, kept from chunk to chunk, is new here)
it("a fresh writer keeps every mark of a chunk past 8,192 vertices", function () {
  // walls all over, the tunnels at the far end of the arrays
  var g = new Ground((x, y) => 60 + (((x >> 1) + (y >> 1)) & 1 ? 8 : 0)),
    rows = [40, 42, 44, 46].map((y) => [DIG, box(2, 46, y, y + 1, 30, 36)]);

  g.apply(g.plan(rows));

  var m = pieceOf(g, 0, 0, 48, 48).g,
    dug = 0;

  expect(m.vertices).toBeGreaterThan(3 * 8192);
  expect(m.marks.length).toBe(m.vertices * 4);
  for (var t = 0; t < m.cast; t += 3) {
    var v = [0, 1, 2].map((n) => m.indices[t + n]),
      under = v.every((n) => m.positions[n * 3 + 1] <= 9);

    if (under) dug++;
    v.forEach((n) => expect(m.marks[n * 4]).toBe(under ? 255 : 0));
  }
  // floors, ceilings and walls of 4 x 44 tiles
  expect(dug).toBeGreaterThan(4 * 44 * 6);
});

it("has room for as many vertices in all its arrays, however they grew", function () {
  var w = new Writer();

  for (var n = 0; n < 70000; n++) {
    w.vertex(n, 1, 2, 3, 4, 5, 6, 7, 8);
    w.mark(n, 1, true, false);
    if (n % 3 === 2) {
      w.triangle(n - 2, n - 1, n);
      w.hang(n - 2, n - 1, n);
    }
  }

  var g = w.finish();

  expect([g.positions, g.normals, g.colors].map((a) => a.length)).toEqual([
    210000, 210000, 210000,
  ]);
  expect(g.marks.length).toBe(280000);
  for (n = 0; n < 70000; n += 7) {
    expect(g.positions[n * 3]).toBe(n);
    expect(g.normals[n * 3 + 2]).toBe(5);
    expect(g.colors[n * 3 + 2]).toBe(8);
    expect(Array.from(g.marks.subarray(n * 4, n * 4 + 4))).toEqual([
      255, 255, 255, 0,
    ]);
  }
  expect(g.indices.length).toBe(2 * 69999);
  expect(g.indices[69998]).toBe(69998);
  expect(g.indices[2 * 69999 - 1]).toBe(69998);
});
