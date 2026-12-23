import { test } from "vitest";
import { trace } from "./index.js";

// a town's area (a ragged blob of some 2000 tiles) and a city's (40000)
function blob(r) {
  var xs = [],
    ys = [];

  for (var y = -r; y <= r; y++)
    for (var x = -r; x <= r; x++)
      if (x * x + y * y <= r * r * (0.8 + 0.2 * Math.sin(x * 0.9 + y * 1.3))) {
        xs.push(x + 1000);
        ys.push(y + 1000);
      }

  return [Int32Array.from(xs), Int32Array.from(ys)];
}

var town = blob(26),
  city = blob(115);

test("outline", async ({ bench }) => {
  await bench.compare(
    bench("a town's area, " + town[0].length + " tiles", function () {
      trace(town[0], town[1], town[0].length);
    }),
    bench("a city's area, " + city[0].length + " tiles", function () {
      trace(city[0], city[1], city[0].length);
    }),
  );
});
