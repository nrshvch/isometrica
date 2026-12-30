import { test } from "vitest";
import { loft, merge, openEdges } from "./index.js";

// a car's body: 8 sections of 8 points; its wheels: octagons, two rings
function rings(n, k) {
  var r = new Float32Array(n * k * 3);

  for (var i = 0; i < n; i++)
    for (var j = 0; j < k; j++) {
      var t = ((j + 0.5) * 2 * Math.PI) / k,
        s = 1 + 0.3 * Math.sin(i);

      r[(i * k + j) * 3] = i * 1.5;
      r[(i * k + j) * 3 + 1] = Math.sin(t) * s;
      r[(i * k + j) * 3 + 2] = Math.cos(t) * s * 2;
    }
  return r;
}

var body = rings(8, 8),
  wheel = rings(2, 8),
  made = [loft(body, 8, 8)].concat(
    [0, 1, 2, 3].map(function () {
      return loft(wheel, 2, 8);
    }),
  );

test("loft", async ({ bench }) => {
  await bench.compare(
    bench("loft, a body of 8 sections of 8", function () {
      loft(body, 8, 8);
    }),
    bench("loft, a wheel", function () {
      loft(wheel, 2, 8);
    }),
    bench("merge, a body and four wheels", function () {
      merge(made, { strips: 1 });
    }),
    bench("openEdges, the body", function () {
      openEdges(made[0]);
    }),
  );
});
