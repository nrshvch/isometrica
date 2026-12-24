import { test } from "vitest";
import {
  ground,
  boxes,
  setBox,
  writer,
  addAgain,
  addBox,
  addGable,
  addPlaced,
  finish,
  reset,
  edges,
} from "./index.js";

var PYRAMID = [0, 1, 2, 3, 4, 5, 6, 7, 8];

// a Peepsopolis-size ground (138x102 tiles, four corners each), and a
// chunk's worth of buildings (about 40 a 24x24 chunk; 1,000 in all)
var W = 138,
  H = 102,
  corners = new Float32Array(W * H * 4),
  colours = new Uint8Array(W * H * 3),
  N = 1000,
  bounds = new Float32Array(N * 6),
  boxColours = new Uint8Array(N * 3).fill(128),
  one = new Float32Array([1, 0, 1, 3, 4, 3]);

// a hill in steps, every seventh tile a step up of its own: walls round it
for (var y = 0; y < H; y++)
  for (var x = 0; x < W; x++) {
    var base = Math.floor((x + y) / 9) + ((x * y) % 7 === 0 ? 1 : 0);

    corners.set(
      [base, base, base, base + ((x + y) % 9 === 8 ? 1 : 0)],
      (y * W + x) * 4,
    );
  }
for (var i = 0; i < N; i++)
  bounds.set(
    [
      i % 40,
      0,
      (i / 40) | 0,
      (i % 40) + 0.9,
      1 + (i % 5),
      ((i / 40) | 0) + 0.9,
    ],
    i * 6,
  );

var chunk = boxes(40, bounds, boxColours);

// a window-like part to place: two boxes, 20 triangles
var part = writer();

addBox(part, 0, 0, 0, 1, 1, 0.5, 40, 50, 60);
addBox(part, -0.1, -0.1, 0, 1.1, 0.05, 1, 200, 200, 200);
var unit = finish(part),
  w = writer(1 << 16, 1 << 17);

// a house's worth: a body, a roof, 16 windows placed
function house(ox) {
  addBox(w, ox, 0, 0, ox + 0.9, 0.75, 0.9, 180, 180, 180);
  addGable(w, ox, 0, ox + 0.9, 0.9, 0.75, 1.1, true, 120, 90, 80);
  for (var k = 0; k < 16; k++)
    addPlaced(
      w,
      unit,
      ox + 0.1 + (k % 2) * 0.4,
      0.1 + (k >> 3) * 0.37,
      0.9,
      (k >> 1) & 3,
      0.15,
      0.17,
      0.04,
    );
}

// a chunk's 40 houses finished, for their ink lines
for (var hh = 0; hh < 40; hh++) house(hh);
var houses = finish(w);

reset(w);

test("mesh", async function ({ bench }) {
  await bench.compare(
    bench("ground, a 24x24 chunk", function () {
      ground({
        corners: corners,
        cols: W,
        rows: H,
        colours: colours,
        x: 24,
        y: 24,
        w: 24,
        h: 24,
        scale: 0.25,
      });
    }),
    bench("ground, a 48x48 chunk (the 3D view's, before 09d)", function () {
      ground({
        corners: corners,
        cols: W,
        rows: H,
        colours: colours,
        x: 24,
        y: 24,
        w: 48,
        h: 48,
        scale: 0.25,
      });
    }),
    bench("ground, a 48x48 chunk, smooth (the 3D view's)", function () {
      ground({
        corners: corners,
        cols: W,
        rows: H,
        colours: colours,
        x: 24,
        y: 24,
        w: 48,
        h: 48,
        scale: 0.25,
        smooth: true,
      });
    }),
    bench("ground, the whole 138x102", function () {
      ground({
        corners: corners,
        cols: W,
        rows: H,
        colours: colours,
        x: 0,
        y: 0,
        w: W,
        h: H,
        scale: 0.25,
      });
    }),
    bench("boxes, 40 merged (a chunk's buildings)", function () {
      boxes(40, bounds, boxColours);
    }),
    bench("boxes, 1,000 merged (a city's)", function () {
      boxes(N, bounds, boxColours);
    }),
    bench("setBox, one rewritten in place", function () {
      setBox(chunk, 17, one, 0, boxColours, 0);
    }),
    bench("writer, 40 houses of 16 windows (a chunk's), finished", function () {
      reset(w);
      for (var h = 0; h < 40; h++) house(h);
      finish(w);
    }),
    bench("writer, 2,300 pyramids' faces over again", function () {
      reset(w);
      for (var n = 0; n < 2300; n++) addAgain(w, n * 9, PYRAMID);
    }),
    bench("edges of 40 houses (a chunk's ink lines)", function () {
      edges(houses, 20);
    }),
  );
});
