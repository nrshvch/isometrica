import { test } from "vitest";
import { sweep } from "./index.js";

// relief a view's worth and the furthest zoom's: 384 and 832 points a side
function relief(n) {
  var g = new Float32Array(n * n);

  for (var j = 0; j < n; j++)
    for (var i = 0; i < n; i++)
      g[j * n + i] =
        8 * Math.sin(i * 0.021) * Math.cos(j * 0.017) +
        3 * Math.sin(i * 0.13 + j * 0.09);

  return g;
}

var near = relief(384),
  far = relief(832),
  outNear = new Float32Array(384 * 384),
  outFar = new Float32Array(832 * 832);

test("sunshade", async ({ bench }) => {
  await bench.compare(
    bench("a view's relief, 384 a side, a low sun", function () {
      sweep(near, 384, 384, 0.8, 0.6, 0.25, outNear);
    }),
    bench("the furthest zoom's, 832 a side, along the rows", function () {
      sweep(far, 832, 832, 0.3, 0.95, 0.25, outFar);
    }),
    bench("the furthest zoom's, 832 a side, along the columns", function () {
      sweep(far, 832, 832, 0.95, 0.3, 0.25, outFar);
    }),
  );
});
