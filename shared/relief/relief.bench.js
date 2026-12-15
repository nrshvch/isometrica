import { test } from "vitest";
import { Relief } from "./index.js";

//a town's planning grid: 80 x 80 tiles of rolling hills
var W = 80,
  points = new Float32Array((W + 1) * (W + 1));

for (var y = 0; y <= W; y++)
  for (var x = 0; x <= W; x++)
    points[y * (W + 1) + x] = 20 * Math.sin(x / 9) + 14 * Math.cos(y / 7);

test("Relief", async function ({ bench }) {
  var r = Relief(W, W),
    out = new Float32Array(W * W),
    benches = new Uint8Array(W * W);

  r.measure(points);

  await bench.compare(
    bench("measure 80 x 80", function () {
      r.measure(points);
    }),
    bench("position, radius 12", function () {
      r.position(12, out);
    }),
    bench("benches, radius 3", function () {
      r.benches(1, 2, 3, 0.3, benches);
    }),
  );
});
