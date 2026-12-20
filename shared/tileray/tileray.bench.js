import { test } from "vitest";
import { cast } from "./index.js";

// rough ground with walls, as the 2D view's and a 3D camera's rays meet it:
// a pick from a tilted camera crosses tens to hundreds of tiles
function corners(x, y, out) {
  for (var k = 0; k < 4; k++) {
    var gx = x + (k & 1),
      gy = y + (k >> 1);

    out[k] =
      Math.floor(4 * Math.sin(gx * 0.7) + 3 * Math.cos(gy * 0.45)) +
      ((x * 7 + y * 3) % 11 === 0 ? 6 : 0);
  }
}

var out = new Float64Array(4),
  // tilted 30 degrees, from 40 and from 400 over the ground
  near = new Float64Array([0.5, 0.5, 40, 0.7071, 0.7071, -0.577]),
  far = new Float64Array([0.5, 0.5, 400, 0.7071, 0.7071, -0.577]),
  rays = [];

for (var i = 0; i < 64; i++) {
  var a = (i / 64) * Math.PI * 2;

  rays.push(new Float64Array([i, i * 0.5, 60, Math.sin(a), Math.cos(a), -0.6]));
}

test("tileray", async ({ bench }) => {
  await bench.compare(
    bench("a pick from 40 up", function () {
      cast(near, corners, 10000, out);
    }),
    bench("a pick from 400 up", function () {
      cast(far, corners, 10000, out);
    }),
    bench("64 picks every way", function () {
      for (var r = 0; r < 64; r++) cast(rays[r], corners, 10000, out);
    }),
  );
});
