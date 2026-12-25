import { test } from "vitest";
import { flood, noise3, surface } from "./index.js";

// a chunk's worth: rolling ground with a hollow under it
test("voxel", async function ({ bench }) {
  var n = 100,
    ny = 80,
    f = new Float32Array(n * n * ny),
    open = new Uint8Array(f.length);

  for (var k = 0, o = 0; k < n; k++)
    for (var i = 0; i < n; i++)
      for (var j = 0; j < ny; j++, o++) {
        f[o] = Math.min(
          60 + 6 * Math.sin(i / 9) * Math.cos(k / 7) - j,
          Math.hypot(i - 50, (j - 30) * 2, k - 50) - 25,
        );
        open[o] = f[o] < 0 ? 1 : 0;
      }

  await bench.compare(
    bench("noise3, 100,000", function () {
      for (var i = 0; i < 100000; i++) noise3(1, i * 0.1, i * 0.07, 3.3);
    }),
    bench("surface, 100 x 80 x 100", function () {
      surface(f, n, ny, n, [1, 98, 1, 98]);
    }),
    bench("flood, 100 x 80 x 100", function () {
      var level = new Uint8Array(f.length);

      for (var o = ny - 1; o < level.length; o += ny) level[o] = 255;
      flood(level, open, n, ny, n, 16);
    }),
  );
});
